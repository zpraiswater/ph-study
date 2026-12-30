// Save codes: how students keep their own sets without a name, email or password.
//
// A code is an account in the teachers table with no email. The code itself is
// never stored, only a one-way fingerprint, so it can't be looked up for anyone.
import { randomInt } from 'node:crypto'
import argon2 from 'argon2'
import { codeWords } from './codeWords'
import { transaction, type Client, type Database } from './database'
import { countTry, forgiveTry, randomId, type Account } from './teachers'

/** Room for each code. Enough for years of classes, too little to be worth abusing. */
export const studentLimits = { sets: 100, text: 3_000_000, images: 25_000_000 }

/**
 * Tries allowed in 15 minutes from one address. A whole school can share one, so
 * these are high. Guessing is hopeless anyway: there are over 400 trillion codes.
 */
const allowed = { wrong: 300, made: 150 }

export function makeCode(): string {
  const words = Array.from({ length: 4 }, () => codeWords[randomInt(codeWords.length)])
  return [...words, String(randomInt(10_000)).padStart(4, '0')].join('-')
}

/** Forgives capitals, spaces and missing dashes. Blank when it can't be a code. */
export function tidyCode(typed: string): string {
  const parts = typed.slice(0, 200).toLowerCase().match(/[a-z]+|\d+/g) ?? []
  const tidy = parts.join('-')
  return /^([a-z]+-){4}\d{4}$/.test(tidy) ? tidy : ''
}

/** Slow on purpose. The salt is fixed because the fingerprint is how a code is found. */
async function fingerprint(code: string): Promise<string> {
  const salt = Buffer.from('ph-study save code')
  const settings = { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const
  return (await argon2.hash(code, { ...settings, salt, raw: true })).toString('base64url')
}

/** Makes a code for someone who has a link a teacher is sharing now. Null when the link is not one. */
export async function createCode(
  db: Database,
  shareId: string,
  address: string,
): Promise<{ account: Account; code: string } | null> {
  const { rowCount } = await db.query('select from sets where share_id = $1', [shareId])
  if (!rowCount) return null
  await countTry(db, { [`codes made ${address}`]: allowed.made })
  const code = makeCode()
  const id = randomId()
  await db.query(
    `insert into teachers (id, code_hash, code_used) values ($1, $2, date_trunc('month', now()))`,
    [id, await fingerprint(code)],
  )
  return { account: { id, email: null, student: true }, code }
}

export async function checkCode(db: Database, typed: string, address: string): Promise<Account | null> {
  const key = `codes tried ${address}`
  await countTry(db, { [key]: allowed.wrong })
  const code = tidyCode(typed)
  if (!code) return null
  // Only the month is kept, which is all that clearing out old codes needs.
  const { rows } = await db.query<{ id: string }>(
    `update teachers set code_used = date_trunc('month', now()) where code_hash = $1 returning id`,
    [await fingerprint(code)],
  )
  if (!rows[0]) return null
  await forgiveTry(db, key)
  return { id: rows[0].id, email: null, student: true }
}

/** A new code for the same sets. The old one stops working, and other devices are signed out. */
export async function replaceCode(db: Database, account: Account): Promise<string> {
  const code = makeCode()
  const hash = await fingerprint(code)
  await transaction(db, async (client) => {
    await client.query('update teachers set code_hash = $2 where id = $1 and email is null', [account.id, hash])
    await client.query('delete from sessions where teacher_id = $1', [account.id])
  })
  return code
}

/** Deletes a code with its sets and images. For the command line. */
export async function removeCode(db: Database, typed: string): Promise<boolean> {
  const code = tidyCode(typed)
  if (!code) return false
  const { rowCount } = await db.query('delete from teachers where code_hash = $1', [await fingerprint(code)])
  return rowCount === 1
}

export async function countCodes(db: Database): Promise<{ codes: number; sets: number }> {
  const { rows } = await db.query(
    `select count(distinct t.id)::int as codes, count(s.id)::int as sets
     from teachers t left join sets s on s.teacher_id = t.id where t.email is null`,
  )
  return rows[0]
}

/** Clears codes nobody has typed for at least a year, with their sets. */
export async function forgetOldCodes(db: Database): Promise<void> {
  await db.query(`delete from teachers where email is null and code_used < now() - interval '13 months'`)
}

export class NoRoom extends Error {}

/** Makes this account's changes wait their turn, so two at once can't both use the last of the room. */
export async function lockAccount(client: Client, id: string): Promise<void> {
  await client.query('select from teachers where id = $1 for update', [id])
}

export async function checkRoom(client: Client, id: string): Promise<void> {
  const { rows } = await client.query(
    `select (select count(*) from sets where teacher_id = $1)::int as sets,
       (select coalesce(sum(length(cards::text)), 0) from sets where teacher_id = $1)::float8 as text,
       (select coalesce(sum(size), 0) from images where teacher_id = $1)::float8 as images`,
    [id],
  )
  const used = rows[0]
  if (used.sets > studentLimits.sets) throw new NoRoom(`You can keep up to ${studentLimits.sets} sets. Delete one first.`)
  if (used.text > studentLimits.text || used.images > studentLimits.images)
    throw new NoRoom('Your space is full. Delete a set or some images first.')
}
