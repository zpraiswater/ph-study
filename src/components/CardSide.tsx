import { useEffect, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent } from 'react'
import { ImageError, prepareImage } from '../lib/imageFile'
import { acceptedImages, imageLimits } from '../lib/images'
import type { Side } from '../lib/faces'
import type { CardImage } from '../types'

const names = { term: 'Term', definition: 'Definition' }
const hasFiles = (event: DragEvent) => event.dataTransfer.types.includes('Files')

interface Props {
  cardId: string
  side: Side
  position: number
  text: string
  image: CardImage | undefined
  /** Id of the row's error message when it is about this side. */
  errorId: string | undefined
  onType: (id: string, side: Side, value: string) => void
  onImage: (id: string, side: Side, image: CardImage | undefined) => void
  /** Told when an image starts (1) and stops (-1) being prepared, so saving can wait. */
  onBusy: (change: 1 | -1) => void
  onKeyDown?: (event: KeyboardEvent) => void
}

/** The text box and image for one side of a card. */
export function CardSide(props: Props) {
  const { cardId, side, position, text, image, errorId, onType, onImage, onBusy, onKeyDown } = props
  const id = `${side}-${cardId}`
  const where = `${side} ${position}`
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [over, setOver] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const latest = useRef(0)
  const focusNext = useRef('')

  useEffect(() => {
    if (!focusNext.current) return
    document.getElementById(focusNext.current)?.focus()
    focusNext.current = ''
  }, [image])

  async function use(file: File) {
    const mine = ++latest.current
    setError('')
    setBusy(true)
    onBusy(1)
    try {
      const data = await prepareImage(file, file.name)
      // A second picture chosen meanwhile, or Remove, wins over this one.
      if (mine !== latest.current) return
      const active = document.activeElement
      if (!active || active === document.body || box.current?.contains(active)) focusNext.current = `${id}-about`
      // A different picture needs its own description.
      onImage(cardId, side, { data, description: '' })
    } catch (problem) {
      if (mine === latest.current)
        setError(problem instanceof ImageError ? problem.message : 'That image could not be added. Try again.')
    } finally {
      onBusy(-1)
      if (mine === latest.current) setBusy(false)
    }
  }

  function paste(event: ClipboardEvent) {
    const file = event.clipboardData.files[0]
    // Word and Excel put a picture of the text beside the text itself. The text is what was meant.
    if (!file || event.clipboardData.types.includes('text/plain')) return
    event.preventDefault()
    use(file)
  }

  function drop(event: DragEvent) {
    if (!hasFiles(event)) return
    event.preventDefault()
    setOver(false)
    const file = event.dataTransfer.files[0]
    if (file) use(file)
  }

  function remove() {
    latest.current++
    setBusy(false)
    setError('')
    focusNext.current = `${id}-add`
    onImage(cardId, side, undefined)
  }

  return (
    <div
      ref={box}
      className={over ? 'card-side over' : 'card-side'}
      onPaste={paste}
      onDragOver={(event) => {
        if (!hasFiles(event)) return
        event.preventDefault()
        setOver(true)
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false)
      }}
      onDrop={drop}
    >
      <label htmlFor={id}>
        {names[side]}
        <span className="visually-hidden"> {position}</span>
      </label>
      <textarea
        id={id}
        dir="auto"
        rows={1}
        value={text}
        aria-invalid={errorId !== undefined}
        aria-describedby={errorId}
        onChange={(event) => onType(cardId, side, event.target.value)}
        onKeyDown={onKeyDown}
      />
      <input
        ref={picker}
        type="file"
        hidden
        accept={acceptedImages}
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) use(file)
          event.target.value = ''
        }}
      />
      {image ? (
        <div className="side-image">
          <img className="picture size-thumb" src={image.data} alt="" />
          <div>
            <div className="links">
              <button type="button" className="link" onClick={() => picker.current?.click()}>
                Replace<span className="visually-hidden"> image on {where}</span>
              </button>
              <button type="button" className="link" onClick={remove}>
                Remove<span className="visually-hidden"> image from {where}</span>
              </button>
            </div>
            <label htmlFor={`${id}-about`}>
              Image description<span className="visually-hidden"> for {where}</span>
            </label>
            <input
              id={`${id}-about`}
              dir="auto"
              maxLength={imageLimits.description}
              value={image.description}
              aria-describedby={`${id}-help`}
              onChange={(event) => onImage(cardId, side, { ...image, description: event.target.value })}
            />
            <p id={`${id}-help`} className="muted side-help">
              Read aloud by screen readers. Say what the image shows without giving away the answer.
              {!image.description.trim() && <strong> No description yet.</strong>}
            </p>
          </div>
        </div>
      ) : (
        <button id={`${id}-add`} type="button" className="link add-image" onClick={() => picker.current?.click()}>
          Add image<span className="visually-hidden"> to {where}</span>
        </button>
      )}
      <p className="muted side-help" role="status">
        {busy && 'Preparing the image…'}
      </p>
      <p className="error side-help" role="alert">
        {error}
      </p>
    </div>
  )
}
