// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { readPastedTable, tableCards } from './pastedTable'

const cards = (html: string) => tableCards(readPastedTable(html)!).map((c) => [c.term, c.definition])
const table = (rows: string) => `<table>${rows}</table>`
const row = (...cells: string[]) => `<tr>${cells.map((c) => `<td>${c}</td>`).join('')}</tr>`

const expected = [
  ['Mitosis', 'Cell division that makes two identical cells'],
  ['Osmosis', 'Water moving across a membrane\nNo energy is needed'],
  ['piñata, la', 'A "party" game & toy'],
]

// These follow the markup each program writes, including its wrappers, styles and line wrapping.
const docs = `<meta charset='utf-8'><meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1a2b3c4d-7fff"><div dir="ltr" style="margin-left:0pt;" align="left"><table style="border:none;border-collapse:collapse;table-layout:fixed;width:468pt"><colgroup><col /><col /></colgroup><tbody><tr style="height:0pt"><td style="border-left:solid #000000 1pt;vertical-align:top;"><p dir="ltr" style="line-height:1.2;"><span style="font-size:11pt;font-weight:700;white-space:pre-wrap;">Term</span></p></td><td><p dir="ltr"><span style="font-weight:700">Definition</span></p></td></tr><tr style="height:0pt"><td><p dir="ltr"><span>Mitosis</span></p></td><td><p dir="ltr"><span>Cell division that makes </span><span style="font-style:italic">two identical</span><span> cells</span></p></td></tr><tr><td><p dir="ltr"><span>Osmosis</span></p></td><td><p dir="ltr"><span>Water moving across a membrane</span></p><br /><p dir="ltr"><span>No energy is needed</span></p></td></tr><tr><td><p dir="ltr"><span>piñata, la</span></p></td><td><p dir="ltr"><span>A "party" game &amp; toy</span></p></td></tr></tbody></table></div><br /></b><br class="Apple-interchange-newline">`

const word = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta http-equiv=Content-Type content="text/html; charset=utf-8"><title>Unit 3</title>
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Normal</w:View></w:WordDocument></xml><![endif]-->
<style><!-- p.MsoNormal {margin:0in;} table.MsoTableGrid {border:solid windowtext 1.0pt;} --></style></head>
<body lang=EN-US style='tab-interval:.5in'><!--StartFragment-->
<table class=MsoTableGrid border=1 cellspacing=0 cellpadding=0 style='border-collapse:collapse;mso-yfti-tbllook:1184'>
 <tr style='mso-yfti-irow:0;mso-yfti-firstrow:yes'>
  <td width=312 valign=top style='width:233.75pt'><p class=MsoNormal><b>Term<o:p></o:p></b></p></td>
  <td width=312 valign=top><p class=MsoNormal><b>Definition<o:p></o:p></b></p></td>
 </tr>
 <tr style='mso-yfti-irow:1'>
  <td><p class=MsoNormal><span class=SpellE>Mitosis</span><o:p></o:p></p></td>
  <td><p class=MsoNormal>Cell division that makes two
  identical&nbsp;cells<o:p></o:p></p></td>
 </tr>
 <tr style='mso-yfti-irow:2'>
  <td><p class=MsoNormal>Osmosis<o:p></o:p></p></td>
  <td><p class=MsoNormal>Water moving across a
  membrane<o:p></o:p></p>
  <p class=MsoNormal><o:p>&nbsp;</o:p></p>
  <p class=MsoNormal>No energy is needed<o:p></o:p></p></td>
 </tr>
 <tr style='mso-yfti-irow:3;mso-yfti-lastrow:yes'>
  <td><p class=MsoNormal><span lang=ES>pi&ntilde;ata, la<o:p></o:p></span></p></td>
  <td><p class=MsoNormal>A &quot;party&quot; game &amp; toy<o:p></o:p></p></td>
 </tr>
