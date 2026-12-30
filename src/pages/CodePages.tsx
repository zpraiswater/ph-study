import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { hasCode, makeCode, replaceCode, useAccount } from '../account'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { messageOf } from '../components/Problem'
import { useOpenSet } from '../components/SetLoader'
import { usePageTitle } from '../components/usePageTitle'
import { newId } from '../lib/text'
import { saveSet } from '../storage'

const rules = (
  <ul className="plain">
    <li>Write the code down. If you lose it, nobody can look it up, not even your teacher.</li>
    <li>Keep it private. Anyone who has it can open and change your sets.</li>
    <li>Don't put names or other personal information in your sets.</li>
    <li>Your sets are deleted if the code is not used for about a year.</li>
  </ul>
)

/** The only time a code is ever shown. */
function NewCode({ code }: { code: string }) {
  const [message, setMessage] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(code)
      setMessage('Code copied.')
    } catch {
      setMessage('The browser blocked copying. Write the code down instead.')
    }
  }
  return (
    <>
      <p>This is the only time it is shown.</p>
      <p className="code">{code}</p>
      {rules}
      <div className="actions">
        <button className="button main" onClick={copy}>
          Copy code
        </button>
        <Link to="/">I wrote it down. Go to my sets</Link>
        <span role="status">{message}</span>
      </div>
    </>
  )
}

/** Makes a code from a set a teacher shared, and saves that set under it. */
export function KeepPage() {
  const { set, base } = useOpenSet()
  const { shareId = '' } = useParams()
  const account = useAccount()
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  usePageTitle('Get a save code')

  async function make() {
    if (busy) return
    setBusy(true)
    setError('')
    let made: string
    try {
      made = await makeCode(shareId)
    } catch (problem) {
      setError(messageOf(problem))
      setBusy(false)
      return
    }
    // Shown first, so a problem with the set can't lose the code.
    setCode(made)
    const now = Date.now()
    try {
      await saveSet({ ...set, id: newId(), createdAt: now, updatedAt: now })
    } catch (problem) {
      setError(`Your code works, but “${set.title}” was not saved. Open the link again and save it. ${messageOf(problem)}`)
    }
  }

  return (
    <>
      <div className="mode-heading">
        <Link to={base} dir="auto">
          {set.title}
        </Link>
        <h1>{code ? 'Your save code' : 'Get a save code'}</h1>
      </div>
      {code ? (
        <NewCode code={code} />
      ) : account.status === 'in' ? (
        <p>You are already signed in. Go back to the set to save it.</p>
      ) : (
        <>
          <p className="prose">
            A save code keeps your study sets so you can open them on any device. You don't give a name, an email or a
            password. This set is saved with it.
          </p>
          {rules}
          <div className="actions">
            <button className="button main" aria-disabled={busy} onClick={make}>
              {busy ? 'Making your code…' : 'Make my save code'}
            </button>
          </div>
        </>
      )}
      <p className="error" role="alert">
        {error}
      </p>
    </>
  )
}

/** For a signed-in student who lost the code, or thinks someone else has it. */
export function CodePage() {
  usePageTitle('Save code')
  const signedIn = hasCode(useAccount())
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)

  async function replace() {
    setAsking(false)
    setBusy(true)
    setError('')
    try {
      setCode(await replaceCode())
    } catch (problem) {
      setError(messageOf(problem))
    } finally {
      setBusy(false)
    }
  }

  if (!signedIn) {
    return (
      <>
        <h1>Save code</h1>
        <p>
          <Link to="/signin?with=code">Sign in with your save code</Link> first.
        </p>
      </>
    )
  }
  return (
    <>
      <h1>{code ? 'Your new save code' : 'Save code'}</h1>
      {code ? (
        <NewCode code={code} />
      ) : (
        <>
          <p className="prose">
            You are signed in with a save code. For your privacy the site can't show it again. If you lost it, or someone
            else has it, make a new one now, before you sign out. Your sets stay.
          </p>
          <div className="actions">
            <button className="button main" aria-disabled={busy} onClick={() => !busy && setAsking(true)}>
              {busy ? 'Making your code…' : 'Make a new code'}
            </button>
          </div>
        </>
      )}
      <p className="error" role="alert">
        {error}
      </p>
      {asking && (
        <ConfirmDialog
          title="Make a new code?"
          confirmLabel="Make a new code"
          cancelLabel="Keep my code"
          onConfirm={replace}
          onCancel={() => setAsking(false)}
        >
          <p>Your old code stops working right away.</p>
        </ConfirmDialog>
      )}
    </>
  )
}
