// Who is signed in. Students never are, and nothing about them is sent here.
import { useSyncExternalStore } from 'react'
import { ServerError, call } from './lib/api'
import * as store from './lib/browserStore'

export interface Account {
  id: string
  email: string
}

export type AccountState =
  | { status: 'loading' }
  | { status: 'in'; account: Account }
  /** `expired` when this browser was signed in before and nobody chose to sign out. */
  | { status: 'out'; expired: boolean }
  /** The server did not answer. `expected` when this browser was signed in before. */
  | { status: 'unreachable'; expected: boolean }

const HINT = 'phstudy.signedin'
let state: AccountState = { status: 'loading' }
let asking: Promise<AccountState> | undefined
const listeners = new Set<() => void>()

function change(next: AccountState): AccountState {
  state = next
  listeners.forEach((tell) => tell())
  return next
}

function remember(signedIn: boolean) {
  try {
    if (signedIn) store.write(HINT, 'yes')
    else store.remove(HINT)
  } catch {
    // Only a hint. Signing in works without it.
  }
}

async function ask(): Promise<AccountState> {
  const before = store.read(HINT) === 'yes'
  try {
    const { account } = await call<{ account: Account | null }>('GET', 'session', { seconds: 10 })
    if (account) remember(true)
    return change(account ? { status: 'in', account } : { status: 'out', expired: before })
  } catch {
    return change({ status: 'unreachable', expected: before })
  }
}

/** The answer from the server, asking again if it could not be reached last time. */
export async function currentAccount(): Promise<AccountState> {
  if (state.status === 'in' || state.status === 'out') return state
  asking ??= ask().finally(() => (asking = undefined))
  return asking
}

export async function signIn(email: string, password: string): Promise<void> {
  const { account } = await call<{ account: Account }>('POST', 'session', { json: { email, password } })
  remember(true)
  change({ status: 'in', account })
}

export async function signOut(): Promise<void> {
  try {
    await call('DELETE', 'session')
  } catch (problem) {
    if (problem instanceof ServerError && problem.trouble === 'unreachable') throw problem
  }
  remember(false)
  change({ status: 'out', expired: false })
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  void currentAccount()
  return () => void listeners.delete(listener)
}

export function useAccount(): AccountState {
  return useSyncExternalStore(subscribe, () => state)
}
