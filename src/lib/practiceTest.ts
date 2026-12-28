// Builds and grades a practice test. Every blank to fill in is one point.
import type { Card } from '../types'
import { checkAnswer, type Note } from './answers'
import { FaceSet, face, uniqueFaces, words, type Face } from './faces'
import { canType, choicesFor, rightAnswers, typeable, wrongAnswers } from './questions'
import { shuffle, type Random } from './text'

export type QuestionType = 'choice' | 'truefalse' | 'typed' | 'matching'

export interface MatchItem {
  id: string
  term: Face
  /** The definition on the same card. */
  definition: Face
  /** Ids of the options that count as right. */
  accepted: string[]
}

export type Question =
  | { type: 'choice'; id: string; definition: Face; options: Face[]; answer: Face }
  | { type: 'truefalse'; id: string; term: Face; shown: Face; definition: Face; isTrue: boolean }
  | { type: 'typed'; id: string; term: Face; definition: Face; accepted: string[]; others: string[] }
  | { type: 'matching'; id: string; items: MatchItem[]; options: Face[] }

/**
 * What was entered, by question id. Matching uses one entry for each item.
 * Multiple choice and matching hold the id of the option picked.
 */
export type Answers = Record<string, string>

export interface Graded {
  id: string
  type: QuestionType
  /** One side of a card, or both for true or false. */
  prompt: Face[]
  /** Undefined when left blank. */
  given: Face | undefined
  answer: Face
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

/**
 * Question types this set can support. One card alone leaves nothing to choose
 * between, and a term that is only an image can't be typed.
 */
export function possibleTypes(cards: Card[]): QuestionType[] {
  const varied = cards.some(
    (card) => wrongAnswers(card, cards).length > 0 && wrongAnswers(card, cards, 'definition').length > 0,
  )
  const typed = cards.some(canType)
  if (varied) return order.filter((type) => type !== 'typed' || typed)
  return typed ? ['typed'] : ['choice']
}

function matchingBlocks(picked: Card[], cards: Card[], random: Random): Question[] {
  const blocks = Math.ceil(picked.length / largestMatch)
  return Array.from({ length: blocks }, (_, b) => {
    const group = picked.filter((_, i) => i % blocks === b)
    const options = group.map((card) => face(card, 'definition'))
    // A short block gets extra definitions so the last pick is not automatic.
    if (group.length < 3)
      options.push(...shuffle(wrongAnswers(group[0], cards, 'definition'), random).slice(0, 3))
    const shown = uniqueFaces(options)
    return {
      type: 'matching',
      id: `m-${group[0].id}`,
      items: group.map((card) => {
        const right = new FaceSet(rightAnswers(card, cards, 'definition'))
        return {
          id: card.id,
          term: face(card, 'term'),
          definition: face(card, 'definition'),
          accepted: shown.filter((option) => right.has(option)).map((option) => option.id),
        }
      }),
      options: shuffle(shown, random),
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
  // A term that is only an image trades places with one that can be typed. With
  // none to trade, it becomes multiple choice.
  for (const card of groups.typed.filter((c) => !canType(c))) {
    groups.typed.splice(groups.typed.indexOf(card), 1)
    const other = wanted.filter((type) => type !== 'typed').find((type) => groups[type].some(canType))
    if (other) {
      const swap = groups[other].findIndex(canType)
      groups.typed.push(...groups[other].splice(swap, 1, card))
    } else groups.choice.push(card)
  }
  if (groups.matching.length === 1 && wanted.length > 1) {
    const card = groups.matching.pop()!
    groups[wanted[0] === 'typed' && !canType(card) ? 'choice' : wanted[0]].push(card)
  }

  const questions: Question[] = []
  for (const card of groups.choice)
    questions.push({
      type: 'choice',
      id: card.id,
      definition: face(card, 'definition'),
      options: choicesFor(card, cards, random),
      answer: face(card, 'term'),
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
      term: face(card, 'term'),
      shown: isTrue ? face(card, 'definition') : wrong,
      definition: face(card, 'definition'),
      isTrue,
    })
  })
  for (const card of groups.typed)
    questions.push({
      type: 'typed',
      id: card.id,
      term: face(card, 'term'),
      definition: face(card, 'definition'),
      accepted: typeable(rightAnswers(card, cards)),
      others: typeable(wrongAnswers(card, cards)),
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
      return q.items.map((item) => ({
        id: item.id,
        type: q.type,
        prompt: [item.term],
        given: q.options.find((option) => option.id === answers[item.id]),
        answer: item.definition,
        correct: item.accepted.includes(answers[item.id]),
        note: '',
      }))
    }
    const entered = (answers[q.id] ?? '').trim()
    const base = { id: q.id, type: q.type, given: entered ? words(entered) : undefined, note: '' as Note }
    switch (q.type) {
      case 'choice': {
        const given = q.options.find((option) => option.id === entered)
        return [{ ...base, given, prompt: [q.definition], answer: q.answer, correct: given?.id === q.answer.id }]
      }
      case 'truefalse': {
        const answer = q.isTrue ? 'True' : 'False'
        return [{ ...base, prompt: [q.term, q.shown], answer: words(answer), correct: entered === answer }]
      }
      case 'typed': {
        const verdict = checkAnswer(entered, q.accepted, q.others)
        const answer = verdict.answer === q.term.text ? q.term : words(verdict.answer)
        return [{ ...base, prompt: [q.definition], ...verdict, answer }]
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
