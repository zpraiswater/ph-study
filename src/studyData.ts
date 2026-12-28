// What a student does while studying: starred cards, Learn progress and best
// Match time. It stays in this browser and is never put in a link or a file.
import * as store from './lib/browserStore'

const names = ['stars', 'learn', 'match'] as const
type Name = (typeof names)[number]

const keyFor = (name: Name, setId: string) => `phstudy.${name}.${setId}`

export function loadStudyData(name: Name, setId: string): unknown {
  try {
    return JSON.parse(store.read(keyFor(name, setId)) ?? 'null')
  } catch {
    return null
  }
}

/** Returns false when the browser could not save it. Studying carries on either way. */
export function saveStudyData(name: Name, setId: string, value: unknown): boolean {
  try {
    store.write(keyFor(name, setId), JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export function clearStudyData(setId: string, only?: Name): void {
  for (const name of only ? [only] : names) store.remove(keyFor(name, setId))
}
