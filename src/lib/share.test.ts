import { describe, expect, it } from 'vitest'
import { sampleSets } from '../sampleSets'
import type { StudySet } from '../types'
import { fileNameFor, readSetFile, sameContent, writeSetFile } from './setFile'
import { linkFor, maxLinkLength, packSet, packText, unpackSet } from './shareLink'
import { limits } from './validate'

const base: StudySet = {
  id: 'x',
  title: 'Mixed <b>text</b>',
  subject: 'Español',
  description: 'Line one\nline two',
  cards: [
    { id: 'a', term: 'سلام', definition: 'peace' },
    { id: 'b', term: 'x² ≤ ½', definition: '<img src=x onerror=alert(1)>' },
    { id: 'c', term: '𝛑', definition: 'π, "pi"\ttab' },
  ],
  createdAt: 5,
  updatedAt: 6,
}

/** Packs any value the way a hostile sender could, with a valid fingerprint. */
const forge = (value: unknown) => packText(typeof value === 'string' ? value : JSON.stringify(value))

describe('share links', () => {
  it('returns exactly what went in', () => {
    const opened = unpackSet(packSet(base))!
    expect(sameContent(opened, base)).toBe(true)
    for (const set of sampleSets()) expect(sameContent(unpackSet(packSet(set))!, set)).toBe(true)
  })

  it('uses only characters that are safe in a link and keeps the set after the # sign', () => {
    const link = linkFor(base, 'https://example.org/study/')
    expect(link).toMatch(/^https:\/\/example\.org\/study\/#\/shared\/[\w-]+$/)
  })

  it('gives the same link the same id each time', () => {
    expect(unpackSet(packSet(base))!.id).toBe(unpackSet(packSet({ ...base }))!.id)
  })

  it('fits ordinary sets well inside the limit', () => {
    for (const set of sampleSets()) expect(packSet(set).length).toBeLessThan(maxLinkLength / 4)
  })

  it('ignores punctuation stuck to the end', () => {
    expect(unpackSet(packSet(base) + ').')).not.toBeNull()
  })

  it('refuses a link cut short at any point, or with any character changed', () => {
    const code = packSet(base)
    for (let i = 0; i < code.length - 1; i++) {
      expect(unpackSet(code.slice(0, i))).toBeNull()
      const changed = code.slice(0, i) + (code[i] === 'A' ? 'B' : 'A') + code.slice(i + 1)
      const opened = unpackSet(changed)
      if (opened) expect(sameContent(opened, base)).toBe(true)
    }
  })

  it.each([
    ['empty', ''],
    ['not base64', '%%%'],
    ['not JSON', forge('hello')],
    ['wrong version', forge([2, 't', '', '', 'a', 'b'])],
    ['no cards', forge([1, 't', '', ''])],
    ['half a card', forge([1, 't', '', '', 'a'])],
    ['no title', forge([1, '', '', '', 'a', 'b'])],
    ['numbers for text', forge([1, 't', '', '', 1, 2])],
    ['objects for text', forge([1, 't', '', '', { $$typeof: 'x' }, 'b'])],
    ['a title that is too long', forge([1, 'x'.repeat(limits.title + 1), '', '', 'a', 'b'])],
    ['too many cards', forge([1, 't', '', '', ...Array(2 * limits.cards + 2).fill('a')])],
  ])('refuses %s', (_, code) => expect(unpackSet(code)).toBeNull())

  it('stops unpacking a link that expands to an enormous size', () => {
    const bomb = forge('['.repeat(60_000_000))
    const start = performance.now()
    expect(unpackSet(bomb)).toBeNull()
    expect(performance.now() - start).toBeLessThan(1000)
  })
})

describe('set files', () => {
  it('returns exactly what went in', () => {
    expect(readSetFile(writeSetFile([base]))).toEqual({ sets: [base], damaged: 0 })
  })

  it('refuses other files and counts damaged sets', () => {
    expect(readSetFile('hello')).toBeNull()
    expect(readSetFile('{"a":1}')).toBeNull()
    expect(readSetFile('null')).toBeNull()
    const file = JSON.parse(writeSetFile([base]))
    file.sets.push({ title: 5 }, null)
    expect(readSetFile(JSON.stringify(file))).toMatchObject({ sets: [base], damaged: 2 })
  })

  it('replaces unsafe or repeated ids', () => {
    const file = JSON.parse(writeSetFile([base]))
    file.sets[0].id = '../x'
    file.sets[0].cards[1].id = 'a'
    const [set] = readSetFile(JSON.stringify(file))!.sets
    expect(set.id).toMatch(/^\w+$/)
    expect(new Set(set.cards.map((c) => c.id)).size).toBe(3)
  })

  it('makes safe file names', () => {
    expect(fileNameFor('Unit 3: Cells / DNA')).toBe('Unit-3-Cells-DNA.json')
    expect(fileNameFor('???')).toBe('study-set.json')
  })
})
