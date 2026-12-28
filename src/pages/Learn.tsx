import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { ModeHeading } from '../components/ModeHeading'
import { FaceView, ViewLarger } from '../components/Picture'
import { useOpenSet } from '../components/SetLoader'
import { checkAnswer, type Verdict } from '../lib/answers'
import { face, words, type Face } from '../lib/faces'
import { answer, nextRound, progress, resumeLearn, startLearn, type LearnState } from '../lib/learn'
import { canType, choicesFor, rightAnswers, typeable, wrongAnswers } from '../lib/questions'
import { count } from '../lib/text'
import { clearStudyData, loadStudyData, saveStudyData } from '../studyData'
import type { Card } from '../types'

interface Feedback {
  card: Card
  asked: 'choice' | 'typed'
  /** Undefined for Don't know. */
  given: Face | undefined
  correct: boolean
  note: Verdict['note']
  answer: Face
  /** Learn before this answer, so "I was right" can replay it. */
  before: LearnState
}

export function Learn() {
  const { set, cards, base } = useOpenSet()
  const [state, setState] = useState<LearnState>(
    () => resumeLearn(loadStudyData('learn', set.id), cards) ?? startLearn(cards),
  )
  const [feedback, setFeedback] = useState<Feedback>()
  const [askReset, setAskReset] = useState(false)

  function update(next: LearnState) {
    setState(next)
    saveStudyData('learn', set.id, next)
  }

  function choose(card: Card, given: Face) {
    const right = face(card, 'term')
    const correct = given.id === right.id
    setFeedback({ card, asked: 'choice', given, correct, note: '', answer: right, before: state })
    update(answer(state, 'choice', correct))
  }

  function type(card: Card, given: string) {
    const right = typeable(rightAnswers(card, cards))
    const { correct, note, answer: spelling } = checkAnswer(given, right, typeable(wrongAnswers(card, cards)))
    const image = spelling === card.term ? card.termImage : undefined
    setFeedback({
      card,
      asked: 'typed',
      given: given.trim() ? words(given.trim()) : undefined,
      correct,
      note,
      answer: { ...words(spelling), image },
      before: state,
    })
    update(answer(state, 'typed', correct))
  }

  function countAsRight(shown: Feedback) {
    update(answer(shown.before, shown.asked, true))
    setFeedback(undefined)
  }

  function startOver() {
    clearStudyData(set.id, 'learn')
    setFeedback(undefined)
    setState(startLearn(cards))
    setAskReset(false)
  }

  const { known, left, total } = progress(state)
  const card = cards.find((c) => c.id === state.queue[0])

  let body
  if (total === 0) body = <p>This set has no complete cards to study.</p>
  else if (feedback)
    body = (
      <Result feedback={feedback} onContinue={() => setFeedback(undefined)} onOverride={() => countAsRight(feedback)} />
    )
  else if (card) body = <Question key={JSON.stringify(state)} card={card} state={state} onChoose={choose} onType={type} />
  else
    body = (
      <Break
        round={state.round}
        known={known}
        left={left}
        base={base}
        onContinue={() => update(nextRound(state))}
        onStartOver={startOver}
      />
    )

  return (
    <>
      <ModeHeading mode="Learn" />
      {total > 0 && (
        <>
          <p>
            {known} known, {left} left
          </p>
          <div className="bar" aria-hidden="true">
            <div style={{ width: `${(known / total) * 100}%` }} />
          </div>
        </>
      )}
      {body}
      {left > 0 && total > 0 && (
        <div className="links learn-foot">
          <button className="link" onClick={() => setAskReset(true)}>
            Start over
          </button>
        </div>
      )}
      {askReset && (
        <ConfirmDialog
          title="Start over?"
          confirmLabel="Start over"
          cancelLabel="Keep going"
          onConfirm={startOver}
          onCancel={() => setAskReset(false)}
        >
          <p>Your progress in this set goes back to 0 known.</p>
        </ConfirmDialog>
      )}
    </>
  )
}

interface QuestionProps {
  card: Card
  state: LearnState
  onChoose: (card: Card, given: Face) => void
  onType: (card: Card, given: string) => void
}

