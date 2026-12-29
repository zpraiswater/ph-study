import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { isStudent, useAccount } from '../account'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { download, setBlob } from '../components/download'
import { Problem, messageOf } from '../components/Problem'
import { QrCode } from '../components/QrCode'
import { useOpenSet } from '../components/SetLoader'
import { usePageTitle } from '../components/usePageTitle'
import { hasImages } from '../lib/faces'
import { fileNameFor } from '../lib/setFile'
import { linkFor, maxLinkLength, maxQrLength } from '../lib/shareLink'
import { getShare, startSharing, stopSharing } from '../storage'

const onlyOnThisComputer =
  location.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)

/** A signed-in teacher shares by a short link. Anyone else has a long link or a file. */
export function SharePage() {
  const state = useAccount()
  const { status } = state
  if (status === 'loading') return null
  if (isStudent(state)) return <p>Only teachers can share sets by link.</p>
  return status === 'in' ? <ShortLink /> : <LongLink />
}

function useCopy(link: string) {
  const [message, setMessage] = useState('')
  const field = useRef<HTMLInputElement>(null)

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
  return { message, field, copy }
}

function ShortLink() {
  const { set, base } = useOpenSet()
  usePageTitle(`Share ${set.title}`)
  /** Undefined until the server answers. Null when the set is not shared. */
  const [shareId, setShareId] = useState<string | null>()
  const [loadError, setLoadError] = useState<unknown>()
  const [error, setError] = useState('')
  const [askStop, setAskStop] = useState(false)
  const [stopped, setStopped] = useState(false)
  const [busy, setBusy] = useState(false)
  const [tries, setTries] = useState(0)
  const link = shareId ? `${location.href.split('#')[0]}#/s/${shareId}` : ''
  const { message, field, copy } = useCopy(link)

  useEffect(() => {
    let current = true
    getShare(set.id).then(
      (id) => {
        if (!current) return
        setShareId(id)
        setLoadError(undefined)
      },
      (problem: unknown) => current && setLoadError(problem),
    )
    return () => {
      current = false
    }
  }, [set.id, tries])

  async function run(work: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await work()
    } catch (problem) {
      setError(messageOf(problem))
    } finally {
      setBusy(false)
    }
  }
  const start = () =>
    run(async () => {
      setShareId(await startSharing(set.id))
      setStopped(false)
    })
  const stop = () => {
    setAskStop(false)
    return run(async () => {
      await stopSharing(set.id)
      setShareId(null)
      setStopped(true)
    })
  }

  if (loadError) return <Problem error={loadError} onRetry={() => setTries(tries + 1)} />
  if (shareId === undefined) return null
  const saveFile = () => download(fileNameFor(set.title), setBlob([set]))
  return (
    <>
      <div className="mode-heading">
        <Link to={base} dir="auto">
          {set.title}
        </Link>
        <h1>Share</h1>
      </div>
      <p role="status">{stopped && 'Sharing stopped. The old link no longer works.'}</p>
      {shareId ? (
        <>
          <p className="prose">
            Anyone with this link can study the set without an account. They can't change it. If you edit the set, the
            same link shows the new version.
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
            <button className="link" onClick={() => setAskStop(true)}>
              Stop sharing
            </button>
            <span role="status">{message}</span>
          </div>
        </>
      ) : (
        <>
          <p className="prose">This set is not shared. Only you can see it.</p>
          <div className="actions">
            <button className="button main" onClick={start}>
              Share
            </button>
            <button className="button" onClick={saveFile}>
              Download set file
            </button>
          </div>
        </>
      )}
      <p className="error" role="alert">
        {error}
      </p>
      {shareId && (
        <>
          <h2>QR code</h2>
          <QrCode text={link} />
        </>
      )}
      {askStop && (
        <ConfirmDialog
          title="Stop sharing this set?"
          confirmLabel="Stop sharing"
          cancelLabel="Keep sharing"
          onConfirm={stop}
          onCancel={() => setAskStop(false)}
        >
          <p>
            The link and its images will stop working. Sharing again later makes a new link. Copies people have already
            saved are not affected.
          </p>
        </ConfirmDialog>
      )}
    </>
  )
}

function LongLink() {
  const { set, base } = useOpenSet()
  usePageTitle(`Share ${set.title}`)
  const pictured = hasImages(set)
  const link = useMemo(() => (pictured ? '' : linkFor(set, location.href.split('#')[0])), [set, pictured])
  const file = useMemo(() => setBlob([set]), [set])
  const { message, field, copy } = useCopy(link)
  const tooLong = link.length > maxLinkLength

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
          <p className="prose">This set has images, so it's shared as a file. Teachers can sign in to share it by a short link instead.</p>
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
