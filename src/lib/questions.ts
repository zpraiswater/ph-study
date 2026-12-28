// Shared by Learn, the practice test and Match: which answers are right for a
// card, and which others can be offered as wrong choices.
import type { Card } from '../types'
import { normalize } from './answers'
import { shuffle, type Random } from './text'

export type Side = 'term' | 'definition'

const opposite = (side: Side): Side => (side === 'term' ? 'definition' : 'term')

function unique(texts: string[]): string[] {
  const seen = new Set<string>()
  return texts.filter((text) => {
    const key = normalize(text)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/** Every right answer when `card` is shown by its other side. Two terms can share one definition. */
export function rightAnswers(card: Card, cards: Card[], side: Side = 'term'): string[] {
  const shown = opposite(side)
  const prompt = normalize(card[shown])
  return unique([card[side], ...cards.filter((c) => normalize(c[shown]) === prompt).map((c) => c[side])])
}

/** Every answer in the set that is wrong for `card`, without repeats. */
export function wrongAnswers(card: Card, cards: Card[], side: Side = 'term'): string[] {
  const right = new Set(rightAnswers(card, cards, side).map(normalize))
  return unique(cards.map((c) => c[side])).filter((text) => !right.has(normalize(text)))
}

/** The right answer mixed with up to three wrong ones. */
export function choicesFor(card: Card, cards: Card[], random: Random = Math.random): string[] {
  return shuffle([card.term, ...shuffle(wrongAnswers(card, cards), random).slice(0, 3)], random)
}
