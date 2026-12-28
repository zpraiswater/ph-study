// Checks for anything that did not come from our own edit form: saved data,
// share links and set files. Unknown fields are dropped.
import type { Card, CardImage, SetContent, StudySet } from '../types'
import { imageField, sides } from './faces'
import { imageLimits, isImageData } from './images'
import { newId } from './text'

export const limits = {
  title: 200,
  subject: 100,
  description: 2000,
  term: 1000,
  definition: 5000,
  cards: 2000,
}

type Loose = Record<string, unknown>

function isObject(value: unknown): value is Loose {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Text with control characters removed, or null when it is missing or too long. */
export function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== 'string' || value.length > max) return null
  return value.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '')
}

/** An image, or null when it is not a real one of an allowed type. */
export function readImage(value: unknown): CardImage | null {
  if (!isObject(value) || !isImageData(value.data)) return null
  return { data: value.data, description: cleanText(value.description, imageLimits.description) ?? '' }
}

/** `onBadImage` hears about each image left out. The rest of the card is kept. */
export function readContent(value: unknown, onBadImage?: () => void): SetContent | null {
  if (!isObject(value) || !Array.isArray(value.cards)) return null
  if (value.cards.length > limits.cards) return null
  const title = cleanText(value.title, limits.title)?.trim()
  const subject = cleanText(value.subject ?? '', limits.subject)
  const description = cleanText(value.description ?? '', limits.description)
  if (!title || subject === null || description === null) return null

  const cards: Card[] = []
  const used = new Set<string>()
  for (const item of value.cards) {
    if (!isObject(item)) return null
    const term = cleanText(item.term, limits.term)
    const definition = cleanText(item.definition, limits.definition)
    if (term === null || definition === null) return null
    let id = typeof item.id === 'string' && /^[\w-]{1,64}$/.test(item.id) ? item.id : newId()
    if (used.has(id)) id = newId()
    used.add(id)
    const card: Card = { id, term, definition }
    for (const side of sides) {
      const field = imageField(side)
      if (item[field] === undefined || item[field] === null) continue
      const image = readImage(item[field])
      if (image) card[field] = image
      else onBadImage?.()
    }
    cards.push(card)
  }
  return { title, subject, description, cards }
}

export function readSet(value: unknown, onBadImage?: () => void): StudySet | null {
  const content = readContent(value, onBadImage)
  if (!content || !isObject(value)) return null
  const id = typeof value.id === 'string' && /^[\w-]{1,64}$/.test(value.id) ? value.id : newId()
  const time = (t: unknown) => (typeof t === 'number' && Number.isFinite(t) && t > 0 ? t : Date.now())
  return { id, ...content, createdAt: time(value.createdAt), updatedAt: time(value.updatedAt) }
}
