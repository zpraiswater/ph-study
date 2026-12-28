// Accounts, passwords and sign-ins.
import { createHash, randomBytes } from 'node:crypto'
import argon2 from 'argon2'
import { transaction, type Database } from './database'

export interface Teacher {
  id: string
  email: string
}

export const minPassword = 10
const maxPassword = 200
export const sessionDays = 14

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

/** The teacher, or null when the email or password is wrong. */
export async function checkPassword(
  db: Database,
  rawEmail: string,
  password: string,
  address: string,
): Promise<Teacher | null> {
  const email = cleanEmail(rawEmail)
  // Hashed, so the table holds no addresses or emails.
  const keys = {
    pair: sha256(`pair ${email} ${address}`),
    email: sha256(`email ${email}`),
    address: sha256(`address ${address}`),
  }
  // Counted before checking, so sending many guesses at once does not get around the limit.
  const noted = await transaction(db, async (client) => {
    for (const key of Object.values(keys).sort())
      await client.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [key])
    const { rows } = await client.query<{ key: string; n: number }>(
      `select key, count(*)::int as n from login_failures
       where key = any($1) and at > now() - interval '15 minutes' group by key`,
      [Object.values(keys)],
    )
    const counts = new Map(rows.map((row) => [row.key, row.n]))
    for (const name of ['pair', 'email', 'address'] as const)
      if ((counts.get(keys[name]) ?? 0) >= allowed[name]) return false
    await client.query('insert into login_failures (key) select unnest($1::text[])', [Object.values(keys)])
    return true
  })
  if (!noted) throw new TooManyAttempts()

  const { rows } = await db.query<Teacher & { password_hash: string | null }>(
    'select id, email, password_hash from teachers where email = $1',
    [email],
  )
  const found = rows[0]
  decoy ??= hash(randomId())
  const right = await argon2.verify(found?.password_hash ?? (await decoy), password.slice(0, maxPassword + 1))
  if (!found?.password_hash || !right) return null

  // A right password clears this teacher's own count, and takes its one off the shared address.
  await db.query('delete from login_failures where key = any($1)', [[keys.pair, keys.email]])
  await db.query(
    'delete from login_failures where ctid = (select ctid from login_failures where key = $1 order by at desc limit 1)',
    [keys.address],
  )
  return { id: found.id, email: found.email }
}

/** Starts a sign-in and returns the secret for the cookie. Only its fingerprint is stored. */
export async function startSession(db: Database, teacherId: string): Promise<string> {
  const token = randomId(32)
  await db.query(
    `insert into sessions (token_hash, teacher_id, expires_at) values ($1, $2, now() + $3 * interval '1 day')`,
    [sha256(token), teacherId, sessionDays],
  )
  return token
}

export async function teacherFor(db: Database, token: string): Promise<Teacher | null> {
  const { rows } = await db.query<Teacher>(
    `select t.id, t.email from sessions s join teachers t on t.id = s.teacher_id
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

export async function addTeacher(db: Database, email: string, password: string): Promise<boolean> {
  const { rowCount } = await db.query(
    'insert into teachers (id, email, password_hash) values ($1, $2, $3) on conflict (email) do nothing',
    [randomId(), cleanEmail(email), await hash(password)],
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

export async function listTeachers(db: Database): Promise<{ email: string; sets: number; password: boolean }[]> {
  const { rows } = await db.query(
    `select t.email, t.password_hash is not null as password, count(s.id)::int as sets
     from teachers t left join sets s on s.teacher_id = t.id group by t.id order by t.email`,
  )
  return rows
}
