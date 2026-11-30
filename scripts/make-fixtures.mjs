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

// "ריכוז התנהגות לתלמיד": one day, one column per subject, and in each cell
// how many marks of the file's color the student got in it ("ירוק: 2"). No
// dates, no ID numbers, no lesson numbers. The subject next to the names is
// the day's first lessons. Invented subjects and teachers.
const SUBJECTS = ['אנגלית - מורה א', 'ספורט - מורה ב', 'לשון - מורה ג', 'מתמטיקה - מורה ד']
const LESSONS = [2, 1, 1, 2]
// [student, subject, yellow, red]; everyone else is green in every lesson.
const NOT_GREEN = [[1, 0, 0, 1], [1, 3, 1, 1], [3, 2, 1, 0], [6, 0, 1, 0], [9, 3, 0, 2], [11, 2, 0, 1]]
// [student, subject, lessons missed]; student 13 missed the whole day.
const MISSED = [[4, 0, 1], [8, 3, 1], ...SUBJECTS.map((_, k) => [13, k, LESSONS[k]])]
const SUMMARY_TITLE = { green: 'ריכוז התנהגות לתלמיד- הקבוצה הירוקה', yellow: 'ריכוז התנהגות לתלמיד-הקבוצה הצהובה', red: 'ריכוז התנהגות לתלמיד- קבוצה אדומה' }
const SUMMARY_WORD = { green: 'ירוק', yellow: 'צהוב', red: 'אדום' }

function summaryCount(color, i, k) {
  const off = NOT_GREEN.find(([si, sk]) => si === i && sk === k)
  const yellow = off?.[2] ?? 0
  const red = off?.[3] ?? 0
  if (color === 'yellow') return yellow
  if (color === 'red') return red
  const missed = MISSED.find(([si, sk]) => si === i && sk === k)?.[2] ?? 0
  return LESSONS[k] - yellow - red - missed
}

async function summaryFile(color) {
  // A subject with no marks of this color at all is left out, as the real export does.
  const subjects = SUBJECTS.map((name, k) => ({ name, k })).filter(({ k }) => STUDENTS.some((_, i) => summaryCount(color, i, k) > 0))
  const rows = [
    [s(SUMMARY_TITLE[color])],
    [s('')],
    [s("מס'"), s('שם התלמיד'), s('שכבה'), s('כיתה'), ...subjects.map(({ name }) => s(name))],
    ...STUDENTS.map(([, full], i) => [
      s(i + 1), s(full), s('ח'), s('1'),
      ...subjects.map(({ k }) => {
        const n = summaryCount(color, i, k)
        return n > 0 ? s(`${SUMMARY_WORD[color]}: ${n}`) : null
      }),
    ]),
  ]
  await writeXlsxFile(rows, { sheet: 'ריכוז התנהגות' }).toFile(`${out}summary-${color}.xlsx`)
}
for (const color of ['green', 'yellow', 'red']) await summaryFile(color)
console.log('fixtures: green.xlsx yellow.xlsx red.xlsx summary-{green,yellow,red}.xlsx')
