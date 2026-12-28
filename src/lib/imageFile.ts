// Turns a teacher's picture into one small enough to save. Drawing it again
// from its pixels also leaves behind anything hidden in the file, such as where
// a photo was taken, and turns a moving GIF into its first picture.
import type { StudySet } from '../types'
import { imageField, sides } from './faces'
import { bytesOf, imageLimits, imageType, refusal } from './images'

export class ImageError extends Error {}

const unreadable = (name: string) =>
  new ImageError(`${name ? `“${name}”` : 'That image'} could not be opened. It may be damaged. Try another copy.`)

/** Draws the picture at its new size. Big photos are halved in steps, which keeps small labels sharp. */
function draw(picture: ImageBitmap): HTMLCanvasElement {
  const scale = Math.min(1, imageLimits.side / Math.max(picture.width, picture.height))
  const width = Math.max(1, Math.round(picture.width * scale))
  const height = Math.max(1, Math.round(picture.height * scale))
  let from: CanvasImageSource = picture
  let [w, h] = [picture.width, picture.height]
  for (;;) {
    const last = w <= width * 2 && h <= height * 2
    ;[w, h] = last ? [width, height] : [Math.ceil(w / 2), Math.ceil(h / 2)]
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const pen = canvas.getContext('2d')
    if (!pen) throw new Error('No canvas')
    pen.imageSmoothingQuality = 'high'
    pen.drawImage(from, 0, 0, w, h)
    if (last) return canvas
    from = canvas
  }
}

/** JPG has no transparency, so clear areas are filled with white, like the page behind them. */
function onWhite(canvas: HTMLCanvasElement): HTMLCanvasElement {
  const flat = document.createElement('canvas')
  flat.width = canvas.width
  flat.height = canvas.height
  const pen = flat.getContext('2d')!
  pen.fillStyle = '#fff'
  pen.fillRect(0, 0, flat.width, flat.height)
  pen.drawImage(canvas, 0, 0)
  return flat
}

const encode = (canvas: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob | null>((done) => canvas.toBlob(done, type, quality))

async function compress(canvas: HTMLCanvasElement): Promise<Blob> {
  // PNG keeps every pixel, so it is best for diagrams, which usually fit.
  const exact = await encode(canvas, 'image/png')
  if (exact && exact.size <= imageLimits.bytes) return exact

  // Some browsers can't write WebP and hand back a PNG instead. Those get a JPG.
  const probe = await encode(canvas, 'image/webp', 0.9)
  const type = probe?.type === 'image/webp' ? 'image/webp' : 'image/jpeg'
  const source = type === 'image/webp' ? canvas : onWhite(canvas)
  let best: Blob | null = null
  // Stops at 0.55 even if still too big. Below that, small labels blur.
  for (const quality of [0.9, 0.82, 0.74, 0.65, 0.55]) {
    best = await encode(source, type, quality)
    if (best && best.size <= imageLimits.bytes) break
  }
  if (!best) throw new Error('Could not encode')
  return best
}

function toDataAddress(blob: Blob): Promise<string> {
  return new Promise((done, fail) => {
    const reader = new FileReader()
    reader.onload = () => done(reader.result as string)
    reader.onerror = () => fail(reader.error)
    reader.readAsDataURL(blob)
  })
}

/** The picture as a data: address, ready to save. Throws ImageError with a message to show. */
export async function prepareImage(file: Blob, name = ''): Promise<string> {
  if (file.size > imageLimits.pickedBytes)
    throw new ImageError(`${name ? `“${name}”` : 'That image'} is too large to open. Choose one under 60 MB.`)
  let start: Uint8Array
  try {
    start = new Uint8Array(await file.slice(0, 1000).arrayBuffer())
  } catch {
    throw unreadable(name)
  }
  const type = imageType(start)
  if (!type) throw new ImageError(refusal(name, start))
  let picture: ImageBitmap | undefined
  try {
    // from-image turns a photo the right way up before it is drawn.
    picture = await createImageBitmap(file.slice(0, file.size, type), { imageOrientation: 'from-image' })
    return await toDataAddress(await compress(draw(picture)))
  } catch {
    throw unreadable(name)
  } finally {
    picture?.close()
  }
}

/** An image from a set file, or null when it can't really be opened. Any this site did not shrink is shrunk now. */
async function checkOne(data: string): Promise<string | null> {
  const bytes = bytesOf(data)
  const type = imageType(bytes)
  if (!type) return null
  const blob = new Blob([bytes], { type })
  try {
    const picture = await createImageBitmap(blob)
    const ready = type !== 'image/gif' && Math.max(picture.width, picture.height) <= imageLimits.side
    picture.close()
    return ready ? data : await prepareImage(blob)
  } catch {
    return null
  }
}

/** Opens every image in a set from outside, leaving out any that fail. */
export async function checkImages(set: StudySet): Promise<{ set: StudySet; removed: number }> {
  let removed = 0
  const cards = []
  for (const original of set.cards) {
    const card = { ...original }
    for (const side of sides) {
      const field = imageField(side)
      const image = card[field]
      if (!image) continue
      const data = await checkOne(image.data)
      if (data) card[field] = { ...image, data }
      else {
        delete card[field]
        removed++
      }
    }
    cards.push(card)
  }
  return { set: { ...set, cards }, removed }
}
