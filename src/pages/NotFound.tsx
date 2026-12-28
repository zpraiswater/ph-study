import { usePageTitle } from '../components/usePageTitle'

/** Also shown if a page fails, so it uses a plain link that reloads the site. */
export function NotFound({ crashed = false }: { crashed?: boolean }) {
  const title = crashed ? 'This page stopped working' : 'Page not found'
  usePageTitle(title)
  return (
    <div className={crashed ? 'column' : undefined}>
      <h1>{title}</h1>
      <p>
        {crashed
          ? 'Your saved sets are still in this browser. Reload the page, or go back to your sets.'
          : 'There is no page at this address. Check that the whole link was copied.'}
      </p>
      <p>
        <a href="#/" onClick={() => crashed && setTimeout(() => location.reload())}>
          Go to study sets
        </a>
      </p>
    </div>
  )
}
