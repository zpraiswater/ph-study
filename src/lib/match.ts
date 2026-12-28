// Picks and lays out the tiles for a game of Match.
import type { Card } from '../types'
import { normalize } from './answers'
import { shuffle, type Random } from './text'

export interface Tile {
  id: string
  cardId: string
  side: 'term' | 'definition'
  text: string
}

export const pairsPerGame = 6
/** Longer text is cut on its tile, so shorter cards are picked first when there are enough. */
export const comfortableLength = 110

/** Up to six cards with no term or definition in common. */
export function pickPairs(cards: Card[], random: Random = Math.random): Card[] {
  const mixed = shuffle(cards, random)
  const fits = (card: Card) => card.term.length <= comfortableLength && card.definition.length <= comfortableLength
  const used = new Set<string>()
  const picked: Card[] = []
  for (const card of [...mixed.filter(fits), ...mixed.filter((c) => !fits(c))]) {
    if (picked.length === pairsPerGame) break
    const term = normalize(card.term)
    const definition = normalize(card.definition)
    // One shared list, so a term that repeats another card's definition is avoided too.
    if (used.has(term) || used.has(definition)) continue
    used.add(term).add(definition)
    picked.push(card)
  }
  return picked
}

export function layTiles(pairs: Card[], random: Random = Math.random): Tile[] {
  return shuffle(
    pairs.flatMap((card) =>
      (['term', 'definition'] as const).map((side) => ({
        id: `${card.id}-${side}`,
        cardId: card.id,
        side,
        text: card[side],
      })),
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
