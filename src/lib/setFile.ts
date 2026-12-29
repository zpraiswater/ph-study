// Set files: one set to hand to someone. Backups from earlier versions, with many sets, still open.
import type { StudySet } from '../types'
import { hasImages } from './faces'
import { sameImage } from './images'
import { readSet } from './validate'

const format = 'study-sets'
/** Browsers can't hold much more than this as one piece of text. */
export const maxFileBytes = 400_000_000

export function writeSetFile(sets: StudySet[]): string {
  // Files without images stay exactly as they were before images existed.
  return JSON.stringify({ format, version: sets.some(hasImages) ? 2 : 1, sets }, null, 2)
}

export interface FileContents {
  sets: StudySet[]
  /** How many entries in the file could not be read. */
  damaged: number
  /** How many images were left out because they are not a real image of an allowed type. */
  badImages: number
}

/** The sets in a file, or null when it is not a set file at all. */
export function readSetFile(text: string): FileContents | null {
  try {
    const file = JSON.parse(text.replace(/^\uFEFF/, ''))
    if (file?.format !== format || ![1, 2].includes(file.version) || !Array.isArray(file.sets)) return null
    let badImages = 0
    const sets = file.sets
      .map((set: unknown) => readSet(set, () => badImages++))
      .filter((set: StudySet | null) => set !== null)
    return { sets, damaged: file.sets.length - sets.length, badImages }
  } catch {
    return null
  }
}

export function sameContent(a: StudySet, b: StudySet): boolean {
  const essence = (s: StudySet) =>
    JSON.stringify([s.title, s.subject, s.description, s.cards.map((c) => [c.term, c.definition])])
  return (
    essence(a) === essence(b) &&
    a.cards.every(
      (card, i) =>
        sameImage(card.termImage, b.cards[i].termImage) && sameImage(card.definitionImage, b.cards[i].definitionImage),
    )
  )
}

export function fileNameFor(title: string): string {
  const safe = title
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return `${safe || 'study-set'}.json`
}
