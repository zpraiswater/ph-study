import { useEffect, useRef, useState } from 'react'
import { Link, Outlet, ScrollRestoration, useLocation } from 'react-router'
import { footerNotice, siteName } from '../config'
import { isTemporary } from '../storage'

export function Layout() {
  const main = useRef<HTMLElement>(null)
  const { pathname } = useLocation()
  const lastPath = useRef(pathname)
  const [temporary, setTemporary] = useState(false)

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
            <Link to="/import">Import</Link>
            <Link to="/backup">Backup</Link>
          </nav>
        </div>
      </header>
      {temporary && (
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
          <p>Study sets and progress are saved in this browser only.</p>
        </div>
      </footer>
      <ScrollRestoration />
    </>
  )
}
