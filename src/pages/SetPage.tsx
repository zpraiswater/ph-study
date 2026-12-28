import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { useOpenSet } from '../components/SetLoader'
import { usePageTitle } from '../components/usePageTitle'
import { count } from '../lib/text'
import { deleteSet } from '../storage'

/** Study modes in the order they are shown. Only modes that exist belong here. */
const modes: { path: string; name: string }[] = [
  { path: 'flashcards', name: 'Flashcards' },
  { path: 'learn', name: 'Learn' },
  { path: 'test', name: 'Practice test' },
  { path: 'match', name: 'Match' },
]

export function SetPage() {
  const { set, cards, base, shared } = useOpenSet()
  const navigate = useNavigate()
  const [askDelete, setAskDelete] = useState(false)
  usePageTitle(set.title)

  return (
    <>
      <h1 dir="auto">{set.title}</h1>
      {set.subject && (
        <p className="muted" dir="auto">
          {set.subject}
        </p>
      )}
      {set.description && (
        <p className="prose" dir="auto">
          {set.description}
        </p>
      )}
      {cards.length > 0 && (
        <div className="actions">
          {modes.map((mode, i) => (
            <Link key={mode.path} className={i === 0 ? 'button main' : 'button'} to={`${base}/${mode.path}`}>
              {mode.name}
            </Link>
          ))}
        </div>
      )}
      {!shared && (
        <div className="links">
          <Link to={`${base}/edit`}>Edit set</Link>
          <button className="link" onClick={() => setAskDelete(true)}>
            Delete set
          </button>
        </div>
      )}

      <h2>{count(set.cards.length, 'term')}</h2>
      <dl className="rows terms">
        {set.cards.map((card) => (
          <div key={card.id}>
            <dt dir="auto">{card.term}</dt>
            <dd dir="auto">{card.definition}</dd>
          </div>
        ))}
      </dl>

      {askDelete && (
        <ConfirmDialog
          title="Delete this set?"
          confirmLabel="Delete set"
          cancelLabel="Keep set"
          onCancel={() => setAskDelete(false)}
          onConfirm={() => deleteSet(set.id).then(() => navigate('/', { replace: true }))}
        >
          <p>
            “{set.title}” and its study progress will be removed from this browser. This can't be undone.
          </p>
        </ConfirmDialog>
      )}
    </>
  )
}
