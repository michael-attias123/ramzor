#!/usr/bin/env node
// Writes fixtures/{green,yellow,red}.xlsx: fake weekly exports in the exact
// layout of the school system's files, with invented names and IDs.
// Run from the repo root after `pnpm install` in web/: node scripts/make-fixtures.mjs
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const require = createRequire(new URL('../web/package.json', import.meta.url))
const writeXlsxFile = require('write-excel-file/node').default ?? require('write-excel-file/node')
const out = fileURLToPath(new URL('../fixtures/', import.meta.url))
mkdirSync(out, { recursive: true })

const CLASS = 'ח1'
const FROM = '29/11/2026'
const TO = '05/12/2026'
// Excel caps sheet names at 31 characters, so the real files truncate theirs.
const SHEET = `${CLASS} - טבלת התנהגות שבועית`.slice(0, 31)
const DAYS = ['29/11/2026 (א׳)', '30/11/2026 (ב׳)', '01/12/2026 (ג׳)', '02/12/2026 (ד׳)', '03/12/2026 (ה׳)', '04/12/2026 (ו׳)', '05/12/2026 (ש׳)']

// Invented. IDs are stored as numbers, as in the real export, so the first one
// loses its leading zeros (012345674 → 12345674).
const STUDENTS = [
  [12345674, 'אברהמי נועה'], [204518732, 'בן דוד יואב'], [311298745, 'גולן מאיה'], [208877451, 'דהן איתי'],
  [325501987, 'הלוי שירה'], [207733168, 'וקנין עומר'], [318842096, 'זילברמן תמר'], [209914573, 'חדד אורי'],
  [326617840, 'טל ליה'], [205569321, 'יוסף אדם'], [319930458, 'כהן רוני'], [206641297, 'לוי עידו'],
  [327729016, 'מזרחי הילה'], [208812364, 'נחום בר'],
]

// [student index, lesson] marks.
const GREEN = { lessons: [1, 2, 3, 5, 6], marks: [[0, 1], [0, 2], [0, 3], [2, 1], [2, 5], [4, 6], [5, 2], [7, 3], [8, 1], [8, 2], [10, 5], [12, 6], [13, 1]] }
const YELLOW = { lessons: [2, 3, 4, 7], marks: [[1, 2], [3, 3], [3, 4], [6, 2], [9, 7], [11, 3], [11, 4], [13, 2]] }
// [student index, day index, lesson]
const RED = [[1, 0, 2], [1, 0, 3], [1, 1, 5], [3, 2, 1], [6, 0, 4], [9, 3, 2], [9, 3, 3], [9, 4, 6], [11, 1, 0]]

const title = (color) => `${CLASS} - טבלת התנהגות שבועית - ${color} - ${FROM} - ${TO}`
const s = (value) => ({ value: String(value), type: String })
const id = (value) => ({ value, type: Number })
const v = { value: 'V', type: String }

async function lessonFile(name, color, { lessons, marks }) {
  const rows = [
    [s(title(color))],
    [s('')],
    [s('ת.ז'), s('שם התלמיד'), s('כיתה'), ...lessons.map(s)],
    ...STUDENTS.map(([nid, full], i) => [
      id(nid), s(full), s(CLASS),
      ...lessons.map((l) => (marks.some(([si, ml]) => si === i && ml === l) ? v : null)),
    ]),
    [s('')],
  ]
  await writeXlsxFile(rows, { sheet: SHEET }).toFile(`${out}${name}.xlsx`)
}

async function redFile() {
  const header = [s('ת.ז'), s('שם התלמיד'), s('כיתה')]
  for (const d of DAYS) header.push(s(d), ...[0, 1, 2, 3, 4, 5, 6, 7].map(s))
  const rows = [
    [s(title('אדום'))],
    [s('')],
    header,
    ...STUDENTS.map(([nid, full], i) => {
      const row = [id(nid), s(full), s(CLASS)]
      DAYS.forEach((_, d) => {
        row.push(null)
        for (let l = 0; l <= 7; l++) row.push(RED.some(([si, di, ml]) => si === i && di === d && ml === l) ? v : null)
      })
      return row
    }),
    [s('')],
  ]
  await writeXlsxFile(rows, { sheet: SHEET }).toFile(`${out}red.xlsx`)
}

await lessonFile('green', 'ירוק', GREEN)
await lessonFile('yellow', 'צהוב', YELLOW)
await redFile()
console.log('fixtures: green.xlsx yellow.xlsx red.xlsx')
