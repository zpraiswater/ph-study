// Checks for anything that did not come from our own edit form: saved data,
// share links and set files. Unknown fields are dropped.
import type { Card, SetContent, StudySet } from '../types'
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

export function readContent(value: unknown): SetContent | null {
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
    cards.push({ id, term, definition })
  }
  return { title, subject, description, cards }
}

export function readSet(value: unknown): StudySet | null {
  const content = readContent(value)
  if (!content || !isObject(value)) return null
  const id = typeof value.id === 'string' && /^[\w-]{1,64}$/.test(value.id) ? value.id : newId()
  const time = (t: unknown) => (typeof t === 'number' && Number.isFinite(t) && t > 0 ? t : Date.now())
  return { id, ...content, createdAt: time(value.createdAt), updatedAt: time(value.updatedAt) }
}
