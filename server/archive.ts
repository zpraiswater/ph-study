// Every set and image in one file, for backups and for moving to another host.
//
// The file is compressed text, one record on each line: a header, the teachers,
// then each set followed by its images, then a count of everything. A student's
// save code is kept as its fingerprint, so the code still works after a move. The count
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

/** 2 added save codes. Files from 1 still open. */
const newest = 3

const format = 'ph-study-export'

export interface Counts {
  teachers: number
  codes: number
  sets: number
  images: number
}

type Row =
  | { type: typeof format; version: number; at: string }
  /** `student` marks a demo student. Older files do not have it. */
  | { type: 'teacher'; email: string; student?: boolean }
  | { type: 'code'; hash: string; used: string }
  | { type: 'set'; teacher: string; shareId: string | null; set: ServerSet }
  | { type: 'image'; id: string; data: string }
  | ({ type: 'end' } & Counts)

/** How a set names its owner. An email always has an @, so the two can't be confused. */
const codeOwner = (hash: string) => `code:${hash}`

export async function exportAll(db: Database, files: Files, path: string): Promise<Counts> {
  const counts: Counts = { teachers: 0, codes: 0, sets: 0, images: 0 }
  async function* rows(): AsyncGenerator<Row> {
    yield { type: format, version: newest, at: new Date().toISOString() }
    const teachers = await db.query<{ id: string; email: string | null; student: boolean; hash: string; used: string }>(
      'select id, email, student, code_hash as hash, code_used::text as used from teachers order by email, id',
    )
    for (const { email, student, hash, used } of teachers.rows) {
      if (email === null) {
        counts.codes++
        yield { type: 'code', hash, used }
      } else {
        counts.teachers++
        yield student ? { type: 'teacher', email, student } : { type: 'teacher', email }
      }
    }
    for (const teacher of teachers.rows) {
      const { rows: ids } = await db.query<{ id: string }>('select id from sets where teacher_id = $1 order by id', [
        teacher.id,
      ])
      for (const { id } of ids) {
        const copy = await copySet(db, files, teacher.id, id)
        // Deleted while the export was running.
        if (!copy) continue
        yield { type: 'set', teacher: teacher.email ?? codeOwner(teacher.hash), shareId: copy.shareId, set: copy.set }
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
  const counts: Counts = { teachers: 0, codes: 0, sets: 0, images: 0 }
  let first = true
  let end: Counts | undefined
  try {
    for await (const row of readRows(path)) {
      if (first && (row.type !== format || !(row.version >= 1 && row.version <= newest))) throw new Error('not an export')
      first = false
      if (end) throw new Error('more after the end')
      if (row.type === 'teacher') {
        if (emailProblem(row.email)) throw new Error('bad email')
        counts.teachers++
      } else if (row.type === 'code') {
        if (!/^[\w-]{43}$/.test(row.hash) || !/^\d{4}-\d\d-\d\d$/.test(row.used)) throw new Error('bad save code')
        counts.codes++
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
  if (!end || end.teachers !== counts.teachers || (end.codes ?? 0) !== counts.codes || end.sets !== counts.sets || end.images !== counts.images)
    throw new Error("This file can't be used: part of it is missing. Nothing was changed.")
  return counts
}

export interface Restored {
  /** Accounts made here. They need a password before anyone can sign in. */
  newTeachers: string[]
  newStudents: string[]
  /** Save codes added. They work as before. */
  newCodes: number
  added: number
  /** Sets already here. They are never replaced. */
  skipped: number
  images: number
  /** Sets whose old share link is in use by another set here. */
  linksLost: string[]
}

export async function restoreAll(db: Database, files: Files, path: string): Promise<Restored> {
  await checkExport(path)
  const result: Restored = { newTeachers: [], newStudents: [], newCodes: 0, added: 0, skipped: 0, images: 0, linksLost: [] }
  const teacherIds = new Map<string, string>()
  let open: Extract<Row, { type: 'set' }> | undefined
  let images = new Map<string, Buffer>()

  async function finishSet() {
    if (!open) return
    const row = open
    open = undefined
    const teacherId = teacherIds.get(row.teacher)
    const set = readServerSet(row.set)
    if (!teacherId || !set) throw new Error('The file is out of order.')
    if (await getSet(db, teacherId, set.id)) {
      result.skipped++
      return
    }
    // Images get new ids, so they can never clash with ones already here.
    const newIds = new Map<string, string>()
    // Not held to a student's limits, because all of this fitted before.
    const owner = { id: teacherId, email: row.teacher, student: false }
    for (const id of imageIds(set)) {
      const body = images.get(id)
      const type = body && checkImage(body)
      if (!body || !type) throw new Error(`An image in “${set.title}” is missing from the file.`)
      newIds.set(id, await addImage(db, (key) => files.put(key, body, type), owner, type, body.length))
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
      const made = await db.query('insert into teachers (id, email, student) values ($1, $2, $3) on conflict (email) do nothing', [
        randomId(),
        email,
        row.student === true,
      ])
      if (made.rowCount) (row.student === true ? result.newStudents : result.newTeachers).push(email)
      const { rows } = await db.query('select id from teachers where email = $1', [email])
      teacherIds.set(row.email, rows[0].id)
    } else if (row.type === 'code') {
      const made = await db.query(
        'insert into teachers (id, code_hash, code_used) values ($1, $2, $3) on conflict (code_hash) do nothing',
        [randomId(), row.hash, row.used],
      )
      if (made.rowCount) result.newCodes++
      const { rows } = await db.query('select id from teachers where code_hash = $1', [row.hash])
      teacherIds.set(codeOwner(row.hash), rows[0].id)
    } else if (row.type === 'set') {
      await finishSet()
      open = row
      images = new Map()
    } else if (row.type === 'image') images.set(row.id, Buffer.from(row.data, 'base64'))
  }
  await finishSet()
  return result
}
