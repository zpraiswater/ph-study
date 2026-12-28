import { describe, expect, it } from 'vitest'
import type { Card } from '../types'
import { formatTime, isBest, layTiles, pickPairs, readBest } from './match'

const card = (id: string, term: string, definition: string): Card => ({ id, term, definition })
const make = (n: number) => Array.from({ length: n }, (_, i) => card(`c${i}`, `t${i}`, `d${i}`))

describe('Match', () => {
  it('uses six pairs, or what the set has', () => {
    expect(pickPairs(make(20))).toHaveLength(6)
    expect(pickPairs(make(3))).toHaveLength(3)
    expect(layTiles(pickPairs(make(20)))).toHaveLength(12)
  })

  it('never uses two cards with the same term or definition', () => {
    const cards = [
      card('1', 'ser', 'to be'),
      card('2', 'estar', 'To be'),
      card('3', 'Ser', 'exist'),
      card('4', 'ir', 'go'),
    ]
    for (let i = 0; i < 50; i++) {
      const picked = pickPairs(cards)
      expect(new Set(picked.map((c) => c.term.toLowerCase())).size).toBe(picked.length)
      expect(new Set(picked.map((c) => c.definition.toLowerCase())).size).toBe(picked.length)
    }
  })

  it('prefers cards short enough for a tile', () => {
    const long = Array.from({ length: 10 }, (_, i) => card(`l${i}`, `long ${i}`, `${i}`.repeat(400)))
    expect(pickPairs([...long, ...make(6)]).every((c) => c.id.startsWith('c'))).toBe(true)
    expect(pickPairs(long)).toHaveLength(6)
  })

  it('never uses the same image twice, on either side', () => {
    const image = (data: string) => ({ data, description: '' })
    const cards: Card[] = [
      { ...card('1', '', 'one'), termImage: image('A') },
      { ...card('2', 'label', 'two'), termImage: image('A') },
      { ...card('3', 'three', ''), definitionImage: image('A') },
      { ...card('4', '', 'four'), termImage: image('B') },
    ]
    for (let i = 0; i < 50; i++) {
      const picked = pickPairs(cards)
      expect(picked).toHaveLength(2)
      const used = picked.flatMap((c) => [c.termImage?.data, c.definitionImage?.data]).filter(Boolean)
      expect(new Set(used).size).toBe(used.length)
    }
  })

  it('allows the same words with different images, or blank words', () => {
    const cards = make(6).map((c, i) => ({
      ...c,
      term: i < 3 ? 'Name this part' : '',
      termImage: { data: `p${i}`, description: '' },
    }))
    expect(pickPairs(cards)).toHaveLength(6)
  })

  it('formats times', () => {
    expect(formatTime(23456)).toBe('0:23.4')
    expect(formatTime(5000)).toBe('0:05.0')
    expect(formatTime(125900)).toBe('2:05.9')
  })

  it('keeps the best time for the same number of pairs', () => {
    expect(isBest(null, { pairs: 6, ms: 9 })).toBe(true)
    expect(isBest({ pairs: 6, ms: 5 }, { pairs: 6, ms: 9 })).toBe(false)
    expect(isBest({ pairs: 3, ms: 5 }, { pairs: 6, ms: 9 })).toBe(true)
    expect(readBest({ ms: 'x' })).toBeNull()
  })
})
