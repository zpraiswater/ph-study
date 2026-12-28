import { createPortal } from 'react-dom'
import { blanks, letter, typeNames, type Question } from '../lib/practiceTest'
import { normalize } from '../lib/answers'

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

function Blank({ question: q, number }: { question: Question; number: number }) {
  switch (q.type) {
    case 'choice':
      return (
        <>
          <p>
            {number}. <span dir="auto">{q.definition}</span>
          </p>
          <ul>
            {q.options.map((option, i) => (
              <li key={option}>
                {letter(i)}. <span dir="auto">{option}</span>
              </li>
            ))}
          </ul>
        </>
      )
    case 'truefalse':
      return (
        <>
          <p>
            {number}. <strong dir="auto">{q.term}</strong>: <span dir="auto">{q.shown}</span>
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
            {number}. <span dir="auto">{q.definition}</span>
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
                ____ {number + i}. <span dir="auto">{item.term}</span>
              </li>
            ))}
          </ul>
          <ul>
            {q.options.map((option, i) => (
              <li key={option}>
                {letter(i)}. <span dir="auto">{option}</span>
              </li>
            ))}
          </ul>
        </div>
      )
  }
}

function KeyLines({ question: q, number }: { question: Question; number: number }) {
  switch (q.type) {
    case 'choice':
      return (
        <p>
          {number}. {letter(q.options.indexOf(q.answer))}. <span dir="auto">{q.answer}</span>
        </p>
      )
    case 'truefalse':
      return (
        <p>
          {number}. {q.isTrue ? 'True' : 'False'}
          {!q.isTrue && (
            <>
              . <span dir="auto">{q.term}</span>: <span dir="auto">{q.definition}</span>
            </>
          )}
        </p>
      )
    case 'typed':
      return (
        <p>
          {number}. <span dir="auto">{q.accepted.join(' or ')}</span>
        </p>
      )
    case 'matching':
      return q.items.map((item, i) => {
        const accepted = new Set(item.accepted.map(normalize))
        const letters = q.options.flatMap((option, o) => (accepted.has(normalize(option)) ? [letter(o)] : []))
        return (
          <p key={item.id}>
            {number + i}. {letters.join(' or ')} (<span dir="auto">{item.term}</span>)
          </p>
        )
      })
  }
}
