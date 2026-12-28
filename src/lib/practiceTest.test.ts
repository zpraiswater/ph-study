import { describe, expect, it } from 'vitest'
import type { Card } from '../types'
import { normalize } from './answers'
import {
  blanks,
  buildTest,
  gradeTest,
  missedQuestions,
  possibleTypes,
  type Answers,
  type QuestionType,
} from './practiceTest'

const make = (n: number): Card[] =>
  Array.from({ length: n }, (_, i) => ({ id: `c${i}`, term: `term ${i}`, definition: `definition ${i}` }))
const all: QuestionType[] = ['choice', 'truefalse', 'typed', 'matching']

function perfect(questions: ReturnType<typeof buildTest>): Answers {
  const answers: Answers = {}
  for (const q of questions) {
    if (q.type === 'matching') q.items.forEach((item) => (answers[item.id] = item.accepted[0]))
    else if (q.type === 'choice') answers[q.id] = q.answer
    else if (q.type === 'truefalse') answers[q.id] = q.isTrue ? 'True' : 'False'
    else answers[q.id] = q.accepted[0]
  }
  return answers
}

describe('practice test', () => {
  it('has exactly the number of points asked for, one per card, for every size and mix', () => {
    for (let n = 1; n <= 30; n++)
      for (let mask = 1; mask < 16; mask++) {
        const types = all.filter((_, i) => mask & (1 << i))
        const questions = buildTest(make(30), n, types)
        const ids = blanks(questions)
        expect(new Set(ids).size).toBe(n)
        expect(ids).toHaveLength(n)
        for (const q of questions) {
          expect(types).toContain(q.type)
          if (q.type === 'matching') {
            expect(q.items.length).toBeLessThanOrEqual(6)
            expect(q.options.length).toBeGreaterThan(1)
          }
        }
        expect(gradeTest(questions, perfect(questions)).every((g) => g.correct)).toBe(true)
      }
  })

  it('marks blanks wrong and grades typed answers the way Learn does', () => {
    const cards: Card[] = [{ id: 'a', term: 'el plátano', definition: 'banana' }]
    const questions = buildTest(cards, 1, ['typed'])
    expect(gradeTest(questions, {})[0]).toMatchObject({ correct: false, given: '', answer: 'el plátano' })
    expect(gradeTest(questions, { a: 'El platano ' })[0]).toMatchObject({ correct: true, note: 'accent' })
  })

  it('keeps only missed questions for a retake', () => {
    const questions = buildTest(make(12), 12, all)
    const answers = perfect(questions)
    const wrong = blanks(questions).filter((_, i) => i % 4 === 0)
    wrong.forEach((id) => (answers[id] = 'nope'))
    const retake = missedQuestions(questions, gradeTest(questions, answers))
    expect(blanks(retake)).toEqual(wrong)
  })

  it('never shows a false statement that is true, or repeated choices, when cards share text', () => {
    const cards: Card[] = [
      { id: '1', term: 'ser', definition: 'to be' },
      { id: '2', term: 'estar', definition: 'To be' },
      { id: '3', term: 'ir', definition: 'to go' },
      { id: '4', term: 'ser', definition: 'to exist' },
    ]
    for (let i = 0; i < 100; i++) {
      for (const q of buildTest(cards, 4, all.slice(i % 4, (i % 4) + 1))) {
        if (q.type === 'truefalse' && !q.isTrue && q.term === 'ser')
          expect(['to be', 'to exist']).not.toContain(normalize(q.shown))
        if (q.type === 'choice') expect(new Set(q.options.map(normalize)).size).toBe(q.options.length)
        if (q.type === 'choice' && q.definition === 'to be') expect(q.options).not.toContain('estar')
        if (q.type === 'matching') expect(new Set(q.options.map(normalize)).size).toBe(q.options.length)
      }
    }
  })

  it('offers only typed questions when there is nothing to choose between', () => {
    expect(possibleTypes(make(1))).toEqual(['typed'])
    expect(possibleTypes(make(2))).toEqual(all)
  })
})
