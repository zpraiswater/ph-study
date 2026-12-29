// Reads a table out of what Docs, Word, Sheets or Excel puts on the clipboard.
//
// The clipboard is not trusted. DOMParser builds a page that is never shown: its scripts
// do not run and its images do not load. Only plain text leaves this file.
import type { ImportedCard } from './importParser'

export interface PastedRow {
  term: string
  definition: string
  /** Looks like "Term / Definition" rather than a card. */
  header: boolean
}

export interface PastedTable {
  /** Every row, blank ones included, so row numbers match the original. */
  rows: PastedRow[]
  /** Something was in a third column or later. */
  extraColumns: boolean
  /** There was text around the table. */
  extraText: boolean
}

const ignored = new Set(['STYLE', 'SCRIPT', 'TEMPLATE', 'NOSCRIPT', 'TITLE', 'HEAD', 'TEXTAREA', 'SELECT'])
const blocks = new Set(
  'ADDRESS ARTICLE BLOCKQUOTE DD DIV DL DT H1 H2 H3 H4 H5 H6 HR LI OL P PRE SECTION TABLE TR UL'.split(' '),
)

/** The text a person would see, with a new line for each paragraph or line break. */
function readText(root: Node, skip: readonly Node[] = []): string {
  let out = ''
  const visit = (node: Node) => {
    if (skip.includes(node)) return
    if (node.nodeType === 3) {
      // Word and Excel wrap their HTML, so a line break in the source is only a space.
      out += (node.nodeValue ?? '').replace(/\s+/g, ' ')
      return
    }
    const name = node.nodeName.toUpperCase()
    if (node.nodeType !== 1 || ignored.has(name)) return
    const block = blocks.has(name)
    if (block || name === 'BR') out += '\n'
    if (name === 'TD' || name === 'TH') out += ' '
    node.childNodes.forEach(visit)
    if (block) out += '\n'
  }
  root.childNodes.forEach(visit)
  return out
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F\u200B\uFEFF]/g, '')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
}

function span(cell: Element, name: string): number {
  const value = Number.parseInt(cell.getAttribute(name) ?? '1', 10)
  // rowspan="0" means "to the end of the table".
  if (value === 0 && name === 'rowspan') return Infinity
  return value > 0 ? value : 1
}

/** The first two columns of each row, allowing for merged cells. */
function readRows(table: HTMLTableElement) {
  const rows: { cells: [string, string]; extra: boolean }[] = []
  /** For the first two columns, how many more rows a merged cell above still covers. */
  let covered = [0, 0]
  let section: Element | null = null
  let columns = 0

  for (const row of table.rows) {
    if (row.parentElement !== section) covered = [0, 0]
    section = row.parentElement
    const cells: [string, string] = ['', '']
    const next = covered.map((left) => Math.max(0, left - 1))
    let extra = false
    let column = 0
    for (const cell of row.cells) {
      while (column < 2 && covered[column] > 0) column++
      const text = readText(cell)
      if (column < 2) cells[column] = text
      else if (text) extra = true
      const end = column + span(cell, 'colspan')
      for (let c = column; c < Math.min(end, 2); c++) next[c] = span(cell, 'rowspan') - 1
      column = end
    }
    columns = Math.max(columns, column)
    covered = next
    rows.push({ cells, extra })
  }
  return { rows, columns }
}

const termNames =
  /^(key |vocab(ulary)? |academic )?(terms?|words?|vocab(ulary)?|concepts?|phrases?)$/
const definitionNames =
  /^((student|kid) friendly |short |simple )?(definitions?|meanings?|descriptions?|explanations?|translations?)$/

const heading = (text: string) =>
  text
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

/** Null when there is no table with two columns, so the paste should be treated as plain text. */
export function readPastedTable(html: string): PastedTable | null {
  if (!/<table/i.test(html)) return null
  const body = new DOMParser().parseFromString(html, 'text/html').body

  const used: HTMLTableElement[] = []
  const result: PastedTable = { rows: [], extraColumns: false, extraText: false }
  for (const table of body.querySelectorAll('table')) {
    if (used.some((outer) => outer.contains(table))) continue
    const { rows, columns } = readRows(table)
    if (columns < 2) continue
    used.push(table)

    // Only the first full row can be a heading. A title merged across the top may sit above it.
    const first = rows.findIndex(({ cells }) => cells[0] && cells[1])
    rows.forEach(({ cells: [term, definition], extra }, i) => {
      const header = i === first && termNames.test(heading(term)) && definitionNames.test(heading(definition))
      result.rows.push({ term, definition, header })
      if (extra) result.extraColumns = true
    })
  }
  if (!result.rows.some((row) => row.term || row.definition)) return null
  result.extraText = readText(body, used) !== ''
  return result
}

/** Cards from the table. `restored` holds the row numbers of headings the person put back. */
export function tableCards(table: PastedTable, restored: ReadonlySet<number> = new Set()): ImportedCard[] {
  return table.rows.flatMap(({ term, definition, header }, i) => {
    const line = i + 1
    if ((!term && !definition) || (header && !restored.has(line))) return []
    const note = !term ? 'The term is blank.' : !definition ? 'The definition is blank.' : ''
    return [{ line, term, definition, note }]
  })
}
