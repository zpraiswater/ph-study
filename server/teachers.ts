// Accounts, passwords and sign-ins.
import { createHash, randomBytes } from 'node:crypto'
import argon2 from 'argon2'
import { transaction, type Database } from './database'

export interface Account {
  id: string
  /** Null for a student's save code. */
  email: string | null
  /** A save code, or a demo student with an email. Neither can share, and both have limited room. */
  student: boolean
}

export const minPassword = 10
const maxPassword = 200
/** How long a sign-in lasts. A student who did not ask to be remembered gets the shorter one. */
export const sessionHours = { kept: 14 * 24, short: 12 }

export const randomId = (bytes = 16) => randomBytes(bytes).toString('base64url')
const sha256 = (text: string) => createHash('sha256').update(text).digest('hex')

export const cleanEmail = (email: string) => email.trim().toLowerCase()

export function emailProblem(email: string): string {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 200 ? '' : 'That is not an email address.'
}

export function passwordProblem(password: string): string {
  if (password.length < minPassword) return `Use at least ${minPassword} characters.`
  return password.length > maxPassword ? `Use at most ${maxPassword} characters.` : ''
}

// Argon2id with the settings OWASP recommends.
const hash = (password: string) =>
  argon2.hash(password, { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 })

/** Checked when no account matches, so a wrong email takes as long as a wrong password. */
let decoy: Promise<string> | undefined

/** Failures allowed in 15 minutes. Teachers at one school share an address, so that limit is higher. */
const allowed = { pair: 8, email: 30, address: 60 }

export class TooManyAttempts extends Error {}

/**
 * Notes one try under each name, or throws when any name has reached its limit.
 * Counted before checking, so sending many guesses at once does not get around it.
 */
export async function countTry(db: Database, limits: Record<string, number>): Promise<void> {
  // Hashed, so the table holds no addresses or emails.
  const keys = new Map(Object.entries(limits).map(([name, limit]) => [sha256(name), limit]))
  const noted = await transaction(db, async (client) => {
    for (const key of [...keys.keys()].sort())
      await client.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [key])
    const { rows } = await client.query<{ key: string; n: number }>(
      `select key, count(*)::int as n from login_failures
       where key = any($1) and at > now() - interval '15 minutes' group by key`,
      [[...keys.keys()]],
    )
    if (rows.some(({ key, n }) => n >= keys.get(key)!)) return false
    await client.query('insert into login_failures (key) select unnest($1::text[])', [[...keys.keys()]])
    return true
  })
  if (!noted) throw new TooManyAttempts()
}

/** Takes back one try, after it turned out to be right. */
export async function forgiveTry(db: Database, name: string): Promise<void> {
  await db.query(
    'delete from login_failures where ctid = (select ctid from login_failures where key = $1 order by at desc limit 1)',
    [sha256(name)],
  )
}

/** The teacher or demo student, or null when the email or password is wrong. */
export async function checkPassword(
  db: Database,
  rawEmail: string,
  password: string,
  address: string,
): Promise<Account | null> {
  const email = cleanEmail(rawEmail)
  const names = { pair: `pair ${email} ${address}`, email: `email ${email}`, address: `address ${address}` }
  await countTry(db, { [names.pair]: allowed.pair, [names.email]: allowed.email, [names.address]: allowed.address })

  const { rows } = await db.query<Account & { password_hash: string | null }>(
    'select id, email, student, password_hash from teachers where email = $1',
    [email],
  )
  const found = rows[0]
  decoy ??= hash(randomId())
  const right = await argon2.verify(found?.password_hash ?? (await decoy), password.slice(0, maxPassword + 1))
  if (!found?.password_hash || !right) return null

  // A right password clears this teacher's own count, and takes its one off the shared address.
  await db.query('delete from login_failures where key = any($1)', [[sha256(names.pair), sha256(names.email)]])
  await forgiveTry(db, names.address)
  return { id: found.id, email: found.email, student: found.student }
}

/** Starts a sign-in and returns the secret for the cookie. Only its fingerprint is stored. */
export async function startSession(db: Database, teacherId: string, hours = sessionHours.kept): Promise<string> {
  const token = randomId(32)
  await db.query(
    `insert into sessions (token_hash, teacher_id, expires_at) values ($1, $2, now() + $3 * interval '1 hour')`,
    [sha256(token), teacherId, hours],
  )
  return token
}

export async function accountFor(db: Database, token: string): Promise<Account | null> {
  const { rows } = await db.query<Account>(
    `select t.id, t.email, (t.student or t.email is null) as student from sessions s join teachers t on t.id = s.teacher_id
     where s.token_hash = $1 and s.expires_at > now()`,
    [sha256(token)],
  )
  return rows[0] ?? null
}

export async function endSession(db: Database, token: string): Promise<void> {
  await db.query('delete from sessions where token_hash = $1', [sha256(token)])
}

export async function forgetOldSignIns(db: Database): Promise<void> {
  await db.query('delete from sessions where expires_at < now()')
  await db.query(`delete from login_failures where at < now() - interval '15 minutes'`)
}

// The rest is for the command line only. The site has no way to reach it.

export async function addTeacher(db: Database, email: string, password: string, student = false): Promise<boolean> {
  const { rowCount } = await db.query(
    'insert into teachers (id, email, password_hash, student) values ($1, $2, $3, $4) on conflict (email) do nothing',
    [randomId(), cleanEmail(email), await hash(password), student],
  )
  return rowCount === 1
}

/** Also signs the teacher out everywhere. */
export async function resetPassword(db: Database, email: string, password: string): Promise<boolean> {
  const hashed = await hash(password)
  return transaction(db, async (client) => {
    const { rows } = await client.query('update teachers set password_hash = $2 where email = $1 returning id', [
      cleanEmail(email),
      hashed,
    ])
    if (!rows[0]) return false
    await client.query('delete from sessions where teacher_id = $1', [rows[0].id])
    return true
  })
}

/** Also deletes the teacher's sets and images. */
export async function removeTeacher(db: Database, email: string): Promise<boolean> {
  const { rowCount } = await db.query('delete from teachers where email = $1', [cleanEmail(email)])
  return rowCount === 1
}

/** Teachers, or the demo students who sign in with an email. */
export async function listTeachers(
  db: Database,
  student = false,
): Promise<{ email: string; sets: number; password: boolean }[]> {
  const { rows } = await db.query(
    `select t.email, t.password_hash is not null as password, count(s.id)::int as sets
     from teachers t left join sets s on s.teacher_id = t.id where t.email is not null and t.student = $1
     group by t.id order by t.email`,
    [student],
  )
  return rows
}
