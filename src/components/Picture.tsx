import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { imageLabel, type Face } from '../lib/faces'
import type { CardImage } from '../types'

export type PictureSize = 'thumb' | 'choice' | 'question'

/** An image that can't be clicked, for inside a button, a label or a printed page. */
export function Picture({ image, size }: { image: CardImage; size: PictureSize }) {
  return <img className={`picture size-${size}`} src={image.data} alt={imageLabel(image)} decoding="async" />
}

/** An image that opens larger when it is clicked. */
export function ZoomPicture({ image, size }: { image: CardImage; size: PictureSize }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        className="zoom"
        aria-label={`${imageLabel(image)}. View larger`}
        onClick={() => setOpen(true)}
      >
        <Picture image={image} size={size} />
      </button>
      {open && <LargePicture image={image} onClose={() => setOpen(false)} />}
    </>
  )
}

/** For an image inside an answer choice, where clicking the image picks the answer. */
export function ViewLarger({ image }: { image: CardImage }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className="link" onClick={() => setOpen(true)}>
        View larger<span className="visually-hidden">: {imageLabel(image)}</span>
      </button>
      {open && <LargePicture image={image} onClose={() => setOpen(false)} />}
    </>
  )
}

function LargePicture({ image, onClose }: { image: CardImage; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current!
    const cameFrom = document.activeElement
    element.showModal()
    return () => {
      element.close()
      if (cameFrom instanceof HTMLElement && cameFrom.isConnected) cameFrom.focus()
    }
  }, [])

  return createPortal(
    // Escape is handled by the browser, which sends the cancel event.
    <dialog
      ref={dialog}
      className="large-picture"
      aria-label="Larger image"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <img src={image.data} alt={imageLabel(image)} />
      <button type="button" className="button" onClick={onClose}>
        Close
      </button>
    </dialog>,
    document.body,
  )
}

interface FaceViewProps {
  face: Face
  size: PictureSize
  /** Leave off inside a button or label, where a second button can't go. */
  zoom?: boolean
}

/** One side of a card: its image, then its text. */
export function FaceView({ face, size, zoom = false }: FaceViewProps) {
  const Shown = zoom ? ZoomPicture : Picture
  return (
    <>
      {face.image && <Shown image={face.image} size={size} />}
      {face.text && <span dir="auto">{face.text}</span>}
    </>
  )
}
