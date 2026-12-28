import { createPortal } from 'react-dom'
import { blanks, letter, typeNames, type Question } from '../lib/practiceTest'
import type { Face } from '../lib/faces'
import { FaceView } from './Picture'

interface Props {
  title: string
  questions: Question[]
  answerKey: boolean
}

/** The paper copy. It is hidden on screen and is the only thing that prints. */
export function PrintSheet({ title, questions, answerKey }: Props) {
  return createPortal(
    <div className="print-only">
      {!answerKey && (
        <p className="print-name">
          <span>Name</span>
          <span>Date</span>
        </p>
      )}
      <h1 dir="auto">{answerKey ? `Answer key: ${title}` : title}</h1>
      {questions.map((q, i) => {
        const number = blanks(questions.slice(0, i)).length + 1
        return (
          <div key={q.id} className="print-question">
            {questions[i - 1]?.type !== q.type && <h2>{typeNames[q.type]}</h2>}
            {answerKey ? <KeyLines question={q} number={number} /> : <Blank question={q} number={number} />}
          </div>
        )
      })}
    </div>,
    document.body,
  )
}

/** One side of a card on paper: the image above its text. */
function Shown({ face }: { face: Face }) {
  return <FaceView face={face} size="question" />
}

function Blank({ question: q, number }: { question: Question; number: number }) {
  switch (q.type) {
    case 'choice':
      return (
        <>
          <p>
            {number}. <Shown face={q.definition} />
          </p>
          <ul className={q.options.some((o) => o.image) ? 'print-pictures' : undefined}>
            {q.options.map((option, i) => (
              <li key={option.id}>
                {letter(i)}. <Shown face={option} />
              </li>
            ))}
          </ul>
        </>
      )
    case 'truefalse':
      return (
        <>
          <p>
            {number}. <strong>
              <Shown face={q.term} />
            </strong>
            {q.term.text && ': '}
            <Shown face={q.shown} />
          </p>
          <ul className="print-inline">
            <li>True</li>
            <li>False</li>
          </ul>
        </>
      )
    case 'typed':
      return (
        <>
          <p>
            {number}. <Shown face={q.definition} />
          </p>
          <p className="print-line" />
        </>
      )
    case 'matching':
      return (
        <div className="print-match">
          <ul>
            {q.items.map((item, i) => (
              <li key={item.id}>
                ____ {number + i}. <Shown face={item.term} />
              </li>
            ))}
          </ul>
          <ul>
            {q.options.map((option, i) => (
              <li key={option.id}>
                {letter(i)}. <Shown face={option} />
              </li>
            ))}
          </ul>
        </div>
      )
  }
}

/** The question's image in small, so a key line can be matched to a question that has no words. */
function KeyPrompt({ face }: { face: Face }) {
  if (!face.image) return null
  return (
    <span className="key-prompt">
      Question: <Shown face={face} />
    </span>
  )
}

function KeyLines({ question: q, number }: { question: Question; number: number }) {
  switch (q.type) {
    case 'choice':
      return (
        <div className="key-line">
          {number}. {letter(q.options.findIndex((option) => option.id === q.answer.id))}. <Shown face={q.answer} />
          <KeyPrompt face={q.definition} />
        </div>
      )
    case 'truefalse':
      return (
        <div className="key-line">
          {number}. {q.isTrue ? 'True' : 'False'}
          {(!q.isTrue || q.term.image || q.definition.image) && (
            <>
              . <Shown face={q.term} />
              {q.term.text && ': '}
              <Shown face={q.definition} />
            </>
          )}
        </div>
      )
    case 'typed':
      return (
        <div className="key-line">
          {number}. <Shown face={{ ...q.term, text: q.accepted.join(' or ') }} />
          <KeyPrompt face={q.definition} />
        </div>
      )
    case 'matching':
      return q.items.map((item, i) => {
        const letters = q.options.flatMap((option, o) => (item.accepted.includes(option.id) ? [letter(o)] : []))
        return (
          <div className="key-line" key={item.id}>
            {number + i}. {letters.join(' or ')} (<Shown face={item.term} />)
            {item.definition.image && (
              <span className="key-prompt">
                Answer: <Shown face={item.definition} />
              </span>
            )}
          </div>
        )
      })
  }
}
