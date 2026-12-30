// Commands for whoever runs the site. Each needs the same environment variables
// as the server, so only someone with access to the server can use them.
import { createInterface } from 'node:readline'
import { Writable } from 'node:stream'
import { count } from '../src/lib/text'
import { checkExport, exportAll, restoreAll } from './archive'
import { countCodes, removeCode, tidyCode } from './codes'
import { readConfig } from './config'
import { connect, migrate, type Database } from './database'
import { Files } from './files'
import * as teachers from './teachers'

const help = `Commands:
  npm run teacher -- list
  npm run teacher -- add someone@school.org
  npm run teacher -- reset someone@school.org
  npm run teacher -- remove someone@school.org
  npm run student -- list, add, reset or remove, in the same way, for a demo student
  npm run code -- count
  npm run code -- remove
  npm run export -- backup.gz
  npm run restore -- backup.gz`

/** Stops with a message and no error details. */
class Stop extends Error {}

/** Asks a question. What is typed is not shown when `hidden` is set. */
function ask(question: string, hidden = false): Promise<string> {
  process.stdout.write(question)
  const output = hidden ? new Writable({ write: (_part, _encoding, done) => done() }) : process.stdout
  const reader = createInterface({ input: process.stdin, output, terminal: process.stdin.isTTY })
  return new Promise((done, fail) => {
    let answered = false
    reader.once('line', (line) => {
      answered = true
      reader.close()
      if (hidden) process.stdout.write('\n')
      done(line)
    })
    reader.once('close', () => answered || fail(new Stop('Stopped. Nothing was changed.')))
  })
}

async function askPassword(): Promise<string> {
  if (!process.stdin.isTTY) throw new Stop('Run this in a terminal, so the password can be typed.')
  for (;;) {
    const password = await ask(`New password, at least ${teachers.minPassword} characters (it will not show): `, true)
    const problem = teachers.passwordProblem(password)
    if (problem) console.log(problem)
    else if ((await ask('Type it again: ', true)) === password) return password
    else console.log('Those did not match. Try again.')
  }
}

/** `student` is for demo students, who sign in with an email but can't share. */
async function accountCommand(db: Database, files: Files, student: boolean, action = '', email = '') {
  const kind = student ? 'demo student' : 'teacher'
  if (action === 'list') {
    const all = await teachers.listTeachers(db, student)
    for (const { email, sets, password } of all)
      console.log(`${email}  ${count(sets, 'set')}${password ? '' : '  needs a password: use reset'}`)
    if (all.length === 0) console.log(`No ${kind}s yet.`)
    return
  }
  if (!['add', 'reset', 'remove'].includes(action)) throw new Stop(help)
  const problem = teachers.emailProblem(email)
  if (problem) throw new Stop(problem)
  const found = (await teachers.listTeachers(db, student)).find((t) => t.email === teachers.cleanEmail(email))

  if (action === 'add') {
    if (found) throw new Stop(`That ${kind} already has an account. To change the password, use reset.`)
    if (!(await teachers.addTeacher(db, email, await askPassword(), student)))
      throw new Stop('Another account already uses that email.')
    console.log(`${email} can sign in now.`)
    return
  }
  if (!found) throw new Stop(`There is no ${kind} with that email.`)
  if (action === 'reset') {
    await teachers.resetPassword(db, email, await askPassword())
    console.log(`Password changed. ${email} is signed out everywhere.`)
    return
  }
  const typed = await ask(
    `This deletes ${email} and ${count(found.sets, 'set')} for good, with their images and share links.\nType the email again to go ahead: `,
  )
  if (teachers.cleanEmail(typed) !== found.email) throw new Stop('That did not match. Nothing was deleted.')
  await teachers.removeTeacher(db, email)
  await files.sweep(db)
  console.log('Deleted.')
}

/** Students' save codes. A lost code can't be looked up, so only someone who has it can name it here. */
async function codeCommand(db: Database, files: Files, action = '') {
  if (action === 'count') {
    const { codes, sets } = await countCodes(db)
    console.log(`${count(codes, 'save code')} with ${count(sets, 'set')}.`)
    return
  }
  if (action !== 'remove') throw new Stop(help)
  const code = tidyCode(await ask('This deletes a save code with its sets and images for good.\nSave code to delete: '))
  if (!code) throw new Stop('That is not a whole save code. Nothing was deleted.')
  if (!(await removeCode(db, code))) throw new Stop('No saved sets match that code. Nothing was deleted.')
  await files.sweep(db)
  console.log('Deleted.')
}

const [command, ...rest] = process.argv.slice(2)
let db: Database | undefined
try {
  if (!['teacher', 'student', 'code', 'export', 'restore'].includes(command)) throw new Stop(help)
  const config = readConfig()
  db = connect(config.databaseUrl)
  const files = new Files(config.s3)
  await migrate(db)

  if (command === 'teacher' || command === 'student')
    await accountCommand(db, files, command === 'student', rest[0], rest[1])
  else if (command === 'code') await codeCommand(db, files, rest[0])
  else {
    const path = rest[0]
    if (!path) throw new Stop(help)
    if (command === 'export') {
      const made = await exportAll(db, files, path)
      await checkExport(path)
      console.log(`Saved ${count(made.sets, 'set')} and ${count(made.images, 'image')} to ${path}.`)
      console.log('Keep this file private. It holds teacher emails and sets that are not shared. Passwords are left out.')
    } else {
      const done = await restoreAll(db, files, path)
      console.log(`Added ${count(done.added, 'set')} and ${count(done.images, 'image')}.`)
      if (done.newCodes) console.log(`Added ${count(done.newCodes, 'save code')}. They work as before.`)
      if (done.skipped) console.log(`Left ${count(done.skipped, 'set')} alone, because they are already here.`)
      for (const title of done.linksLost) console.log(`“${title}” needs a new share link. Its old one is in use here.`)
      for (const email of done.newTeachers)
        console.log(`${email} needs a password: npm run teacher -- reset ${email}`)
      for (const email of done.newStudents)
        console.log(`${email} needs a password: npm run student -- reset ${email}`)
    }
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
} finally {
  await db?.end()
}
