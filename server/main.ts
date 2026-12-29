import { join } from 'node:path'
import { createApp } from './app'
import { forgetOldCodes } from './codes'
import { readConfig } from './config'
import { connect, migrate } from './database'
import { Files } from './files'
import { forgetUnusedImages } from './sets'
import { forgetOldSignIns } from './teachers'

const config = readConfig()
const db = connect(config.databaseUrl)
const files = new Files(config.s3)

// A new database can take a moment to accept connections.
for (let tries = 1; ; tries++) {
  try {
    await migrate(db)
    break
  } catch (error) {
    if (tries === 10) throw error
    console.error('Waiting for the database:', (error as Error).message)
    await new Promise((done) => setTimeout(done, 3000))
  }
}

async function tidy() {
  try {
    await forgetOldSignIns(db)
    await forgetOldCodes(db)
    await forgetUnusedImages(db)
    await files.sweep(db)
  } catch (error) {
    console.error('Tidying failed and will be tried again:', (error as Error).message)
  }
}
void tidy()
const timer = setInterval(tidy, 10 * 60_000)

const siteFolder = process.env.SITE_FOLDER || join(import.meta.dirname, '../dist')
const server = createApp({ config, db, files, siteFolder })
server.listen(config.port, () => console.log(`Ready on port ${config.port}`))

// Lets requests that have started finish when the host replaces this copy.
for (const signal of ['SIGTERM', 'SIGINT'] as const)
  process.once(signal, () => {
    clearInterval(timer)
    server.close(() => db.end().then(() => process.exit(0)))
    server.closeIdleConnections()
    setTimeout(() => process.exit(0), 10_000).unref()
  })
