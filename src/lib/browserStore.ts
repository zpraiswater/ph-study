// The only file that talks to localStorage directly. If the browser blocks
// storage, values are kept in memory until the tab closes.

export class StorageError extends Error {}

export const fullMessage =
  'This browser has no room left to save. Download the sets you want to keep from their Share page, delete some, then save again.'

const memory = new Map<string, string>()

function local(): Storage | null {
  try {
    const store = globalThis.localStorage
    store.getItem('phstudy')
    return store
  } catch {
    return null
  }
}

/** True when nothing can be kept after the tab closes. */
export function isTemporary(): boolean {
  return local() === null
}

export function read(key: string): string | null {
  const store = local()
  return store ? store.getItem(key) : (memory.get(key) ?? null)
}

export function write(key: string, value: string): void {
  const store = local()
  if (!store) {
    memory.set(key, value)
    return
  }
  try {
    store.setItem(key, value)
  } catch {
    throw new StorageError(fullMessage)
  }
}

export function remove(key: string): void {
  const store = local()
  if (store) store.removeItem(key)
  else memory.delete(key)
}

export function keys(prefix: string): string[] {
  const store = local()
  const all = store ? Array.from({ length: store.length }, (_, i) => store.key(i) ?? '') : [...memory.keys()]
  return all.filter((key) => key.startsWith(prefix))
}
