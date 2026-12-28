// All reading and writing of study sets happens here.
//
// Every function returns a promise even though localStorage does not need one.
// That way a district database can replace this file later and the screens will
// not have to change.
import * as store from './lib/browserStore'
import { readSet } from './lib/validate'
import { clearStudyData } from './studyData'
import { sampleSets } from './sampleSets'
import type { StudySet } from './types'

export { StorageError, isTemporary } from './lib/browserStore'

const SET = 'phstudy.set.'
const VISITED = 'phstudy.visited'

function parse(text: string | null): StudySet | null {
  if (!text) return null
  try {
    return readSet(JSON.parse(text))
  } catch {
    return null
  }
}

/** The sample sets are added once, on the first visit, and can then be deleted. */
function addSamplesOnFirstVisit() {
  if (store.read(VISITED)) return
  try {
    store.write(VISITED, 'yes')
    for (const set of sampleSets()) store.write(SET + set.id, JSON.stringify(set))
  } catch {
    // No room for samples. The site still works without them.
  }
}

/** Every saved set, most recently changed first. */
export async function listSets(): Promise<StudySet[]> {
  addSamplesOnFirstVisit()
  return store
    .keys(SET)
    .map((key) => parse(store.read(key)))
    .filter((set) => set !== null)
    .sort((a, b) => b.updatedAt - a.updatedAt || a.title.localeCompare(b.title))
}

export async function getSet(id: string): Promise<StudySet | null> {
  addSamplesOnFirstVisit()
  return parse(store.read(SET + id))
}

/** Adds the set, or replaces the one with the same id. Throws StorageError when it can't. */
export async function saveSet(set: StudySet): Promise<void> {
  store.write(SET + set.id, JSON.stringify(set))
}

export async function deleteSet(id: string): Promise<void> {
  store.remove(SET + id)
  clearStudyData(id)
}
