import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { Link } from 'react-router'
import { ModeHeading } from '../components/ModeHeading'
import { Picture } from '../components/Picture'
import { useOpenSet } from '../components/SetLoader'
import { useStars } from '../components/useStars'
import { face, faceLabel, type Side } from '../lib/faces'
import { shuffle } from '../lib/text'
import type { Card } from '../types'

const names: Record<Side, string> = { term: 'Term', definition: 'Definition' }

/** Text gets smaller sooner below an image, to leave the image more room. */
function sizeFor(text: string, pictured: boolean): string {
  if (text.length > (pictured ? 80 : 220)) return 'small'
  if (text.length > (pictured ? 30 : 90)) return 'medium'
  return ''
}

export function Flashcards() {
  const { set, cards, base } = useOpenSet()
  const { stars, toggle } = useStars(set)
  const [deck, setDeck] = useState<Card[]>(cards)
  const [index, setIndex] = useState(0)
  const [firstSide, setFirstSide] = useState<Side>('term')
  const [flipped, setFlipped] = useState(false)
  // Turning a card over is animated. Moving to another card is not.
  const [turned, setTurned] = useState(false)
  const [starredOnly, setStarredOnly] = useState(false)
  const [shuffled, setShuffled] = useState(false)
  const cardButton = useRef<HTMLButtonElement>(null)
  const endHeading = useRef<HTMLHeadingElement>(null)

  const done = index >= deck.length
  const card = deck[index]
  const otherSide: Side = firstSide === 'term' ? 'definition' : 'term'
  const side = flipped ? otherSide : firstSide

  function flip() {
    setFlipped(!flipped)
    setTurned(true)
  }

  function showFront() {
    setFlipped(false)
    setTurned(false)
  }

  function begin(options: { starred?: boolean; shuffled?: boolean } = {}) {
    const onlyStars = options.starred ?? starredOnly
    const mixed = options.shuffled ?? shuffled
    const chosen = onlyStars ? cards.filter((c) => stars.has(c.id)) : cards
    setDeck(mixed ? shuffle(chosen) : chosen)
    setStarredOnly(onlyStars)
    setShuffled(mixed)
    setIndex(0)
    showFront()
  }

  function go(step: -1 | 1) {
    const next = index + step
    if (next < 0 || next > deck.length) return
    setIndex(next)
    showFront()
  }

  // Arrow keys and Space work anywhere on the page except inside a control that uses them.
  useEffect(() => {
    function onKey(event: globalThis.KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey) return
      const target = event.target as HTMLElement
      if (target.closest('select, input, textarea, dialog')) return
      if (event.key === 'ArrowRight') go(1)
      else if (event.key === 'ArrowLeft') go(-1)
      else if (event.key === ' ' && !done && !target.closest('button, a')) flip()
      else return
      event.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  useEffect(() => {
    if (done) endHeading.current?.focus()
  }, [done])

  // Cards with images fill the window from here down, less the buttons below.
  useLayoutEffect(() => {
    const button = cardButton.current
    if (!button) return
    const measure = () => button.style.setProperty('--above', `${button.getBoundingClientRect().top + scrollY}px`)
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [done])

  /** After a mouse click or tap, focus goes to the card so Space flips it. Keyboard users stay put. */
  const afterClick = (event: MouseEvent, action: () => void) => {
    action()
    if (event.detail > 0) cardButton.current?.focus({ preventScroll: true })
  }

  if (done) {
    return (
      <>
        <ModeHeading mode="Flashcards" />
        <h2 ref={endHeading} tabIndex={-1}>
          End of {starredOnly ? 'the starred cards' : 'the set'}
        </h2>
        <div className="actions">
          <button className="button main" onClick={() => begin()}>
            Study again
          </button>
          {stars.size > 0 && (
            <button className="button" onClick={() => begin({ starred: true })}>
              Study starred ({stars.size})
            </button>
          )}
          {starredOnly && (
            <button className="button" onClick={() => begin({ starred: false })}>
              Study all cards
            </button>
          )}
          <Link to={base}>Back to the set</Link>
        </div>
      </>
    )
  }

  const starred = stars.has(card.id)
  const shown = face(card, side)
  const pictured = card.termImage || card.definitionImage ? 'pictured' : ''
  return (
    <>
      <ModeHeading mode="Flashcards" />
      <div className="flash-top">
        <p>
          {index + 1} of {deck.length}
        </p>
        <button className={starred ? 'button star on' : 'button star'} onClick={() => toggle(card.id)}>
          {starred ? 'Starred' : 'Star'}
          <span className="visually-hidden">{starred ? ', remove star' : ' this card'}</span>
        </button>
      </div>

      <button ref={cardButton} className={`flashcard ${starred ? 'starred' : ''} ${pictured}`} onClick={() => flip()}>
        <span key={`${card.id}-${side}`} className={`face ${turned ? 'turned' : ''} ${sizeFor(shown.text, shown.image !== undefined)}`}>
          <span className="side muted">{names[side]}</span>
          {shown.image && (
            <span className="face-image">
              <Picture image={shown.image} size="question" />
            </span>
          )}
          {shown.text && (
            <span className="face-text" dir="auto">
              {shown.text}
            </span>
          )}
        </span>
      </button>
      <p className="visually-hidden" role="status">
        {`Card ${index + 1} of ${deck.length}. ${names[side]}: ${faceLabel(shown)}`}
      </p>

      <div className="flash-moves">
        <button className="button" aria-disabled={index === 0} onClick={(e) => afterClick(e, () => go(-1))}>
          Back
        </button>
        <button className="button main" onClick={(e) => afterClick(e, () => go(1))}>
          Next
        </button>
      </div>
      <p className="muted hint">
        Choose the card to flip it. On a keyboard, press Space to flip and the arrow keys to move.
      </p>

      <div className="flash-options">
        <div>
          <label htmlFor="first">Show first</label>
          <select
            id="first"
            value={firstSide}
            onChange={(e) => {
              setFirstSide(e.target.value as Side)
              showFront()
            }}
          >
            <option value="term">Term</option>
            <option value="definition">Definition</option>
          </select>
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={starredOnly}
            disabled={stars.size === 0 && !starredOnly}
            onChange={(e) => begin({ starred: e.target.checked })}
          />
          Starred cards only ({stars.size})
        </label>
        <button className="link" onClick={() => begin({ shuffled: true })}>
          Shuffle
        </button>
        {shuffled && (
          <button className="link" onClick={() => begin({ shuffled: false })}>
            Original order
          </button>
        )}
        <button
          className="link"
          onClick={() => {
            setIndex(0)
            showFront()
          }}
        >
          Start over
        </button>
      </div>
    </>
  )
}
