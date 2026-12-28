import { Link } from 'react-router'
import { count } from '../lib/text'
import { useOpenSet } from './SetLoader'
import { usePageTitle } from './usePageTitle'

/** Top of every study mode: a link back to the set and the name of the mode. */
export function ModeHeading({ mode }: { mode: string }) {
  const { set, base, incomplete } = useOpenSet()
  usePageTitle(`${mode}: ${set.title}`)
  return (
    <div className="mode-heading">
      <Link to={base} dir="auto">
        {set.title}
      </Link>
      <h1>{mode}</h1>
      {incomplete > 0 && (
        <p className="muted">{count(incomplete, 'card')} with a blank side left out.</p>
      )}
    </div>
  )
}
