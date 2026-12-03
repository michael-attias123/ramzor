import { addDays, todayISO, weekday } from '@/lib/dates'
import { COLOR_LABEL, studentKey, type Color, type MarkKind, type ParsedFile, type ParsedMark, type ParsedStudent, type SubjectCounts } from './types'

/** Every error a teacher can see is one plain Hebrew sentence. */
export class ImportError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ImportError'
  }
}

export const NOT_A_RAMZOR_FILE = 'הקובץ הזה לא נראה כמו טבלת רמזור שבועית'

const COLOR_BY_LABEL: Record<string, Color> = Object.fromEntries(
  Object.entries(COLOR_LABEL).map(([color, label]) => [label, color as Color]),
)

// "יא2 - טבלת התנהגות שבועית - ירוק - 29/11/2026 - 05/12/2026"
// Hyphens, en- or em-dashes, with any spacing.
const DASH = '\\s*[-–—]\\s*'
const TITLE = new RegExp(
  `^\\s*(.+?)${DASH}טבלת\\s+התנהגות\\s+שבועית${DASH}(ירוק|צהוב|אדום)${DASH}(\\d{1,2}/\\d{1,2}/\\d{4})${DASH}(\\d{1,2}/\\d{1,2}/\\d{4})\\s*$`,
)
const DATE_HEADER = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/

function text(cell: unknown): string {
  if (cell === null || cell === undefined) return ''
  if (cell instanceof Date) return cell.toISOString()
  return String(cell).trim()
}

function toISO(dmy: string): string {
  const m = dmy.match(DATE_HEADER)
  if (!m) throw new ImportError(NOT_A_RAMZOR_FILE)
  const [, d, mo, y] = m
  const iso = `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`
  const date = new Date(`${iso}T00:00:00Z`)
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso) throw new ImportError(NOT_A_RAMZOR_FILE)
  return iso
}

function lessonNumber(header: string): number | null {
  if (!/^\d{1,2}$/.test(header)) return null
  const n = Number(header)
  return n >= 0 && n <= 12 ? n : null
}

/** Pads an ID that Excel stored as a number (leading zeros lost) back to 9 digits. */
export function normalizeNationalId(cell: unknown): string | null {
  const raw = typeof cell === 'number' ? String(Math.trunc(cell)) : text(cell).replace(/\D/g, '')
  if (!raw || raw.length > 9) return null
  return raw.padStart(9, '0')
}

interface Column {
  index: number
  lesson: number
  day: string | null
}

/** A name as the files write it, with spaces tidied, so the two formats match. */
export const tidyName = (name: string) => name.normalize('NFC').replace(/\s+/g, ' ').trim()

/**
 * Reads one export (the first sheet, as rows of cells) into a typed file:
 * the weekly table ("טבלת התנהגות שבועית"), or the per-subject summary
 * ("ריכוז התנהגות לתלמיד", parseSummary), or the event detail ("פירוט אירועי
 * התנהגות", parseEvents).
 *
 * Weekly: for each day a "DD/MM/YYYY (א׳)" header, followed by that day's
 * lesson columns, so every mark has its day. Daily, or any file whose lesson
 * columns have no date above them: the marks have no day yet (`undated`), and
 * the upload preview asks the user which day they belong to.
 */
