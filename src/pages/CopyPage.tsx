import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useAccount } from '../account'
import { addSet } from '../components/addSet'
import { handledSets, isUntouchedSample, markHandled } from '../components/browserOffer'
import { messageOf } from '../components/Problem'
import { usePageTitle } from '../components/usePageTitle'
import { count } from '../lib/text'
import { getBrowserSet, listBrowserSets } from '../storage'
import type { SetSummary } from '../types'

/** Copies sets from this browser into the signed-in teacher's account. The originals stay. */
export function CopyPage() {
  usePageTitle('Copy sets to your account')
  const state = useAccount()
  const account = state.status === 'in' ? state.account.id : ''
  const [sets, setSets] = useState<SetSummary[]>()
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set())
  const [done, setDone] = useState<ReadonlySet<string>>(new Set())
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!account) return
    listBrowserSets().then((found) => {
      const handled = handledSets(account)
      setSets(found)
      setChosen(new Set(found.filter((set) => !handled.has(set.id) && !isUntouchedSample(set)).map((set) => set.id)))
    })
  }, [account])

  async function copy() {
    if (busy) return
    if (chosen.size === 0) return setError('Choose at least one set.')
    setBusy(true)
    setError('')
    let copied = 0
    let already = 0
    const finished = new Set(done)
    try {
      for (const { id, title } of sets!.filter((set) => chosen.has(set.id))) {
        setMessage(`Copying “${title}”…`)
        const set = await getBrowserSet(id)
        if (!set) continue
        if ((await addSet(set)).added) copied++
        else already++
        markHandled(account, [id])
        finished.add(id)
      }
    } catch (problem) {
      setError(`${messageOf(problem)} The sets not yet copied are still checked.`)
    }
    setDone(finished)
    setChosen(new Set([...chosen].filter((id) => !finished.has(id))))
    setMessage(
      [`${count(copied, 'set')} copied.`, already ? `${count(already, 'set')} already in your account.` : ''].join(' '),
    )
    setBusy(false)
  }

  if (state.status === 'loading') return null
  if (!account) {
    return (
      <>
        <h1>Copy sets to your account</h1>
        <p>
          <Link to="/signin">Sign in</Link> first.
        </p>
      </>
    )
  }
  if (!sets) return null
  return (
    <>
      <h1>Copy sets to your account</h1>
      <p className="prose">
        These sets are saved in this browser only. Copying them to your account lets you use them on any computer and
        share them by a short link. The ones in this browser stay as they are.
      </p>
      {sets.length === 0 && <p>No sets are saved in this browser.</p>}
      <ul className="rows">
        {sets.map((set) => (
          <li key={set.id}>
            <label className="check">
              <input
                type="checkbox"
                disabled={busy}
                checked={chosen.has(set.id)}
                onChange={(event) => {
                  const next = new Set(chosen)
                  if (event.target.checked) next.add(set.id)
                  else next.delete(set.id)
                  setChosen(next)
                  setError('')
                }}
              />
              <span>
                <span dir="auto">{set.title}</span>{' '}
                <span className="muted">
                  {count(set.count, 'term')}
                  {done.has(set.id) && ', copied'}
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <div className="actions">
        {sets.length > 0 && (
          <button className="button main" aria-disabled={busy} onClick={copy}>
            {busy ? 'Copying…' : 'Copy to my account'}
          </button>
        )}
        <Link to="/">Go to study sets</Link>
      </div>
      <p role="status">{message}</p>
      <p className="error" role="alert">
        {error}
      </p>
    </>
  )
}
