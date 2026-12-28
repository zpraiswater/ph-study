import { writeSetFile } from '../lib/setFile'
import type { StudySet } from '../types'

export function setBlob(sets: StudySet[]): Blob {
  return new Blob([writeSetFile(sets)], { type: 'application/json' })
}

export function download(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
