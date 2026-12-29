import { useDeferredValue, useEffect, useMemo, useRef, useState, type ClipboardEvent, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { PdfSteps } from '../components/PdfSteps'
import { usePageTitle } from '../components/usePageTitle'
import { guessSeparator, parseImport, type Fix, type Separator, type SeparatorKind } from '../lib/importParser'
import { readPastedTable, tableCards, type PastedTable } from '../lib/pastedTable'
import { count, newId } from '../lib/text'
import type { SetContent } from '../types'

const separators: [SeparatorKind, string][] = [
  ['tab', 'Tab (Quizlet default)'],
  ['comma', 'Comma'],
  ['dash', 'Dash'],
  ['semicolon', 'Semicolon'],
  ['custom', 'Something else'],
]

/** A table read from the clipboard, with the same paste as plain text in case that is preferred. */
interface TablePaste {
  table: PastedTable
  plain: string
}

export function ImportPage() {
  usePageTitle('Import from Quizlet')
  const navigate = useNavigate()
  const [text, setText] = useState('')
  const [chosen, setChosen] = useState<Separator>()
  const [fixes, setFixes] = useState<ReadonlyMap<number, Fix>>(new Map())
  const [error, setError] = useState('')
  const [pasted, setPasted] = useState<TablePaste>()
  /** Row numbers of table headings the person put back. */
  const [restored, setRestored] = useState<ReadonlySet<number>>(new Set())
  const tableHeading = useRef<HTMLHeadingElement>(null)
  const problemsHeading = useRef<HTMLHeadingElement>(null)
  const box = useRef<HTMLTextAreaElement>(null)

  const settledText = useDeferredValue(text)
  const separator = useMemo(() => chosen ?? guessSeparator(settledText), [chosen, settledText])
  const { cards, problems, skipped } = useMemo(
    () =>
      pasted
        ? { cards: tableCards(pasted.table, restored), problems: [], skipped: [] }
        : parseImport(settledText, separator, fixes),
    [pasted, restored, settledText, separator, fixes],
  )
  const hasText = pasted !== undefined || settledText.trim() !== ''

  // The box goes away when a table takes its place, so move to what replaced it.
  useEffect(() => {
    if (pasted) tableHeading.current?.focus()
  }, [pasted])

  function paste(event: ClipboardEvent) {
    const table = readPastedTable(event.clipboardData.getData('text/html'))
    if (!table) return
    event.preventDefault()
    setPasted({ table, plain: event.clipboardData.getData('text/plain') })
    setRestored(new Set())
    setError('')
  }

  function leaveTable(nextText: string) {
    setPasted(undefined)
    setText(nextText)
    setFixes(new Map())
    setError('')
    // The box is back only after this update is on the page.
    requestAnimationFrame(() => box.current?.focus())
  }

  function toggleHeader(row: number) {
    const next = new Set(restored)
    if (!next.delete(row)) next.add(row)
    setRestored(next)
    setError('')
  }

  function chooseSeparator(next: Separator) {
    setChosen(next)
    setFixes(new Map())
    setError('')
  }

  function fix(lines: number[], choice: Fix | null) {
    const next = new Map(fixes)
    for (const line of lines) {
      if (choice) next.set(line, choice)
      else next.delete(line)
    }
    setFixes(next)
    setError('')
    problemsHeading.current?.focus()
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!hasText) {
      setError('The box is empty. Paste your set, then try again.')
      box.current?.focus()
    } else if (problems.length > 0) {
      setError(`Choose what to do with ${count(problems.length, 'line')} first.`)
      problemsHeading.current?.focus()
    } else if (cards.length === 0) {
      setError(
        pasted
          ? 'No cards were found. Clear the table and paste it again.'
          : 'No cards were found. Check the separator, or paste the set again.',
      )
    } else {
      const draft: SetContent = {
        title: '',
        subject: '',
        description: '',
        cards: cards.map(({ term, definition }) => ({ id: newId(), term, definition })),
      }
      navigate('/new', { state: { draft } })
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <h1>Import from Quizlet</h1>
      <div className={pasted ? undefined : 'import-top'}>
        <div>
          {pasted ? (
            <section className="pasted" aria-labelledby="pasted">
              <h2 id="pasted" ref={tableHeading} tabIndex={-1}>
                Table pasted
              </h2>
              <p>
                The first column is the term and the second is the definition. Check every definition before you share the
                set.
              </p>
              {pasted.table.extraColumns && <p>Columns after the second were left out.</p>}
              {pasted.table.extraText && <p>Text outside the table was left out.</p>}
              {text.trim() !== '' && <p>The text you had in the box is not included. It comes back if you clear the table.</p>}
              {pasted.table.rows.map(
                (row, i) =>
                  row.header && (
                    <div className="header-row" key={i}>
                      <p>
                        {restored.has(i + 1)
                          ? `Row ${i + 1} is included as a card: `
                          : `Row ${i + 1} looks like a heading, so it was skipped: `}
                        <strong dir="auto">
                          {row.term} / {row.definition}
                        </strong>
                      </p>
                      <button type="button" className="link" onClick={() => toggleHeader(i + 1)}>
                        {restored.has(i + 1) ? 'Skip it' : 'Put it back'}
                        <span className="visually-hidden">, row {i + 1}</span>
                      </button>
                    </div>
                  ),
              )}
              <div className="links">
                <button type="button" className="link" onClick={() => leaveTable(text)}>
                  Clear table
                </button>
                {pasted.plain.trim() !== '' && (
                  <button type="button" className="link" onClick={() => leaveTable(pasted.plain)}>
                    Use it as plain text instead
                  </button>
                )}
              </div>
            </section>
          ) : (
            <>
              <div className="field">
                <label htmlFor="paste">Paste your set or table here</label>
                <textarea
                  id="paste"
                  ref={box}
                  rows={12}
                  dir="auto"
                  spellCheck={false}
                  value={text}
                  onPaste={paste}
                  onChange={(e) => {
                    setText(e.target.value)
                    setFixes(new Map())
                    setError('')
                  }}
                />
              </div>
              <div className="separator">
                <div className="field">
                  <label htmlFor="separator">Between term and definition</label>
                  <select
                    id="separator"
                    value={separator.kind}
                    onChange={(e) => chooseSeparator({ kind: e.target.value as SeparatorKind, custom: separator.custom })}
                  >
                    {separators.map(([kind, name]) => (
                      <option key={kind} value={kind}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
                {separator.kind === 'custom' && (
                  <div className="field">
                    <label htmlFor="custom">Separator</label>
                    <input
                      id="custom"
                      value={separator.custom}
                      maxLength={10}
                      onChange={(e) => chooseSeparator({ kind: 'custom', custom: e.target.value })}
                    />
                  </div>
                )}
              </div>
            </>
          )}
        </div>
        {!pasted && (
          <div>
            <section aria-labelledby="how">
              <h2 id="how">How to copy a set</h2>
              <ol>
                <li>Open your set on the Quizlet website.</li>
                <li>Choose the More menu (three dots), then Export.</li>
                <li>Choose Copy text.</li>
                <li>Come back here and paste.</li>
              </ol>
              <p className="muted">Quizlet exports only sets you created yourself. Images are not included.</p>
            </section>
            <PdfSteps />
          </div>
        )}
      </div>

      <div role="status"><h2>{hasText ? `${count(cards.length, 'card')} found` : 'No text pasted yet'}</h2></div>

      {(problems.length > 0 || skipped.length > 0) && (
        <section className="problems" aria-labelledby="problems">
          <h3 id="problems" ref={problemsHeading} tabIndex={-1}>
            {problems.length > 0
              ? `${count(problems.length, 'line')} did not fit`
              : `${count(skipped.length, 'line')} left out`}
          </h3>
          {problems.length > 0 && (
            <p>There is no separator here. That usually means the definition above has a line break in it.</p>
          )}
          {problems.length > 1 && (
            <div className="links">
              {problems.every((p) => p.cardAbove) && (
                <button
                  type="button"
                  className="link"
                  onClick={() =>
                    fix(
                      problems.map((p) => p.line),
                      'join',
                    )
                  }
                >
                  Add all to the definitions above them
                </button>
              )}
              <button
                type="button"
                className="link"
                onClick={() =>
                  fix(
                    problems.map((p) => p.line),
                    'skip',
                  )
                }
              >
                Leave all out
              </button>
            </div>
          )}
          <ul className="rows">
            {problems.map((p) => (
              <li key={p.line}>
                <p>
                  <strong>Line {p.line}:</strong> <span dir="auto">{p.text}</span>
                </p>
                <div className="links">
                  {p.cardAbove && (
                    <button type="button" className="link" onClick={() => fix([p.line], 'join')}>
                      Add to the definition on line {p.cardAbove}
                    </button>
                  )}
                  <button
                    type="button"
                    className="link"
                    onClick={() => fix([p.line], 'card')}
                  >
                    Make a new card<span className="visually-hidden"> from line {p.line}</span>
                  </button>
                  <button
                    type="button"
                    className="link"
                    aria-label={`Leave out line ${p.line}`}
                    onClick={() => fix([p.line], 'skip')}
                  >
                    Leave out
                  </button>
                </div>
              </li>
            ))}
            {skipped.map((p) => (
              <li key={p.line}>
                <p>
                  <strong>Line {p.line}, left out:</strong> <span dir="auto">{p.text}</span>
                </p>
                <div className="links">
                  <button
                    type="button"
                    className="link"
                    aria-label={`Undo leaving out line ${p.line}`}
                    onClick={() => fix([p.line], null)}
                  >
                    Undo
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {cards.length > 0 && (
        <table className="preview">
          <caption className="visually-hidden">Preview of the cards found</caption>
          <thead>
            <tr>
              <th scope="col">{pasted ? 'Row' : 'Line'}</th>
              <th scope="col">Term</th>
              <th scope="col">Definition</th>
            </tr>
          </thead>
          <tbody>
            {cards.map((card) => (
              <tr key={card.line}>
                <td className="muted">{card.line}</td>
                <td dir="auto">{card.term}</td>
                <td>
                  <div dir="auto">{card.definition}</div>
                  {card.note && <div className="error">Check: {card.note}</div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div className="save-bar">
        <button className="button main">Continue</button>
        <span className="error" role="alert">
          {error}
        </span>
      </div>
    </form>
  )
}
