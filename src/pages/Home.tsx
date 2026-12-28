import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { usePageTitle } from '../components/usePageTitle'
import { count } from '../lib/text'
import { listSets } from '../storage'
import type { StudySet } from '../types'

export function Home() {
  usePageTitle('')
  const [sets, setSets] = useState<StudySet[]>()
  const [search, setSearch] = useState('')

  useEffect(() => {
    listSets().then(setSets)
  }, [])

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
          <Link className="button" to="/import">
            Import from Quizlet
          </Link>
          <Link className="button main" to="/new">
            New set
          </Link>
        </div>
      </div>
      {sets.length === 0 ? (
        <p>No sets are saved in this browser yet.</p>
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
                <span className="muted">{count(set.cards.length, 'term')}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}
