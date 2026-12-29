import { useRef, useState } from 'react'
import { briskPrompt } from '../config'

/** How to turn a PDF into a table with Brisk. This site never sees the PDF or calls Brisk. */
export function PdfSteps() {
  const [message, setMessage] = useState('')
  const [open, setOpen] = useState(false)
  const field = useRef<HTMLTextAreaElement>(null)

  async function copy() {
    try {
      await navigator.clipboard.writeText(briskPrompt)
      setMessage('Prompt copied.')
    } catch {
      setOpen(true)
      setMessage('The browser blocked copying. Copy the prompt from the box below.')
    }
  }

  return (
    <section aria-labelledby="pdf">
      <h2 id="pdf">Have a PDF?</h2>
      <ol>
        <li>Open the PDF and click Brisk.</li>
        <li>
          Paste our prompt.
          <div className="copy-prompt">
            <button type="button" className="button" onClick={copy}>
              Copy prompt
            </button>
            <button
              type="button"
              className="link"
              aria-expanded={open}
              aria-controls="prompt"
              onClick={() => setOpen(!open)}
            >
              {open ? 'Hide prompt' : 'Show prompt'}
            </button>
            <span role="status">{message}</span>
          </div>
          <div id="prompt" hidden={!open}>
            <textarea
              ref={field}
              aria-label="Prompt for Brisk"
              rows={9}
              readOnly
              value={briskPrompt}
              onFocus={() => field.current?.select()}
            />
          </div>
        </li>
        <li>Copy the table Brisk makes and paste it here.</li>
      </ol>
      <p>
        <strong>Check every definition before you share the set.</strong> Brisk can get things wrong. Do not use a file
        with student information in it.
      </p>
    </section>
  )
}
