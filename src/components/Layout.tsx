import { useEffect, useRef, useState } from 'react'
import { Link, Outlet, ScrollRestoration, useLocation } from 'react-router'
import { useAccount } from '../account'
import { footerNotice, siteName } from '../config'
import { isTemporary } from '../storage'

export function Layout() {
  const main = useRef<HTMLElement>(null)
  const { pathname } = useLocation()
  const lastPath = useRef(pathname)
  const [temporary, setTemporary] = useState(false)
  const account = useAccount()

  useEffect(() => {
    isTemporary().then(setTemporary)
  }, [])

  // Moving to a new page puts keyboard and screen reader users at its start.
  useEffect(() => {
    if (lastPath.current === pathname) return
    lastPath.current = pathname
    main.current?.focus({ preventScroll: true })
  }, [pathname])

  return (
    <>
      <button className="skip" onClick={() => main.current?.focus()}>
        Skip to content
      </button>
      <header className="site-header">
        <div className="column">
          <Link to="/" className="site-name">
            {siteName}
          </Link>
          <nav aria-label="Site">
            <Link to="/">Study sets</Link>
            <Link to="/backup">Backup</Link>
            {account.status === 'in' ? <Link to="/signout">Sign out</Link> : <Link to="/signin">Teacher sign-in</Link>}
          </nav>
        </div>
      </header>
      {account.status === 'out' && account.expired && pathname !== '/signin' && (
        <p className="notice column">
          You are signed out. <Link to="/signin">Sign in</Link> to use the sets in your account. Until then, new sets
          are saved in this browser only.
        </p>
      )}
      {temporary && account.status !== 'in' && (
        <p className="notice column">
          This browser is blocking storage, so new sets and progress will be lost when you close this tab.
        </p>
      )}
      <main ref={main} tabIndex={-1} className="column">
        <Outlet />
      </main>
      <footer className="site-footer">
        <div className="column">
          <p>{footerNotice}</p>
          <p>
            {account.status === 'in'
              ? `Signed in as ${account.account.email}. Your sets are saved to your account.`
              : 'Study sets and progress are saved in this browser only.'}
          </p>
        </div>
      </footer>
      <ScrollRestoration />
    </>
  )
}
