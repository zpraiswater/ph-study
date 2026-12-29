import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { openCode, signIn, signOut, useAccount } from '../account'
import { messageOf } from '../components/Problem'
import { usePageTitle } from '../components/usePageTitle'

/** Students first, because there are more of them. */
export function SignInPage() {
  usePageTitle('Sign in')
  const state = useAccount()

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
      <CodeForm />
      <TeacherForm />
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
    </form>
  )
}

function TeacherForm() {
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
      document.getElementById(email.trim() ? 'password' : 'email')?.focus()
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
      <h2>Teachers</h2>
      <div className="field">
        <label htmlFor="email">Email</label>
        <input
          id="email"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value)
            setError('')
          }}
        />
      </div>
      <div className="field">
        <label htmlFor="password">Password</label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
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
        <button className="button" aria-disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </div>
      <p className="muted">To get an account or a new password, ask the person who runs this site.</p>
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
