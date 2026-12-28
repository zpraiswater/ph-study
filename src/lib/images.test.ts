import { describe, expect, it } from 'vitest'
import { imageType, refusal } from './images'

const bytes = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0))

describe('images', () => {
  it.each([
    ['image/jpeg', '\xff\xd8\xff\xe1'],
    ['image/png', '\x89PNG\r\n\x1a\n'],
    ['image/webp', 'RIFF\x01\x02\x03\x04WEBPVP8 '],
    ['image/gif', 'GIF89a'],
    [null, 'RIFF\x01\x02\x03\x04WAVE'],
    [null, '<svg xmlns="x">'],
    [null, ''],
  ])('sees %s from its first bytes', (type, start) => expect(imageType(bytes(start))).toBe(type))

  it('says why a file was refused', () => {
    expect(refusal('leaf.svg', bytes('<?xml?><svg>'))).toContain('SVG')
    expect(refusal('leaf.png', bytes('<svg >'))).toContain('SVG')
    expect(refusal('IMG_1.HEIC', bytes('\0\0\0\x18ftypheic'))).toContain('HEIC')
    expect(refusal('notes.pdf', bytes('%PDF'))).toContain('“notes.pdf” is not a JPG, PNG, WebP or GIF')
  })
})
