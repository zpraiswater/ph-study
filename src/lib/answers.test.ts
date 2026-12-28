import { describe, expect, it } from 'vitest'
import { checkAnswer, normalize } from './answers'

const check = (given: string, answer: string, others: string[] = []) => {
  const { correct, note } = checkAnswer(given, [answer], others)
  return correct ? note || 'exact' : 'wrong'
}

describe('checkAnswer', () => {
  it.each([
    ['  Cell   MEMBRANE. ', 'cell membrane'],
    ['nucleus', 'Nucleus!'],
    ['cómo estás', '¿Cómo estás?'],
    ["cell's", 'cell’s'],
    ['x^2', 'x²'],
    ['x^-10', 'x⁻¹⁰'],
    ['1 1/2', '1½'],
    ['-5', '−5'],
    ['سلام', 'سلام'],
    ['café', 'cafe\u0301'],
  ])('accepts %j for %j', (given, answer) => expect(check(given, answer)).toBe('exact'))

  it.each([
    ['el platano', 'el plátano'],
    ['nino', 'niño'],
    ['papá', 'papa'],
  ])('accepts %j for %j and points out the accent', (given, answer) => expect(check(given, answer)).toBe('accent'))

  it.each([
    ['nuclues', 'nucleus'],
    ['cloroplast', 'chloroplast'],
    ['mitochondrian', 'mitochondrion'],
    ['yintercept', 'y-intercept'],
    ['golgi aparatus', 'Golgi apparatus'],
    ['World War 2 battels', 'World War 2 battles'],
  ])('counts %j for %j as a small typo', (given, answer) => expect(check(given, answer)).toBe('typo'))

  it.each([
    ['', 'nucleus'],
    ['   ', 'nucleus'],
    ['ribosome', 'nucleus'],
    ['el manzana', 'la manzana'],
    ['car', 'cat'],
    ['meiosis', 'mitosis'],
    ['hypotonic', 'hypertonic'],
    ['1775', '1776'],
    ['3.41', '3.14'],
    ['314', '3.14'],
    ['12', '1 2'],
    ['5', '-5'],
    ['5', '5!'],
    ['x2', 'x²'],
    ['x^3', 'x²'],
    ['a = b', 'a ≠ b'],
    ['World War 1', 'World War 2'],
    ['slope + intercept', 'slope - intercept'],
    ['chapter 12 review', 'chapter 11 review'],
  ])('rejects %j for %j', (given, answer) => expect(check(given, answer)).toBe('wrong'))

  it("does not treat another card's answer as a typo", () => {
    expect(check('hermano', 'hermana')).toBe('typo')
    expect(check('hermano', 'hermana', ['hermano'])).toBe('wrong')
    expect(check('papa', 'papá', ['papa'])).toBe('wrong')
  })

  it('accepts any of several right answers and shows the one matched', () => {
    expect(checkAnswer('estar', ['ser', 'estar'])).toEqual({ correct: true, note: '', answer: 'estar' })
    expect(checkAnswer('x', ['ser', 'estar']).answer).toBe('ser')
  })

  it('keeps an answer that is only punctuation', () => expect(normalize('?')).toBe('?'))
})
