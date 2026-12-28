import { beforeEach, describe, expect, it, vi } from 'vitest'
import { StorageError, deleteSet, getSet, isTemporary, listSets, saveSet } from './storage'
import { loadStudyData, saveStudyData } from './studyData'
import type { StudySet } from './types'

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
beforeEach(() => {
  fake = new FakeStorage()
  vi.stubGlobal('localStorage', fake)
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

describe('storage', () => {
  it('adds three samples of 12 to 20 cards on the first visit only', async () => {
    const first = await listSets()
    expect(first).toHaveLength(3)
    for (const s of first) {
      expect(s.cards.length).toBeGreaterThanOrEqual(12)
      expect(s.cards.length).toBeLessThanOrEqual(20)
    }
    for (const s of first) await deleteSet(s.id)
    expect(await listSets()).toEqual([])
  })

  it('saves, reads and deletes a set, along with its study data', async () => {
    await saveSet(set)
    expect(await getSet('a')).toEqual(set)
    expect((await listSets())[0].id).toBe('a')
    saveStudyData('stars', 'a', ['1'])
    await deleteSet('a')
    expect(await getSet('a')).toBeNull()
    expect(loadStudyData('stars', 'a')).toBeNull()
  })

  it('reports a full browser and keeps what was there', async () => {
    await saveSet(set)
    fake.full = true
    await expect(saveSet({ ...set, title: 'New' })).rejects.toThrow(StorageError)
    expect((await getSet('a'))?.title).toBe('Test')
    expect(saveStudyData('stars', 'a', [])).toBe(false)
  })

  it('skips a damaged entry without erasing it', async () => {
    await listSets()
    fake.data.set('phstudy.set.bad', '{not json')
    expect(await listSets()).toHaveLength(3)
    expect(fake.data.has('phstudy.set.bad')).toBe(true)
  })

  it('works in memory when storage is turned off', async () => {
    vi.stubGlobal('localStorage', {
      getItem() {
        throw new Error('SecurityError')
      },
    })
    expect(isTemporary()).toBe(true)
    await saveSet(set)
    expect((await getSet('a'))?.title).toBe('Test')
  })
})
