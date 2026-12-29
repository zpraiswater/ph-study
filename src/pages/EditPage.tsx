import { memo, useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link, useBlocker, useLocation, useNavigate } from 'react-router'
import { CardSide } from '../components/CardSide'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { download, setBlob } from '../components/download'
import { isStudent, useAccount } from '../account'
import { SignInAgain, isSignedOut } from '../components/Problem'
import { useOpenSet } from '../components/SetLoader'
import { usePageTitle } from '../components/usePageTitle'
import { face, imageField, isEmpty, sides, undescribed, type Side } from '../lib/faces'
import { fileNameFor } from '../lib/setFile'
import { count, newId } from '../lib/text'
import { limits } from '../lib/validate'
import { StorageError, saveSet } from '../storage'
import type { Card, CardImage, SetContent, StudySet } from '../types'

const blankCard = (): Card => ({ id: newId(), term: '', definition: '' })
const isBlank = (card: Card) => sides.every((side) => isEmpty(face(card, side)))

/** A new set, either empty or filled in by the import page. */
export function NewSetPage() {
  const { state } = useLocation()
  const [draft] = useState(() => (state as { draft?: SetContent } | null)?.draft)
  const [start] = useState<SetContent>(
    () => draft ?? { title: '', subject: '', description: '', cards: [blankCard(), blankCard(), blankCard()] },
  )
  return <SetForm heading="New set" start={start} imported={draft !== undefined} />
}

export function EditSetPage() {
  const { set, update } = useOpenSet()
  return <SetForm heading="Edit set" start={set} existing={set} onSaved={update} />
}

interface FormProps {
  heading: string
  start: SetContent
  existing?: StudySet
  imported?: boolean
  onSaved?: (set: StudySet) => void
}

type RowErrors = Record<string, { side: Side; text: string }>

