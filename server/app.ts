// The site and its API, at one address.
import { readdirSync, readFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { extname, join, relative, sep } from 'node:path'
import * as codes from './codes'
import type { Config } from './config'
import type { Database } from './database'
import type { Files } from './files'
import { checkImage, maxImageBytes } from './imageCheck'
import * as sets from './sets'
import * as teachers from './teachers'

const cookieName = '__Host-session'
const maxSetBytes = 16_000_000

/** An answer other than success. The message is shown to the person. */
class Refusal extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** For the site to act on. */
    readonly code = '',
  ) {
    super(message)
  }
}
const notFound = () => new Refusal(404, 'Not found.')

const contentRules = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ')

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
}

interface SiteFile {
  body: Buffer
  headers: Record<string, string>
}

/** Reads the built site once. Only files found here can ever be sent. */
function loadSite(folder: string): Map<string, SiteFile> {
  const site = new Map<string, SiteFile>()
  for (const entry of readdirSync(folder, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue
    const path = join(entry.parentPath, entry.name)
    const address = '/' + relative(folder, path).split(sep).join('/')
    site.set(address, {
      body: readFileSync(path),
      headers: {
        'content-type': types[extname(path)] ?? 'application/octet-stream',
        // Names in /assets change whenever their contents do.
        'cache-control': address.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      },
    })
  }
  const home = site.get('/index.html')
  if (home) site.set('/', home)
  return site
}

function readBody(request: IncomingMessage, limit: number, tooBig: string): Promise<Buffer> {
  return new Promise((done, fail) => {
    const parts: Buffer[] = []
    let size = 0
    request.on('data', (part: Buffer) => {
      size += part.length
      if (size > limit) {
        request.removeAllListeners('data')
        request.resume()
        fail(new Refusal(413, tooBig))
      } else parts.push(part)
    })
    request.on('end', () => done(Buffer.concat(parts)))
    request.on('error', fail)
    request.on('close', () => fail(new Error('The request was cut off')))
  })
}

async function readJson(request: IncomingMessage, limit: number, tooBig = 'That is too large.'): Promise<unknown> {
  if (!request.headers['content-type']?.startsWith('application/json')) throw new Refusal(415, 'Send JSON.')
  const body = await readBody(request, limit, tooBig)
  try {
    return JSON.parse(body.toString('utf8'))
  } catch {
    throw new Refusal(400, 'That could not be read.')
  }
}

function sessionToken(request: IncomingMessage): string {
  const found = request.headers.cookie?.split(';').map((part) => part.trim().split('='))
  return found?.find(([name]) => name === cookieName)?.[1] ?? ''
}

/** With no `seconds`, the browser forgets it when it closes. */
const cookie = (value: string, seconds?: number) =>
  `${cookieName}=${value}; Path=/; ${seconds === undefined ? '' : `Max-Age=${seconds}; `}HttpOnly; Secure; SameSite=Strict`

/**
 * Another website can make a browser send a request here, but it can't hide
 * where the request came from. This is on top of the cookie's SameSite rule.
 */
function refuseOtherSites(request: IncomingMessage) {
  const { origin, host } = request.headers
  let from = ''
  try {
    from = new URL(origin ?? '').host
  } catch {
    // Missing or not an address.
  }
  if (!host || from !== host) throw new Refusal(403, 'This request did not come from this site.')
}

export interface Services {
  config: Pick<Config, 'clientIpHeader'>
  db: Database
  files: Files
  siteFolder: string
}

export function createApp({ config, db, files, siteFolder }: Services): Server {
  const site = loadSite(siteFolder)

  function addressOf(request: IncomingMessage): string {
    const header = config.clientIpHeader && request.headers[config.clientIpHeader]
    return (header && String(header)) || request.socket.remoteAddress || ''
  }

  function send(response: ServerResponse, status: number, body?: unknown) {
    response.writeHead(status, { 'content-type': 'application/json; charset=utf-8' })
    response.end(body === undefined ? '{}' : JSON.stringify(body))
  }

  async function sendImage(response: ServerResponse, image: sets.ImageRow | null) {
    const body = image && (await files.get(image.id))
    if (!body) throw notFound()
    response.writeHead(200, {
      'content-type': image.type,
      'content-length': body.length,
      'content-security-policy': "default-src 'none'; sandbox",
    })
    response.end(body)
  }

  /** Signs this browser in, ending whatever sign-in it had. */
  async function begin(request: IncomingMessage, response: ServerResponse, account: teachers.Account, keep: boolean) {
    const old = sessionToken(request)
    if (old) await teachers.endSession(db, old)
    const hours = keep ? teachers.sessionHours.kept : teachers.sessionHours.short
    const token = await teachers.startSession(db, account.id, hours)
    response.setHeader('set-cookie', cookie(token, keep ? hours * 3600 : undefined))
  }

  /** The signed-in teacher or student. Anyone else stops here. */
  async function signedIn(request: IncomingMessage): Promise<teachers.Account> {
    const token = sessionToken(request)
    const account = token ? await teachers.accountFor(db, token) : null
    if (!account) throw new Refusal(401, 'You are signed out.', 'signed-out')
    // The page says who it thinks is signed in. On a shared computer, someone else
    // may have signed in since, and this work must not land in their account.
    const expected = request.headers['x-account']
    if (expected !== undefined && expected !== account.id)
      throw new Refusal(401, 'Someone else is signed in now.', 'signed-out')
    return account
  }

  /** Students keep sets for themselves. Only a teacher can put one where others see it. */
  async function teacherOnly(request: IncomingMessage): Promise<teachers.Account> {
    const account = await signedIn(request)
    if (account.student) throw new Refusal(403, 'Only teachers can share sets by link.')
    return account
  }

  /** Erases files now if it can. Whatever is left is retried by the timer in main.ts. */
  const sweep = () => files.sweep(db).catch((error: Error) => console.error('Sweep failed:', error.message))

  async function api(request: IncomingMessage, response: ServerResponse, path: string[]): Promise<void> {
    const method = request.method ?? 'GET'
    if (method !== 'GET') refuseOtherSites(request)
    const [area, id, part, imageId] = path
    const fixed = area === 'codes' && id !== undefined
    const route = `${method} ${area}${fixed ? `/${id}` : id === undefined ? '' : '/:id'}${part === undefined ? '' : `/${part}`}${
      imageId === undefined ? '' : '/:image'
    }`
    if (path.length > 4) throw notFound()

    switch (route) {
      case 'GET session': {
        const token = sessionToken(request)
        return send(response, 200, { account: token ? await teachers.accountFor(db, token) : null })
      }
      case 'POST session': {
        const { email, password } = ((await readJson(request, 10_000)) ?? {}) as Record<string, unknown>
        if (typeof email !== 'string' || typeof password !== 'string') throw new Refusal(400, 'Fill in both boxes.')
        const account = await teachers.checkPassword(db, email, password, addressOf(request))
        if (!account) throw new Refusal(403, 'That email and password do not match an account.')
        // Students use shared computers, so theirs ends when the browser closes.
        await begin(request, response, account, !account.student)
        return send(response, 200, { account })
      }

      // Save codes, for students.
      case 'POST codes': {
        const { shareId } = ((await readJson(request, 1_000)) ?? {}) as Record<string, unknown>
        const made = typeof shareId === 'string' ? await codes.createCode(db, shareId, addressOf(request)) : null
        if (!made) throw new Refusal(403, 'To get a save code, open a link your teacher is sharing now.')
        await begin(request, response, made.account, false)
        return send(response, 201, made)
      }
      case 'POST codes/session': {
        const { code, keep } = ((await readJson(request, 1_000)) ?? {}) as Record<string, unknown>
        if (typeof code !== 'string') throw new Refusal(400, 'Type your save code.')
        const account = await codes.checkCode(db, code, addressOf(request))
        if (!account) throw new Refusal(403, 'No saved sets match that code. Check the words and the four numbers.')
        await begin(request, response, account, keep === true)
        return send(response, 200, { account })
      }
      case 'POST codes/replacement': {
        const account = await signedIn(request)
        if (account.email !== null) throw notFound()
        const code = await codes.replaceCode(db, account)
        await begin(request, response, account, false)
        return send(response, 200, { code })
      }
      case 'DELETE session': {
        await teachers.endSession(db, sessionToken(request))
        response.setHeader('set-cookie', cookie('', 0))
        return send(response, 200)
      }

      // For students. No account, and nothing here says whose set it is.
      case 'GET shared/:id': {
        const set = await sets.getShared(db, id)
        if (!set) throw notFound()
        return send(response, 200, { set })
      }
      case 'GET shared/:id/images/:image':
        return sendImage(response, await sets.sharedImage(db, id, imageId))

      // The signed-in teacher's or student's own sets.
      case 'GET sets': {
        const account = await signedIn(request)
        return send(response, 200, { sets: await sets.listSets(db, account.id) })
      }
      case 'GET sets/:id': {
        const account = await signedIn(request)
        const found = await sets.getSet(db, account.id, id)
        if (!found) throw notFound()
        return send(response, 200, found)
      }
      case 'PUT sets/:id': {
        const account = await signedIn(request)
        const tooBig = 'This set has too much text to save. Split it into two sets.'
        const set = sets.readServerSet(await readJson(request, maxSetBytes, tooBig))
        if (!set || set.id !== id) throw new Refusal(400, 'The set could not be read.')
        try {
          await sets.saveSet(db, account, set)
        } catch (error) {
          if (error instanceof sets.MissingImages)
            throw new Refusal(409, 'Some images were no longer on the server. Save again.', 'missing-images')
          throw error
        }
        await sweep()
        return send(response, 200)
      }
      case 'DELETE sets/:id': {
        const account = await signedIn(request)
        await sets.deleteSet(db, account.id, id)
        await sweep()
        return send(response, 200)
      }
      case 'POST sets/:id/share': {
        const account = await teacherOnly(request)
        const shareId = await sets.startSharing(db, account.id, id)
        if (!shareId) throw notFound()
        return send(response, 200, { shareId })
      }
      case 'DELETE sets/:id/share': {
        const account = await signedIn(request)
        if (!(await sets.stopSharing(db, account.id, id))) throw notFound()
        return send(response, 200)
      }
      case 'GET sets/:id/images/:image': {
        const account = await signedIn(request)
        return sendImage(response, await sets.ownImage(db, account.id, id, imageId))
      }
      case 'POST images': {
        const account = await signedIn(request)
        const body = await readBody(request, maxImageBytes, 'That image is too large. Use one under 1 MB.')
        const type = checkImage(body)
        if (!type) throw new Refusal(415, 'That image is not a JPG, PNG or WebP this site can use.')
        const added = await sets.addImage(db, (key) => files.put(key, body, type), account, type, body.length)
        return send(response, 201, { id: added })
      }
    }
    throw notFound()
  }

  async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    response.setHeader('x-content-type-options', 'nosniff')
    response.setHeader('referrer-policy', 'no-referrer')
    response.setHeader('content-security-policy', contentRules)
    response.setHeader('strict-transport-security', 'max-age=31536000')
    response.setHeader('x-robots-tag', 'noindex, nofollow')
    // Browsers keep nothing from the API, so an image can't outlive its share link.
    response.setHeader('cache-control', 'no-store')

    let path: string
    try {
      path = decodeURIComponent((request.url ?? '/').split('?')[0])
    } catch {
      throw notFound()
    }
    if (path === '/healthz') {
      await db.query('select 1')
      return send(response, 200)
    }
    if (path.startsWith('/api/')) return api(request, response, path.slice(5).split('/'))

    const file = site.get(path)
    if (!file) throw notFound()
    if (request.method !== 'GET' && request.method !== 'HEAD') throw new Refusal(405, 'Not allowed.')
    response.writeHead(200, { ...file.headers, 'content-length': file.body.length })
    response.end(request.method === 'HEAD' ? undefined : file.body)
  }

  return createServer((request, response) => {
    handle(request, response).catch((error: unknown) => {
      let refusal: Refusal
      if (error instanceof Refusal) refusal = error
      else if (error instanceof teachers.TooManyAttempts)
        refusal = new Refusal(429, 'Too many tries. Wait 15 minutes, then try again.')
      else if (error instanceof codes.NoRoom) refusal = new Refusal(413, error.message)
      else {
        // The address is left out, because it can hold a share link.
        console.error('Request failed:', request.method, error)
        refusal = new Refusal(503, 'The server had a problem. Try again in a minute.', 'server-problem')
      }
      if (response.headersSent) response.destroy()
      else {
        // The rest of a refused upload is not worth reading.
        if (refusal.status === 413) response.setHeader('connection', 'close')
        send(response, refusal.status, { error: refusal.message, code: refusal.code })
      }
    })
  })
}
