#!/usr/bin/env node
// Writes fake exports in the exact layouts of the school system's files, with
// invented names, IDs, subjects and teachers:
//   {green,yellow,red}.xlsx          the weekly table
//   summary-{green,yellow,red}.xlsx  "ריכוז התנהגות לתלמיד" with a title
//   subjects-{green,yellow,red}.xlsx the same without a title, subjects in
//                                    alphabetical order, an unnamed sheet
//   events.xlsx                      "פירוט אירועי התנהגות": one row per event
// Run from the repo root after `pnpm install` in web/: node scripts/make-fixtures.mjs
import { createRequire } from 'node:module'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const require = createRequire(new URL('../web/package.json', import.meta.url))
const writeXlsxFile = require('write-excel-file/node').default ?? require('write-excel-file/node')
// write-excel-file's own zip library, to rewrite one file inside an .xlsx.
const { unzipSync, zipSync } = createRequire(require.resolve('write-excel-file/node'))('fflate')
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

// The other version of "ריכוז התנהגות": no title (the header is the first
// row, so the color is only in the cells), every subject of the class in
// alphabetical order, also those no one was marked in today, and English in
// two groups (two teachers) at the same time: group 1 (students 0-5) had two
// lessons, group 2 (students 6-12) one. The day really was: לשון in lesson 1,
// English in 2-3 (group 2 only in 2), sport in 4. The sheet has no name, as
// in the real files.
const ALPHA = ['אנגלית - מורה א', 'אנגלית - מורה ה', 'היסטוריה - מורה ו', 'ספורט - מורה ב', 'לשון - מורה ג', 'מתמטיקה - מורה ד']
/** [green, yellow, red] for student i in subject k; student 13 missed the day. */
function alphaCounts(i, k) {
  if (i === 13) return [0, 0, 0]
  if (k === 0) {
    if (i > 5) return [0, 0, 0]
    if (i === 0) return [1, 1, 0]
    if (i === 4) return [1, 0, 0] // missed one of the two lessons
    return [2, 0, 0]
  }
  if (k === 1) {
    if (i <= 5) return [0, 0, 0]
    return i === 7 ? [0, 0, 1] : [1, 0, 0]
  }
  if (k === 3) return i === 2 ? [0, 1, 0] : [1, 0, 0]
  if (k === 4) return i === 9 ? [0, 0, 1] : [1, 0, 0]
  return [0, 0, 0] // history and maths: not today
}

async function subjectsFile(color) {
  const c = ['green', 'yellow', 'red'].indexOf(color)
  const rows = [
    [s("מס'"), s('שם התלמיד'), s('שכבה'), s('כיתה'), ...ALPHA.map(s)],
    ...STUDENTS.map(([, full], i) => [
      s(i + 1), s(full), s('ח'), s('1'),
      ...ALPHA.map((_, k) => {
        const n = alphaCounts(i, k)[c]
        return n > 0 ? s(`${SUMMARY_WORD[color]}: ${n}`) : null
      }),
    ]),
  ]
  const file = `${out}subjects-${color}.xlsx`
  await writeXlsxFile(rows, { sheet: 'x' }).toFile(file)
  const parts = unzipSync(readFileSync(file))
  const book = new TextDecoder().decode(parts['xl/workbook.xml'])
  if (!book.includes('name="x"')) throw new Error('the sheet name is not where expected')
  parts['xl/workbook.xml'] = new TextEncoder().encode(book.replace('name="x"', 'name=""'))
  writeFileSync(file, zipSync(parts))
}
for (const color of ['green', 'yellow', 'red']) await subjectsFile(color)