export function parseWorkbook(rows: unknown[][]): ParsedFile {
  const title = text(rows[0]?.[0])
  if (EVENTS_TITLE.test(title) || eventsHeaderAt(rows) >= 0) return parseEvents(rows, title)
  const match = title.match(TITLE)
  if (!match) {
    if (SUMMARY_TITLE.test(title) || summaryHeaderAt(rows) >= 0) return parseSummary(rows, title)
    throw new ImportError(NOT_A_RAMZOR_FILE)
  }
  const [, className, colorLabel, from, to] = match
  const color = COLOR_BY_LABEL[colorLabel]
  let startsOn = toISO(from)
  let endsOn = toISO(to)
  // A daily export names one day (the same date twice). It belongs to the
  // Sunday-to-Saturday week around that day, and that day is the suggestion.
  let suggestedDay: string | null = null
  if (startsOn === endsOn) {
    suggestedDay = startsOn
    startsOn = addDays(startsOn, -weekday(startsOn))
    endsOn = addDays(startsOn, 6)
  }

  const headerIndex = rows.findIndex((row) => {
    const cells = (row ?? []).map(text)
    return cells.includes('ת.ז') && cells.includes('שם התלמיד')
  })
  if (headerIndex < 0) throw new ImportError(NOT_A_RAMZOR_FILE)
  const header = rows[headerIndex].map(text)
  const idCol = header.indexOf('ת.ז')
  const nameCol = header.indexOf('שם התלמיד')
  const classCol = header.indexOf('כיתה')
  const firstData = Math.max(idCol, nameCol, classCol) + 1

  const columns: Column[] = []
  let day: string | null = null
  for (let i = firstData; i < header.length; i++) {
    const h = header[i]
    if (!h) continue
    // Any color may come by day: "DD/MM/YYYY (א׳)" opens that day's lesson columns.
    if (DATE_HEADER.test(h)) {
      day = toISO(h)
      if (day < startsOn || day > endsOn) throw new ImportError(NOT_A_RAMZOR_FILE)
      continue
    }
    const lesson = lessonNumber(h)
    if (lesson === null) throw new ImportError(NOT_A_RAMZOR_FILE)
    // A lesson column with no date before it: the file doesn't say which day
    // (a daily export, or one we can't place). Its marks get the day the user
    // picks in the upload preview.
    columns.push({ index: i, lesson, day })
  }
  const undated = columns.some((c) => c.day === null)

  const students: ParsedStudent[] = []
  const marks: ParsedMark[] = []
  const seen = new Set<string>()
  for (const row of rows.slice(headerIndex + 1)) {
    if (!row || !text(row[idCol])) continue
    const nationalId = normalizeNationalId(row[idCol])
    const fullName = tidyName(text(row[nameCol]))
    if (!nationalId || !fullName) throw new ImportError(NOT_A_RAMZOR_FILE)
    if (seen.has(nationalId)) continue
    seen.add(nationalId)
    students.push({ nationalId, fullName })
    for (const col of columns) {
      if (text(row[col.index])) marks.push({ nationalId, color, day: col.day, lesson: col.lesson })
    }
  }
  if (students.length === 0) throw new ImportError('בקובץ הזה אין תלמידים')

  return { className: className.trim(), color, startsOn, endsOn, students, marks, undated, suggestedDay }
}

// "ריכוז התנהגות לתלמיד- הקבוצה הירוקה", "... - קבוצה אדומה"
const SUMMARY_TITLE = /ריכוז\s+התנהגות/
const SUMMARY_COLOR: [RegExp, Color][] = [
  [/ירו?ק/, 'green'],
  [/צהו?ב/, 'yellow'],
  // "אדומה": a plain מ, not the final ם.
  [/אדו?[םמ]/, 'red'],
]
// A cell: "ירוק: 2", or just the number (the title's color). One cell may hold several: "ירוק: 1, אדום: 1".
const SUMMARY_PART = /^(?:(ירוק|צהוב|אדום)\s*:?\s*)?(\d{1,2})$/
const colorOf = (word: string) => SUMMARY_COLOR.find(([re]) => re.test(word))?.[1]

/** The header row of a per-subject export (names and class, no ID column), or -1. */
function summaryHeaderAt(rows: unknown[][]): number {
  return rows.slice(0, 6).findIndex((row) => {
    const cells = (row ?? []).map(text)
    return cells.includes('שם התלמיד') && cells.includes('כיתה') && !cells.includes('ת.ז')
  })
}

/**
 * "ריכוז התנהגות לתלמיד": one column per subject ("אנגלית - the teachers"),
 * and in each cell how many marks the student got in it, e.g. "ירוק: 2". No
 * dates, no ID numbers and no lesson numbers: the file covers one day, the
 * teacher picks which (today by default), and which lessons each subject was,
 * in the upload preview (import/subjects.ts).
 *
 * Two versions: with a title naming the color ("... הקבוצה הירוקה") and the
 * header under it; or with no title, the header in the first row and the
 * color only in the cells. The subjects may come in lesson order or in
 * alphabetical order; the lesson plan sorts that out.
 */
