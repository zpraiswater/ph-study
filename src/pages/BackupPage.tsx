import { useState } from 'react'
import { Link } from 'react-router'
import { download, setBlob } from '../components/download'
import { OpenSetFile, ReportLines, type Report } from '../components/OpenSetFile'
import { usePageTitle } from '../components/usePageTitle'
import { count } from '../lib/text'
import { getSet, listSets } from '../storage'
import type { StudySet } from '../types'

/** Backups bigger than this are split, because browsers struggle to open one huge file. */
const largestBackup = 150_000_000

export function BackupPage() {
  usePageTitle('Backup')
  const [message, setMessage] = useState('')
  const [report, setReport] = useState<Report>()

  async function backUp() {
    const summaries = await listSets()
    if (summaries.length === 0) return setMessage('There are no sets to back up.')
    setMessage('Preparing the backup…')

    const files: Blob[] = []
    let group: StudySet[] = []
    let size = 0
    let saved = 0
    for (const { id } of summaries) {
      const set = await getSet(id)
      if (!set) continue
      const length = JSON.stringify(set).length
      if (group.length && size + length > largestBackup) {
        files.push(setBlob(group))
        group = []
        size = 0
      }
      group.push(set)
      size += length
      saved++
    }
    if (group.length) files.push(setBlob(group))

    const date = new Date().toLocaleDateString('en-CA')
    files.forEach((file, i) => {
      const part = files.length > 1 ? `-${i + 1}-of-${files.length}` : ''
      download(`study-sets-backup-${date}${part}.json`, file)
    })
    const missed = summaries.length - saved
    setMessage(
      [
        `${count(saved, 'set')} downloaded${files.length > 1 ? ` in ${files.length} files. Keep them all` : ''}.`,
        missed ? `${count(missed, 'set')} could not be read.` : '',
      ].join(' '),
    )
  }

  return (
    <>
      <h1>Backup</h1>
      <p className="prose">
        Sets are saved in this browser only. Clearing the browser's history or site data erases them, so download a
        backup now and then. Images are included.
      </p>
      <div className="actions">
        <button
          className="button main"
          onClick={() => backUp().catch(() => setMessage('The backup could not be made. Try again.'))}
        >
          Back up all sets
        </button>
        <span role="status">{message}</span>
      </div>

      <h2>Open a set file</h2>
      <p className="prose">Open a backup, or a set file someone sent you. Sets you already have are not replaced.</p>
      <div className="actions">
        <OpenSetFile onReport={setReport} />
      </div>
      <ReportLines report={report} />
      {report && !report.error && (
        <p>
          <Link to="/">Go to study sets</Link>
        </p>
      )}
    </>
  )
}
