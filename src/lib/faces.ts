// One side of a card, as shown to a student: text, an image or both. Also
// decides when two sides count as the same, so a question never offers two
// choices that nobody could tell apart.
import type { Card, CardImage } from '../types'
import { normalize } from './answers'

export type Side = 'term' | 'definition'
export const sides: readonly Side[] = ['term', 'definition']

export interface Face {
  /** Stands for this side in saved answers, since an image is too big to compare by hand. */
  id: string
  text: string
  image?: CardImage
}

export const imageField = (side: Side) => `${side}Image` as const

export function face(card: Card, side: Side): Face {
  return { id: `${card.id}-${side}`, text: card[side], image: card[imageField(side)] }
}

/** A side made of plain words, such as a typed answer. */
export const words = (text: string): Face => ({ id: text, text })

export const isEmpty = (shown: Face) => !shown.text.trim() && !shown.image

export const isComplete = (card: Card) => sides.every((side) => !isEmpty(face(card, side)))

export const hasImages = (set: { cards: Card[] }) => set.cards.some((c) => c.termImage || c.definitionImage)

/** How many images have no description. */
export const undescribed = (cards: Card[]) =>
  cards.flatMap((c) => [c.termImage, c.definitionImage]).filter((image) => image && !image.description.trim()).length

/** What a screen reader says for an image. */
export const imageLabel = (image: CardImage) => image.description.trim() || 'Image with no description'

/** A side in words alone. */
export function faceLabel({ text, image }: Face): string {
  return [text.trim(), image && imageLabel(image)].filter(Boolean).join('. ')
}

/**
 * Sides already used. Two sides are the same when
 * - their text matches and at least one has no image, or
 * - their images match, and their text matches or one has no text.
 * So one diagram labeled "A" and again "B" counts as two different sides.
 */
export class FaceSet {
  private readonly texts = new Set<string>()
  private readonly textsAlone = new Set<string>()
  private readonly images = new Map<string, Set<string>>()

  constructor(faces: Iterable<Face> = []) {
    for (const one of faces) this.add(one)
  }

  add({ text, image }: Face): void {
    const key = normalize(text)
    if (key) this.texts.add(key)
    if (!image) this.textsAlone.add(key)
    else this.images.set(image.data, (this.images.get(image.data) ?? new Set()).add(key))
  }

  has({ text, image }: Face): boolean {
    const key = normalize(text)
    if (!image) return this.texts.has(key)
    if (key && this.textsAlone.has(key)) return true
    const labels = this.images.get(image.data)
    return labels !== undefined && (key === '' || labels.has('') || labels.has(key))
  }
}

export function uniqueFaces(faces: Face[]): Face[] {
  const seen = new FaceSet()
  return faces.filter((one) => {
    if (seen.has(one)) return false
    seen.add(one)
    return true
  })
}
