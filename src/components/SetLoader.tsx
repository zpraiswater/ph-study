import { useEffect, useMemo, useState } from 'react'
import { Link, Outlet, useOutletContext, useParams } from 'react-router'
import { isComplete } from '../lib/faces'
import { readSetFile } from '../lib/setFile'
import { checkImages } from '../lib/imageFile'
import { unpackSet } from '../lib/shareLink'
import { loadSet, loadShared, type LoadedSet } from '../storage'
import { useAccount } from '../account'
import { Problem } from './Problem'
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
  /** How many images the server could not find. */
  missing?: number
  /** Shows a newly saved version of this set on the pages around the edit screen. */
  update?: (set: StudySet) => void
}

/** For any page inside a set: the set it belongs to. */
export function useOpenSet(): OpenSet {
  return useOutletContext<OpenSet>()
}

export function openSet(set: StudySet, base: string, shared: boolean, missing = 0): OpenSet {
  const cards = set.cards.filter(isComplete)
  return { set, cards, incomplete: set.cards.length - cards.length, base, shared, missing }
}

type Loading = { key: string; result: LoadedSet | null } | { key: string; error: unknown }

/** Loads a set and keeps track of what went wrong, with a way to try again. */
function useLoaded(key: string, load: (key: string) => Promise<LoadedSet | null>) {
  const [state, setState] = useState<Loading>()
  const [tries, setTries] = useState(0)

  useEffect(() => {
    let current = true
    load(key).then(
      (result) => current && setState({ key, result }),
      (error: unknown) => current && setState({ key, error }),
    )
    return () => {
      current = false
    }
  }, [key, load, tries])

  return {
    state: state?.key === key ? state : undefined,
    show: (result: LoadedSet) => setState({ key, result }),
    retry: () => {
      setState(undefined)
      setTries(tries + 1)
    },
  }
}

const opening = <p role="status">Opening the set…</p>

/** Loads one of the person's own sets and hands it to the page inside. */
export function SavedSet() {
  const { id = '' } = useParams()
  const { state, show, retry } = useLoaded(id, loadSet)
  const account = useAccount()

  if (!state) return opening
  if ('error' in state) return <Problem error={state.error} onRetry={retry} />
  if (!state.result) {
    return (
      <>
        <h1>Set not found</h1>
        {account.status === 'in' ? (
          <p>This set is not in your sets. It may have been deleted.</p>
        ) : (
          <p className="prose">
            This set is not saved in this browser. It may have been deleted, or made on another device. If you saved it
            while signed in, <Link to="/signin">sign in</Link> to open it.
          </p>
        )}
        <p>
          <Link to="/">Go to study sets</Link>
        </p>
      </>
    )
  }
  const base = `/set/${id}`
  const context: OpenSet = {
    ...openSet(state.result.set, base, false, state.result.missing),
    update: (set) => show({ set, missing: 0 }),
  }
  return <Outlet key={id} context={context} />
}

/** Opens a short link. The server decides whether the set is still shared. */
export function ShortLinkSet() {
  const { shareId = '' } = useParams()
  const { state, retry } = useLoaded(shareId, loadShared)
  const result = state && 'result' in state ? state.result : undefined
  const context = useMemo(
    () => result && openSet(result.set, `/s/${encodeURIComponent(shareId)}`, true, result.missing),
    [result, shareId],
  )

  if (!state) return opening
  if ('error' in state) return <Problem error={state.error} onRetry={retry} />
  if (!context) {
    return (
      <>
        <h1>This set is not shared</h1>
        <p className="prose">
          The link may be missing its last few characters, or the teacher may have stopped sharing the set. Ask for a
          new link.
        </p>
        <p>
          <Link to="/">Go to study sets</Link>
        </p>
      </>
    )
  }
  return <Outlet key={shareId} context={context} />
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
