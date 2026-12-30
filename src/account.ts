// Who is signed in: a teacher or demo student by email, or a student by save code. No names.
import { useSyncExternalStore } from 'react'
import { ServerError, call } from './lib/api'
import * as store from './lib/browserStore'

export interface Account {
  id: string
  /** Null for a student's save code. */
  email: string | null
  student: boolean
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
  signedInAs(account)
}

function signedInAs(account: Account) {
  remember(true)
  change({ status: 'in', account })
}

/** Opens the sets kept under a student's save code. */
export async function openCode(code: string, keep: boolean): Promise<void> {
  const { account } = await call<{ account: Account }>('POST', 'codes/session', { json: { code, keep } })
  signedInAs(account)
}

/** Makes a save code and signs in with it. The code is shown once and can't be asked for again. */
export async function makeCode(shareId: string): Promise<string> {
  const { account, code } = await call<{ account: Account; code: string }>('POST', 'codes', { json: { shareId } })
  signedInAs(account)
  return code
}

export async function replaceCode(): Promise<string> {
  const account = state.status === 'in' ? state.account.id : undefined
  return (await call<{ code: string }>('POST', 'codes/replacement', { account })).code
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

/** A student, who can't share sets. */
export const isStudent = (state: AccountState) => state.status === 'in' && state.account.student

/** A student who signed in with a save code, not an email. */
export const hasCode = (state: AccountState) => state.status === 'in' && state.account.email === null

export function useAccount(): AccountState {
  return useSyncExternalStore(subscribe, () => state)
}