function Question({ card, state, onChoose, onType }: QuestionProps) {
  const { cards } = useOpenSet()
  const choices = useMemo(() => choicesFor(card, cards), [card, cards])
  // With nothing to choose between, go straight to typing. An answer that is only an image can't be typed.
  const asked =
    !canType(card) || (state.stages[card.id] === 'choice' && choices.length > 1) ? 'choice' : 'typed'
  const pictures = choices.some((choice) => choice.image)
  const [typed, setTyped] = useState('')
  const [error, setError] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (asked === 'typed') input.current?.focus()
    else heading.current?.focus()
  }, [asked])

  function submit(event: FormEvent) {
    event.preventDefault()
    if (typed.trim()) onType(card, typed)
    else {
      setError('Type an answer, or choose Don’t know.')
      input.current?.focus()
    }
  }

  return (
    <div className="question">
      <h2 ref={heading} tabIndex={-1} id="prompt">
        <span className="muted label">{asked === 'choice' ? 'Choose the term' : 'Type the term'}</span>
        <span className={card.definition.length > 200 ? 'prompt long' : 'prompt'}>
          <FaceView face={face(card, 'definition')} size="question" zoom />
        </span>
      </h2>
      {asked === 'choice' ? (
        <ul className={pictures ? 'choices pictures' : 'choices'}>
          {choices.map((choice) => (
            <li key={choice.id}>
              <button className="choice" dir="auto" onClick={() => onChoose(card, choice)}>
                <FaceView face={choice} size="choice" />
              </button>
              {choice.image && <ViewLarger image={choice.image} />}
            </li>
          ))}
        </ul>
      ) : (
        <form className="answer-form" onSubmit={submit}>
          <div className="field">
            <label htmlFor="answer">Your answer</label>
            <input
              id="answer"
              ref={input}
              dir="auto"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={typed}
              aria-invalid={error !== ''}
              aria-describedby="prompt answer-error"
              onChange={(e) => {
                setTyped(e.target.value)
                setError('')
              }}
            />
            <p id="answer-error" className="error" role="alert">
              {error}
            </p>
          </div>
          <div className="actions">
            <button className="button main">Check</button>
            <button type="button" className="button" onClick={() => onType(card, '')}>
              Don’t know
            </button>
          </div>
        </form>
      )}
    </div>
  )
}

interface ResultProps {
  feedback: Feedback
  onContinue: () => void
  onOverride: () => void
}

function Result({ feedback, onContinue, onOverride }: ResultProps) {
  const { card, asked, given, correct, note, answer: right } = feedback
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])

  // Enter continues without a trip to the button.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Enter' || event.repeat || (event.target as HTMLElement).closest('button, a, dialog')) return
      event.preventDefault()
      onContinue()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onContinue])

  return (
    <>
      <div className={correct ? 'result' : 'result missed'}>
        <h2 ref={heading} tabIndex={-1} aria-describedby="result-details">
          {correct ? 'Correct' : 'Not correct'}
        </h2>
        <div id="result-details">
          {!correct && given && (
            <p>
              Your answer: <FaceView face={given} size="thumb" zoom />
            </p>
          )}
          <p>
            {correct ? 'Answer' : 'Correct answer'}: {' '}
            <strong>
              <FaceView face={right} size="thumb" zoom />
            </strong>
          </p>
          {note === 'accent' && <p>Check the accents. You typed “{given?.text}”.</p>}
          {note === 'typo' && <p>Check the spelling. You typed “{given?.text}”.</p>}
        </div>
      </div>
      <p className="prose">
        <FaceView face={face(card, 'definition')} size="choice" zoom />
      </p>
      <div className="actions">
        <button className="button main" onClick={onContinue}>
          Continue
        </button>
        {!correct && asked === 'typed' && given && (
          <button className="button" onClick={onOverride}>
            I was right
          </button>
        )}
      </div>
    </>
  )
}

interface BreakProps {
  round: number
  known: number
  left: number
  base: string
  onContinue: () => void
  onStartOver: () => void
}

function Break({ round, known, left, base, onContinue, onStartOver }: BreakProps) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])
  const finished = left === 0
  return (
    <div className="question">
      <h2 ref={heading} tabIndex={-1}>
        {finished ? 'You know every card in this set' : `Round ${round} finished`}
      </h2>
      <p>{finished ? count(known, 'card') : `${count(known, 'card')} known. ${count(left, 'card')} left.`}</p>
      <div className="actions">
        {finished ? (
          <button className="button main" onClick={onStartOver}>
            Start over
          </button>
        ) : (
          <button className="button main" onClick={onContinue}>
            Next round
          </button>
        )}
        <Link to={base}>Back to the set</Link>
      </div>
    </div>
  )
}
