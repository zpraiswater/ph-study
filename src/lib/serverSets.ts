// Sets kept on the server, for a signed-in teacher, and sets opened from a
// short link. Used by storage.ts.
//
// The server keeps each image as its own file. Here they are put back into the
// cards, so the rest of the site works the same wherever a set came from. They
// are only ever held in this page's memory, never kept by the browser.
import type { Card, SetSummary, StudySet } from '../types'
import { ServerError, call, download } from './api'
import { imageField, sides } from './faces'
import { bytesOf, imageType } from './images'

interface ImageRef {
  id: string
  description: string
}
type ServerCard = Pick<Card, 'id' | 'term' | 'definition'> & { termImage?: ImageRef; definitionImage?: ImageRef }
type ServerSet = Omit<StudySet, 'cards'> & { cards: ServerCard[] }

export interface LoadedSet {
  set: StudySet
  /** Images the server could not find. */
  missing: number
}

/** Runs `work` on every item, a few at a time. Stops at the first failure. */
async function each<T>(items: T[], atOnce: number, work: (item: T) => Promise<void>): Promise<void> {
  const waiting = [...items]
  let failed = false
  await Promise.all(
    Array.from({ length: Math.min(atOnce, waiting.length) }, async () => {
      for (let item = waiting.shift(); item !== undefined && !failed; item = waiting.shift()) {
        try {
          await work(item)
        } catch (error) {
          failed = true
          throw error
        }
      }
    }),
  )
}

function toDataAddress(blob: Blob): Promise<string> {
  return new Promise((done, fail) => {
    const reader = new FileReader()
    reader.onload = () => done(reader.result as string)
    reader.onerror = () => fail(reader.error)
    reader.readAsDataURL(blob)
  })
}

/** For each set, the server's id for each picture already there, so saving sends only new ones. */
const uploaded = new Map<string, Map<string, string>>()

async function withImages(from: ServerSet, path: string, account?: string): Promise<LoadedSet> {
  const ids = new Set(from.cards.flatMap((card) => [card.termImage?.id, card.definitionImage?.id]))
  ids.delete(undefined)
  const pictures = new Map<string, string>()
  await each([...ids] as string[], 6, async (id) => {
    try {
      pictures.set(id, await toDataAddress(await download(`${path}/images/${id}`, { account })))
    } catch (error) {
      if (!(error instanceof ServerError && error.trouble === 'not-found')) throw error
    }
  })
  const cards = from.cards.map(({ termImage, definitionImage, ...text }) => {
    const card: Card = text
    const images = { termImage, definitionImage }
    for (const side of sides) {
      const field = imageField(side)
      const image = images[field]
      const data = image && pictures.get(image.id)
      if (data) card[field] = { data, description: image.description }
    }
    return card
  })
  if (account) uploaded.set(from.id, new Map([...pictures].map(([id, data]) => [data, id])))
  return { set: { ...from, cards }, missing: ids.size - pictures.size }
}

const nullIfMissing = (error: unknown) => {
  if (error instanceof ServerError && error.trouble === 'not-found') return null
  throw error
}

export async function listSets(account: string): Promise<SetSummary[]> {
  return (await call<{ sets: SetSummary[] }>('GET', 'sets', { account })).sets
}

export async function loadSet(account: string, id: string): Promise<LoadedSet | null> {
  const path = `sets/${encodeURIComponent(id)}`
  const found = await call<{ set: ServerSet }>('GET', path, { account }).catch(nullIfMissing)
  return found && withImages(found.set, path, account)
}

export async function saveSet(account: string, set: StudySet): Promise<void> {
  const known = uploaded.get(set.id) ?? new Map<string, string>()
  uploaded.set(set.id, known)

  async function attempt() {
    const all = new Set(set.cards.flatMap((card) => [card.termImage?.data, card.definitionImage?.data]))
    const fresh = [...all].filter((data) => data !== undefined && !known.has(data)) as string[]
    // Each one is remembered as it arrives, so trying again after a lost connection carries on from there.
    await each(fresh, 4, async (data) => {
      const bytes = bytesOf(data)
      const image = new Blob([bytes], { type: imageType(bytes) ?? '' })
      const { id } = await call<{ id: string }>('POST', 'images', { account, image, seconds: 60 })
      known.set(data, id)
    })
    const cards = set.cards.map((card) => {
      const sent: ServerCard = { id: card.id, term: card.term, definition: card.definition }
      for (const side of sides) {
        const image = card[imageField(side)]
        if (image) sent[imageField(side)] = { id: known.get(image.data)!, description: image.description }
      }
      return sent
    })
    await call('PUT', `sets/${encodeURIComponent(set.id)}`, { account, json: { ...set, cards }, seconds: 60 })
  }

  try {
    await attempt()
  } catch (error) {
    if (!(error instanceof ServerError && error.trouble === 'missing-images')) throw error
    // Another tab removed some of these images. This page still has them, so send them all again.
    known.clear()
    await attempt()
  }
}

export async function deleteSet(account: string, id: string): Promise<void> {
  await call('DELETE', `sets/${encodeURIComponent(id)}`, { account })
  uploaded.delete(id)
}

/** The id in the set's short link, or null when it is not shared. */
export async function getShare(account: string, id: string): Promise<string | null> {
  const path = `sets/${encodeURIComponent(id)}`
  return (await call<{ shareId: string | null }>('GET', path, { account })).shareId
}

export async function startSharing(account: string, id: string): Promise<string> {
  return (await call<{ shareId: string }>('POST', `sets/${encodeURIComponent(id)}/share`, { account })).shareId
}

export async function stopSharing(account: string, id: string): Promise<void> {
  await call('DELETE', `sets/${encodeURIComponent(id)}/share`, { account })
}

/** What a short link opens. Null when it never existed or sharing has stopped. */
export async function loadShared(shareId: string): Promise<LoadedSet | null> {
  const path = `shared/${encodeURIComponent(shareId)}`
  const found = await call<{ set: ServerSet }>('GET', path).catch(nullIfMissing)
  return found && withImages(found.set, path)
}