function parseSummary(rows: unknown[][], title: string): ParsedFile {
  const titled = SUMMARY_TITLE.test(title)
  const titleColor = titled ? colorOf(title.replace(SUMMARY_TITLE, '')) : undefined
  if (titled && !titleColor) throw new ImportError(NOT_A_RAMZOR_FILE)

  const headerIndex = summaryHeaderAt(rows)
  if (headerIndex < 0) throw new ImportError(NOT_A_RAMZOR_FILE)
  const header = rows[headerIndex].map(text)
  const nameCol = header.indexOf('שם התלמיד')
  const classCol = header.indexOf('כיתה')
  const gradeCol = header.indexOf('שכבה')
  const fixed = [header.indexOf("מס'"), nameCol, classCol, gradeCol].filter((i) => i >= 0)
  const firstSubject = Math.max(...fixed) + 1
  const subjectCols = header.map((h, i) => ({ h, i })).filter(({ h, i }) => i >= firstSubject && h)
  if (subjectCols.length === 0) throw new ImportError(NOT_A_RAMZOR_FILE)

  const subjects: SubjectCounts[] = subjectCols.map(({ h }) => ({ name: h.replace(/\s+/g, ' '), counts: {} }))
  const students: ParsedStudent[] = []
  const seen = new Set<string>()
  const colors = new Set<Color>()
  let className = ''
  for (const row of rows.slice(headerIndex + 1)) {
    const fullName = tidyName(text(row?.[nameCol]))
    if (!fullName) continue
    if (seen.has(fullName)) throw new ImportError(`בקובץ יש שני תלמידים בשם ${fullName}, ואין בו מספרי זהות להבדיל ביניהם`)
    seen.add(fullName)
    students.push({ nationalId: null, fullName })
    if (!className) className = `${gradeCol >= 0 ? text(row[gradeCol]) : ''}${text(row[classCol])}`.replace(/\s/g, '')
    const key = studentKey({ nationalId: null, fullName })
    subjectCols.forEach(({ i }, k) => {
      const cell = text(row[i])
      if (!cell) return
      for (const part of cell.split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean)) {
        const m = part.match(SUMMARY_PART)
        const color = m && (m[1] ? colorOf(m[1]) : titleColor)
        // A cell of another color than the title's is not this file.
        if (!m || !color || (titleColor && color !== titleColor)) throw new ImportError(NOT_A_RAMZOR_FILE)
        const n = Number(m[2])
        if (n > 12) throw new ImportError(NOT_A_RAMZOR_FILE)
        if (n === 0) continue
        colors.add(color)
        const counts = (subjects[k].counts[key] ??= {})
        counts[color] = (counts[color] ?? 0) + n
      }
    })
  }
  if (students.length === 0) throw new ImportError('בקובץ הזה אין תלמידים')
  if (!className) throw new ImportError(NOT_A_RAMZOR_FILE)

  // One day; until the teacher picks it, today, in today's week.
  const day = todayISO()
  const startsOn = addDays(day, -weekday(day))
  return {
    className,
    color: titleColor ?? (colors.size === 1 ? [...colors][0] : null),
    startsOn,
    endsOn: addDays(startsOn, 6),
    students,
    marks: [],
    undated: false,
    suggestedDay: day,
    dateless: true,
    subjects,
  }
}

// "יא2 - 01/12/2026 - 01/12/2026 -פירוט אירועי התנהגות" (no space before פירוט in the real files).
const EVENTS_TITLE = /פירוט\s*אירועי\s*התנהגות\s*$/
const EVENTS_CLASS = new RegExp(`^\\s*(.+?)${DASH}\\d{1,2}/\\d{1,2}/\\d{4}${DASH}\\d{1,2}/\\d{1,2}/\\d{4}${DASH}פירוט`)
const EVENT_KIND: Record<string, MarkKind> = { ירוק: 'green', צהוב: 'yellow', אדום: 'red', חיסור: 'absent' }
/** "No justification" as the export writes it. */
const NO_JUSTIFICATION = 'ללא הערות'

/** The header row of an event-detail export, or -1. */
function eventsHeaderAt(rows: unknown[][]): number {
  return rows.slice(0, 6).findIndex((row) => {
    const cells = (row ?? []).map(text)
    return cells.includes('סוג האירוע') && cells.includes('מספר שיעור') && cells.includes('תאריך')
  })
}

/**
 * "פירוט אירועי התנהגות": one row per event (a student, a date, a lesson, and
 * the event type), with the subject, the teacher and a free-text note. The
 * range may span months, so each row keeps its own date and the marks fall
 * into their own weeks. Only the four traffic-light types are read (ירוק,
 * צהוב, אדום, and חיסור as an explicit absence); the rest are counted and
 * left out.
 */
