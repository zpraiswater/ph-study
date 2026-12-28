import { useEffect, useState } from 'react'
import { Link, Outlet, useOutletContext, useParams } from 'react-router'
import { getSet } from '../storage'
import type { StudySet } from '../types'

export interface OpenSet {
  set: StudySet
  /** Address of the set's own page. Study modes sit below it. */
  base: string
  shared: boolean
}

/** For any page inside a set: the set it belongs to. */
export function useOpenSet(): OpenSet {
  return useOutletContext<OpenSet>()
}

/** Loads a set saved in this browser and hands it to the page inside. */
export function SavedSet() {
  const { id = '' } = useParams()
  const [loaded, setLoaded] = useState<{ id: string; set: StudySet | null }>()

  useEffect(() => {
    let current = true
    getSet(id).then((set) => current && setLoaded({ id, set }))
    return () => {
      current = false
    }
  }, [id])

  if (loaded?.id !== id) return null
  if (!loaded.set) {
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
  const context: OpenSet = { set: loaded.set, base: `/set/${id}`, shared: false }
  return <Outlet key={id} context={context} />
}
