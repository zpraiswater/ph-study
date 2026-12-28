// The rules of Learn, kept apart from the screen.
//
// Every card moves from multiple choice to typed to known. A card whose answer
// is only an image can't be typed, so it is multiple choice both times. A round takes up to
// seven cards and lasts until its queue is empty. When too few cards are left in
// a round to space out a repeat, the repeat is held for the next round.
import type { Card } from '../types'
import { shuffle, type Random } from './text'

export type Stage = 'choice' | 'typed' | 'known'

export interface LearnState {
  stages: Record<string, Stage>
  /** Card ids still to come in this round. The first is the current question. */
  queue: string[]
  /** Cards carried into the next round. */
  held: string[]
  round: number
}

export const roundSize = 7
/** Other cards to show before a missed card returns. */
const gap = 2

export function startLearn(cards: Card[], random?: Random): LearnState {
  const stages = Object.fromEntries(cards.map((card) => [card.id, 'choice' as Stage]))
  return nextRound({ stages, queue: [], held: [], round: 0 }, random)
}

const waiting = (state: LearnState) =>
  Object.keys(state.stages).filter(
    (id) => state.stages[id] !== 'known' && !state.queue.includes(id) && !state.held.includes(id),
  )

export function nextRound(state: LearnState, random?: Random): LearnState {
  const fresh = shuffle(waiting(state), random).slice(0, roundSize - state.held.length)
  return {
    ...state,
    queue: [...fresh.slice(0, gap), ...state.held, ...fresh.slice(gap)],
    held: [],
    round: state.round + 1,
  }
}

/** The state after the current question is answered. `asked` is how it was actually shown. */
export function answer(state: LearnState, asked: 'choice' | 'typed', correct: boolean): LearnState {
  const [id, ...rest] = state.queue
  if (id === undefined) return state

  const last = asked === 'typed' || state.stages[id] === 'typed'
  const stage: Stage = !correct ? 'choice' : last ? 'known' : 'typed'
  const next: LearnState = { ...state, stages: { ...state.stages, [id]: stage }, queue: rest }
  if (stage === 'known') return next

  const wanted = correct ? 1 : gap
  if (rest.length >= wanted) {
    // Known soon enough if right, back after two or three others if missed.
    const place = correct ? rest.length : Math.min(gap + 1, rest.length)
    return { ...next, queue: rest.toSpliced(place, 0, id) }
  }
  const elsewhere = waiting(state).length
  if (elsewhere > 0 && elsewhere + rest.length >= wanted) return { ...next, held: [...state.held, id] }
  return { ...next, queue: [...rest, id] }
}

export function progress(state: LearnState): { known: number; left: number; total: number } {
  const all = Object.values(state.stages)
  const known = all.filter((stage) => stage === 'known').length
  return { known, left: all.length - known, total: all.length }
}

/** Saved progress fitted to the set as it is now, or null when there is nothing usable. */
export function resumeLearn(saved: unknown, cards: Card[]): LearnState | null {
  if (typeof saved !== 'object' || saved === null) return null
  const { stages, queue, held, round } = saved as Partial<LearnState>
  if (typeof stages !== 'object' || stages === null || !Array.isArray(queue) || !Array.isArray(held)) return null

  const isStage = (value: unknown): value is Stage => value === 'choice' || value === 'typed' || value === 'known'
  const kept = Object.fromEntries(
    cards.map(({ id }) => [id, Object.hasOwn(stages, id) && isStage(stages[id]) ? stages[id] : ('choice' as Stage)]),
  )
  const open = (ids: string[]) => [...new Set(ids)].filter((id) => Object.hasOwn(kept, id) && kept[id] !== 'known')
  const nowQueue = open(queue)
  return {
    stages: kept,
    queue: nowQueue,
    held: open(held).filter((id) => !nowQueue.includes(id)),
    round: typeof round === 'number' && round > 0 ? round : 1,
  }
}
