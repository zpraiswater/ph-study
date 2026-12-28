// Turns pasted text into cards. Nothing is ever dropped quietly: each line that
// is not blank becomes a card, joins the card above, or is listed as a problem.

export type SeparatorKind = 'tab' | 'comma' | 'dash' | 'semicolon' | 'custom'

export interface Separator {
  kind: SeparatorKind
  /** Used only when kind is 'custom'. */
  custom: string
}

/** What to do with a line that does not fit, chosen in the preview. */
export type Fix = 'join' | 'card' | 'skip'

export interface ImportedCard {
  /** Line number in the pasted text, counting from 1. */
  line: number
  term: string
  definition: string
  /** Something to check, or an empty string. */
  note: string
}

export interface ProblemLine {
  line: number
  text: string
  /** Line number of the card above, or null when there is none. */
  cardAbove: number | null
}

export interface ImportResult {
  cards: ImportedCard[]
  problems: ProblemLine[]
  /** Lines the person chose to leave out. */
  skipped: ProblemLine[]
}

const spacedDash = /\s+[-–—]+\s+/
const anyDash = /\s*[-–—]\s*/

function toLines(text: string): string[] {
  return text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/)
}

type Split = [term: string, definition: string] | null

function splitAt(line: string, index: number, length: number): Split {
  return index < 0 ? null : [line.slice(0, index), line.slice(index + length)]
}

function splitByPattern(line: string, pattern: RegExp): Split {
  const match = pattern.exec(line)
  // A dash that opens the line is a minus sign or a bullet, not a separator.
  if (!match || line.slice(0, match.index).trim() === '') return null
  return splitAt(line, match.index, match[0].length)
}

const unquote = (text: string) => {
  const match = /^\s*"((?:[^"]|"")*)"\s*$/.exec(text)
  return match ? match[1].replaceAll('""', '"') : text
}

/** Splits at the first comma or semicolon, honoring a term in "quotes" as spreadsheets write it. */
function splitByMark(line: string, mark: string): Split {
  const quoted = /^\s*"(?:[^"]|"")*"\s*/.exec(line)
  const from = quoted && line.startsWith(mark, quoted[0].length) ? quoted[0].length : 0
  const parts = splitAt(line, line.indexOf(mark, from), mark.length)
  return parts && [unquote(parts[0]), unquote(parts[1])]
}

function splitter(separator: Separator, lines: string[]): (line: string) => Split {
  switch (separator.kind) {
    case 'tab':
      return (line) => splitAt(line, line.indexOf('\t'), 1)
    case 'comma':
      return (line) => splitByMark(line, ',')
    case 'semicolon':
      return (line) => splitByMark(line, ';')
    case 'dash': {
      // "well-being - health": a dash with spaces wins, so hyphenated words stay whole.
      const pattern = lines.some((line) => splitByPattern(line, spacedDash)) ? spacedDash : anyDash
      return (line) => splitByPattern(line, pattern)
    }
    case 'custom': {
      const mark = separator.custom
      return (line) => (mark ? splitAt(line, line.indexOf(mark), mark.length) : null)
    }
  }
}

export function parseImport(
  text: string,
  separator: Separator,
  fixes: ReadonlyMap<number, Fix> = new Map(),
): ImportResult {
  const lines = toLines(text)
  const split = splitter(separator, lines)
  const result: ImportResult = { cards: [], problems: [], skipped: [] }

  lines.forEach((raw, i) => {
    const line = i + 1
    if (raw.trim() === '') return
    const above = result.cards.at(-1)
    const parts = split(raw)

    if (parts) {
      const [term, definition] = parts.map((part) => part.replaceAll('\t', ' ').trim())
      if (term || definition) {
        let note = ''
        if (!term) note = 'The term is blank.'
        else if (!definition) note = 'The definition is blank.'
        else if (separator.kind === 'tab' && parts[1].trim().includes('\t'))
          note = 'This line had more than one tab. Everything after the first tab is in the definition.'
        result.cards.push({ line, term, definition, note })
        return
      }
    }

    const problem = { line, text: raw.trim() || raw, cardAbove: above?.line ?? null }
    const fix = fixes.get(line)
    if (fix === 'join' && above) {
      above.definition = above.definition ? `${above.definition}\n${problem.text}` : problem.text
      if (above.note === 'The definition is blank.') above.note = ''
    } else if (fix === 'card') {
      result.cards.push({ line, term: problem.text, definition: '', note: 'The definition is blank.' })
    } else if (fix === 'skip') {
      result.skipped.push(problem)
    } else {
      result.problems.push(problem)
    }
  })
  return result
}

/** The most likely separator. Tabs win outright, because Quizlet uses them and prose does not. */
export function guessSeparator(text: string): Separator {
  const lines = toLines(text).filter((line) => line.trim() !== '')
  const share = (test: (line: string) => boolean) => lines.filter(test).length / (lines.length || 1)

  if (lines.some((line) => line.trim().includes('\t'))) return { kind: 'tab', custom: '' }

  const scores: [Separator, number][] = [
    [{ kind: 'dash', custom: '' }, share((line) => splitByPattern(line, spacedDash) !== null)],
    [{ kind: 'semicolon', custom: '' }, share((line) => line.includes(';'))],
    [{ kind: 'custom', custom: ':' }, share((line) => /\S:\s/.test(line))],
    [{ kind: 'comma', custom: '' }, share((line) => line.includes(','))],
    // Dashes without spaces also appear inside words, so they count for less.
    [{ kind: 'dash', custom: '' }, 0.6 * share((line) => splitByPattern(line, anyDash) !== null)],
  ]
  let best: [Separator, number] = [{ kind: 'tab', custom: '' }, 0]
  for (const score of scores) if (score[1] > best[1]) best = score
  return best[0]
}
