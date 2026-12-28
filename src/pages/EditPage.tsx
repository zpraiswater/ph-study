import { memo, useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link, useBlocker, useLocation, useNavigate } from 'react-router'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { useOpenSet } from '../components/SetLoader'
import { usePageTitle } from '../components/usePageTitle'
import { count, newId } from '../lib/text'
import { limits } from '../lib/validate'
import { StorageError, saveSet } from '../storage'
import type { Card, SetContent, StudySet } from '../types'

const blankCard = (): Card => ({ id: newId(), term: '', definition: '' })
const isBlank = (card: Card) => !card.term.trim() && !card.definition.trim()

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
  const { set } = useOpenSet()
  return <SetForm heading="Edit set" start={set} existing={set} />
}

interface FormProps {
  heading: string
  start: SetContent
  existing?: StudySet
  imported?: boolean
}

type RowErrors = Record<string, { side: 'term' | 'definition'; text: string }>

function SetForm({ heading, start, existing, imported = false }: FormProps) {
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
  const [message, setMessage] = useState('')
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

  // Rows are added and moved in state, so focus follows after they are drawn.
  useEffect(() => {
    if (!focusNext.current) return
    document.getElementById(focusNext.current)?.focus()
    focusNext.current = undefined
  })

  const type = useCallback((id: string, side: 'term' | 'definition', value: string) => {
    setChanged(true)
    setCards((all) => all.map((card) => (card.id === id ? { ...card, [side]: value } : card)))
    setRowErrors((all) => {
      if (!all[id]) return all
      const { [id]: _fixed, ...rest } = all
      return rest
    })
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
    const kept = cards
      .filter((card) => !isBlank(card))
      .map((card) => ({ ...card, term: card.term.trim(), definition: card.definition.trim() }))

    const errors: RowErrors = {}
    let firstProblem = ''
    for (const card of kept) {
      const long = (['term', 'definition'] as const).find((side) => card[side].length > limits[side])
      if (!card.term) errors[card.id] = { side: 'term', text: 'Add a term, or clear the definition.' }
      else if (!card.definition) errors[card.id] = { side: 'definition', text: 'Add a definition, or clear the term.' }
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
    try {
      await saveSet(set)
      saved.current = true
      navigate(`/set/${set.id}`, { replace: true })
    } catch (problem) {
      setSaveError(problem instanceof StorageError ? problem.message : 'The set could not be saved. Try again.')
    }
  }

  const filled = cards.filter((card) => !isBlank(card)).length

  return (
    <form onSubmit={save} noValidate>
      <h1>{heading}</h1>
      {!existing && !imported && (
        <p>
          <Link to="/import">Import from Quizlet</Link>
        </p>
      )}
      {imported && <p>Name the set and check the cards, then save.</p>}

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

      <div className="save-bar">
        <button className="button main">Save set</button>
        <Link to={existing ? `/set/${existing.id}` : '/'}>Cancel</Link>
        <span className="muted">{count(filled, 'term')}</span>
        <span className="error" role="alert">
          {saveError}
        </span>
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
  onType: (id: string, side: 'term' | 'definition', value: string) => void
  onAdd: () => void
  onMove: (id: string, step: -1 | 1) => void
  onRemove: (id: string, position: number, neighbor: string | undefined) => void
}

const CardRow = memo(function CardRow(props: RowProps) {
  const { card, position, isLast, neighbor, error, onType, onAdd, onMove, onRemove } = props

  // A blank last row lets Tab move on, so the keyboard never gets stuck here.
  function tabFromDefinition(event: KeyboardEvent) {
    if (event.key === 'Tab' && !event.shiftKey && isLast && !isBlank(card)) {
      event.preventDefault()
      onAdd()
    }
  }

  const errorId = `error-${card.id}`
  const field = (side: 'term' | 'definition') => ({
    id: `${side}-${card.id}`,
    dir: 'auto',
    rows: 1,
    value: card[side],
    'aria-invalid': error?.side === side,
    'aria-describedby': error?.side === side ? errorId : undefined,
  })

  return (
    <li>
      <span className="row-number muted" aria-hidden="true">
        {position}
      </span>
      <div>
        <label htmlFor={`term-${card.id}`}>
          Term<span className="visually-hidden"> {position}</span>
        </label>
        <textarea {...field('term')} onChange={(e) => onType(card.id, 'term', e.target.value)} />
      </div>
      <div>
        <label htmlFor={`definition-${card.id}`}>
          Definition<span className="visually-hidden"> {position}</span>
        </label>
        <textarea
          {...field('definition')}
          onChange={(e) => onType(card.id, 'definition', e.target.value)}
          onKeyDown={tabFromDefinition}
        />
      </div>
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
