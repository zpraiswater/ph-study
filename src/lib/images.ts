// What counts as an image this site will show. The type is read from the
// picture's own first bytes, never from its name or from what a file claims.
import type { CardImage } from '../types'

export const imageLimits = {
  /** Longest side, in pixels. */
  side: 1000,
  /** Size aimed for when shrinking, in bytes. */
  bytes: 150_000,
  /** Largest picture a teacher can pick. */
  pickedBytes: 60_000_000,
  /** Longest data: address accepted from a file. */
  dataLength: 4_000_000,
  description: 300,
}

export type ImageType = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif'

/** For the file picker. */
export const acceptedImages = 'image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif'

export function imageType(bytes: Uint8Array): ImageType | null {
  const text = String.fromCharCode(...bytes.subarray(0, 16))
  if (text.startsWith('\xff\xd8\xff')) return 'image/jpeg'
  if (text.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png'
  if (text.startsWith('RIFF') && text.slice(8, 12) === 'WEBP') return 'image/webp'
  if (text.startsWith('GIF87a') || text.startsWith('GIF89a')) return 'image/gif'
  return null
}

/** Why a file can't be used, in words for the teacher. */
export function refusal(name: string, bytes: Uint8Array): string {
  const start = String.fromCharCode(...bytes.subarray(0, 1000))
  const shown = name ? `“${name}”` : 'That file'
  if (/^ftyp(hei|hev|mif1|msf1)/.test(start.slice(4, 12)))
    return `${shown} is an HEIC photo, which can't be used here. Save it as a JPG, then add that.`
  if (/\.svg$/i.test(name) || /<svg[\s>]/i.test(start))
    return `${shown} is an SVG file, which can't be used here. Save it as a PNG, then add that.`
  return `${shown} is not a JPG, PNG, WebP or GIF image. Choose one of those.`
}

export function bytesOf(data: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), (c) => c.charCodeAt(0))
}

/** True for a data: address that holds one of the allowed types and says so truthfully. */
export function isImageData(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > imageLimits.dataLength) return false
  const type = /^data:(image\/(?:jpeg|png|webp|gif));base64,/.exec(value)?.[1]
  if (!type) return false
  const body = value.slice(value.indexOf(',') + 1)
  if (body.length < 24 || body.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(body)) return false
  return imageType(bytesOf(body.slice(0, 24))) === type
}

export function sameImage(a?: CardImage, b?: CardImage): boolean {
  return a?.data === b?.data && a?.description === b?.description
}
