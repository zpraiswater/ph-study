import { useEffect, useState } from 'react'
import { Link, Outlet, useOutletContext, useParams } from 'react-router'
import { getSet } from '../storage'
import type { Card, StudySet } from '../types'

export interface OpenSet {
  set: StudySet
  /** Cards with both sides filled in. Study modes use these. */
  cards: Card[]
  /** How many cards were left out because a side is blank. */
  incomplete: number
  /** Address of the set's own page. Study modes sit below it. */
  base: string
  shared: boolean
}

/** For any page inside a set: the set it belongs to. */
export function useOpenSet(): OpenSet {
  return useOutletContext<OpenSet>()
}

export function openSet(set: StudySet, base: string, shared: boolean): OpenSet {
  const cards = set.cards.filter((card) => card.term.trim() && card.definition.trim())
  return { set, cards, incomplete: set.cards.length - cards.length, base, shared }
}

/** Loads a set saved in this browser and hands it to the page inside. */
export function SavedSet() {
  const { id = '' } = useParams()
  const [loaded, setLoaded] = useState<{ id: string; open: OpenSet | null }>()

  useEffect(() => {
    let current = true
    getSet(id).then((set) => current && setLoaded({ id, open: set && openSet(set, `/set/${id}`, false) }))
    return () => {
      current = false
    }
  }, [id])

  if (loaded?.id !== id) return null
  if (!loaded.open) {
    return (
      <>
        <h1>Set not found</h1>
        <p>This set is not saved in this browser. It may have been deleted, or made on another device.</p>
        <p>
          <Link to="/">Go to study sets</Link>
        </p>
      </>
    )
  }
  return <Outlet key={id} context={loaded.open} />
}
