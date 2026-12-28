import { expect, it } from 'vitest'
import { readSetFile } from './lib/setFile'

// Stops the site from being published with a built-in set that would not open.
const files = import.meta.glob<string>('../public/sets/*.json', { query: '?raw', import: 'default', eager: true })

it('every file in public/sets is a set file with a name that works in a link', () => {
  for (const [path, text] of Object.entries(files)) {
    const name = path.split('/').at(-1)!
    expect(name, 'Use small letters, numbers and dashes, such as cell-parts.json').toMatch(/^[a-z0-9-]+\.json$/)
    const contents = readSetFile(text)
    expect(contents?.sets, `${name} should hold exactly one set`).toHaveLength(1)
    expect(contents, `${name} is damaged`).toMatchObject({ damaged: 0, badImages: 0 })
  }
})
