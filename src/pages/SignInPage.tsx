import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { openCode, signIn, signOut, useAccount } from '../account'
import { messageOf } from '../components/Problem'
import { usePageTitle } from '../components/usePageTitle'
import { studentDomain } from '../config'

/** Students first, because there are more of them. */
export function SignInPage() {
  usePageTitle('Sign in')
  const state = useAccount()
  const withCode = useSearchParams()[0].get('with') === 'code'

  if (state.status === 'in') {
    return (
      <>
        <h1>You are signed in</h1>
        <p>{state.account.email ? `Signed in as ${state.account.email}.` : 'Signed in with a save code.'}</p>
        <p>
          <Link to="/">Go to study sets</Link>
        </p>
      </>
    )
  }
  return (
    <>
      <h1>Sign in</h1>
      {withCode ? <CodeForm /> : <EmailForm who="student" />}
      <EmailForm who="teacher" />
    </>
  )
}

function CodeForm() {
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  const [keep, setKeep] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    if (!code.trim()) {
      setError('Type your save code.')
      document.getElementById('code')?.focus()
      return
    }
    setBusy(true)
    setError('')
    try {
      await openCode(code, keep)
      navigate('/', { replace: true })
    } catch (problem) {
      setError(messageOf(problem))
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="sign-in">
      <h2>Students</h2>
      <div className="field">
        <label htmlFor="code">Save code</label>
        <input
          id="code"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          aria-describedby="code-help"
          value={code}
          onChange={(e) => {
            setCode(e.target.value)
            setError('')
          }}
        />
        <p id="code-help" className="muted side-help">
          Four words and four numbers. Spaces are fine in place of dashes.
        </p>
      </div>
      <label className="check">
        <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
        <span>Keep me signed in for 14 days. Leave this off on a shared computer.</span>
      </label>
      <p className="error" role="alert">
        {error}
      </p>
      <div className="actions">
        <button className="button main" aria-disabled={busy}>
          {busy ? 'Opening…' : 'Open my sets'}
        </button>
      </div>
      <p className="muted">No code yet? Open a set your teacher shared and choose “get a save code”.</p>
      <p>
        <Link to="/signin">Use a Park Hill email</Link>
      </p>
    </form>
  )
}

/** Both kinds of account sign in the same way. The server knows which one it is. */
function EmailForm({ who }: { who: 'student' | 'teacher' }) {
  const student = who === 'student'
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    if (!email.trim() || !password) {
      setError('Type your email and password.')
      document.getElementById(`${who}-${email.trim() ? 'password' : 'email'}`)?.focus()
      return
    }
    setBusy(true)
    setError('')
    try {
      await signIn(email, password)
      navigate('/', { replace: true })
    } catch (problem) {
      setError(messageOf(problem))
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="sign-in">
      <h2>{student ? 'Students' : 'Teachers'}</h2>
      {student && (
        <p id="demo-note" className="demo-note">
          <strong>Demo only.</strong> Do not type your real Park Hill password.
        </p>
      )}
      <div className="field">
        <label htmlFor={`${who}-email`}>{student ? 'Park Hill email' : 'Email'}</label>
        <input
          id={`${who}-email`}
          type="email"
          autoComplete={student ? 'off' : 'username'}
          placeholder={student ? `name@${studentDomain}` : undefined}
          value={email}
          onChange={(e) => {
            setEmail(e.target.value)
            setError('')
          }}
        />
      </div>
      <div className="field">
        <label htmlFor={`${who}-password`}>Password</label>
        <input
          id={`${who}-password`}
          type="password"
          autoComplete={student ? 'off' : 'current-password'}
          aria-describedby={student ? 'demo-note' : undefined}
          value={password}
          onChange={(e) => {
            setPassword(e.target.value)
            setError('')
          }}
        />
      </div>
      <p className="error" role="alert">
        {error}
      </p>
      <div className="actions">
        <button className={student ? 'button main' : 'button'} aria-disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </div>
      {student ? (
        <p>
          <Link to="/signin?with=code">Use a save code</Link>
        </p>
      ) : (
        <p className="muted">To get an account or a new password, ask the person who runs this site.</p>
      )}
    </form>
  )
}

/** Its own page, so leaving an unsaved set to sign out gives the usual warning first. */
export function SignOutPage() {
  usePageTitle('Sign out')
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    signOut().then(
      () => navigate('/', { replace: true }),
      () => setError("You are still signed in, because the server can't be reached. Try again in a minute."),
    )
  }, [navigate])

  return (
    <>
      <h1>Sign out</h1>
      <p role="status">{error || 'Signing out…'}</p>
      {error && (
        <p>
          <Link to="/">Go to study sets</Link>
        </p>
      )}
    </>
  )
}
