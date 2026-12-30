// Runs the real server against a real, empty Postgres database:
//   TEST_DATABASE_URL=postgresql://... npm test
// Everything in that database is erased. Without the variable these are skipped.
import { mkdtempSync, writeFileSync } from 'node:fs'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from './app'
import { checkExport, exportAll, restoreAll } from './archive'
import * as codes from './codes'
import { codeWords } from './codeWords'
import { connect, migrate, type Database } from './database'
import { Files } from './files'
import { samples } from './testImages'
import * as teachers from './teachers'

const url = process.env.TEST_DATABASE_URL

/** A bucket in memory that can be made to fail. */
class MemoryFiles extends Files {
  stored = new Map<string, Uint8Array>()
  down = false
  constructor() {
    super({ endpoint: 'http://unused', region: 'x', bucket: 'x', accessKeyId: 'x', secretAccessKey: 'x', forcePathStyle: true })
  }
  private check() {
    if (this.down) throw new Error('bucket down')
  }
  override async put(id: string, body: Uint8Array) {
    this.check()
    this.stored.set(id, body)
  }
  override async get(id: string) {
    this.check()
    return this.stored.get(id) ?? null
  }
  override async remove(id: string) {
    this.check()
    this.stored.delete(id)
  }
}

describe.skipIf(!url)('the server', () => {
  let db: Database
  let files: MemoryFiles
  let server: Server
  let site: string
  const password = 'correct horse battery'

  beforeAll(async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    db = connect(url!)
    await db.query('drop schema public cascade; create schema public')
    // Two copies starting at once.
    await Promise.all([migrate(db), migrate(db)])
  })
  afterAll(() => db.end())

  beforeEach(async () => {
    await db.query('truncate teachers, login_failures, files_to_delete cascade')
    files = new MemoryFiles()
    const folder = mkdtempSync(join(tmpdir(), 'site-'))
    writeFileSync(join(folder, 'index.html'), '<title>home</title>')
    server = createApp({ config: { clientIpHeader: 'x-real-ip' }, db, files, siteFolder: folder })
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
    site = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
    for (const email of ['owner@school.org', 'other@school.org']) await teachers.addTeacher(db, email, password)
    return () => new Promise<void>((done) => (server.close(() => done()), server.closeAllConnections()))
  })

  type Options = { cookie?: string; json?: unknown; body?: BodyInit; headers?: Record<string, string> }
  function ask(method: string, path: string, { cookie = '', json, body, headers }: Options = {}) {
    return fetch(site + path, {
      method,
      headers: {
        origin: site,
        ...(cookie && { cookie }),
        ...(json !== undefined && { 'content-type': 'application/json' }),
        ...headers,
      },
      body: json === undefined ? body : JSON.stringify(json),
    })
  }
  async function signIn(email: string) {
    const response = await ask('POST', '/api/session', { json: { email, password } })
    expect(response.status).toBe(200)
    return response.headers.get('set-cookie')!.split(';')[0]
  }
  async function upload(cookie: string, image: Buffer = samples['image/png']) {
    const response = await ask('POST', '/api/images', { cookie, body: new Uint8Array(image) })
    expect(response.status).toBe(201)
    return ((await response.json()) as { id: string }).id
  }
  const makeSet = (id: string, images: string[], title = 'Cells') => ({
    id,
    title,
    subject: '',
    description: '',
    cards: images.length
      ? images.map((image, i) => ({ id: `c${i}`, term: '', definition: `d${i}`, termImage: { id: image, description: 'x' } }))
      : [{ id: 'c', term: 't', definition: 'd' }],
    createdAt: 5,
    updatedAt: 6,
  })
  const put = (cookie: string, set: { id: string }) => ask('PUT', `/api/sets/${set.id}`, { cookie, json: set })
  async function share(cookie: string, id: string) {
    return ((await (await ask('POST', `/api/sets/${id}/share`, { cookie })).json()) as { shareId: string }).shareId
  }

  /** A set with one image, saved and shared by the owner. */
  async function shared() {
    const owner = await signIn('owner@school.org')
    const image = await upload(owner)
    expect((await put(owner, makeSet('a', [image]))).status).toBe(200)
    return { owner, image, link: await share(owner, 'a') }
  }

  it('lets a signed-out student open a shared set and its images, and nothing else', async () => {
    const { image, link } = await shared()
    expect(link).toMatch(/^[\w-]{22}$/)
    const response = await ask('GET', `/api/shared/${link}`)
    const text = await response.text()
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(JSON.parse(text).set).toMatchObject({ id: `share-${link}`, title: 'Cells' })
    expect(text).not.toContain('school.org')

    const picture = await ask('GET', `/api/shared/${link}/images/${image}`)
    expect(picture.headers.get('content-type')).toBe('image/png')
    expect(picture.headers.get('cache-control')).toBe('no-store')
    expect(Buffer.from(await picture.arrayBuffer())).toEqual(samples['image/png'])

    const tries: [string, string, unknown?][] = [
      ['GET', '/api/sets'],
      ['GET', '/api/sets/a'],
      ['PUT', '/api/sets/a', makeSet('a', [])],
      ['DELETE', '/api/sets/a'],
      ['POST', '/api/sets/a/share'],
      ['DELETE', '/api/sets/a/share'],
      ['GET', `/api/sets/a/images/${image}`],
      ['POST', '/api/images'],
    ]
    for (const [method, path, json] of tries) expect((await ask(method, path, { json })).status, path).toBe(401)
    for (const [method, path] of [
      ['GET', '/api/shared'],
      ['GET', '/api/shared/a'],
      ['GET', '/api/shared/%25'],
      ['GET', `/api/shared/${link.slice(0, -1)}`],
      ['PUT', `/api/shared/${link}`],
      ['DELETE', `/api/shared/${link}`],
      ['GET', `/api/shared/${link}/images`],
      ['GET', `/api/shared/${link}/images/nope`],
      ['GET', '/api/teachers'],
      ['POST', '/api/teachers'],
    ])
      expect((await ask(method, path)).status, `${method} ${path}`).toBe(404)
  })

  it('stops a second teacher from seeing or changing the set', async () => {
    const { owner, image, link } = await shared()
    const other = await signIn('other@school.org')
    for (const [method, path] of [
      ['GET', '/api/sets/a'],
      ['GET', `/api/sets/a/images/${image}`],
      ['POST', '/api/sets/a/share'],
      ['DELETE', '/api/sets/a/share'],
    ])
      expect((await ask(method, path, { cookie: other })).status, `${method} ${path}`).toBe(404)
    await ask('DELETE', '/api/sets/a', { cookie: other })
    expect(await (await ask('GET', '/api/sets', { cookie: other })).json()).toEqual({ sets: [] })

    // The same id makes a separate set of their own, and can't take the owner's image.
    expect((await put(other, makeSet('a', [image], 'Taken'))).status).toBe(409)
    expect((await ask('GET', '/api/sets/a', { cookie: other })).status).toBe(404)
    expect((await put(other, makeSet('a', [], 'Mine'))).status).toBe(200)

    const found = (await (await ask('GET', '/api/sets/a', { cookie: owner })).json()) as { set: object; shareId: string }
    expect(found).toMatchObject({ set: { title: 'Cells' }, shareId: link })
    expect((await ask('GET', `/api/shared/${link}/images/${image}`)).status).toBe(200)
  })

  it('does not let a share link reach an image in another set', async () => {
    const { owner, link } = await shared()
    const secret = await upload(owner)
    const unsaved = await upload(owner)
    await put(owner, makeSet('b', [secret]))
    for (const id of [secret, unsaved]) expect((await ask('GET', `/api/shared/${link}/images/${id}`)).status).toBe(404)
    // Nor can one set borrow another's image.
    expect((await put(owner, makeSet('a', [secret]))).status).toBe(409)
  })

  it('cuts off the set and its images when sharing stops, for good', async () => {
    const { owner, image, link } = await shared()
    expect(await share(owner, 'a')).toBe(link)
    expect((await ask('DELETE', '/api/sets/a/share', { cookie: owner })).status).toBe(200)
    const gone = async () => {
      expect((await ask('GET', `/api/shared/${link}`)).status).toBe(404)
      expect((await ask('GET', `/api/shared/${link}/images/${image}`)).status).toBe(404)
    }
    await gone()
    expect(await share(owner, 'a')).not.toBe(link)
    await gone()
    expect((await ask('GET', `/api/sets/a/images/${image}`, { cookie: owner })).status).toBe(200)
  })

  it('erases image files when their card or set goes, even if the bucket was down', async () => {
    const { owner, image } = await shared()
    const second = await upload(owner)
    await put(owner, makeSet('a', [image, second]))
    expect(files.stored.size).toBe(2)
    await put(owner, makeSet('a', [second]))
    expect([...files.stored.keys()]).toEqual([second])
    files.down = true
    expect((await ask('DELETE', '/api/sets/a', { cookie: owner })).status).toBe(200)
    expect(files.stored.size).toBe(1)
    files.down = false
    await files.sweep(db)
    expect(files.stored.size).toBe(0)
    expect((await db.query('select * from files_to_delete')).rowCount).toBe(0)
  })

  it('keeps the old version when a save fails', async () => {
    const { owner } = await shared()
    expect((await put(owner, makeSet('a', ['never-uploaded'], 'New'))).status).toBe(409)
    expect(await (await ask('GET', '/api/sets/a', { cookie: owner })).json()).toMatchObject({ set: { title: 'Cells' } })
    files.down = true
    expect((await ask('POST', '/api/images', { cookie: owner, body: new Uint8Array(samples['image/png']) })).status).toBe(503)
  })

  it('refuses files that are not images, and ones that are too big', async () => {
    const owner = await signIn('owner@school.org')
    const send = async (body: BodyInit) => (await ask('POST', '/api/images', { cookie: owner, body })).status
    expect(await send('<svg xmlns="http://www.w3.org/2000/svg"></svg>'.padEnd(100))).toBe(415)
    expect(await send('')).toBe(415)
    expect(await send(new Uint8Array(1_000_001))).toBe(413)
    expect(files.stored.size).toBe(0)
    for (const image of Object.values(samples)) await upload(owner, image)
  })

  it('checks what is in a set', async () => {
    const owner = await signIn('owner@school.org')
    const good = makeSet('a', [])
    for (const bad of [
      null,
      [],
      { ...good, title: '' },
      { ...good, cards: 'x' },
      { ...good, cards: [null] },
      { ...good, cards: [{ term: 5, definition: '' }] },
      { ...good, cards: [{ term: 'a', definition: 'b', termImage: { id: '../x' } }] },
      { ...good, id: 'b' },
    ])
      expect((await ask('PUT', '/api/sets/a', { cookie: owner, json: bad })).status, JSON.stringify(bad)).toBe(400)
    const odd = { ...good, title: "'; drop table sets; -- \ud800 \u0000", updatedAt: 1e300 }
    expect((await put(owner, odd)).status).toBe(200)
    expect((await ask('GET', '/api/sets', { cookie: owner })).status).toBe(200)
  })

  it('refuses requests that come from another website', async () => {
    const { owner } = await shared()
    for (const origin of ['https://evil.example', 'null', '', site.replace('127', '128')]) {
      const headers = { origin }
      expect((await ask('DELETE', '/api/sets/a', { cookie: owner, headers })).status, origin).toBe(403)
      expect((await ask('POST', '/api/session', { json: {}, headers })).status, origin).toBe(403)
    }
    expect((await ask('GET', '/api/sets/a', { cookie: owner })).status).toBe(200)
  })

  it('keeps passwords and sign-ins safe', async () => {
    const response = await ask('POST', '/api/session', { json: { email: ' OWNER@school.org ', password } })
    const cookie = response.headers.get('set-cookie')!
    for (const part of ['__Host-session=', 'HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/']) expect(cookie).toContain(part)
    const { rows } = await db.query('select password_hash, token_hash from teachers join sessions on teacher_id = id')
    expect(rows[0].password_hash).toMatch(/^\$argon2id\$/)
    expect(cookie).not.toContain(rows[0].token_hash)

    const token = cookie.split(';')[0]
    const status = async () => (await ask('GET', '/api/sets', { cookie: token })).status
    expect(await status()).toBe(200)
    expect((await ask('GET', '/api/sets', { cookie: token, headers: { 'x-account': 'someone-else' } })).status).toBe(401)
    await ask('DELETE', '/api/session', { cookie: token })
    expect(await status()).toBe(401)

    const again = await signIn('owner@school.org')
    await teachers.resetPassword(db, 'owner@school.org', 'a different password')
    expect((await ask('GET', '/api/sets', { cookie: again })).status).toBe(401)
    const late = await signIn('other@school.org')
    await db.query('update sessions set expires_at = now()')
    expect((await ask('GET', '/api/sets', { cookie: late })).status).toBe(401)
  })

  it('limits repeated tries, even when sent all at once, without locking out other people', async () => {
    const attempt = async (email: string, word: string, ip = '1.1.1.1') =>
      (await ask('POST', '/api/session', { json: { email, password: word }, headers: { 'x-real-ip': ip } })).status
    const results = await Promise.all(Array.from({ length: 20 }, () => attempt('owner@school.org', 'wrong password')))
    expect(results.filter((status) => status === 403)).toHaveLength(8)
    expect(results.filter((status) => status === 429)).toHaveLength(12)
    expect(await attempt('owner@school.org', password)).toBe(429)
    expect(await attempt('owner@school.org', password, '2.2.2.2')).toBe(200)
    expect(await attempt('other@school.org', password)).toBe(200)
    expect(await attempt('nobody@school.org', password)).toBe(403)
    // Guessing one email from many addresses is limited too.
    const spread = await Promise.all(
      Array.from({ length: 40 }, (_, i) => attempt('other@school.org', 'wrong password', `3.3.3.${i}`)),
    )
    expect(spread.filter((status) => status === 403)).toHaveLength(30)
    expect(JSON.stringify((await db.query('select * from login_failures')).rows)).not.toMatch(/school|1\.1\.1/)
  })

  it('serves only the site files', async () => {
    const home = await ask('GET', '/')
    expect(await home.text()).toContain('home')
    expect(home.headers.get('content-security-policy')).toContain("frame-ancestors 'none'")
    for (const path of ['/../package.json', '/%2e%2e/package.json', '/%2e%2e%2fpackage.json', '/server/app.ts', '/%'])
      expect((await ask('GET', path)).status, path).toBe(404)
    expect((await ask('GET', '/healthz')).status).toBe(200)
  })

  it('deletes everything when a teacher is removed', async () => {
    const { owner, link } = await shared()
    await teachers.removeTeacher(db, 'owner@school.org')
    await files.sweep(db)
    expect(files.stored.size).toBe(0)
    expect((await ask('GET', '/api/sets', { cookie: owner })).status).toBe(401)
    expect((await ask('GET', `/api/shared/${link}`)).status).toBe(404)
  })

  it('exports everything to one file and restores it on an empty server, links included', async () => {
    const { owner, link } = await shared()
    await put(owner, makeSet('plain', [], 'Español 𝛑'))
    const path = join(mkdtempSync(join(tmpdir(), 'export-')), 'all.gz')
    expect(await exportAll(db, files, path)).toEqual({ teachers: 2, codes: 0, sets: 2, images: 1 })

    // Restoring where it all still exists changes nothing.
    expect(await restoreAll(db, files, path)).toMatchObject({ added: 0, skipped: 2, newTeachers: [] })

    await db.query('truncate teachers cascade')
    files.stored.clear()
    expect(await restoreAll(db, files, path)).toMatchObject({
      added: 2,
      images: 1,
      newTeachers: ['other@school.org', 'owner@school.org'],
      linksLost: [],
    })
    const opened = (await (await ask('GET', `/api/shared/${link}`)).json()) as {
      set: { cards: { termImage: { id: string } }[] }
    }
    const picture = await ask('GET', `/api/shared/${link}/images/${opened.set.cards[0].termImage.id}`)
    expect(Buffer.from(await picture.arrayBuffer())).toEqual(samples['image/png'])

    // No one can sign in until a password is set.
    expect((await ask('POST', '/api/session', { json: { email: 'owner@school.org', password } })).status).toBe(403)
    await teachers.resetPassword(db, 'owner@school.org', password)
    const list = await ask('GET', '/api/sets', { cookie: await signIn('owner@school.org') })
    expect(((await list.json()) as { sets: { title: string }[] }).sets.map((s) => s.title).sort()).toEqual([
      'Cells',
      'Español 𝛑',
    ])
  })

  describe('save codes', () => {
    async function makeCode(link: string) {
      const response = await ask('POST', '/api/codes', { json: { shareId: link } })
      expect(response.status).toBe(201)
      const { code, account } = (await response.json()) as { code: string; account: { id: string } }
      return { code, account, header: response.headers.get('set-cookie')!, cookie: response.headers.get('set-cookie')!.split(';')[0] }
    }
    const open = (code: unknown, more: object = {}, ip = '1.1.1.1') =>
      ask('POST', '/api/codes/session', { json: { code, ...more }, headers: { 'x-real-ip': ip } })

    it('are plain, unique and forgiving to type', () => {
      expect(new Set(codeWords).size).toBe(codeWords.length)
      expect(codeWords.length).toBeGreaterThan(450)
      expect(codeWords.every((word) => /^[a-z]{3,}$/.test(word))).toBe(true)
      const code = codes.makeCode()
      expect(code).toMatch(/^([a-z]+-){4}\d{4}$/)
      expect(codes.tidyCode(`  ${code.toUpperCase().replaceAll('-', '  ')} `)).toBe(code)
      for (const bad of ['', 'one-two', 'a-b-c-d-12', `${code}-extra`]) expect(codes.tidyCode(bad)).toBe('')
    })

    it('keep a student\'s sets, open them elsewhere, and store nothing about who it is', async () => {
      const { link, owner } = await shared()
      const { code, cookie, header } = await makeCode(link)
      expect(header).not.toContain('Max-Age')
      const image = await upload(cookie)
      expect((await put(cookie, makeSet('mine', [image]))).status).toBe(200)

      const elsewhere = await open(code.toUpperCase().replaceAll('-', ' '), { keep: true })
      expect(elsewhere.headers.get('set-cookie')).toContain('Max-Age=1209600')
      const second = elsewhere.headers.get('set-cookie')!.split(';')[0]
      expect((await ask('GET', `/api/sets/mine/images/${image}`, { cookie: second })).status).toBe(200)

      const { rows } = await db.query('select * from teachers where email is null')
      expect(rows).toHaveLength(1)
      expect(Object.keys(rows[0]).sort()).toEqual(['code_hash', 'code_used', 'created_at', 'email', 'id', 'password_hash', 'student'])
      expect(JSON.stringify(rows)).not.toContain(code)

      // Apart from the teacher's sets, in both directions.
      expect((await ask('GET', '/api/sets/a', { cookie })).status).toBe(404)
      expect((await ask('GET', '/api/sets/mine', { cookie: owner })).status).toBe(404)
      await ask('DELETE', '/api/sets/mine', { cookie: owner })
      expect((await ask('GET', '/api/sets/mine', { cookie })).status).toBe(200)
    })

    it('never let a student share', async () => {
      const { link } = await shared()
      const { cookie } = await makeCode(link)
      await put(cookie, makeSet('mine', []))
      expect((await ask('POST', '/api/sets/mine/share', { cookie })).status).toBe(403)
      expect((await db.query('select from sets where share_id is not null')).rowCount).toBe(1)
    })

    it('can only be made from a set being shared now', async () => {
      const { link, owner } = await shared()
      const status = async (json: unknown) => (await ask('POST', '/api/codes', { json })).status
      for (const bad of [{}, null, { shareId: 'nope' }, { shareId: 5 }]) expect(await status(bad)).toBe(403)
      expect((await ask('POST', '/api/codes', { json: { shareId: link }, headers: { origin: 'https://evil.example' } })).status).toBe(403)
      await ask('DELETE', '/api/sets/a/share', { cookie: owner })
      expect(await status({ shareId: link })).toBe(403)
      expect((await codes.countCodes(db)).codes).toBe(0)
    })

    it('limit guessing without stopping teachers at the same school', async () => {
      const old = 'insert into login_failures (key) select $1 from generate_series(1, 299)'
      const { createHash } = await import('node:crypto')
      await db.query(old, [createHash('sha256').update('codes tried 1.1.1.1').digest('hex')])
      expect((await open('maple-river-tiger-lemon-0000')).status).toBe(403)
      expect((await open('maple-river-tiger-lemon-0000')).status).toBe(429)
      const headers = { 'x-real-ip': '1.1.1.1' }
      expect((await ask('POST', '/api/session', { json: { email: 'owner@school.org', password }, headers })).status).toBe(200)
    })

    it('can be replaced, which stops the old one', async () => {
      const { link, owner } = await shared()
      const { code, cookie } = await makeCode(link)
      await put(cookie, makeSet('mine', []))
      const response = await ask('POST', '/api/codes/replacement', { cookie })
      const next = ((await response.json()) as { code: string }).code
      expect((await open(code)).status).toBe(403)
      expect((await ask('GET', '/api/sets', { cookie })).status).toBe(401)
      const again = (await open(next)).headers.get('set-cookie')!.split(';')[0]
      expect((await ask('GET', '/api/sets/mine', { cookie: again })).status).toBe(200)
      expect((await ask('POST', '/api/codes/replacement', { cookie: owner })).status).toBe(404)
      expect((await ask('POST', '/api/codes/replacement')).status).toBe(401)
    })

    it('hold a limited amount, even when filled all at once', async () => {
      const { link, owner } = await shared()
      const { cookie, account } = await makeCode(link)
      await db.query(
        `insert into sets select $1, 'x' || n, 't', '', '', '[]', null, 1, 1 from generate_series(1, 98) n`,
        [account.id],
      )
      const results = await Promise.all([1, 2, 3, 4].map((n) => put(cookie, makeSet(`n${n}`, []))))
      expect(results.map((r) => r.status).sort()).toEqual([200, 200, 413, 413])
      await db.query(`insert into images (id, teacher_id, type, size, ready) values ('big', $1, 'image/png', 24999990, true)`, [account.id])
      expect((await ask('POST', '/api/images', { cookie, body: new Uint8Array(samples['image/png']) })).status).toBe(413)
      // Teachers are not limited.
      await db.query(`insert into sets select id, 'x' || n, 't', '', '', '[]', null, 1, 1 from generate_series(1, 120) n, teachers where email = 'owner@school.org'`)
      expect((await put(owner, makeSet('more', []))).status).toBe(200)
    })

    it('are cleared after a year unused, or by command, with their files', async () => {
      const { link } = await shared()
      const one = await makeCode(link)
      const two = await makeCode(link)
      await put(one.cookie, makeSet('mine', [await upload(one.cookie)]))
      await put(two.cookie, makeSet('mine', [await upload(two.cookie)]))
      await codes.forgetOldCodes(db)
      expect((await codes.countCodes(db)).codes).toBe(2)
      await db.query(`update teachers set code_used = now() - interval '14 months' where id = $1`, [one.account.id])
      await codes.forgetOldCodes(db)
      expect(await codes.countCodes(db)).toEqual({ codes: 1, sets: 1 })
      expect(await codes.removeCode(db, 'maple-river-tiger-lemon-0000')).toBe(false)
      expect(await codes.removeCode(db, two.code)).toBe(true)
      await files.sweep(db)
      expect(files.stored.size).toBe(1)
      expect(await teachers.listTeachers(db)).toHaveLength(2)
    })

    it('still work after an export and restore', async () => {
      const { link } = await shared()
      const { code, cookie } = await makeCode(link)
      await put(cookie, makeSet('mine', [await upload(cookie)]))
      const path = join(mkdtempSync(join(tmpdir(), 'export-')), 'all.gz')
      expect(await exportAll(db, files, path)).toEqual({ teachers: 2, codes: 1, sets: 2, images: 2 })
      await db.query('truncate teachers cascade')
      files.stored.clear()
      expect(await restoreAll(db, files, path)).toMatchObject({ added: 2, newCodes: 1 })
      const again = (await open(code)).headers.get('set-cookie')!.split(';')[0]
      expect((await ask('GET', '/api/sets/mine', { cookie: again })).status).toBe(200)
      expect(await restoreAll(db, files, path)).toMatchObject({ added: 0, skipped: 2, newCodes: 0 })
    })
  })

  describe('a demo student with an email', () => {
    const email = 'student@school.org'
    beforeEach(async () => void (await teachers.addTeacher(db, email, password, true)))

    it('keeps sets but can\'t share, and is signed in only until the browser closes', async () => {
      const response = await ask('POST', '/api/session', { json: { email, password } })
      expect(((await response.json()) as { account: object }).account).toMatchObject({ email, student: true })
      expect(response.headers.get('set-cookie')).not.toMatch(/max-age/i)
      const cookie = response.headers.get('set-cookie')!.split(';')[0]
      expect(await (await ask('GET', '/api/session', { cookie })).json()).toMatchObject({ account: { student: true } })
      expect((await put(cookie, makeSet('mine', [await upload(cookie)]))).status).toBe(200)
      expect((await ask('POST', '/api/sets/mine/share', { cookie })).status).toBe(403)
      // Has no save code to replace.
      expect((await ask('POST', '/api/codes/replacement', { cookie })).status).toBe(404)
      const { rows } = await db.query('select share_id from sets')
      expect(rows).toEqual([{ share_id: null }])
    })

    it('has the same limited room as a save code', async () => {
      const cookie = await signIn(email)
      for (let i = 0; i < codes.studentLimits.sets; i++) await put(cookie, makeSet(`s${i}`, []))
      expect((await put(cookie, makeSet('extra', []))).status).not.toBe(200)
    })

    it('is listed apart from teachers and is never cleared as an old code', async () => {
      expect((await teachers.listTeachers(db, true)).map((t) => t.email)).toEqual([email])
      expect((await teachers.listTeachers(db)).map((t) => t.email)).toEqual(['other@school.org', 'owner@school.org'])
      await codes.forgetOldCodes(db)
      expect(await teachers.listTeachers(db, true)).toHaveLength(1)
    })

    it('is still a student after an export and restore', async () => {
      await put(await signIn(email), makeSet('mine', []))
      const path = join(mkdtempSync(join(tmpdir(), 'export-')), 'all.gz')
      await exportAll(db, files, path)
      await db.query('truncate teachers cascade')
      expect(await restoreAll(db, files, path)).toMatchObject({ added: 1, newStudents: [email] })
      await teachers.resetPassword(db, email, password)
      expect((await ask('POST', '/api/sets/mine/share', { cookie: await signIn(email) })).status).toBe(403)
    })
  })

  it('refuses a damaged export before changing anything', async () => {
    await shared()
    const folder = mkdtempSync(join(tmpdir(), 'export-'))
    const path = join(folder, 'all.gz')
    await exportAll(db, files, path)
    const { gunzipSync, gzipSync } = await import('node:zlib')
    const { readFileSync } = await import('node:fs')
    const whole = readFileSync(path)
    const lines = gunzipSync(whole).toString().trimEnd().split('\n')
    const bad = {
      'cut off': whole.subarray(0, whole.length - 20),
      'no end': gzipSync(lines.slice(0, -1).join('\n')),
      'image gone': gzipSync(lines.filter((line) => !line.includes('"type":"image"')).join('\n')),
      'not ours': gzipSync('{"a":1}'),
      'not zipped': Buffer.from('hello'),
    }
    await db.query('truncate teachers cascade')
    for (const [name, content] of Object.entries(bad)) {
      writeFileSync(join(folder, 'bad.gz'), content)
      await expect(checkExport(join(folder, 'bad.gz')), name).rejects.toThrow('Nothing was changed')
      await expect(restoreAll(db, files, join(folder, 'bad.gz')), name).rejects.toThrow()
    }
    expect((await db.query('select * from teachers')).rowCount).toBe(0)
  })
})
