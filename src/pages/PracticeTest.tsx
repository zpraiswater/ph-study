import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { Link } from 'react-router'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { ModeHeading } from '../components/ModeHeading'
import { PrintSheet } from '../components/PrintSheet'
import { useOpenSet } from '../components/SetLoader'
import {
  blanks,
  buildTest,
  gradeTest,
  letter,
  missedQuestions,
  possibleTypes,
  typeNames,
  type Answers,
  type Question,
  type QuestionType,
} from '../lib/practiceTest'
import { count } from '../lib/text'

export function PracticeTest() {
  const { cards } = useOpenSet()
  const possible = useMemo(() => possibleTypes(cards), [cards])
  const [size, setSize] = useState(String(Math.min(cards.length, 20)))
  const [types, setTypes] = useState<QuestionType[]>(possible)
  const [questions, setQuestions] = useState<Question[]>()
  const [answers, setAnswers] = useState<Answers>({})
  const [checked, setChecked] = useState(false)
  const [attempt, setAttempt] = useState(0)

  function begin(next: Question[] | undefined) {
    setQuestions(next)
    setAnswers({})
    setChecked(false)
    setAttempt(attempt + 1)
    window.scrollTo(0, 0)
  }

  return (
    <>
      <ModeHeading mode="Practice test" />
      {!questions ? (
        <Options
          possible={possible}
          size={size}
          types={types}
          onSize={setSize}
          onTypes={setTypes}
          onStart={(n) => begin(buildTest(cards, n, types))}
        />
      ) : checked ? (
        <Results
          questions={questions}
          answers={answers}
          onRetake={() => begin(missedQuestions(questions, gradeTest(questions, answers)))}
          onNew={() => begin(undefined)}
        />
      ) : (
        <Sheet
          key={attempt}
          questions={questions}
          answers={answers}
          onAnswer={(id, value) => setAnswers((all) => ({ ...all, [id]: value }))}
          onCheck={() => {
            setChecked(true)
            window.scrollTo(0, 0)
          }}
        />
      )}
    </>
  )
}

interface OptionsProps {
  possible: QuestionType[]
  size: string
  types: QuestionType[]
  onSize: (size: string) => void
  onTypes: (types: QuestionType[]) => void
  onStart: (size: number) => void
}

function Options({ possible, size, types, onSize, onTypes, onStart }: OptionsProps) {
  const { cards } = useOpenSet()
  const [error, setError] = useState<{ on: 'size' | 'types'; text: string }>()

  function submit(event: FormEvent) {
    event.preventDefault()
    const n = Number(size)
    if (!Number.isInteger(n) || n < 1 || n > cards.length) {
      setError({ on: 'size', text: `Type a number from 1 to ${cards.length}.` })
      document.getElementById('size')?.focus()
    } else if (types.length === 0) {
      setError({ on: 'types', text: 'Choose at least one type of question.' })
      document.getElementById(`type-${possible[0]}`)?.focus()
    } else onStart(n)
  }

  if (cards.length === 0) return <p>This set has no complete cards to study.</p>
  return (
    <form onSubmit={submit} noValidate>
      <div className="field size">
        <label htmlFor="size">Number of questions (up to {cards.length})</label>
        <input
          id="size"
          type="number"
          inputMode="numeric"
          min={1}
          max={cards.length}
          value={size}
          aria-invalid={error?.on === 'size'}
          aria-describedby="option-error"
          onChange={(e) => {
            onSize(e.target.value)
            setError(undefined)
          }}
        />
      </div>
      <fieldset aria-describedby="option-error">
        <legend className="label">Types of question</legend>
        {possible.map((type) => (
          <label key={type} className="check">
            <input
              id={`type-${type}`}
              type="checkbox"
              checked={types.includes(type)}
              onChange={(e) => {
                onTypes(e.target.checked ? [...types, type] : types.filter((t) => t !== type))
                setError(undefined)
              }}
            />
            {typeNames[type]}
          </label>
        ))}
      </fieldset>
      <p id="option-error" className="error" role="alert">
        {error?.text}
      </p>
      <div className="actions">
        <button className="button main">Make test</button>
      </div>
    </form>
  )
}

interface SheetProps {
  questions: Question[]
  answers: Answers
  onAnswer: (id: string, value: string) => void
  onCheck: () => void
}