// "פירוט אירועי התנהגות": one row per event, every cell a string (IDs too),
// the title with no space before פירוט, a header with a leading space in
// "שם המורה", and the data ending at a row with '' in column A. Several days
// over two weeks; in one lesson an absence and a yellow (late); in one lesson
// two colors (a conflict inside the file); and event types the traffic light
// doesn't use, one lesson with איחור + הפרעה + חיסור. The styles have an empty
// <fill/>, as the real files do (openpyxl can't open them).
const EVENT_HEADER = ["מס'", 'ת.ז', 'שם התלמיד', 'שכבה', 'כיתה', ' שם המורה', 'מקצוע', 'תאריך', 'מספר שיעור', 'נושא השיעור', 'סוג האירוע', 'הצדקה', 'הוצדק ע"י', 'הערה מילולית']
const T = { en: ['אנגלית', 'מורה א'], sp: ['ספורט', 'מורה ב'], he: ['לשון', 'מורה ג'], ma: ['מתמטיקה', 'מורה ד'] }
// [student, date, lesson, subject, type, note]
const EVENTS = [
  [3, '26/11/2026', 2, T.ma, 'אדום', 'הפריע לאורך השיעור'],
  [0, '29/11/2026', 1, T.en, 'ירוק', ''],
  [1, '29/11/2026', 2, T.ma, 'אדום', 'לא הביא ציוד'],
  [2, '29/11/2026', 1, T.en, 'חיסור', ''],
  [3, '29/11/2026', 3, T.he, 'צהוב', ''],
  [4, '29/11/2026', 1, T.en, 'חיסור', ''],
  [4, '29/11/2026', 1, T.en, 'צהוב', 'איחור של 25 דקות'],
  [5, '30/11/2026', 2, T.ma, 'אדום', ''],
  [5, '30/11/2026', 2, T.ma, 'צהוב', ''],
  [6, '30/11/2026', 4, T.sp, 'ירוק', 'עזר לחבר'],
  [7, '30/11/2026', 1, T.en, 'חיזוק חיובי', ''],
  [8, '30/11/2026', 2, T.ma, 'איחור', ''],
  [8, '30/11/2026', 2, T.ma, 'הפרעה', ''],
  [8, '30/11/2026', 2, T.ma, 'חיסור', ''],
  [9, '01/12/2026', 3, T.he, 'אדום', ''],
  [9, '01/12/2026', 3, T.he, 'חיסור', ''],
  [10, '01/12/2026', 5, T.sp, 'ירוק', ''],
  [0, '01/12/2026', 2, T.ma, 'הפרעה', ''],
  [11, '01/12/2026', 1, T.en, 'נוכחות בפרטני', ''],
  [12, '02/12/2026', 6, T.he, 'צהוב', ''],
  [13, '02/12/2026', 7, T.sp, 'ירוק', ''],
]
async function eventsFile() {
  const pad = (n) => String(n).padStart(9, '0')
  const rows = [
    [s(`${CLASS} - 26/11/2026 - 02/12/2026 -פירוט אירועי התנהגות`)],
    [s('')],
    EVENT_HEADER.map(s),
    ...EVENTS.map(([i, date, lesson, [subject, teacher], type, note], k) => [
      s(k + 1), s(pad(STUDENTS[i][0])), s(STUDENTS[i][1]), s('ח'), s('1'), s(teacher), s(subject), s(date), s(lesson),
      s(`נושא ${k + 1}`), s(type), s('ללא הערות'), s(''), s(note),
    ]),
    [s(''), s('')],
  ]
  const file = `${out}events.xlsx`
  await writeXlsxFile(rows, { sheet: `${CLASS} - 26_11_2026 - 02_12_2026 ` }).toFile(file)
  const parts = unzipSync(readFileSync(file))
  const styles = new TextDecoder().decode(parts['xl/styles.xml'])
  const fills = /<fills count="\d+"><fill><patternFill patternType="none"\/><\/fill>/
  if (!fills.test(styles)) throw new Error('the fills are not where expected')
  parts['xl/styles.xml'] = new TextEncoder().encode(styles.replace(fills, (m) => m.replace('<fill><patternFill patternType="none"/></fill>', '<fill/>')))
  writeFileSync(file, zipSync(parts))
}
await eventsFile()
console.log('fixtures: {,summary-,subjects-}{green,yellow,red}.xlsx, events.xlsx')
