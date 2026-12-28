import { Fragment, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { Link } from 'react-router'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { ModeHeading } from '../components/ModeHeading'
import { FaceView, ViewLarger, ZoomPicture } from '../components/Picture'
import { PrintSheet } from '../components/PrintSheet'
import { useOpenSet } from '../components/SetLoader'
import { faceLabel, imageLabel, words } from '../lib/faces'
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
import { canType } from '../lib/questions'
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
      {types.includes('typed') && !cards.every(canType) && (
        <p className="muted">Terms that are only an image can't be typed, so those questions are multiple choice.</p>
      )}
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

  async function print(key: boolean) {
    flushSync(() => setPrintKey(key))
    // Images that are not ready yet would print as blank boxes.
    const images = document.querySelectorAll<HTMLImageElement>('.print-only img')
    if (images.length) await Promise.all(Array.from(images, (image) => image.decode().catch(() => undefined)))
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
                aria-label={`${number + i}. ${faceLabel(item.term)}`}
                value={answers[item.id] ?? ''}
                onChange={(e) => onAnswer(item.id, e.target.value)}
              >
                <option value="">–</option>
                {q.options.map((option, o) => (
                  <option key={option.id} value={option.id} aria-label={`${letter(o)}. ${faceLabel(option)}`}>
                    {letter(o)}
                  </option>
                ))}
              </select>
              <span>
                {number + i}. <FaceView face={item.term} size="choice" zoom />
              </span>
            </li>
          ))}
        </ol>
        <ol className="match-options">
          {q.options.map((option, o) => (
            <li key={option.id}>
              <span className="label">{letter(o)}.</span> <FaceView face={option} size="choice" zoom />
            </li>
          ))}
        </ol>
      </div>
    )
  }

  if (q.type === 'typed') {
    return (
      <div className="test-question">
        {q.definition.image && <ZoomPicture image={q.definition.image} size="question" />}
        <label htmlFor={`blank-${q.id}`}>
          {number}.{' '}
          {q.definition.text ? (
            <span dir="auto">{q.definition.text}</span>
          ) : (
            'Type the term for this image.'
          )}
          {q.definition.image && <span className="visually-hidden"> Image: {imageLabel(q.definition.image)}</span>}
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

  const options = q.type === 'choice' ? q.options : [words('True'), words('False')]
  return (
    <fieldset className="test-question">
      <legend>
        {number}.{' '}
        {q.type === 'choice' ? (
          <FaceView face={q.definition} size="question" zoom />
        ) : (
          <>
            <FaceView face={q.term} size="choice" zoom />
            {q.term.text && ': '}
            <span className="regular">
              <FaceView face={q.shown} size="choice" zoom />
            </span>
          </>
        )}
      </legend>
      <div className={options.some((option) => option.image) ? 'choices pictures' : undefined}>
        {options.map((option, i) => (
          <div key={option.id}>
            <label className="check">
              <input
                type="radio"
                id={i === 0 ? `blank-${q.id}` : undefined}
                name={`q-${q.id}`}
                checked={answers[q.id] === option.id}
                onChange={() => onAnswer(q.id, option.id)}
              />
              <span>
                <FaceView face={option} size="choice" />
              </span>
            </label>
            {option.image && <ViewLarger image={option.image} />}
          </div>
        ))}
      </div>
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
            <h3>
              {i + 1}.{' '}
              {g.prompt.map((side, p) => (
                <Fragment key={side.id}>
                  <FaceView face={side} size="choice" zoom />
                  {p < g.prompt.length - 1 && side.text && ': '}
                </Fragment>
              ))}
            </h3>
            <p className="mark">{g.correct ? 'Correct' : 'Not correct'}</p>
            <p>
              Your answer: {' '}
              {g.given ? <FaceView face={g.given} size="thumb" zoom /> : <span className="muted">blank</span>}
              {g.note === 'accent' && ' (check the accents)'}
              {g.note === 'typo' && ' (check the spelling)'}
            </p>
            <p>
              Correct answer:{' '}
              <strong>
                <FaceView face={g.answer} size="thumb" zoom />
              </strong>
            </p>
          </li>
        ))}
      </ol>
    </>
  )
}