function Sheet({ questions, answers, onAnswer, onCheck }: SheetProps) {
  const { set } = useOpenSet()
  const [askBlank, setAskBlank] = useState(false)
  const [printKey, setPrintKey] = useState(false)
  const ids = blanks(questions)
  const empty = ids.filter((id) => !answers[id]?.trim())

  function print(key: boolean) {
    flushSync(() => setPrintKey(key))
    // Reset once printing is over. Some phones return from print() before then.
    window.addEventListener('afterprint', () => setPrintKey(false), { once: true })
    window.print()
  }

  function goBack() {
    setAskBlank(false)
    // After the dialog has closed and handed focus back.
    setTimeout(() => {
      const first = document.getElementById(`blank-${empty[0]}`)
      first?.focus()
      first?.scrollIntoView({ block: 'center' })
    })
  }

  return (
    <>
      <div className="links">
        <button className="link" onClick={() => print(false)}>
          Print test
        </button>
        <button className="link" onClick={() => print(true)}>
          Print answer key
        </button>
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (empty.length) setAskBlank(true)
          else onCheck()
        }}
      >
        {questions.map((question, i) => {
          const number = blanks(questions.slice(0, i)).length + 1
          return (
            <div key={question.id}>
              {questions[i - 1]?.type !== question.type && <h2>{typeNames[question.type]}</h2>}
              <TestQuestion question={question} number={number} answers={answers} onAnswer={onAnswer} />
            </div>
          )
        })}
        <div className="actions">
          <button className="button main">Check answers</button>
        </div>
      </form>
      {askBlank && (
        <ConfirmDialog
          title={empty.length === 1 ? '1 question is blank' : `${empty.length} questions are blank`}
          confirmLabel="Check anyway"
          cancelLabel="Go back"
          onConfirm={onCheck}
          onCancel={goBack}
        >
          <p>Blank answers count as missed.</p>
        </ConfirmDialog>
      )}
      <PrintSheet title={set.title} questions={questions} answerKey={printKey} />
    </>
  )
}

interface TestQuestionProps {
  question: Question
  number: number
  answers: Answers
  onAnswer: (id: string, value: string) => void
}

function TestQuestion({ question: q, number, answers, onAnswer }: TestQuestionProps) {
  if (q.type === 'matching') {
    return (
      <div className="test-question matching">
        <ol className="match-items" start={number}>
          {q.items.map((item, i) => (
            <li key={item.id}>
              <select
                id={`blank-${item.id}`}
                aria-label={`${number + i}. ${item.term}`}
                value={answers[item.id] ?? ''}
                onChange={(e) => onAnswer(item.id, e.target.value)}
              >
                <option value="">–</option>
                {q.options.map((option, o) => (
                  <option key={option} value={option} aria-label={`${letter(o)}. ${option}`}>
                    {letter(o)}
                  </option>
                ))}
              </select>
              <span>
                {number + i}. <span dir="auto">{item.term}</span>
              </span>
            </li>
          ))}
        </ol>
        <ol className="match-options">
          {q.options.map((option, o) => (
            <li key={option}>
              <span className="label">{letter(o)}.</span> <span dir="auto">{option}</span>
            </li>
          ))}
        </ol>
      </div>
    )
  }

  if (q.type === 'typed') {
    return (
      <div className="test-question">
        <label htmlFor={`blank-${q.id}`}>
          {number}. <span dir="auto">{q.definition}</span>
        </label>
        <input
          id={`blank-${q.id}`}
          className="short"
          dir="auto"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={answers[q.id] ?? ''}
          onChange={(e) => onAnswer(q.id, e.target.value)}
        />
      </div>
    )
  }

  const options = q.type === 'choice' ? q.options : ['True', 'False']
  return (
    <fieldset className="test-question">
      <legend>
        {number}.{' '}
        {q.type === 'choice' ? (
          <span dir="auto">{q.definition}</span>
        ) : (
          <>
            <span dir="auto">{q.term}</span>:{' '}
            <span className="regular" dir="auto">
              {q.shown}
            </span>
          </>
        )}
      </legend>
      {options.map((option, i) => (
        <label key={option} className="check">
          <input
            type="radio"
            id={i === 0 ? `blank-${q.id}` : undefined}
            name={`q-${q.id}`}
            checked={answers[q.id] === option}
            onChange={() => onAnswer(q.id, option)}
          />
          <span dir="auto">{option}</span>
        </label>
      ))}
    </fieldset>
  )
}

interface ResultsProps {
  questions: Question[]
  answers: Answers
  onRetake: () => void
  onNew: () => void
}

function Results({ questions, answers, onRetake, onNew }: ResultsProps) {
  const { base } = useOpenSet()
  const graded = useMemo(() => gradeTest(questions, answers), [questions, answers])
  const right = graded.filter((g) => g.correct).length
  const missed = graded.length - right
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus({ preventScroll: true }), [])

  return (
    <>
      <h2 ref={heading} tabIndex={-1} className="score">
        {right} of {graded.length}
      </h2>
      <div className="actions">
        {missed > 0 && (
          <button className="button main" onClick={onRetake}>
            Retake missed questions
          </button>
        )}
        <button className={missed > 0 ? 'button' : 'button main'} onClick={onNew}>
          New test
        </button>
        <Link to={base}>Back to the set</Link>
      </div>
      <p className="visually-hidden">{count(missed, 'question')} missed.</p>
      <ol className="graded">
        {graded.map((g, i) => (
          <li key={g.id} className={g.correct ? 'result' : 'result missed'}>
            <h3 dir="auto">
              {i + 1}. {g.prompt}
            </h3>
            <p className="mark">{g.correct ? 'Correct' : 'Not correct'}</p>
            <p>
              Your answer: {g.given ? <span dir="auto">{g.given}</span> : <span className="muted">blank</span>}
              {g.note === 'accent' && ' (check the accents)'}
              {g.note === 'typo' && ' (check the spelling)'}
            </p>
            <p>
              Correct answer: <strong dir="auto">{g.answer}</strong>
            </p>
          </li>
        ))}
      </ol>
    </>
  )
}
