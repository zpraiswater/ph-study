import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { signIn, signOut, useAccount } from '../account'
import { messageOf } from '../components/Problem'
import { usePageTitle } from '../components/usePageTitle'

export function SignInPage() {
  usePageTitle('Teacher sign-in')
  const state = useAccount()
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

  if (state.status === 'in' && !busy) {
    return (
      <>
        <h1>You are signed in</h1>
        <p>Signed in as {state.account.email}.</p>
        <p>
          <Link to="/">Go to study sets</Link>
        </p>
      </>
    )
  }
  return (
    <form onSubmit={submit} noValidate className="sign-in">
      <h1>Teacher sign-in</h1>
      <p>Students don't sign in. They open the link their teacher sends.</p>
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
        <button className="button main" aria-disabled={busy}>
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
