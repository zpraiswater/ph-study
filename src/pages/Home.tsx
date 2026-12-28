import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useAccount } from '../account'
import { markHandled, setsToOffer } from '../components/browserOffer'
import { OpenSetFile, ReportLines, type Report } from '../components/OpenSetFile'
import { Problem } from '../components/Problem'
import { usePageTitle } from '../components/usePageTitle'
import { count } from '../lib/text'
import { listSets } from '../storage'
import type { SetSummary } from '../types'

export function Home() {
  usePageTitle('')
  const [sets, setSets] = useState<SetSummary[]>()
  const [search, setSearch] = useState('')
  const [report, setReport] = useState<Report>()
  const [error, setError] = useState<unknown>()
  const [tries, setTries] = useState(0)
  const [offer, setOffer] = useState<string[]>([])
  const state = useAccount()
  const account = state.status === 'in' ? state.account.id : ''

  useEffect(() => {
    let current = true
    listSets().then(
      (found) => {
        if (!current) return
        setSets(found)
        setError(undefined)
      },
      (problem: unknown) => current && setError(problem),
    )
    return () => {
      current = false
    }
    // Again after a file is opened, to show what it added.
  }, [report, account, tries])

  useEffect(() => {
    if (!account) return setOffer([])
    let current = true
    setsToOffer(account).then((found) => current && setOffer(found.map((set) => set.id)))
    return () => {
      current = false
    }
  }, [account])

  if (error) return <Problem error={error} onRetry={() => setTries(tries + 1)} />
  if (!sets) return null

  const words = search.toLowerCase().split(/\s+/).filter(Boolean)
  const found = sets.filter((set) => {
    const text = `${set.title} ${set.subject} ${set.description}`.toLowerCase()
    return words.every((word) => text.includes(word))
  })

  return (
    <>
      <div className="title-row">
        <h1>Study sets</h1>
        <div className="actions">
          <OpenSetFile onReport={setReport} />
          <Link className="button" to="/import">
            Import from Quizlet
          </Link>
          <Link className="button main" to="/new">
            New set
          </Link>
        </div>
      </div>
      <ReportLines report={report} />
      {offer.length > 0 && (
        <p className="offer">
          {count(offer.length, 'set')} saved in this browser {offer.length === 1 ? 'is' : 'are'} not in your account.{' '}
          <Link to="/copy">Copy to my account</Link>{' '}
          <button
            className="link"
            onClick={() => {
              markHandled(account, offer)
              setOffer([])
            }}
          >
            Don't ask again
          </button>
        </p>
      )}
      {sets.length === 0 ? (
        <p>{account ? 'No sets are in your account yet.' : 'No sets are saved in this browser yet.'}</p>
      ) : (
        <>
          <div className="field search">
            <label htmlFor="search">Search sets</label>
            <input id="search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <p className="muted" role="status">
            {words.length > 0 && (found.length ? `${count(found.length, 'set')} found` : 'No sets match that search.')}
          </p>
          <ul className="rows">
            {found.map((set) => (
              <li key={set.id} className="set-row">
                <Link to={`/set/${set.id}`} dir="auto">
                  {set.title}
                </Link>
                <span className="muted" dir="auto">
                  {set.subject}
                </span>
                <span className="muted">{count(set.count, 'term')}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}
