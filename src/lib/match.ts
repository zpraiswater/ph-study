// Picks and lays out the tiles for a game of Match.
import type { Card } from '../types'
import { normalize } from './answers'
import { face, sides, type Face, type Side } from './faces'
import { shuffle, type Random } from './text'

export interface Tile {
  id: string
  cardId: string
  side: Side
  face: Face
}

export const pairsPerGame = 6
/** Longer text is cut on its tile, so shorter cards are picked first when there are enough. */
export const comfortableLength = 110
/** The most text that fits under an image. Longer text is left off the tile. */
export const captionLength = 40

function fits(card: Card): boolean {
  return sides.every((side) => {
    const { text, image } = face(card, side)
    return text.length <= (image ? captionLength : comfortableLength)
  })
}

/** Up to six cards with no term, definition or image in common. */
export function pickPairs(cards: Card[], random: Random = Math.random): Card[] {
  const mixed = shuffle(cards, random)
  // Shared by both sides, so a term that repeats another card's definition is avoided too.
  const images = new Set<string>()
  const texts = new Set<string>()
  const textsAlone = new Set<string>()
  const clashes = ({ text, image }: Face) => {
    const key = normalize(text)
    if (!image) return texts.has(key)
    // The same words under two different images, such as "Name this part", are fine.
    return images.has(image.data) || textsAlone.has(key)
  }
  const picked: Card[] = []
  for (const card of [...mixed.filter(fits), ...mixed.filter((c) => !fits(c))]) {
    if (picked.length === pairsPerGame) break
    const both = sides.map((side) => face(card, side))
    if (both.some(clashes)) continue
    for (const { text, image } of both) {
      const key = normalize(text)
      if (key) texts.add(key)
      if (image) images.add(image.data)
      else textsAlone.add(key)
    }
    picked.push(card)
  }
  return picked
}

export function layTiles(pairs: Card[], random: Random = Math.random): Tile[] {
  return shuffle(
    pairs.flatMap((card) =>
      sides.map((side) => ({ id: `${card.id}-${side}`, cardId: card.id, side, face: face(card, side) })),
    ),
    random,
  )
}

/** Time as 0:23.4 */
export function formatTime(ms: number): string {
  const tenths = Math.floor(ms / 100)
  const minutes = Math.floor(tenths / 600)
  const seconds = ((tenths % 600) / 10).toFixed(1).padStart(4, '0')
  return `${minutes}:${seconds}`
}

export interface Best {
  pairs: number
  ms: number
}

export function readBest(saved: unknown): Best | null {
  const best = saved as Best | null
  return typeof best?.ms === 'number' && best.ms > 0 && typeof best.pairs === 'number' ? best : null
}

/** A time counts as the best only against games with the same number of pairs. */
export function isBest(best: Best | null, now: Best): boolean {
  return !best || best.pairs !== now.pairs || now.ms < best.ms
}
