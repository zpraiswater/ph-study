import { sameContent } from '../lib/setFile'
import { newId } from '../lib/text'
import { getSet, saveSet } from '../storage'
import type { StudySet } from '../types'

/** Saves a set that came from somewhere else. A different set with the same id is never replaced. */
export async function addSet(set: StudySet): Promise<{ id: string; added: boolean }> {
  const existing = await getSet(set.id)
  if (existing && sameContent(existing, set)) return { id: set.id, added: false }
  const adding = existing ? { ...set, id: newId() } : set
  await saveSet(adding)
  return { id: adding.id, added: true }
}
