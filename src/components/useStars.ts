import { useState } from 'react'
import { loadStudyData, saveStudyData } from '../studyData'
import type { StudySet } from '../types'

/** Starred card ids for a set, remembered in this browser. */
export function useStars(set: StudySet) {
  const [stars, setStars] = useState<ReadonlySet<string>>(() => {
    const saved = loadStudyData('stars', set.id)
    const ids = new Set(Array.isArray(saved) ? saved : [])
    return new Set(set.cards.map((card) => card.id).filter((id) => ids.has(id)))
  })

  function toggle(id: string) {
    const next = new Set(stars)
    if (!next.delete(id)) next.add(id)
    setStars(next)
    saveStudyData('stars', set.id, [...next])
  }

  return { stars, toggle }
}
