// Packs a whole set into the part of a link after the # sign, which browsers
// never send to a server. Links can come from anyone, so opening one checks
// everything before any of it is shown.
import { Inflate, deflateSync, strFromU8, strToU8 } from 'fflate'
import type { SetContent, StudySet } from '../types'
import { hasImages } from './faces'
import { readContent } from './validate'

/** Longest link offered. Beyond this, email and chat apps start to cut links short. */
export const maxLinkLength = 8000
/** Longest link drawn as a QR code. Beyond this the squares are too small to scan reliably. */
export const maxQrLength = 1000

const version = 1
const maxUnpackedBytes = 5_000_000

/** Short fingerprint (FNV-1a) used to notice a link that was cut off or changed. */
function fingerprint(bytes: Uint8Array): number {
  let hash = 0x811c9dc5
  for (const byte of bytes) hash = Math.imul(hash ^ byte, 0x01000193)
  return hash >>> 0
}

function toBase64Url(bytes: Uint8Array): string {
  let text = ''
  for (const byte of bytes) text += String.fromCharCode(byte)
  return btoa(text).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

function fromBase64Url(text: string): Uint8Array {
  return Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))
}

/** Unpacks in small steps and stops early, so a tiny link can't expand to fill memory. */
function unpack(packed: Uint8Array): Uint8Array {
  const parts: Uint8Array[] = []
  let size = 0
  const inflate = new Inflate((part) => {
    size += part.length
    if (size > maxUnpackedBytes) throw new Error('Too large')
    parts.push(part)
  })
  const step = 512
  for (let i = 0; i < packed.length; i += step) inflate.push(packed.subarray(i, i + step), i + step >= packed.length)
  const out = new Uint8Array(size)
  let at = 0
  for (const part of parts) {
    out.set(part, at)
    at += part.length
  }
  return out
}

/** Text to link-safe code: a fingerprint, then the compressed text. */
export function packText(text: string): string {
  const bytes = strToU8(text)
  const packed = deflateSync(bytes, { level: 9, mem: 12 })
  const out = new Uint8Array(4 + packed.length)
  new DataView(out.buffer).setUint32(0, fingerprint(bytes))
  out.set(packed, 4)
  return toBase64Url(out)
}

export function packSet(set: SetContent): string {
  // Never make a link that quietly leaves the images out.
  if (hasImages(set)) throw new Error('A set with images is shared as a file')
  // A flat list is much shorter than named fields.
  const flat = [version, set.title, set.subject, set.description, ...set.cards.flatMap((c) => [c.term, c.definition])]
  return packText(JSON.stringify(flat))
}

/** The set inside a link, or null when the link is damaged or is not one of ours. */
export function unpackSet(code: string): StudySet | null {
  try {
    // Chat apps sometimes glue a period or bracket to the end of a link.
    const bytes = fromBase64Url(code.replace(/[^\w-]+$/, ''))
    const mark = new DataView(bytes.buffer).getUint32(0)
    const unpacked = unpack(bytes.subarray(4))
    if (fingerprint(unpacked) !== mark) return null

    const flat: unknown = JSON.parse(strFromU8(unpacked))
    if (!Array.isArray(flat) || flat[0] !== version || flat.length < 6 || flat.length % 2 !== 0) return null
    const [, title, subject, description, ...sides] = flat
    const cards = []
    for (let i = 0; i < sides.length; i += 2)
      cards.push({ id: `c${i / 2 + 1}`, term: sides[i], definition: sides[i + 1] })
    const content = readContent({ title, subject, description, cards })
    // The same link always gets the same id, so progress is still there when it is reopened.
    return content && { id: `shared-${mark.toString(36)}`, ...content, createdAt: 0, updatedAt: 0 }
  } catch {
    return null
  }
}

/** `page` is the address of the site itself, without anything after #. */
export function linkFor(set: SetContent, page: string): string {
  return `${page}#/shared/${packSet(set)}`
}