function parseEvents(rows: unknown[][], title: string): ParsedFile {
  const headerIndex = eventsHeaderAt(rows)
  if (headerIndex < 0) throw new ImportError(NOT_A_RAMZOR_FILE)
  const header = rows[headerIndex].map(text)
  const col = (name: string) => header.indexOf(name)
  const c = {
    id: col('ת.ז'), name: col('שם התלמיד'), grade: col('שכבה'), cls: col('כיתה'), teacher: col('שם המורה'),
    subject: col('מקצוע'), date: col('תאריך'), lesson: col('מספר שיעור'), topic: col('נושא השיעור'),
    kind: col('סוג האירוע'), justification: col('הצדקה'), note: col('הערה מילולית'),
  }
  if (c.id < 0 || c.name < 0 || c.date < 0 || c.lesson < 0 || c.kind < 0) throw new ImportError(NOT_A_RAMZOR_FILE)

  let className = title.match(EVENTS_CLASS)?.[1]?.trim() ?? ''
  const students: ParsedStudent[] = []
  const seen = new Set<string>()
  const marks: ParsedMark[] = []
  const ignored = new Map<string, number>()
  const optional = (row: unknown[], i: number) => (i >= 0 ? text(row[i]) || undefined : undefined)

  for (const row of rows.slice(headerIndex + 1)) {
    // The data ends at a row with nothing in its first column.
    if (!row || !text(row[0])) break
    const nationalId = normalizeNationalId(row[c.id])
    const fullName = tidyName(text(row[c.name]))
    if (!nationalId || !fullName) throw new ImportError(NOT_A_RAMZOR_FILE)
    if (!className) className = `${c.grade >= 0 ? text(row[c.grade]) : ''}${c.cls >= 0 ? text(row[c.cls]) : ''}`.replace(/\s/g, '')
    if (!seen.has(nationalId)) {
      seen.add(nationalId)
      students.push({ nationalId, fullName })
    }
    const label = text(row[c.kind])
    const kind = EVENT_KIND[label]
    if (!kind) {
      if (label) ignored.set(label, (ignored.get(label) ?? 0) + 1)
      continue
    }
    const lesson = lessonNumber(text(row[c.lesson]))
    if (lesson === null) throw new ImportError(NOT_A_RAMZOR_FILE)
    const justification = optional(row, c.justification)
    marks.push({
      nationalId,
      color: kind,
      day: toISO(text(row[c.date])),
      lesson,
      subject: optional(row, c.subject),
      teacher: optional(row, c.teacher),
      topic: optional(row, c.topic),
      justification: justification === NO_JUSTIFICATION ? undefined : justification,
      note: optional(row, c.note),
    })
  }
  if (students.length === 0) throw new ImportError('בקובץ הזה אין תלמידים')
  if (!className) throw new ImportError(NOT_A_RAMZOR_FILE)
  if (marks.length === 0) throw new ImportError('בקובץ הזה אין סימונים של רמזור או חיסורים')

  const days = marks.map((m) => m.day!).sort()
  const startsOn = addDays(days[0], -weekday(days[0]))
  const last = days[days.length - 1]
  return {
    className,
    color: null,
    startsOn,
    endsOn: addDays(last, 6 - weekday(last)),
    students,
    marks,
    undated: false,
    suggestedDay: null,
    events: true,
    ignored: [...ignored].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count),
  }
}

/** "31 אירועי 'חיזוק חיובי' ו־28 אחרים לא נקלטו, כי הם לא חלק מהרמזור" */
export function ignoredNote(ignored: { label: string; count: number }[]): string | null {
  if (ignored.length === 0) return null
  const [top, ...rest] = ignored
  const others = rest.reduce((n, r) => n + r.count, 0)
  const first = top.count === 1 ? `אירוע '${top.label}' אחד` : `${top.count} אירועי '${top.label}'`
  const tail = others === 0 ? '' : others === 1 ? ' ועוד אחד' : ` ו־${others} אחרים`
  const verb = top.count + others === 1 ? 'לא נקלט, כי הוא לא חלק מהרמזור' : 'לא נקלטו, כי הם לא חלק מהרמזור'
  return `${first}${tail} ${verb}`
}
