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


// [student index, day index, lesson]. Every color comes by day, as a full
// week's export does, and no lesson on a day has two colors.
const GREEN = [[0, 0, 1], [0, 1, 2], [0, 2, 3], [2, 0, 1], [2, 3, 5], [4, 1, 6], [5, 2, 2], [7, 4, 3], [8, 0, 1], [8, 2, 2], [10, 3, 5], [12, 4, 6], [13, 1, 1]]
const YELLOW = [[1, 2, 2], [3, 0, 3], [3, 1, 4], [6, 1, 2], [9, 2, 7], [11, 0, 3], [11, 2, 4], [13, 3, 2]]
const RED = [[1, 0, 2], [1, 0, 3], [1, 1, 5], [3, 2, 1], [6, 0, 4], [9, 3, 2], [9, 3, 3], [9, 4, 6], [11, 1, 0]]

const title = (color) => `${CLASS} - טבלת התנהגות שבועית - ${color} - ${FROM} - ${TO}`
const s = (value) => ({ value: String(value), type: String })
const id = (value) => ({ value, type: Number })
const v = { value: 'V', type: String }

/** For each day: an empty "DD/MM/YYYY (א׳)" column, then that day's lesson columns. */
async function dayFile(name, color, marks, lessons) {
  const header = [s('ת.ז'), s('שם התלמיד'), s('כיתה')]
  for (const d of DAYS) header.push(s(d), ...lessons.map(s))
  const rows = [
    [s(title(color))],
    [s('')],
    header,
    ...STUDENTS.map(([nid, full], i) => {
      const row = [id(nid), s(full), s(CLASS)]
      DAYS.forEach((_, d) => {
        row.push(null)
        for (const l of lessons) row.push(marks.some(([si, di, ml]) => si === i && di === d && ml === l) ? v : null)
      })
      return row
    }),
    [s('')],
  ]
  await writeXlsxFile(rows, { sheet: SHEET }).toFile(`${out}${name}.xlsx`)
}

await dayFile('green', 'ירוק', GREEN, [1, 2, 3, 4, 5, 6, 7])
await dayFile('yellow', 'צהוב', YELLOW, [1, 2, 3, 4, 5, 6, 7])
await dayFile('red', 'אדום', RED, [0, 1, 2, 3, 4, 5, 6, 7])
console.log('fixtures: green.xlsx yellow.xlsx red.xlsx')
