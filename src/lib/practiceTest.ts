// Builds and grades a practice test. Every blank to fill in is one point.
import type { Card } from '../types'
import { checkAnswer, normalize, type Note } from './answers'
import { choicesFor, rightAnswers, wrongAnswers } from './questions'
import { shuffle, type Random } from './text'

export type QuestionType = 'choice' | 'truefalse' | 'typed' | 'matching'

export interface MatchItem {
  id: string
  term: string
  accepted: string[]
}

export type Question =
  | { type: 'choice'; id: string; definition: string; options: string[]; answer: string }
  | { type: 'truefalse'; id: string; term: string; shown: string; definition: string; isTrue: boolean }
  | { type: 'typed'; id: string; definition: string; accepted: string[]; others: string[] }
  | { type: 'matching'; id: string; items: MatchItem[]; options: string[] }

/** What was entered, by question id. Matching uses one entry for each item. */
export type Answers = Record<string, string>

export interface Graded {
  id: string
  type: QuestionType
  prompt: string
  given: string
  answer: string
  correct: boolean
  note: Note
}

export const typeNames: Record<QuestionType, string> = {
  choice: 'Multiple choice',
  truefalse: 'True or false',
  typed: 'Typed answer',
  matching: 'Matching',
}
const order: QuestionType[] = ['choice', 'truefalse', 'typed', 'matching']
const largestMatch = 6

/** Question types this set can support. One card alone leaves nothing to choose between. */
export function possibleTypes(cards: Card[]): QuestionType[] {
  const varied = cards.some(
    (card) => wrongAnswers(card, cards).length > 0 && wrongAnswers(card, cards, 'definition').length > 0,
  )
  return varied ? order : ['typed']
}

function matchingBlocks(picked: Card[], cards: Card[], random: Random): Question[] {
  const blocks = Math.ceil(picked.length / largestMatch)
  return Array.from({ length: blocks }, (_, b) => {
    const group = picked.filter((_, i) => i % blocks === b)
    const options = new Map<string, string>()
    const add = (text: string) => options.has(normalize(text)) || options.set(normalize(text), text)
    group.forEach((card) => add(card.definition))
    // A short block gets extra definitions so the last pick is not automatic.
    if (group.length < 3)
      shuffle(wrongAnswers(group[0], cards, 'definition'), random)
        .slice(0, 3)
        .forEach(add)
    return {
      type: 'matching',
      id: `m-${group[0].id}`,
      items: group.map((card) => ({ id: card.id, term: card.term, accepted: rightAnswers(card, cards, 'definition') })),
      options: shuffle([...options.values()], random),
    }
  })
}

export function buildTest(
  cards: Card[],
  size: number,
  types: QuestionType[],
  random: Random = Math.random,
): Question[] {
  const wanted = order.filter((type) => types.includes(type))
  const picked = shuffle(cards, random).slice(0, size)
  if (wanted.length === 0) return []

  // Share the cards out evenly, giving any left over to the first types.
  const groups: Record<QuestionType, Card[]> = { choice: [], truefalse: [], typed: [], matching: [] }
  picked.forEach((card, i) => groups[wanted[i % wanted.length]].push(card))
  if (groups.matching.length === 1 && wanted.length > 1) groups[wanted[0]].push(groups.matching.pop()!)

  const questions: Question[] = []
  for (const card of groups.choice)
    questions.push({
      type: 'choice',
      id: card.id,
      definition: card.definition,
      options: choicesFor(card, cards, random),
      answer: card.term,
    })
  // An even split of true and false, in random order.
  const truths = shuffle(
    groups.truefalse.map((_, i) => i % 2 === 0),
    random,
  )
  groups.truefalse.forEach((card, i) => {
    const wrong = shuffle(wrongAnswers(card, cards, 'definition'), random)[0]
    const isTrue = truths[i] || wrong === undefined
    questions.push({
      type: 'truefalse',
      id: card.id,
      term: card.term,
      shown: isTrue ? card.definition : wrong,
      definition: card.definition,
      isTrue,
    })
  })
  for (const card of groups.typed)
    questions.push({
      type: 'typed',
      id: card.id,
      definition: card.definition,
      accepted: rightAnswers(card, cards),
      others: wrongAnswers(card, cards),
    })
  return [...questions, ...matchingBlocks(groups.matching, cards, random)]
}

/** Ids of everything to fill in, in the order shown. */
export function blanks(questions: Question[]): string[] {
  return questions.flatMap((q) => (q.type === 'matching' ? q.items.map((item) => item.id) : [q.id]))
}

export function gradeTest(questions: Question[], answers: Answers): Graded[] {
  return questions.flatMap((q): Graded[] => {
    if (q.type === 'matching') {
      return q.items.map((item) => {
        const given = answers[item.id] ?? ''
        const correct = item.accepted.some((text) => normalize(text) === normalize(given))
        return { id: item.id, type: q.type, prompt: item.term, given, answer: item.accepted[0], correct, note: '' }
      })
    }
    const given = (answers[q.id] ?? '').trim()
    const base = { id: q.id, type: q.type, given, note: '' as Note }
    switch (q.type) {
      case 'choice':
        return [{ ...base, prompt: q.definition, answer: q.answer, correct: given === q.answer.trim() }]
      case 'truefalse': {
        const answer = q.isTrue ? 'True' : 'False'
        return [{ ...base, prompt: `${q.term}: ${q.shown}`, answer, correct: given === answer }]
      }
      case 'typed': {
        const verdict = checkAnswer(given, q.accepted, q.others)
        return [{ ...base, prompt: q.definition, ...verdict }]
      }
    }
  })
}

/** The same questions, keeping only those answered wrong. */
export function missedQuestions(questions: Question[], graded: Graded[]): Question[] {
  const missed = new Set(graded.filter((g) => !g.correct).map((g) => g.id))
  return questions.flatMap((q): Question[] => {
    if (q.type !== 'matching') return missed.has(q.id) ? [q] : []
    const items = q.items.filter((item) => missed.has(item.id))
    return items.length ? [{ ...q, items }] : []
  })
}

export const letter = (i: number) => String.fromCharCode(65 + i)
