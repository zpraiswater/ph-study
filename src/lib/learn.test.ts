import { describe, expect, it } from 'vitest'
import { canType, choicesFor, rightAnswers, typeable, wrongAnswers } from './questions'
import { answer, nextRound, progress, resumeLearn, startLearn, type LearnState } from './learn'
import type { Card } from '../types'

const make = (n: number): Card[] =>
  Array.from({ length: n }, (_, i) => ({ id: `c${i}`, term: `term ${i}`, definition: `definition ${i}` }))

/** Small seeded random source so failures can be repeated. */
const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647
  return (seed - 1) / 2147483646
}

/** Plays to the end and returns the order cards were asked in. */
function play(cards: Card[], isRight: (id: string, turn: number) => boolean, random = seeded(7)) {
  let state = startLearn(cards, random)
  const log: { id: string; stage: string; right: boolean; round: number }[] = []
  while (progress(state).left > 0) {
    if (log.length > 5000) throw new Error('never finished')
    if (state.queue.length === 0) state = nextRound(state, random)
    const id = state.queue[0]
    const stage = state.stages[id] as 'choice' | 'typed'
    const right = isRight(id, log.length)
    log.push({ id, stage, right, round: state.round })
    state = answer(state, stage, right)
  }
  return { log, state }
}

describe('Learn', () => {
  it('uses rounds of up to seven cards', () => {
    expect(startLearn(make(20)).queue).toHaveLength(7)
    expect(startLearn(make(3)).queue).toHaveLength(3)
    const { log } = play(make(20), () => true)
    for (let round = 1; round <= log.at(-1)!.round; round++)
      expect(new Set(log.filter((e) => e.round === round).map((e) => e.id)).size).toBeLessThanOrEqual(7)
  })

  it('asks multiple choice first, then typed, then marks the card known', () => {
    const { log, state } = play(make(10), () => true)
    expect(log).toHaveLength(20)
    for (const { id } of make(10))
      expect(log.filter((e) => e.id === id).map((e) => e.stage)).toEqual(['choice', 'typed'])
    expect(progress(state)).toEqual({ known: 10, left: 0, total: 10 })
  })

  it('marks a card known after two right choices when it can never be typed', () => {
    let state = startLearn(make(1))
    state = answer(state, 'choice', true)
    expect(state.stages.c0).toBe('typed')
    state = answer(state, 'choice', true)
    expect(state.stages.c0).toBe('known')
  })

  it('brings the typed question back later, not next', () => {
    const { log } = play(make(20), () => true)
    log.slice(1).forEach((entry, i) => expect(entry.id).not.toBe(log[i].id))
  })

  it('moves a missed card back to multiple choice', () => {
    let state: LearnState = {
      stages: { a: 'typed', b: 'choice', c: 'choice' },
      queue: ['a', 'b', 'c'],
      held: [],
      round: 1,
    }
    state = answer(state, 'typed', false)
    expect(state.stages.a).toBe('choice')
    expect(state.queue).toEqual(['b', 'c', 'a'])
  })

  it('spaces a missed card by at least two others, for many sizes and mistakes', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const random = seeded(seed * 97)
      const cards = make(3 + (seed % 20))
      const { log } = play(cards, (_, turn) => turn > 200 || random() > 0.4, seeded(seed))
      log.forEach((entry, i) => {
        if (entry.right) return
        const after = log.slice(i + 1)
        const others = new Set(after.map((e) => e.id))
        others.delete(entry.id)
        if (others.size < 2) return
        const between = after.slice(
          0,
          after.findIndex((e) => e.id === entry.id),
        )
        expect(new Set(between.map((e) => e.id)).size).toBeGreaterThanOrEqual(2)
      })
    }
  })

  it('finishes with one card, and does nothing once it is done', () => {
    const { state } = play(make(1), (_, turn) => turn > 2)
    expect(progress(state).left).toBe(0)
    expect(answer(state, 'choice', true)).toBe(state)
  })

  it('fits saved progress to a set that was edited', () => {
    const cards = make(4)
    let state = startLearn(cards, seeded(3))
    while (progress(state).known < 1) state = answer(state, state.stages[state.queue[0]] as 'choice', true)
    const edited = [...cards.slice(1), { id: 'new', term: 'n', definition: 'n' }]
    const resumed = resumeLearn(JSON.parse(JSON.stringify(state)), edited)!
    expect(Object.keys(resumed.stages).sort()).toEqual(['c1', 'c2', 'c3', 'new'])
    expect(resumed.stages.new).toBe('choice')
    expect(resumed.queue).not.toContain('c0')
  })

  it.each([null, 5, {}, { stages: null, queue: [], held: [] }, { stages: {}, queue: 'x', held: [] }])(
    'ignores damaged progress %j',
    (saved) => expect(resumeLearn(saved, make(2))).toBeNull(),
  )
})

describe('choices', () => {
  it('offers four different choices including the right one', () => {
    const cards = make(10)
    const choices = choicesFor(cards[0], cards)
    expect(new Set(choices.map((c) => c.text)).size).toBe(4)
    expect(choices.map((c) => c.text)).toContain('term 0')
  })

  it('offers fewer with small sets', () => {
    expect(choicesFor(make(3)[0], make(3))).toHaveLength(3)
    expect(choicesFor(make(1)[0], make(1))).toHaveLength(1)
  })

  it('never offers a wrong choice that is also right or repeated', () => {
    const cards: Card[] = [
      { id: '1', term: 'ser', definition: 'to be' },
      { id: '2', term: 'estar', definition: 'To be.' },
      { id: '3', term: 'Ser', definition: 'to exist' },
      { id: '4', term: 'ir', definition: 'to go' },
      { id: '5', term: 'IR', definition: 'to leave' },
    ]
    expect(typeable(rightAnswers(cards[0], cards))).toEqual(['ser', 'estar'])
    expect(typeable(wrongAnswers(cards[0], cards))).toEqual(['ir'])
  })

  it('tells image answers apart, and keeps them out of typed answers', () => {
    const image = (data: string) => ({ data, description: '' })
    const cards: Card[] = [
      { id: '1', term: '', definition: 'cell', termImage: image('A') },
      { id: '2', term: '', definition: 'nucleus', termImage: image('B') },
      { id: '3', term: '', definition: 'copy', termImage: image('A') },
      { id: '4', term: 'words', definition: 'cell' },
    ]
    expect(canType(cards[0])).toBe(false)
    // Card 4 is also right for "cell", and card 3 shows the same picture as card 1.
    expect(rightAnswers(cards[0], cards).map((a) => a.id)).toEqual(['1-term', '4-term'])
    expect(wrongAnswers(cards[0], cards).map((a) => a.id)).toEqual(['2-term'])
    expect(typeable(rightAnswers(cards[0], cards))).toEqual(['words'])
  })

  it('treats the same question under different images as different questions', () => {
    const cards: Card[] = ['A', 'B', 'C'].map((data, i) => ({
      id: `${i}`,
      term: `part ${data}`,
      definition: 'Name this part',
      definitionImage: { data, description: '' },
    }))
    expect(typeable(rightAnswers(cards[0], cards))).toEqual(['part A'])
    expect(choicesFor(cards[0], cards)).toHaveLength(3)
  })
})
