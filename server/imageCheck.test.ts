import { describe, expect, it } from 'vitest'
import { checkImage, maxImageBytes } from './imageCheck'
import { samples } from './testImages'

describe('uploaded images', () => {
  it.each(Object.entries(samples))('accepts a real %s', (type, image) => expect(checkImage(image)).toBe(type))

  it.each(Object.entries(samples))('refuses a %s that is cut short or has something added', (_, image) => {
    expect(checkImage(image.subarray(0, image.length - 6))).toBeNull()
    expect(checkImage(Buffer.concat([image, Buffer.from('<script>alert(1)</script>')]))).toBeNull()
  })

  it('refuses anything else', () => {
    const png = samples['image/png']
    const text = (value: string) => Buffer.from(value.padEnd(100))
    expect(checkImage(text('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull()
    expect(checkImage(text('GIF89a'))).toBeNull()
    expect(checkImage(text('<html>'))).toBeNull()
    expect(checkImage(Buffer.alloc(0))).toBeNull()
    expect(checkImage(Buffer.concat([png.subarray(0, 8), text('<script>')]))).toBeNull()
    expect(checkImage(Buffer.concat([png, Buffer.alloc(maxImageBytes)]))).toBeNull()
    const huge = Buffer.from(png)
    huge.writeUInt32BE(50_000, 16)
    expect(checkImage(huge)).toBeNull()
  })
})
