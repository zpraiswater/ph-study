import { describe, expect, it } from 'vitest'
import { guessSeparator, parseImport, type Fix, type SeparatorKind } from './importParser'

const by = (kind: SeparatorKind, custom = '') => ({ kind, custom })
const pairs = (text: string, separator = by('tab')) =>
  parseImport(text, separator).cards.map((c) => [c.term, c.definition])

describe('parseImport', () => {
  it('splits tabs and new lines by default', () => {
    expect(pairs('cat\tgato\ndog\tperro')).toEqual([
      ['cat', 'gato'],
      ['dog', 'perro'],
    ])
  })

  it('handles comma, semicolon, dash and custom separators', () => {
    expect(pairs('cat, gato', by('comma'))).toEqual([['cat', 'gato']])
    expect(pairs('cat; gato', by('semicolon'))).toEqual([['cat', 'gato']])
    for (const dash of ['-', '–', '—']) expect(pairs(`cat ${dash} gato`, by('dash'))).toEqual([['cat', 'gato']])
    expect(pairs('cat => gato', by('custom', '=>'))).toEqual([['cat', 'gato']])
  })

  it('lists every line when the custom separator is empty', () => {
    expect(parseImport('cat = gato', by('custom')).problems).toHaveLength(1)
  })

  it('keeps hyphenated words whole when dashes with spaces are the separator', () => {
    expect(pairs('self-esteem - how you see yourself\nego - self', by('dash'))[0]).toEqual([
      'self-esteem',
      'how you see yourself',
    ])
    expect(pairs('cat-gato', by('dash'))).toEqual([['cat', 'gato']])
  })

  it('does not split a negative number at its minus sign', () => {
    expect(pairs('-5 - negative five', by('dash'))).toEqual([['-5', 'negative five']])
  })

  it('keeps commas and dashes inside definitions when tab is the separator', () => {
    expect(pairs('colors\tred, white - and blue; all three')).toEqual([['colors', 'red, white - and blue; all three']])
  })

  it('splits only at the first separator', () => {
    expect(pairs('colors, red, white', by('comma'))).toEqual([['colors', 'red, white']])
  })

  it('honors quotes around a term that contains the separator', () => {
    expect(pairs('"Paris, France","a ""capital"" city"', by('comma'))).toEqual([['Paris, France', 'a "capital" city']])
  })

  it('handles Windows and old Mac line endings, blank lines and a byte order mark', () => {
    const expected = [
      ['a', '1'],
      ['b', '2'],
    ]
    expect(pairs('\uFEFFa\t1\r\n\r\n   \r\nb\t2\r\n')).toEqual(expected)
    expect(pairs('a\t1\rb\t2')).toEqual(expected)
  })

  it('keeps accents, symbols and other alphabets', () => {
    const text = 'el plátano\tbanana ½ ≤ x²\nπ\tpi\nسلام\tpeace'
    expect(pairs(text)).toEqual([
      ['el plátano', 'banana ½ ≤ x²'],
      ['π', 'pi'],
      ['سلام', 'peace'],
    ])
  })

  it('lists lines that do not fit, with their line numbers', () => {
    const result = parseImport('stray\n\na\t1\nno separator here', by('tab'))
    expect(result.cards).toHaveLength(1)
    expect(result.problems).toEqual([
      { line: 1, text: 'stray', cardAbove: null },
      { line: 4, text: 'no separator here', cardAbove: 3 },
    ])
  })

  it('flags a line break inside a definition and joins it when asked', () => {
    const text = 'a\tfirst\nsecond\nthird\nb\t2'
    expect(parseImport(text, by('tab')).problems.map((p) => p.line)).toEqual([2, 3])
    const fixes = new Map<number, Fix>([
      [2, 'join'],
      [3, 'join'],
    ])
    const fixed = parseImport(text, by('tab'), fixes)
    expect(fixed.problems).toEqual([])
    expect(fixed.cards[0].definition).toBe('first\nsecond\nthird')
    expect(fixed.cards).toHaveLength(2)
  })

  it('can make a problem line into a card or leave it out, and reports what was left out', () => {
    const fixes = new Map<number, Fix>([
      [1, 'card'],
      [2, 'skip'],
    ])
    const result = parseImport('alone\nextra', by('tab'), fixes)
    expect(result.cards[0]).toMatchObject({ term: 'alone', definition: '' })
    expect(result.skipped.map((p) => p.line)).toEqual([2])
  })

  it('keeps half-empty cards and says which side is blank', () => {
    const { cards } = parseImport('a\t\n\tb', by('tab'))
    expect(cards.map((c) => c.note)).toEqual(['The definition is blank.', 'The term is blank.'])
  })

  it('points out extra tabs', () => {
    const [card] = parseImport('a\tb\tc', by('tab')).cards
    expect(card.definition).toBe('b c')
    expect(card.note).toContain('more than one tab')
  })

  it('accounts for every line that is not blank', () => {
    const text = 'a\t1\nx\n\t\nb\t2\n\ny'
    const { cards, problems } = parseImport(text, by('tab'))
    expect(cards.length + problems.length).toBe(4)
  })
})

describe('guessSeparator', () => {
  it.each([
    ['a\tone, two\nb\tthree - four', 'tab'],
    ['a\tone\ncontinued, here\nand, here', 'tab'],
    ['a, one\nb, two', 'comma'],
    ['a; one, two\nb; three', 'semicolon'],
    ['a - one, two\nb - three', 'dash'],
    ['cat-gato\ndog-perro', 'dash'],
    ['a: one\nb: two', 'custom'],
    ['', 'tab'],
  ])('%j is %s', (text, kind) => {
    expect(guessSeparator(text).kind).toBe(kind)
  })
})
