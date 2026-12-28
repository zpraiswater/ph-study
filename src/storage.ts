// All reading and writing of sets and their images goes through here.
//
// A signed-in teacher's sets are on the server. Anyone else's are in their own
// browser. The screens do not need to know which.
import { currentAccount } from './account'
import { unreachable } from './lib/api'
import * as browser from './lib/browserSets'
import * as server from './lib/serverSets'
import type { LoadedSet } from './lib/serverSets'
import { clearStudyData } from './studyData'
import type { SetSummary, StudySet } from './types'

export { ServerError } from './lib/api'
export { StorageError } from './lib/browserStore'
export { isTemporary } from './lib/browserSets'
export { loadShared, type LoadedSet } from './lib/serverSets'
/** Sets left in this browser, for copying into an account. */
export { listSets as listBrowserSets, getSet as getBrowserSet } from './lib/browserSets'

/** Id of the signed-in account, or null to use this browser. */
async function account(): Promise<string | null> {
  const state = await currentAccount()
  if (state.status === 'in') return state.account.id
  // A teacher whose server is down must not be shown, or save to, a different place without knowing.
  if (state.status === 'unreachable' && state.expected) throw unreachable()
  return null
}

async function signedIn(): Promise<string> {
  const id = await account()
  if (!id) throw unreachable()
  return id
}

/** Every saved set, most recently changed first. Use getSet for the cards. */
export async function listSets(): Promise<SetSummary[]> {
  const id = await account()
  return id ? server.listSets(id) : browser.listSets()
}

export async function loadSet(setId: string): Promise<LoadedSet | null> {
  const id = await account()
  if (id) return server.loadSet(id, setId)
  const set = await browser.getSet(setId)
  return set && { set, missing: 0 }
}

export async function getSet(setId: string): Promise<StudySet | null> {
  return (await loadSet(setId))?.set ?? null
}

/** Adds the set, or replaces the one with the same id. Throws StorageError when it can't. */
export async function saveSet(set: StudySet): Promise<void> {
  const id = await account()
  return id ? server.saveSet(id, set) : browser.saveSet(set)
}

export async function deleteSet(setId: string): Promise<void> {
  const id = await account()
  if (!id) return browser.deleteSet(setId)
  await server.deleteSet(id, setId)
  clearStudyData(setId)
}

// Short links. Only for a signed-in teacher.
export const getShare = async (setId: string) => server.getShare(await signedIn(), setId)
export const startSharing = async (setId: string) => server.startSharing(await signedIn(), setId)
export const stopSharing = async (setId: string) => server.stopSharing(await signedIn(), setId)
