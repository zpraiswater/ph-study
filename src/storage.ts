// All reading and writing of study sets and their images happens here.
//
// Every function returns a promise, so a district database can replace this
// file later and the screens will not have to change.
import * as store from './lib/browserStore'
import { openDatabase, type Database, type SavedSet } from './lib/database'
import { imageField, sides } from './lib/faces'
import { readSet } from './lib/validate'
import { clearStudyData } from './studyData'
import { sampleSets } from './sampleSets'
import type { Card, CardImage, SetSummary, StudySet } from './types'

export { StorageError } from './lib/browserStore'

/** Where earlier versions kept whole sets, in localStorage. */
const OLD_SET = 'phstudy.set.'
const VISITED = 'phstudy.visited'

function readOld(key: string): StudySet | null {
  try {
    return readSet(JSON.parse(store.read(key) ?? 'null'))
  } catch {
    return null
  }
}

/** Splits a set into its text and its pictures. */
function takeApart(set: StudySet): SavedSet {
  const images: SavedSet['images'] = {}
  const cards = set.cards.map((card) => {
    const text: Record<string, unknown> = { id: card.id, term: card.term, definition: card.definition }
    for (const side of sides) {
      const field = imageField(side)
      const image = card[field]
      if (!image) continue
      images[`${card.id}.${side}`] = image.data
      text[field] = { description: image.description }
    }
    return text
  })
  return { id: set.id, text: { ...set, cards }, images }
}

function putTogether({ text, images }: SavedSet): StudySet | null {
  const set = text as StudySet
  if (!Array.isArray(set?.cards)) return null
  const cards = set.cards.map((card): Card => {
    const whole = { ...card }
    for (const side of sides) {
      const field = imageField(side)
      const image: CardImage | undefined = card[field]
      if (image) whole[field] = { ...image, data: images[`${card.id}.${side}`] }
    }
    return whole
  })
  return readSet({ ...set, cards })
}

/**
 * Moves sets saved by earlier versions out of localStorage. An old copy is
 * erased only after its new one is safely saved, so stopping partway loses
 * nothing, and whatever could not be moved is tried again next time.
 */
async function moveOldSets(db: Database) {
  for (const key of store.keys(OLD_SET)) {
    const old = readOld(key)
    if (!old) continue
    try {
      const moved = await db.get(old.id)
      // A tab still running the earlier version may have saved a newer copy.
      if (!moved || (moved.text as StudySet).updatedAt < old.updatedAt) await db.put(takeApart(old))
      if (db.lasting) store.remove(key)
    } catch {
      // No room. The old copy stays where it is and is still listed.
    }
  }
}

/** The sample sets are added once, on the first visit, and can then be deleted. */
async function addSamplesOnFirstVisit(db: Database) {
  if (store.read(VISITED)) return
  try {
    store.write(VISITED, 'yes')
    for (const set of sampleSets()) await db.put(takeApart(set))
  } catch {
    // No room for samples. The site still works without them.
  }
}

let ready: Promise<Database> | undefined

function database(): Promise<Database> {
  ready ??= (async () => {
    const db = await openDatabase()
    await moveOldSets(db)
    await addSamplesOnFirstVisit(db)
    return db
  })()
  return ready
}

/** True when new sets can't be kept after the tab closes. */
export async function isTemporary(): Promise<boolean> {
  return !(await database()).lasting || store.isTemporary()
}

/** Every saved set, most recently changed first. Use getSet for the cards. */
export async function listSets(): Promise<SetSummary[]> {
  const db = await database()
  const summaries = new Map<string, SetSummary>()
  const add = (set: StudySet) => {
    const { cards, ...rest } = set
    if (!summaries.has(set.id)) summaries.set(set.id, { ...rest, count: cards.length })
  }
  for (const text of await db.texts()) add(text as StudySet)
  for (const key of store.keys(OLD_SET)) {
    const old = readOld(key)
    if (old) add(old)
  }
  return [...summaries.values()].sort((a, b) => b.updatedAt - a.updatedAt || a.title.localeCompare(b.title))
}

export async function getSet(id: string): Promise<StudySet | null> {
  const saved = await (await database()).get(id)
  return saved ? putTogether(saved) : readOld(OLD_SET + id)
}

/** Adds the set, or replaces the one with the same id. Throws StorageError when it can't. */
export async function saveSet(set: StudySet): Promise<void> {
  await (await database()).put(takeApart(set))
  store.remove(OLD_SET + set.id)
}

export async function deleteSet(id: string): Promise<void> {
  await (await database()).remove(id)
  store.remove(OLD_SET + id)
  clearStudyData(id)
}
