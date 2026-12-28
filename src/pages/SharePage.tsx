import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { download, setBlob } from '../components/download'
import { QrCode } from '../components/QrCode'
import { useOpenSet } from '../components/SetLoader'
import { usePageTitle } from '../components/usePageTitle'
import { hasImages } from '../lib/faces'
import { fileNameFor } from '../lib/setFile'
import { linkFor, maxLinkLength, maxQrLength } from '../lib/shareLink'

const onlyOnThisComputer =
  location.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)

export function SharePage() {
  const { set, base } = useOpenSet()
  usePageTitle(`Share ${set.title}`)
  const pictured = hasImages(set)
  const link = useMemo(() => (pictured ? '' : linkFor(set, location.href.split('#')[0])), [set, pictured])
  const file = useMemo(() => setBlob([set]), [set])
  const [message, setMessage] = useState('')
  const field = useRef<HTMLInputElement>(null)
  const tooLong = link.length > maxLinkLength

  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      setMessage('Link copied.')
    } catch {
      field.current?.select()
      setMessage(
        document.execCommand('copy')
          ? 'Link copied.'
          : 'The browser blocked copying. The link is selected, so press Ctrl+C or Command+C.',
      )
    }
  }

  const saveFile = () => download(fileNameFor(set.title), file)

  return (
    <>
      <div className="mode-heading">
        <Link to={base} dir="auto">
          {set.title}
        </Link>
        <h1>Share</h1>
      </div>

      {pictured ? (
        <>
          <p className="prose">This set has images, so it's shared as a file.</p>
          <p className="prose">
            Send the file by email, or post it in your class page. To open it, students go to the home page of this site
            and choose Open a set file.
          </p>
          <div className="actions">
            <button className="button main" onClick={saveFile}>
              Download set file
            </button>
            <span className="muted">{(file.size / 1_000_000).toFixed(1)} MB</span>
          </div>
        </>
      ) : tooLong ? (
        <>
          <p className="prose">
            This set is too large for a link. Its link would be {link.length.toLocaleString()} characters, and email and
            chat apps often cut off links longer than {maxLinkLength.toLocaleString()}. Download the set as a file and
            send that instead. To open it, go to the home page of this site and choose Open a set file.
          </p>
          <div className="actions">
            <button className="button main" onClick={saveFile}>
              Download set file
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="prose">
            Anyone with this link can study the set without an account. The whole set is inside the link, so nothing is
            uploaded. If you change the set later, share a new link.
          </p>
          {onlyOnThisComputer && (
            <p className="prose error">
              This copy of the site is running on your own computer, so the link will not open on other devices.
            </p>
          )}
          <div className="field share-link">
            <label htmlFor="link">Link to this set</label>
            <input id="link" ref={field} readOnly value={link} onFocus={(e) => e.target.select()} />
          </div>
          <div className="actions">
            <button className="button main" onClick={copy}>
              Copy link
            </button>
            <button className="button" onClick={saveFile}>
              Download set file
            </button>
            <span role="status">{message}</span>
          </div>
          <h2>QR code</h2>
          {link.length <= maxQrLength ? (
            <QrCode text={link} />
          ) : (
            <p className="prose">
              This set is too large for a QR code that phones can scan reliably. Send the link instead.
            </p>
          )}
        </>
      )}
    </>
  )
}
