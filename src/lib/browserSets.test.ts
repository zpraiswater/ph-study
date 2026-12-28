import { beforeEach, describe, expect, it, vi } from 'vitest'
import { memoryDatabase, type Database } from './database'
import { loadStudyData, saveStudyData } from '../studyData'
import type { StudySet } from '../types'

// The tests run without a browser, so memory stands in for IndexedDB.
let db: Database & { full: boolean }
vi.mock('./database', async (original) => ({
  ...(await original<typeof import('./database')>()),
  openDatabase: async () => db,
}))

function fakeDatabase(lasting = true) {
  const inner = memoryDatabase()
  return {
    ...inner,
    lasting,
    full: false,
    async put(set: Parameters<Database['put']>[0]) {
      if (this.full) throw new StorageError('full')
      return inner.put(structuredClone(set))
    },
  }
}

/** A fresh copy of the storage code, as after reloading the page. */
async function reload() {
  vi.resetModules()
  storage = await import('./browserSets')
  StorageError = storage.StorageError
}
let storage: typeof import('./browserSets')
let StorageError: typeof import('./browserSets').StorageError

class FakeStorage {
  data = new Map<string, string>()
  full = false
  get length() {
    return this.data.size
  }
  key(i: number) {
    return [...this.data.keys()][i] ?? null
  }
  getItem(key: string) {
    return this.data.get(key) ?? null
  }
  setItem(key: string, value: string) {
    if (this.full) throw new Error('QuotaExceededError')
    this.data.set(key, value)
  }
  removeItem(key: string) {
    this.data.delete(key)
  }
}

let fake: FakeStorage
beforeEach(async () => {
  fake = new FakeStorage()
  vi.stubGlobal('localStorage', fake)
  db = fakeDatabase()
  await reload()
})

const set: StudySet = {
  id: 'a',
  title: 'Test',
  subject: '',
  description: '',
  cards: [{ id: '1', term: 't', definition: 'd' }],
  createdAt: 1,
  updatedAt: Date.now() + 1000,
}

const png =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
const pictured: StudySet = {
  ...set,
  cards: [
    { id: '1', term: '', definition: 'd', termImage: { data: png, description: 'dot' } },
    { id: '2', term: 't', definition: '', definitionImage: { data: png, description: '' } },
  ],
}

describe('storage', () => {
  it('adds three samples of 12 to 20 cards on the first visit only', async () => {
    const first = await storage.listSets()
    expect(first).toHaveLength(3)
    for (const s of first) {
      expect(s.count).toBeGreaterThanOrEqual(12)
      expect(s.count).toBeLessThanOrEqual(20)
      expect((await storage.getSet(s.id))!.cards).toHaveLength(s.count)
    }
    for (const s of first) await storage.deleteSet(s.id)
    await reload()
    expect(await storage.listSets()).toEqual([])
  })

  it('saves, reads and deletes a set, along with its study data', async () => {
    await storage.saveSet(set)
    await reload()
    expect(await storage.getSet('a')).toEqual(set)
    expect((await storage.listSets())[0]).toMatchObject({ id: 'a', count: 1 })
    saveStudyData('stars', 'a', ['1'])
    await storage.deleteSet('a')
    expect(await storage.getSet('a')).toBeNull()
    expect(loadStudyData('stars', 'a')).toBeNull()
  })

  it('keeps images, apart from the text', async () => {
    await storage.saveSet(pictured)
    expect(await storage.getSet('a')).toEqual(pictured)
    expect(JSON.stringify(await db.texts())).not.toContain('base64')
  })

  it('reports a full browser and keeps what was there', async () => {
    await storage.saveSet(set)
    db.full = true
    await expect(storage.saveSet({ ...set, title: 'New' })).rejects.toThrow(StorageError)
    expect((await storage.getSet('a'))?.title).toBe('Test')
  })

  it('says when nothing will be kept', async () => {
    expect(await storage.isTemporary()).toBe(false)
    db = fakeDatabase(false)
    await reload()
    expect(await storage.isTemporary()).toBe(true)
    await storage.saveSet(set)
    expect((await storage.getSet('a'))?.title).toBe('Test')
  })
})

describe('sets saved by earlier versions', () => {
  const old = (id: string) => ({ ...set, id, title: `Old ${id}` })
  beforeEach(() => {
    fake.data.set('phstudy.visited', 'yes')
    for (const id of ['a', 'b']) fake.data.set(`phstudy.set.${id}`, JSON.stringify(old(id)))
    fake.data.set('phstudy.stars.a', '["1"]')
  })
  const oldKeys = () => [...fake.data.keys()].filter((key) => key.startsWith('phstudy.set.'))

  it('are moved, with their study data kept', async () => {
    expect((await storage.listSets()).map((s) => s.id).sort()).toEqual(['a', 'b'])
    expect(await storage.getSet('a')).toEqual(old('a'))
    expect(oldKeys()).toEqual([])
    expect(loadStudyData('stars', 'a')).toEqual(['1'])
    await reload()
    expect(await storage.listSets()).toHaveLength(2)
  })

  it('stay put and still open when there is no room, then move later', async () => {
    db.full = true
    expect(await storage.listSets()).toHaveLength(2)
    expect(await storage.getSet('b')).toEqual(old('b'))
    expect(oldKeys()).toHaveLength(2)
    db.full = false
    await reload()
    expect(await storage.listSets()).toHaveLength(2)
    expect(oldKeys()).toEqual([])
  })

  it('are never erased when the new storage does not last', async () => {
    db = fakeDatabase(false)
    expect(await storage.listSets()).toHaveLength(2)
    expect(oldKeys()).toHaveLength(2)
  })

  it('do not replace a newer copy, but do replace an older one', async () => {
    await db.put({ id: 'a', text: { ...old('a'), title: 'Newer', updatedAt: set.updatedAt + 1 }, images: {} })
    await db.put({ id: 'b', text: { ...old('b'), title: 'Older', updatedAt: 1 }, images: {} })
    expect((await storage.getSet('a'))?.title).toBe('Newer')
    expect((await storage.getSet('b'))?.title).toBe('Old b')
  })

  it('are left alone when damaged', async () => {
    fake.data.set('phstudy.set.bad', '{not json')
    expect(await storage.listSets()).toHaveLength(2)
    expect(oldKeys()).toEqual(['phstudy.set.bad'])
  })
})