</table>
<p class=MsoNormal><o:p>&nbsp;</o:p></p>
<!--EndFragment--></body></html>`

const sheets = `<meta charset='utf-8'><google-sheets-html-origin><style type="text/css"><!--td {border: 1px solid #cccccc;}br {mso-data-placement:same-cell;}--></style><table xmlns="http://www.w3.org/1999/xhtml" cellspacing="0" cellpadding="0" dir="ltr" border="1" data-sheets-root="1" data-sheets-baot="1"><colgroup><col width="100"/><col width="300"/></colgroup><tbody><tr style="height:21px;"><td style="font-weight:bold;">Term</td><td>Definition</td></tr><tr><td>Mitosis</td><td>Cell division that makes two identical cells</td></tr><tr><td>Osmosis</td><td style="overflow:hidden;">Water moving across a membrane<br/>No energy is needed</td></tr><tr><td>piñata, la</td><td>A &quot;party&quot; game &amp; toy</td></tr></tbody></table>`

const excel = `<html xmlns:v="urn:schemas-microsoft-com:vml" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta name=ProgId content=Excel.Sheet>
<style><!--table {mso-displayed-decimal-separator:"\\.";} td {padding-top:1px;} .xl65 {white-space:normal;} --></style></head>
<body link="#0563C1" vlink="#954F72">
<table border=0 cellpadding=0 cellspacing=0 width=400 style='border-collapse:collapse;width:300pt'>
<!--StartFragment-->
 <col width=100 style='width:75pt'><col width=300 style='width:225pt'>
 <tr height=20 style='height:15.0pt'>
  <td height=20 width=100 style='height:15.0pt'>Term</td>
  <td width=300>Definition</td>
 </tr>
 <tr height=20>
  <td height=20>Mitosis</td>
  <td>Cell division that makes two identical
  cells</td>
 </tr>
 <tr height=40>
  <td height=40>Osmosis</td>
  <td class=xl65>Water moving across a membrane<br>
    No energy is needed</td>
 </tr>
 <tr height=20>
  <td height=20>piñata, la</td>
  <td>A &quot;party&quot; game &amp; toy</td>
 </tr>
<!--EndFragment-->
 <![if supportMisalignedColumns]><tr height=0 style='display:none'><td width=100></td><td width=300></td></tr><![endif]>
</table>
</body></html>`

describe('tables from each program', () => {
  it.each([
    ['Google Docs', docs],
    ['Word', word],
    ['Google Sheets', sheets],
    ['Excel', excel],
  ])('reads a table from %s', (_, html) => {
    const read = readPastedTable(html)!
    expect(cards(html)).toEqual(expected)
    expect(read.rows[0]).toEqual({ term: 'Term', definition: 'Definition', header: true })
    expect(read).toMatchObject({ extraColumns: false, extraText: false })
  })
})

describe('header rows', () => {
  it('can be put back', () => {
    const read = readPastedTable(docs)!
    expect(tableCards(read)).toHaveLength(3)
    expect(tableCards(read, new Set([1]))[0]).toMatchObject({ line: 1, term: 'Term', definition: 'Definition' })
  })

  it.each([
    ['TERMS:', 'Student-friendly definition (20 words or fewer)'],
    ['Vocabulary word', 'Meaning'],
    ['Key Term', 'Definitions'],
  ])('knows %s / %s', (a, b) => {
    expect(cards(table(row(a, b) + row('cat', 'gato')))).toEqual([['cat', 'gato']])
  })

  it('leaves cards that only resemble one', () => {
    const rows = [
      ['term', 'how long an elected official serves'],
      ['word', 'definition'],
    ]
    expect(cards(table(rows.map((r) => row(...r)).join('')))).toEqual(rows)
    expect(cards(table(row('Term limit', 'Definition of time in office')))).toHaveLength(1)
  })

  it('finds one under a merged title', () => {
    const html = table('<tr><td colspan="2">Unit 3</td></tr>' + row('Term', 'Definition') + row('cat', 'gato'))
    expect(tableCards(readPastedTable(html)!)).toEqual([
      { line: 1, term: 'Unit 3', definition: '', note: 'The definition is blank.' },
      { line: 3, term: 'cat', definition: 'gato', note: '' },
    ])
  })
})

describe('table shapes', () => {
  it('uses the first two columns and reports the rest', () => {
    const html = table(row('cat', 'gato', 'chat') + row('dog', 'perro', ''))
    expect(cards(html)).toEqual([['cat', 'gato'], ['dog', 'perro']])
    expect(readPastedTable(html)!.extraColumns).toBe(true)
  })

  it('keeps tabs, commas and dashes inside their cell', () => {
    expect(cards(table(row('red, white - blue', 'a\tb; c')))).toEqual([['red, white - blue', 'a b; c']])
  })

  it('skips blank rows without changing row numbers, and notes blank sides', () => {
    const read = readPastedTable(table(row('cat', 'gato') + row('', '&nbsp;') + row('dog', '') + row('', 'pez')))!
    expect(tableCards(read).map((c) => [c.line, c.note])).toEqual([
      [1, ''],
      [3, 'The definition is blank.'],
      [4, 'The term is blank.'],
    ])
  })

  it('keeps columns in place beside a cell merged down', () => {
    const html = table('<tr><td rowspan="2">bat</td><td>an animal</td></tr>' + row('used in baseball') + row('cat', 'gato'))
    expect(cards(html)).toEqual([['bat', 'an animal'], ['', 'used in baseball'], ['cat', 'gato']])
  })

  it('joins several tables and reports text around them', () => {
    const html = `<p>Here is your table</p>${table(row('Term', 'Definition') + row('cat', 'gato'))}${table(row('Term', 'Definition') + row('dog', 'perro'))}`
    expect(cards(html)).toEqual([['cat', 'gato'], ['dog', 'perro']])
    expect(readPastedTable(html)!.extraText).toBe(true)
  })

  it('looks inside a one-column layout table', () => {
    expect(cards(table(row(table(row('cat', 'gato')))))).toEqual([['cat', 'gato']])
  })

  it('leaves anything without a two-column table to the plain-text import', () => {
    for (const html of ['', '<p>cat - gato</p>', table(row('cat - gato')), table(row('', ''))])
      expect(readPastedTable(html)).toBeNull()
  })
})

describe('untrusted content', () => {
  it('keeps only text', () => {
    const html = table(
      row(
        '<script>window.hacked = 1</script><style>p{}</style><img src="https://example.com/x.png" onerror="window.hacked = 1">cat',
        '<a href="javascript:window.hacked = 1" onclick="window.hacked = 1">gato</a><iframe src="https://example.com"></iframe>',
      ),
    )
    expect(cards(html)).toEqual([['cat', 'gato']])
    expect('hacked' in window).toBe(false)
  })

  it('leaves typed-out tags as plain text', () => {
    expect(cards(table(row('&lt;b&gt;', 'makes text &lt;b&gt;bold&lt;/b&gt;')))).toEqual([
      ['<b>', 'makes text <b>bold</b>'],
    ])
  })

  it('copes with absurd merged cells', () => {
    expect(cards(table('<tr><td rowspan="999999999" colspan="-4">a</td><td colspan="999999999">b</td></tr>'))).toEqual([
      ['a', 'b'],
    ])
  })
})
