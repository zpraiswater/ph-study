// The only file that talks to IndexedDB. Used by storage.ts and nothing else.
//
// Each set is two records: its text in "sets" and its pictures in "images", so
// the list of sets opens without loading any pictures. Both are always written
// together or not at all.
import { StorageError, fullMessage } from './browserStore'

export interface SavedSet {
  id: string
  /** The set as text, without picture data. */
  text: unknown
  /** Picture data by card and side. */
  images: Record<string, string>
}

export interface Database {
  /** False when nothing is kept after the tab closes. */
  lasting: boolean
  texts(): Promise<unknown[]>
  get(id: string): Promise<SavedSet | null>
  put(set: SavedSet): Promise<void>
  remove(id: string): Promise<void>
}

export function memoryDatabase(): Database {
  const saved = new Map<string, SavedSet>()
  return {
    lasting: false,
    texts: async () => [...saved.values()].map((set) => set.text),
    get: async (id) => saved.get(id) ?? null,
    put: async (set) => void saved.set(set.id, set),
    remove: async (id) => void saved.delete(id),
  }
}

const stores = ['sets', 'images']
let connection: Promise<IDBDatabase> | undefined

function connect(): Promise<IDBDatabase> {
  connection ??= new Promise((done, fail) => {
    const request = indexedDB.open('phstudy', 1)
    request.onupgradeneeded = () => stores.forEach((name) => request.result.createObjectStore(name))
    request.onerror = () => fail(request.error)
    request.onsuccess = () => {
      const db = request.result
      // Open again next time if the browser closes it, or another tab needs a newer version.
      db.onclose = () => (connection = undefined)
      db.onversionchange = () => {
        db.close()
        connection = undefined
      }
      done(db)
    }
  })
  connection.catch(() => (connection = undefined))
  return connection
}

/** Runs one all-or-nothing piece of work. It is finished only when the browser says it is saved. */
async function run<T>(mode: IDBTransactionMode, work: (tx: IDBTransaction) => () => T): Promise<T> {
  const db = await connect()
  return new Promise<T>((done, fail) => {
    const tx = db.transaction(stores, mode)
    tx.onabort = () => {
      const full = tx.error?.name === 'QuotaExceededError'
      fail(new StorageError(full ? fullMessage : 'The browser could not save this. Try again.'))
    }
    const result = work(tx)
    tx.oncomplete = () => done(result())
  })
}

const lastingDatabase: Database = {
  lasting: true,
  texts: () =>
    run('readonly', (tx) => {
      const request = tx.objectStore('sets').getAll()
      return () => request.result
    }),
  get: (id) =>
    run('readonly', (tx) => {
      const text = tx.objectStore('sets').get(id)
      const images = tx.objectStore('images').get(id)
      return () => (text.result === undefined ? null : { id, text: text.result, images: images.result ?? {} })
    }),
  put: ({ id, text, images }) =>
    run('readwrite', (tx) => {
      tx.objectStore('sets').put(text, id)
      if (Object.keys(images).length) tx.objectStore('images').put(images, id)
      else tx.objectStore('images').delete(id)
      return () => undefined
    }),
  remove: (id) =>
    run('readwrite', (tx) => {
      for (const name of stores) tx.objectStore(name).delete(id)
      return () => undefined
    }),
}

/** IndexedDB, or memory when the browser blocks it. */
export async function openDatabase(): Promise<Database> {
  try {
    await connect()
    return lastingDatabase
  } catch {
    return memoryDatabase()
  }
}
