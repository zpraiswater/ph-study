import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { FaceView } from '../components/Picture'
import { useOpenSet } from '../components/SetLoader'
import { usePageTitle } from '../components/usePageTitle'
import { face, undescribed } from '../lib/faces'
import { count, newId } from '../lib/text'
import { StorageError, deleteSet, saveSet } from '../storage'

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
  const justSaved = (useLocation().state as { saved?: boolean } | null)?.saved === true
  const undescribedImages = justSaved ? undescribed(set.cards) : 0
  const [askDelete, setAskDelete] = useState(false)
  const [saveError, setSaveError] = useState('')
  usePageTitle(set.title)

  async function saveCopy() {
    const now = Date.now()
    const copy = { ...set, id: newId(), createdAt: now, updatedAt: now }
    try {
      await saveSet(copy)
      navigate(`/set/${copy.id}`)
    } catch (problem) {
      setSaveError(problem instanceof StorageError ? problem.message : 'The copy could not be saved. Try again.')
    }
  }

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
      {undescribedImages > 0 && (
        <p>
          Saved. {count(undescribedImages, 'image')} {undescribedImages === 1 ? 'has' : 'have'} no description, so
          students who use a screen reader won't know what {undescribedImages === 1 ? 'it shows' : 'they show'}.{' '}
          <Link to={`${base}/edit`}>Add descriptions</Link>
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
      {shared && (
        <>
          <div className="links">
            <button className="button" onClick={saveCopy}>
              Save a copy
            </button>
            <span className="muted">You opened this set from a link. It is not saved in this browser.</span>
          </div>
          <p className="error" role="alert">
            {saveError}
          </p>
        </>
      )}
      {!shared && (
        <div className="links">
          <Link className="button" to={`${base}/share`}>
            Share
          </Link>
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
            <dt>
              <FaceView face={face(card, 'term')} size="thumb" zoom />
            </dt>
            <dd>
              <FaceView face={face(card, 'definition')} size="thumb" zoom />
            </dd>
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
          <p>“{set.title}” and its study progress will be removed from this browser. This can't be undone.</p>
        </ConfirmDialog>
      )}
    </>
  )
}
