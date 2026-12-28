import { useEffect, useMemo, useState } from 'react'
import { Link, Outlet, useOutletContext, useParams } from 'react-router'
import { isComplete } from '../lib/faces'
import { readSetFile } from '../lib/setFile'
import { checkImages } from '../lib/imageFile'
import { unpackSet } from '../lib/shareLink'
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
  /** Shows a newly saved version of this set on the pages around the edit screen. */
  update?: (set: StudySet) => void
}

/** For any page inside a set: the set it belongs to. */
export function useOpenSet(): OpenSet {
  return useOutletContext<OpenSet>()
}

export function openSet(set: StudySet, base: string, shared: boolean): OpenSet {
  const cards = set.cards.filter(isComplete)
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
  const base = `/set/${id}`
  const context: OpenSet = {
    ...loaded.open,
    update: (set) => setLoaded({ id, open: openSet(set, base, false) }),
  }
  return <Outlet key={id} context={context} />
}

/** Opens the set packed inside a share link. Nothing is saved unless the person saves a copy. */
export function SharedSet() {
  const { code = '' } = useParams()
  const open = useMemo(() => {
    const set = unpackSet(code)
    return set && openSet(set, `/shared/${code}`, true)
  }, [code])

  if (!open) {
    return (
      <>
        <h1>This link is damaged</h1>
        <p className="prose">
          Part of the link is missing or changed, so the set can't be opened. This often happens when an email or chat
          app cuts a long link short. Ask the sender to copy the link again, or to send a set file.
        </p>
        <p>
          <Link to="/">Go to study sets</Link>
        </p>
      </>
    )
  }
  return <Outlet key={code} context={open} />
}

type BuiltIn = { name: string } & ({ open: OpenSet } | { problem: 'missing' | 'failed' })

async function fetchBuiltIn(name: string): Promise<BuiltIn> {
  const file = encodeURIComponent(name)
  let text: string
  try {
    // Asks the host each time whether the file has changed.
    const response = await fetch(`sets/${file}.json`, { cache: 'no-cache' })
    if (response.status === 404) return { name, problem: 'missing' }
    if (!response.ok) return { name, problem: 'failed' }
    text = await response.text()
  } catch {
    return { name, problem: 'failed' }
  }
  // Some hosts send the home page instead of an error when a file is missing.
  const found = readSetFile(text)?.sets[0]
  if (!found) return { name, problem: 'missing' }
  const { set } = await checkImages(found)
  // The id comes from the link, so progress is kept when the set is updated.
  return { name, open: openSet({ ...set, id: `builtin-${name}` }, `/sets/${file}`, true) }
}

/** Opens a set file that was published with the site, from public/sets. */
export function BuiltInSet() {
  const { name = '' } = useParams()
  const [loaded, setLoaded] = useState<BuiltIn>()

  useEffect(() => {
    let current = true
    fetchBuiltIn(name).then((result) => current && setLoaded(result))
    return () => {
      current = false
    }
  }, [name])

  if (loaded?.name !== name) return <p role="status">Opening the set…</p>
  if ('problem' in loaded) {
    return (
      <>
        <h1>{loaded.problem === 'missing' ? 'Set not found' : 'The set could not be loaded'}</h1>
        <p className="prose">
          {loaded.problem === 'missing'
            ? 'There is no set at this address. Check the link for typing mistakes, including capital letters.'
            : 'Check your internet connection, then reload this page.'}
        </p>
        <p>
          <Link to="/">Go to study sets</Link>
        </p>
      </>
    )
  }
  return <Outlet key={name} context={loaded.open} />
}
