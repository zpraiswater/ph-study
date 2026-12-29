// Every question about sets. Each one names the teacher or the share link it is
// for inside the query itself, so there is no separate check to forget.
import { imageField, sides } from '../src/lib/faces'
import { imageLimits } from '../src/lib/images'
import { cleanText, readSet } from '../src/lib/validate'
import type { SetSummary } from '../src/types'
import { checkRoom, lockAccount } from './codes'
import type { Client, Database } from './database'
import { transaction } from './database'
import type { StoredType } from './imageCheck'
import { randomId, type Account } from './teachers'

/** An image as the database and the API see it: a file in the bucket, not the picture itself. */
export interface ImageRef {
  id: string
  description: string
}

export interface ServerCard {
  id: string
  term: string
  definition: string
  termImage?: ImageRef
  definitionImage?: ImageRef
}

export interface ServerSet {
  id: string
  title: string
  subject: string
  description: string
  cards: ServerCard[]
  createdAt: number
  updatedAt: number
}

const idShape = /^[\w-]{1,64}$/

/** A set from a browser with everything checked, or null when it is not one. */
export function readServerSet(value: unknown): ServerSet | null {
  const cards = (value as { cards?: unknown } | null)?.cards
  if (!Array.isArray(cards)) return null
  const refs: Pick<ServerCard, 'termImage' | 'definitionImage'>[] = []
  const plain: unknown[] = []
  for (const card of cards) {
    if (typeof card !== 'object' || card === null) return null
    const { termImage: _t, definitionImage: _d, ...text } = card
    const found: (typeof refs)[number] = {}
    for (const side of sides) {
      const image = card[imageField(side)]
      if (image === undefined || image === null) continue
      if (typeof image !== 'object' || typeof image.id !== 'string' || !idShape.test(image.id)) return null
      const description = cleanText(image.description ?? '', imageLimits.description)
      if (description === null) return null
      found[imageField(side)] = { id: image.id, description }
    }
    refs.push(found)
    plain.push(text)
  }
  const set = readSet({ ...(value as object), cards: plain })
  if (!set) return null
  // Half of a two-part character can't be stored, so it becomes the replacement mark.
  const text = JSON.stringify({ ...set, cards: set.cards.map((card, i) => ({ ...card, ...refs[i] })) }, (_, part) =>
    typeof part === 'string' ? part.toWellFormed() : part,
  )
  return JSON.parse(text)
}

export function imageIds(set: Pick<ServerSet, 'cards'>): string[] {
  const all = set.cards.flatMap((card) => [card.termImage?.id, card.definitionImage?.id])
  return [...new Set(all.filter((id) => id !== undefined))]
}

const columns = `id, title, subject, description, cards,
  created_at::float8 as "createdAt", updated_at::float8 as "updatedAt"`

export async function listSets(db: Database, teacherId: string): Promise<SetSummary[]> {
  const { rows } = await db.query(
    `select id, title, subject, description, jsonb_array_length(cards) as count,
       created_at::float8 as "createdAt", updated_at::float8 as "updatedAt"
     from sets where teacher_id = $1 order by updated_at desc, title`,
    [teacherId],
  )
  return rows
}

export async function getSet(
  db: Database | Client,
  teacherId: string,
  id: string,
): Promise<{ set: ServerSet; shareId: string | null } | null> {
  const { rows } = await db.query(
    `select ${columns}, share_id as "shareId" from sets where teacher_id = $1 and id = $2`,
    [teacherId, id],
  )
  if (!rows[0]) return null
  const { shareId, ...set } = rows[0]
  return { set, shareId }
}

/** Whole milliseconds, no later than the last date there is. */
const time = (ms: number) => Math.min(Math.round(ms), 8.64e15)

/** An image named in the set was never uploaded, was cleaned up, or belongs to someone else. */
export class MissingImages extends Error {}

