// Every set and image in one file, for backups and for moving to another host.
//
// The file is compressed text, one record on each line: a header, the teachers,
// then each set followed by its images, then a count of everything. The count
// is how a cut-off file is noticed. Passwords are left out on purpose.
import { createReadStream, createWriteStream } from 'node:fs'
import { rename, rm } from 'node:fs/promises'
import { createInterface } from 'node:readline'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { createGunzip, createGzip } from 'node:zlib'
import { transaction, type Database } from './database'
import type { Files } from './files'
import { checkImage } from './imageCheck'
import { addImage, getSet, imageIds, readServerSet, writeSet, type ServerSet } from './sets'
import { cleanEmail, emailProblem, randomId } from './teachers'

const format = 'ph-study-export'

export interface Counts {
  teachers: number
  sets: number
  images: number
}

type Row =
  | { type: typeof format; version: 1; at: string }
  | { type: 'teacher'; email: string }
  | { type: 'set'; teacher: string; shareId: string | null; set: ServerSet }
  | { type: 'image'; id: string; data: string }
  | ({ type: 'end' } & Counts)

export async function exportAll(db: Database, files: Files, path: string): Promise<Counts> {
  const counts: Counts = { teachers: 0, sets: 0, images: 0 }
  async function* rows(): AsyncGenerator<Row> {
    yield { type: format, version: 1, at: new Date().toISOString() }
    const teachers = await db.query<{ id: string; email: string }>('select id, email from teachers order by email')
    for (const { email } of teachers.rows) {
      counts.teachers++
      yield { type: 'teacher', email }
    }
    for (const teacher of teachers.rows) {
      const { rows: ids } = await db.query<{ id: string }>('select id from sets where teacher_id = $1 order by id', [
        teacher.id,
      ])
      for (const { id } of ids) {
        const copy = await copySet(db, files, teacher.id, id)
        // Deleted while the export was running.
        if (!copy) continue
        yield { type: 'set', teacher: teacher.email, shareId: copy.shareId, set: copy.set }
        counts.sets++
        for (const [imageId, body] of copy.images) {
          yield { type: 'image', id: imageId, data: Buffer.from(body).toString('base64') }
          counts.images++
        }
      }
    }
    yield { type: 'end', ...counts }
  }
  async function* lines() {
    for await (const row of rows()) yield JSON.stringify(row) + '\n'
  }
  // Takes its real name only when complete.
  const partial = `${path}.partial`
  try {
    await pipeline(Readable.from(lines()), createGzip(), createWriteStream(partial, { mode: 0o600 }))
    await rename(partial, path)
  } catch (error) {
    await rm(partial, { force: true })
    throw error
  }
  return counts
}

/** A set with its files. If someone saves it halfway through, it is read again. */
async function copySet(db: Database, files: Files, teacherId: string, id: string) {
  for (let tries = 1; ; tries++) {
    const found = await getSet(db, teacherId, id)
    if (!found) return null
    const images = new Map<string, Uint8Array>()
    let missing = ''
    for (const imageId of imageIds(found.set)) {
      const body = await files.get(imageId)
      if (body) images.set(imageId, body)
      else missing = imageId
    }
    if (!missing) return { ...found, images }
    if (tries === 3) throw new Error(`An image in “${found.set.title}” is missing from the bucket. Nothing was exported.`)
  }
}

async function* readRows(path: string): AsyncGenerator<Row> {
  const input = createReadStream(path)
  const unzipped = createGunzip()
  // Errors come out of the loop below as an ordinary failure.
  input.on('error', (error) => unzipped.destroy(error))
  for await (const line of createInterface({ input: input.pipe(unzipped), crlfDelay: Infinity }))
    if (line) yield JSON.parse(line)
}

/** Reads the whole file before anything is changed. Throws when it is damaged or cut off. */
export async function checkExport(path: string): Promise<Counts> {
  const counts: Counts = { teachers: 0, sets: 0, images: 0 }
  let first = true
  let end: Counts | undefined
  try {
    for await (const row of readRows(path)) {
      if (first && (row.type !== format || row.version !== 1)) throw new Error('not an export')
      first = false
      if (end) throw new Error('more after the end')
      if (row.type === 'teacher') {
        if (emailProblem(row.email)) throw new Error('bad email')
        counts.teachers++
      } else if (row.type === 'set') {
        if (!readServerSet(row.set)) throw new Error('bad set')
        counts.sets++
      } else if (row.type === 'image') {
        if (!checkImage(Buffer.from(row.data, 'base64'))) throw new Error('bad image')
        counts.images++
      } else if (row.type === 'end') end = row
    }
  } catch (error) {
    throw new Error(`This file can't be used: ${(error as Error).message}. Nothing was changed.`)
  }
  if (!end || end.teachers !== counts.teachers || end.sets !== counts.sets || end.images !== counts.images)
    throw new Error("This file can't be used: part of it is missing. Nothing was changed.")
  return counts
}

export interface Restored {
  /** Accounts made here. They need a password before anyone can sign in. */
  newTeachers: string[]
  added: number
  /** Sets already here. They are never replaced. */
  skipped: number
  images: number
  /** Sets whose old share link is in use by another set here. */
  linksLost: string[]
}

export async function restoreAll(db: Database, files: Files, path: string): Promise<Restored> {
  await checkExport(path)
  const result: Restored = { newTeachers: [], added: 0, skipped: 0, images: 0, linksLost: [] }
  const teacherIds = new Map<string, string>()
  let open: Extract<Row, { type: 'set' }> | undefined
  let images = new Map<string, Buffer>()

  async function finishSet() {
    if (!open) return
    const row = open
    open = undefined
    const teacherId = teacherIds.get(cleanEmail(row.teacher))
    const set = readServerSet(row.set)
    if (!teacherId || !set) throw new Error('The file is out of order.')
    if (await getSet(db, teacherId, set.id)) {
      result.skipped++
      return
    }
    // Images get new ids, so they can never clash with ones already here.
    const newIds = new Map<string, string>()
    for (const id of imageIds(set)) {
      const body = images.get(id)
      const type = body && checkImage(body)
      if (!body || !type) throw new Error(`An image in “${set.title}” is missing from the file.`)
      newIds.set(id, await addImage(db, (key) => files.put(key, body, type), teacherId, type, body.length))
    }
    for (const card of set.cards)
      for (const image of [card.termImage, card.definitionImage]) if (image) image.id = newIds.get(image.id)!

    await transaction(db, async (client) => {
      await writeSet(client, teacherId, set)
      if (typeof row.shareId !== 'string' || !/^[\w-]{20,64}$/.test(row.shareId)) return
      const { rowCount } = await client.query(
        `update sets set share_id = $3 where teacher_id = $1 and id = $2
         and not exists (select from sets where share_id = $3)`,
        [teacherId, set.id, row.shareId],
      )
      if (!rowCount) result.linksLost.push(set.title)
    })
    result.added++
    result.images += newIds.size
  }

  for await (const row of readRows(path)) {
    if (row.type === 'teacher') {
      const email = cleanEmail(row.email)
      const made = await db.query('insert into teachers (id, email) values ($1, $2) on conflict (email) do nothing', [
        randomId(),
        email,
      ])
      if (made.rowCount) result.newTeachers.push(email)
      const { rows } = await db.query('select id from teachers where email = $1', [email])
      teacherIds.set(email, rows[0].id)
    } else if (row.type === 'set') {
      await finishSet()
      open = row
      images = new Map()
    } else if (row.type === 'image') images.set(row.id, Buffer.from(row.data, 'base64'))
  }
  await finishSet()
  return result
}
