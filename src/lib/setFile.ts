// Set files: one set to hand to someone, or every set as a backup.
import type { StudySet } from '../types'
import { readSet } from './validate'

const format = 'study-sets'
export const maxFileBytes = 20_000_000

export function writeSetFile(sets: StudySet[]): string {
  return JSON.stringify({ format, version: 1, sets }, null, 2)
}

export interface FileContents {
  sets: StudySet[]
  /** How many entries in the file could not be read. */
  damaged: number
}

/** The sets in a file, or null when it is not a set file at all. */
export function readSetFile(text: string): FileContents | null {
  try {
    const file = JSON.parse(text.replace(/^\uFEFF/, ''))
    if (file?.format !== format || file.version !== 1 || !Array.isArray(file.sets)) return null
    const sets = file.sets.map(readSet).filter((set: StudySet | null) => set !== null)
    return { sets, damaged: file.sets.length - sets.length }
  } catch {
    return null
  }
}

export function sameContent(a: StudySet, b: StudySet): boolean {
  const essence = (s: StudySet) =>
    JSON.stringify([s.title, s.subject, s.description, s.cards.map((c) => [c.term, c.definition])])
  return essence(a) === essence(b)
}

export function fileNameFor(title: string): string {
  const safe = title
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return `${safe || 'study-set'}.json`
}