export async function writeSet(client: Client, teacherId: string, set: ServerSet): Promise<void> {
  await client.query(
    `insert into sets (teacher_id, id, title, subject, description, cards, created_at, updated_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8)
     on conflict (teacher_id, id) do update set title = excluded.title, subject = excluded.subject,
       description = excluded.description, cards = excluded.cards, updated_at = excluded.updated_at`,
    [
      teacherId,
      set.id,
      set.title,
      set.subject,
      set.description,
      JSON.stringify(set.cards),
      time(set.createdAt),
      time(set.updatedAt),
    ],
  )
  const wanted = imageIds(set)
  const { rowCount } = await client.query(
    `update images set set_id = $2
     where teacher_id = $1 and id = any($3) and ready and (set_id is null or set_id = $2)`,
    [teacherId, set.id, wanted],
  )
  if (rowCount !== wanted.length) throw new MissingImages()
  await client.query('delete from images where teacher_id = $1 and set_id = $2 and id <> all($3)', [
    teacherId,
    set.id,
    wanted,
  ])
}

export const saveSet = (db: Database, account: Account, set: ServerSet) =>
  transaction(db, async (client) => {
    if (account.email === null) await lockAccount(client, account.id)
    await writeSet(client, account.id, set)
    if (account.email === null) await checkRoom(client, account.id)
  })

export async function deleteSet(db: Database, teacherId: string, id: string): Promise<void> {
  await db.query('delete from sets where teacher_id = $1 and id = $2', [teacherId, id])
}

/** The set's share link id, made now if it has none. Null when the teacher has no such set. */
export async function startSharing(db: Database, teacherId: string, id: string): Promise<string | null> {
  const { rows } = await db.query(
    'update sets set share_id = coalesce(share_id, $3) where teacher_id = $1 and id = $2 returning share_id',
    [teacherId, id, randomId()],
  )
  return rows[0]?.share_id ?? null
}

/** Sharing again later makes a new link. The old one never works again. */
export async function stopSharing(db: Database, teacherId: string, id: string): Promise<boolean> {
  const { rowCount } = await db.query('update sets set share_id = null where teacher_id = $1 and id = $2', [
    teacherId,
    id,
  ])
  return rowCount === 1
}

/** What a student gets. It says nothing about whose set it is. */
export async function getShared(db: Database, shareId: string): Promise<ServerSet | null> {
  const { rows } = await db.query(`select ${columns} from sets where share_id = $1`, [shareId])
  return rows[0] ? { ...rows[0], id: `share-${shareId}` } : null
}

export interface ImageRow {
  id: string
  type: StoredType
}

export async function ownImage(
  db: Database,
  teacherId: string,
  setId: string,
  id: string,
): Promise<ImageRow | null> {
  const { rows } = await db.query(
    'select id, type from images where teacher_id = $1 and set_id = $2 and id = $3 and ready',
    [teacherId, setId, id],
  )
  return rows[0] ?? null
}

export async function sharedImage(db: Database, shareId: string, id: string): Promise<ImageRow | null> {
  const { rows } = await db.query(
    `select i.id, i.type from images i join sets s on s.teacher_id = i.teacher_id and s.id = i.set_id
     where s.share_id = $1 and i.id = $2 and i.ready`,
    [shareId, id],
  )
  return rows[0] ?? null
}

/** Puts an image in the bucket. It joins a set when the set is saved. */
export async function addImage(
  db: Database,
  put: (id: string) => Promise<void>,
  account: Account,
  type: StoredType,
  size: number,
): Promise<string> {
  const id = randomId()
  // The row comes first, so a file never exists that nothing knows about.
  await transaction(db, async (client) => {
    if (account.email === null) await lockAccount(client, account.id)
    await client.query('insert into images (id, teacher_id, type, size) values ($1, $2, $3, $4)', [
      id,
      account.id,
      type,
      size,
    ])
    if (account.email === null) await checkRoom(client, account.id)
  })
  try {
    await put(id)
    await db.query('update images set ready = true where id = $1', [id])
  } catch (error) {
    await db.query('delete from images where id = $1', [id])
    throw error
  }
  return id
}

/** Images uploaded for a set that was never saved. */
export async function forgetUnusedImages(db: Database): Promise<void> {
  await db.query(`delete from images where set_id is null and created_at < now() - interval '1 day'`)
}
