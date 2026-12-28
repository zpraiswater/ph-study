import { useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { checkImages } from '../lib/imageFile'
import { maxFileBytes, readSetFile, sameContent } from '../lib/setFile'
import { count, newId } from '../lib/text'
import { StorageError, getSet, saveSet } from '../storage'

export interface Report {
  lines: string[]
  error: boolean
}

interface Result {
  report: Report
  /** The set to go to when the file held just one and nothing went wrong. */
  only?: string
}

/** Adds every set in a file to this browser. Nothing already saved is replaced. */
async function addSetsFrom(file: File): Promise<Result> {
  const contents = file.size <= maxFileBytes ? readSetFile(await file.text().catch(() => '')) : null
  if (!contents) {
    const text = `“${file.name}” is not a set file, or it is damaged. Choose a file that was downloaded from this site.`
    return { report: { lines: [text], error: true } }
  }
  let added = 0
  let already = 0
  let badImages = contents.badImages
  let problem = ''
  let last = ''
  for (const inFile of contents.sets) {
    const { set, removed } = await checkImages(inFile)
    badImages += removed
    try {
      const existing = await getSet(set.id)
      if (existing && sameContent(existing, set)) {
        already++
        last = set.id
        continue
      }
      // A changed set is added beside the saved one, never over it.
      const adding = existing ? { ...set, id: newId() } : set
      await saveSet(adding)
      added++
      last = adding.id
    } catch (error) {
      problem = error instanceof StorageError ? error.message : 'Some sets could not be saved.'
      break
    }
  }
  const unsaved = contents.sets.length - added - already
  const error = problem !== '' || contents.damaged > 0 || badImages > 0
  return {
    only: contents.sets.length === 1 && !error ? last : undefined,
    report: {
      lines: [
        `${count(added, 'set')} added.`,
        already ? `${count(already, 'set')} already here.` : '',
        contents.damaged ? `${count(contents.damaged, 'set')} in the file could not be read.` : '',
        badImages ? `${count(badImages, 'image')} left out, because they are damaged or not an allowed type.` : '',
        problem && `${count(unsaved, 'set')} not added. ${problem}`,
      ].filter(Boolean),
      error,
    },
  }
}

/** The button that opens a set file. A file with one set goes straight to it. */
export function OpenSetFile({ onReport }: { onReport: (report: Report | undefined) => void }) {
  const picker = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)

  async function open(file: File) {
    setBusy(true)
    onReport(undefined)
    try {
      const { report, only } = await addSetsFrom(file)
      if (only) navigate(`/set/${only}`)
      else onReport(report)
    } catch {
      onReport({ lines: ['The file could not be opened. Try again.'], error: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button type="button" className="button" disabled={busy} onClick={() => picker.current?.click()}>
        {busy ? 'Opening…' : 'Open a set file'}
      </button>
      <input
        ref={picker}
        type="file"
        hidden
        aria-label="Set file"
        accept=".json,application/json"
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) open(file)
          event.target.value = ''
        }}
      />
    </>
  )
}

export function ReportLines({ report }: { report: Report | undefined }) {
  return (
    <div role="status">
      {report?.lines.map((line) => (
        <p key={line} className={report.error ? 'error' : undefined}>
          {line}
        </p>
      ))}
    </div>
  )
}
