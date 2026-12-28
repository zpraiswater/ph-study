import { useState } from 'react'
import { Link } from 'react-router'
import { download } from '../components/download'
import { usePageTitle } from '../components/usePageTitle'
import { maxFileBytes, readSetFile, sameContent, writeSetFile } from '../lib/setFile'
import { count, newId } from '../lib/text'
import { StorageError, getSet, listSets, saveSet } from '../storage'

export function BackupPage() {
  usePageTitle('Backup')
  const [backupMessage, setBackupMessage] = useState('')
  const [report, setReport] = useState<{ lines: string[]; error: boolean }>()

  async function backUp() {
    const sets = await listSets()
    if (sets.length === 0) return setBackupMessage('There are no sets to back up.')
    const date = new Date().toLocaleDateString('en-CA')
    download(`study-sets-backup-${date}.json`, writeSetFile(sets))
    setBackupMessage(`${count(sets.length, 'set')} downloaded.`)
  }

  async function open(file: File) {
    const contents = file.size <= maxFileBytes ? readSetFile(await file.text().catch(() => '')) : null
    if (!contents) {
      setReport({
        lines: [
          `“${file.name}” is not a set file, or it is damaged. Choose a file that was downloaded from this site.`,
        ],
        error: true,
      })
      return
    }
    let added = 0
    let already = 0
    let problem = ''
    for (const set of contents.sets) {
      const existing = await getSet(set.id)
      if (existing && sameContent(existing, set)) {
        already++
        continue
      }
      try {
        // A changed set is added beside the saved one, never over it.
        await saveSet(existing ? { ...set, id: newId() } : set)
        added++
      } catch (error) {
        problem = error instanceof StorageError ? error.message : 'Some sets could not be saved.'
        break
      }
    }
    const unsaved = contents.sets.length - added - already
    setReport({
      lines: [
        `${count(added, 'set')} added.`,
        already ? `${count(already, 'set')} already here.` : '',
        contents.damaged ? `${count(contents.damaged, 'set')} in the file could not be read.` : '',
        problem && `${count(unsaved, 'set')} not added. ${problem}`,
      ].filter(Boolean),
      error: problem !== '' || contents.damaged > 0,
    })
  }

  return (
    <>
      <h1>Backup</h1>
      <p className="prose">
        Sets are saved in this browser only. Clearing the browser's history or site data erases them, so download a
        backup now and then.
      </p>
      <div className="actions">
        <button className="button main" onClick={backUp}>
          Back up all sets
        </button>
        <span role="status">{backupMessage}</span>
      </div>

      <h2>Open a set file</h2>
      <p className="prose">Open a backup, or a set file someone sent you. Sets you already have are not replaced.</p>
      <div className="field">
        <label htmlFor="file">Set file</label>
        <input
          id="file"
          type="file"
          accept=".json,application/json"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) open(file)
            e.target.value = ''
          }}
        />
      </div>
      <div role="status">
        {report?.lines.map((line) => (
          <p key={line} className={report.error ? 'error' : undefined}>
            {line}
          </p>
        ))}
        {report && !report.error && (
          <p>
            <Link to="/">Go to study sets</Link>
          </p>
        )}
      </div>
    </>
  )
}
