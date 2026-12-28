// The only file that talks to the server.
import { StorageError } from './browserStore'

export type Trouble = 'unreachable' | 'signed-out' | 'not-found' | 'missing-images' | 'refused'

/** Something the server would not or could not do. The message is ready to show. */
export class ServerError extends StorageError {
  constructor(
    readonly trouble: Trouble,
    message: string,
  ) {
    super(message)
  }
}

export const unreachable = () =>
  new ServerError('unreachable', "The server can't be reached. Check your internet connection, then try again.")

interface Options {
  json?: unknown
  image?: Blob
  /** Id of the account this page believes is signed in. */
  account?: string
  seconds?: number
}

async function send(method: string, path: string, { json, image, account, seconds = 30 }: Options): Promise<Response> {
  const headers: Record<string, string> = {}
  if (json !== undefined) headers['content-type'] = 'application/json'
  if (account) headers['x-account'] = account
  let response: Response
  try {
    response = await fetch(`api/${path}`, {
      method,
      headers,
      body: image ?? (json === undefined ? undefined : JSON.stringify(json)),
      cache: 'no-store',
      signal: AbortSignal.timeout(seconds * 1000),
    })
  } catch {
    throw unreachable()
  }
  if (response.ok) return response
  const { error, code } = (await response.json().catch(() => ({}))) as { error?: string; code?: string }
  // Without our own message, something between here and the server answered instead.
  if (!error || response.status >= 500) throw unreachable()
  if (code === 'signed-out')
    throw new ServerError('signed-out', `${error} Sign in again in another tab, then come back and try again.`)
  if (code === 'missing-images') throw new ServerError('missing-images', error)
  throw new ServerError(response.status === 404 ? 'not-found' : 'refused', error)
}

export async function call<T>(method: string, path: string, options: Options = {}): Promise<T> {
  const response = await send(method, path, options)
  try {
    return (await response.json()) as T
  } catch {
    throw unreachable()
  }
}

export async function download(path: string, options: Options = {}): Promise<Blob> {
  const response = await send('GET', path, options)
  try {
    return await response.blob()
  } catch {
    throw unreachable()
  }
}