function SetForm({ heading, start, existing, imported = false, onSaved }: FormProps) {
  usePageTitle(existing ? `Edit ${existing.title}` : heading)
  const navigate = useNavigate()
  const [title, setTitle] = useState(start.title)
  const [subject, setSubject] = useState(start.subject)
  const [description, setDescription] = useState(start.description)
  const [cards, setCards] = useState(start.cards)
  const [changed, setChanged] = useState(imported)
  const [titleError, setTitleError] = useState('')
  const [rowErrors, setRowErrors] = useState<RowErrors>({})
  const [saveError, setSaveError] = useState('')
  /** The set that could not be saved, so it can be downloaded instead of lost. */
  const [unsaved, setUnsaved] = useState<StudySet>()
  const student = isStudent(useAccount())
  const [signedOut, setSignedOut] = useState(false)
  const [saving, setSaving] = useState(false)
  /** Set once this page is left, so a slow save does not pull the person back. */
  const left = useRef(false)
  const [message, setMessage] = useState('')
  const preparing = useRef(0)
  const focusNext = useRef<string>(undefined)
  const saved = useRef(false)

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      changed && !saved.current && currentLocation.pathname !== nextLocation.pathname,
  )

  useEffect(() => {
    if (!changed) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [changed])

  useEffect(() => {
    left.current = false
    return () => {
      left.current = true
    }
  }, [])

  // Rows are added and moved in state, so focus follows after they are drawn.
  useEffect(() => {
    if (!focusNext.current) return
    document.getElementById(focusNext.current)?.focus()
    focusNext.current = undefined
  })

  // A picture dropped just outside a row would otherwise replace this page.
  useEffect(() => {
    const ignore = (event: DragEvent) => {
      if (event.dataTransfer?.types.includes('Files')) event.preventDefault()
    }
    window.addEventListener('dragover', ignore)
    window.addEventListener('drop', ignore)
    return () => {
      window.removeEventListener('dragover', ignore)
      window.removeEventListener('drop', ignore)
    }
  }, [])

  const change = useCallback((id: string, part: Partial<Card>) => {
    setChanged(true)
    setCards((all) => all.map((card) => (card.id === id ? { ...card, ...part } : card)))
    setRowErrors((all) => {
      if (!all[id]) return all
      const { [id]: _fixed, ...rest } = all
      return rest
    })
  }, [])

  const type = useCallback((id: string, side: Side, value: string) => change(id, { [side]: value }), [change])
  const setImage = useCallback(
    (id: string, side: Side, image: CardImage | undefined) => change(id, { [imageField(side)]: image }),
    [change],
  )
  const setBusy = useCallback((step: 1 | -1) => {
    preparing.current += step
  }, [])

  const addRow = useCallback(() => {
    const card = blankCard()
    setCards((all) => [...all, card])
    focusNext.current = `term-${card.id}`
  }, [])

  const move = useCallback((id: string, step: -1 | 1) => {
    setCards((all) => {
      const from = all.findIndex((card) => card.id === id)
      const to = from + step
      if (to < 0 || to >= all.length) return all
      const next = [...all]
      ;[next[from], next[to]] = [next[to], next[from]]
      return next
    })
    setChanged(true)
    focusNext.current = `${step < 0 ? 'up' : 'down'}-${id}`
  }, [])

  const removeRow = useCallback((id: string, position: number, neighbor: string | undefined) => {
    setCards((all) => all.filter((card) => card.id !== id))
    setChanged(true)
    setMessage(`Row ${position} deleted.`)
    focusNext.current = neighbor ? `term-${neighbor}` : 'add-row'
  }, [])

  async function save(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    setUnsaved(undefined)
    setSignedOut(false)
    if (preparing.current > 0) {
      setSaveError('An image is still being prepared. Wait a moment, then save again.')
      return
    }
    const kept = cards
      .filter((card) => !isBlank(card))
      .map((card) => ({ ...card, term: card.term.trim(), definition: card.definition.trim() }))

    const errors: RowErrors = {}
    let firstProblem = ''
    for (const card of kept) {
      const long = sides.find((side) => card[side].length > limits[side])
      if (isEmpty(face(card, 'term')))
        errors[card.id] = { side: 'term', text: 'Add text or an image for the term, or delete this row.' }
      else if (isEmpty(face(card, 'definition')))
        errors[card.id] = { side: 'definition', text: 'Add text or an image for the definition, or delete this row.' }
      else if (long) errors[card.id] = { side: long, text: `Shorten this ${long} to ${limits[long]} characters.` }
      else continue
      firstProblem ||= `${errors[card.id].side}-${card.id}`
    }
    const missingTitle = title.trim() ? '' : 'Type a title for this set.'
    setTitleError(missingTitle)
    setRowErrors(errors)

    const problems = Object.keys(errors).length
    if (missingTitle || problems) {
      setSaveError(
        [missingTitle, problems && `${count(problems, 'row')} ${problems === 1 ? 'needs' : 'need'} fixing.`]
          .filter(Boolean)
          .join(' '),
      )
      document.getElementById(missingTitle ? 'title' : firstProblem)?.focus()
      return
    }
    if (kept.length === 0) {
      setSaveError('Add at least one term and definition.')
      document.getElementById(cards[0] ? `term-${cards[0].id}` : 'add-row')?.focus()
      return
    }
    if (kept.length > limits.cards) {
      setSaveError(`A set can hold ${limits.cards} cards. This one has ${kept.length}. Split it into two sets.`)
      return
    }

    const now = Date.now()
    const set: StudySet = {
      id: existing?.id ?? newId(),
      title: title.trim(),
      subject: subject.trim(),
      description: description.trim(),
      cards: kept,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    }
    setSaveError('')
    setSaving(true)
    try {
      await saveSet(set)
      if (left.current) return
      saved.current = true
      onSaved?.(set)
      navigate(`/set/${set.id}`, { replace: true, state: { saved: true } })
    } catch (problem) {
      setSaveError(
        problem instanceof StorageError
          ? `${problem.message} Your work is still on this page.`
          : 'The set could not be saved. Try again.',
      )
      setUnsaved(set)
      setSignedOut(isSignedOut(problem))
      setSaving(false)
    }
  }

  const filled = cards.filter((card) => !isBlank(card)).length
  const noDescription = undescribed(cards)

  return (
    <form onSubmit={save} noValidate>
      {/* Nothing can change while it is being sent, or the change would be lost. */}
      <div inert={saving}>
        <h1>{heading}</h1>
        {!existing && !imported && (
          <p>
            <Link to="/import">Import from Quizlet</Link>
          </p>
        )}
        {student && <p>Don't put names or other personal information in your sets.</p>}
        {imported && <p>Name the set and check the cards, then save. You can add images to each card below.</p>}

        <div className="set-details">
          <div className="field">
            <label htmlFor="title">Title</label>
            <input
              id="title"
              dir="auto"
              value={title}
              maxLength={limits.title}
              aria-invalid={titleError !== ''}
              aria-describedby={titleError ? 'title-error' : undefined}
              onChange={(e) => {
                setTitle(e.target.value)
                setTitleError('')
                setChanged(true)
              }}
            />
            {titleError && (
              <p id="title-error" className="error">
                {titleError}
              </p>
            )}
          </div>
          <div className="field">
            <label htmlFor="subject">Subject (optional)</label>
            <input
              id="subject"
              dir="auto"
              value={subject}
              maxLength={limits.subject}
              onChange={(e) => {
                setSubject(e.target.value)
                setChanged(true)
              }}
            />
          </div>
          <div className="field wide">
            <label htmlFor="description">Description (optional)</label>
            <textarea
              id="description"
              dir="auto"
              rows={2}
              value={description}
              maxLength={limits.description}
              onChange={(e) => {
                setDescription(e.target.value)
                setChanged(true)
              }}
            />
          </div>
        </div>

        <h2>Terms and definitions</h2>
        <p className="muted">
          For a picture, choose Add image, or paste or drop one onto a term or definition. JPG, PNG, WebP and GIF work.
        </p>
        <ol className="rows card-rows">
          {cards.map((card, i) => (
            <CardRow
              key={card.id}
              card={card}
              position={i + 1}
              isLast={i === cards.length - 1}
              neighbor={(cards[i + 1] ?? cards[i - 1])?.id}
              error={rowErrors[card.id]}
              onType={type}
              onImage={setImage}
              onBusy={setBusy}
              onAdd={addRow}
              onMove={move}
              onRemove={removeRow}
            />
          ))}
        </ol>
        <div className="actions">
          <button id="add-row" type="button" className="button" onClick={addRow}>
            Add row
          </button>
        </div>
        <p className="visually-hidden" role="status">
          {message}
        </p>
      </div>

      <div className="save-bar">
        <button className="button main" aria-disabled={saving}>
          {saving ? 'Saving…' : 'Save set'}
        </button>
        <Link to={existing ? `/set/${existing.id}` : '/'}>Cancel</Link>
        <span className="muted">
          {count(filled, 'term')}
          {noDescription > 0 && `, ${count(noDescription, 'image')} without a description`}
        </span>
        <span className="error" role="alert">
          {saveError}
        </span>
        {signedOut && <SignInAgain />}
        {unsaved && (
          <button
            type="button"
            className="link"
            onClick={() => download(fileNameFor(unsaved.title), setBlob([unsaved]))}
          >
            Download this set as a file
          </button>
        )}
      </div>

      {blocker.state === 'blocked' && (
        <ConfirmDialog
          title="Leave without saving?"
          confirmLabel="Leave"
          cancelLabel="Keep editing"
          onConfirm={() => blocker.proceed()}
          onCancel={() => blocker.reset()}
        >
          <p>Your changes to this set have not been saved.</p>
        </ConfirmDialog>
      )}
    </form>
  )
}

interface RowProps {
  card: Card
  position: number
  isLast: boolean
  neighbor: string | undefined
  error: RowErrors[string] | undefined
  onType: (id: string, side: Side, value: string) => void
  onImage: (id: string, side: Side, image: CardImage | undefined) => void
  onBusy: (change: 1 | -1) => void
  onAdd: () => void
  onMove: (id: string, step: -1 | 1) => void
  onRemove: (id: string, position: number, neighbor: string | undefined) => void
}

const CardRow = memo(function CardRow(props: RowProps) {
  const { card, position, isLast, neighbor, error, onType, onImage, onBusy, onAdd, onMove, onRemove } = props

  // A blank last row lets Tab move on, so the keyboard never gets stuck here.
  function tabFromDefinition(event: KeyboardEvent) {
    if (event.key === 'Tab' && !event.shiftKey && isLast && !isBlank(card)) {
      event.preventDefault()
      onAdd()
    }
  }

  const errorId = `error-${card.id}`
  const field = (side: Side) => ({
    cardId: card.id,
    side,
    position,
    text: card[side],
    image: card[imageField(side)],
    errorId: error?.side === side ? errorId : undefined,
    onType,
    onImage,
    onBusy,
  })

  return (
    <li>
      <span className="row-number muted" aria-hidden="true">
        {position}
      </span>
      <CardSide {...field('term')} />
      <CardSide {...field('definition')} onKeyDown={tabFromDefinition} />
      <div className="row-buttons">
        <button
          type="button"
          id={`up-${card.id}`}
          className="link"
          aria-label={`Move row ${position} up`}
          onClick={() => onMove(card.id, -1)}
        >
          Up
        </button>
        <button
          type="button"
          id={`down-${card.id}`}
          className="link"
          aria-label={`Move row ${position} down`}
          onClick={() => onMove(card.id, 1)}
        >
          Down
        </button>
        <button
          type="button"
          className="link"
          aria-label={`Delete row ${position}`}
          onClick={() => onRemove(card.id, position, neighbor)}
        >
          Delete
        </button>
      </div>
      {error && (
        <p id={errorId} className="error row-error">
          {error.text}
        </p>
      )}
    </li>
  )
})
