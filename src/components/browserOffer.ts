// Remembers which of this browser's sets a teacher has already dealt with.
import * as store from '../lib/browserStore'
import { listBrowserSets } from '../storage'
import type { SetSummary } from '../types'

const keyFor = (account: string) => `phstudy.copied.${account}`

export function handledSets(account: string): Set<string> {
  try {
    const saved = JSON.parse(store.read(keyFor(account)) ?? '[]')
    return new Set(Array.isArray(saved) ? saved : [])
  } catch {
    return new Set()
  }
}

export function markHandled(account: string, ids: string[]) {
  try {
    store.write(keyFor(account), JSON.stringify([...handledSets(account), ...ids]))
  } catch {
    // The offer will show again. Nothing is copied twice.
  }
}

/** A sample set nobody has changed. */
export const isUntouchedSample = (set: SetSummary) => set.id.startsWith('sample-') && set.createdAt === set.updatedAt

export async function setsToOffer(account: string): Promise<SetSummary[]> {
  const handled = handledSets(account)
  return (await listBrowserSets()).filter((set) => !handled.has(set.id) && !isUntouchedSample(set))
}
