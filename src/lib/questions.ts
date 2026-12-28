// Shared by Learn and the practice test: which answers are right for a card,
// and which others can be offered as wrong choices.
import type { Card } from '../types'
import { FaceSet, face, uniqueFaces, type Face, type Side } from './faces'
import { shuffle, type Random } from './text'

const opposite = (side: Side): Side => (side === 'term' ? 'definition' : 'term')

/** Every right answer when `card` is shown by its other side. Two terms can share one definition. */
export function rightAnswers(card: Card, cards: Card[], side: Side = 'term'): Face[] {
  const shown = opposite(side)
  const prompt = new FaceSet([face(card, shown)])
  return uniqueFaces([
    face(card, side),
    ...cards.filter((c) => prompt.has(face(c, shown))).map((c) => face(c, side)),
  ])
}

/** Every answer in the set that is wrong for `card`, without repeats. */
export function wrongAnswers(card: Card, cards: Card[], side: Side = 'term'): Face[] {
  const right = new FaceSet(rightAnswers(card, cards, side))
  return uniqueFaces(cards.map((c) => face(c, side)).filter((one) => !right.has(one)))
}

/** The right answer mixed with up to three wrong ones. */
export function choicesFor(card: Card, cards: Card[], random: Random = Math.random): Face[] {
  return shuffle([face(card, 'term'), ...shuffle(wrongAnswers(card, cards), random).slice(0, 3)], random)
}

/** A term that is only an image can't be typed, so it is always multiple choice. */
export const canType = (card: Card) => card.term.trim() !== ''

/** The part of some answers that can be typed. */
export const typeable = (faces: Face[]) => faces.map((one) => one.text).filter((text) => text.trim())
