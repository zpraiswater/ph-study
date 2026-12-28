// Decides whether an uploaded file is really a JPG, PNG or WebP. It reads the
// file's structure from start to end, not just its first bytes, so a web page
// or script with a picture's first few bytes is refused.
import { imageType } from '../src/lib/images'

export const maxImageBytes = 1_000_000
/** The browser shrinks to 1000. A little more is allowed, but nothing that would swamp a phone. */
const maxSide = 2000

export type StoredType = 'image/jpeg' | 'image/png' | 'image/webp'

type Size = { width: number; height: number } | null

function pngSize(b: Buffer): Size {
  let size: Size = null
  let data = false
  for (let at = 8; at + 12 <= b.length; ) {
    const length = b.readUInt32BE(at)
    const name = b.toString('latin1', at + 4, at + 8)
    const next = at + 12 + length
    if (next > b.length) return null
    if (at === 8) {
      if (name !== 'IHDR' || length !== 13) return null
      size = { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }
    }
    if (name === 'IDAT') data = true
    if (name === 'IEND') return data && next === b.length ? size : null
    at = next
  }
  return null
}

function jpegSize(b: Buffer): Size {
  if (b.readUInt16BE(b.length - 2) !== 0xffd9) return null
  let size: Size = null
  for (let at = 2; at + 4 <= b.length; ) {
    if (b[at] !== 0xff) return null
    const marker = b[at + 1]
    if (marker === 0xff) {
      at++
      continue
    }
    const length = b.readUInt16BE(at + 2)
    if (length < 2 || at + 2 + length > b.length) return null
    // C0 to CF hold the size, apart from three that mean something else.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      if (length < 8) return null
      size = { width: b.readUInt16BE(at + 7), height: b.readUInt16BE(at + 5) }
    }
    // After this marker comes the picture itself.
    if (marker === 0xda) return size
    at += 2 + length
  }
  return null
}

function webpSize(b: Buffer): Size {
  if (b.readUInt32LE(4) + 8 !== b.length) return null
  let size: Size = null
  let data = false
  for (let at = 12; at + 8 <= b.length; ) {
    const name = b.toString('latin1', at, at + 4)
    const length = b.readUInt32LE(at + 4)
    const body = at + 8
    if (body + length > b.length) return null
    if (name === 'VP8X' && length >= 10)
      size ??= { width: b.readUIntLE(body + 4, 3) + 1, height: b.readUIntLE(body + 7, 3) + 1 }
    if (name === 'VP8 ' && length >= 10) {
      if (b.readUIntBE(body + 3, 3) !== 0x9d012a) return null
      size ??= { width: b.readUInt16LE(body + 6) & 0x3fff, height: b.readUInt16LE(body + 8) & 0x3fff }
      data = true
    }
    if (name === 'VP8L' && length >= 5) {
      if (b[body] !== 0x2f) return null
      const bits = b.readUInt32LE(body + 1)
      size ??= { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 }
      data = true
    }
    at = body + length + (length % 2)
  }
  return data ? size : null
}

/** The file's real type, or null when it is not an image this site stores. */
export function checkImage(bytes: Buffer): StoredType | null {
  if (bytes.length < 32 || bytes.length > maxImageBytes) return null
  const type = imageType(bytes)
  const size =
    type === 'image/png'
      ? pngSize(bytes)
      : type === 'image/jpeg'
        ? jpegSize(bytes)
        : type === 'image/webp'
          ? webpSize(bytes)
          : null
  if (!size || size.width < 1 || size.height < 1 || size.width > maxSide || size.height > maxSide) return null
  return type as StoredType
}
