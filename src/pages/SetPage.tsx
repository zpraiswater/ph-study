import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { isStudent, useAccount } from '../account'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { FaceView } from '../components/Picture'
import { messageOf } from '../components/Problem'
import { useOpenSet } from '../components/SetLoader'
import { usePageTitle } from '../components/usePageTitle'
import { face, undescribed } from '../lib/faces'
import { count, newId } from '../lib/text'
import { deleteSet, saveSet, startSharing } from '../storage'

/** Study modes in the order they are shown. Only modes that exist belong here. */
const modes: { path: string; name: string }[] = [
  { path: 'flashcards', name: 'Flashcards' },
  { path: 'learn', name: 'Learn' },
  { path: 'test', name: 'Practice test' },
  { path: 'match', name: 'Match' },
]

export function SetPage() {
  const { set, cards, base, shared, missing = 0 } = useOpenSet()
  const navigate = useNavigate()
  const justSaved = (useLocation().state as { saved?: boolean } | null)?.saved === true
  const undescribedImages = justSaved ? undescribed(set.cards) : 0
  const account = useAccount()
  const signedIn = account.status === 'in'
  const student = isStudent(account)
  const { shareId } = useParams()
  const [busy, setBusy] = useState(false)
  const [askDelete, setAskDelete] = useState(false)
  const [saveError, setSaveError] = useState('')
  usePageTitle(set.title)

  async function saveCopy() {
    if (busy) return
    setBusy(true)
    setSaveError('')
    const now = Date.now()
    const copy = { ...set, id: newId(), createdAt: now, updatedAt: now }
    try {
      await saveSet(copy)
      navigate(`/set/${copy.id}`)
    } catch (problem) {
      setSaveError(messageOf(problem, 'The copy could not be saved. Try again.'))
      setBusy(false)
    }
  }

  async function share() {
    // Signed out, the set goes in a long link or a file, made on the next page.
    if (!signedIn) return navigate(`${base}/share`)
    if (busy) return
    setBusy(true)
    setSaveError('')
    try {
      await startSharing(set.id)
      navigate(`${base}/share`)
    } catch (problem) {
      setSaveError(messageOf(problem))
      setBusy(false)
    }
  }

  async function remove() {
    setAskDelete(false)
    setSaveError('')
    try {
      await deleteSet(set.id)
      navigate('/', { replace: true })
    } catch (problem) {
      setSaveError(`The set was not deleted. ${messageOf(problem)}`)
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
        <nav className="modes" aria-labelledby="modes-label">
          <p id="modes-label" className="label">
            Choose how to study
          </p>
          <div className="actions">
            {modes.map((mode) => (
              <Link key={mode.path} className="button" to={`${base}/${mode.path}`}>
                {mode.name}
              </Link>
            ))}
          </div>
        </nav>
      )}
      {shared && (
        <>
          <div className="links">
            <button className="button" onClick={saveCopy}>
              {busy ? 'Saving…' : student ? 'Save to my sets' : 'Save a copy'}
            </button>
            {shareId && account.status === 'out' ? (
              <span>
                A copy stays in this browser only. To open your sets on any device,{' '}
                <Link to={`${base}/keep`}>get a save code</Link> or <Link to="/signin?with=code">use the one you have</Link>.
              </span>
            ) : (
              <span className="muted">
                You opened this set from a link. It is not saved in {signedIn ? 'your sets' : 'this browser'}.
              </span>
            )}
          </div>
        </>
      )}
      {!shared && (
        <div className="links">
          {!student && (
            <button className="button" onClick={share}>
              Share
            </button>
          )}
          <Link to={`${base}/edit`}>Edit set</Link>
          <button className="link" onClick={() => setAskDelete(true)}>
            Delete set
          </button>
        </div>
      )}

      <p className="error" role="alert">
        {saveError}
      </p>
      {missing > 0 && (
        <p className="error">
          {count(missing, 'image')} could not be found on the server, so {missing === 1 ? 'it is' : 'they are'} not
          shown.
        </p>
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
          onConfirm={remove}
        >
          <p>
            {signedIn
              ? `“${set.title}” and its images will be deleted${student ? '.' : ', and its share link will stop working.'}`
              : `“${set.title}” and its study progress will be removed from this browser.`}{' '}
            This can't be undone.
          </p>
        </ConfirmDialog>
      )}
    </>
  )
}
