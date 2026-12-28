import { ServerError } from '../lib/api'
import { StorageError } from '../lib/browserStore'

export const isSignedOut = (error: unknown) => error instanceof ServerError && error.trouble === 'signed-out'

/** Opens in a new tab, so whatever is on this page is kept. */
export function SignInAgain() {
  return (
    <a href="#/signin" target="_blank" rel="noopener">
      Sign in (opens a new tab)
    </a>
  )
}

/** Shown in place of a page that could not be loaded. */
export function Problem({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <>
      <h1>This could not be loaded</h1>
      <p className="prose" role="alert">
        {messageOf(error)}
      </p>
      <div className="actions">
        <button className="button main" onClick={onRetry}>
          Try again
        </button>
        {isSignedOut(error) && <SignInAgain />}
      </div>
    </>
  )
}

export const messageOf = (error: unknown, otherwise = 'Something went wrong. Try again.') =>
  error instanceof StorageError ? error.message : otherwise
