import { COLOR_LABEL, type Color, type ParsedFile, type ParsedMark, type ParsedStudent } from './types'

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

/**
 * Reads one weekly export (the first sheet, as rows of cells) into a typed
 * file. Any color by day: for each day a "DD/MM/YYYY (א׳)" header, followed
 * by that day's lesson columns (red always comes this way). Green and yellow
 * may also come as plain lesson-number columns for the whole week, with no day.
 */
export function parseWorkbook(rows: unknown[][]): ParsedFile {
  const title = text(rows[0]?.[0])
  const match = title.match(TITLE)
  if (!match) throw new ImportError(NOT_A_RAMZOR_FILE)
  const [, className, colorLabel, from, to] = match
  const color = COLOR_BY_LABEL[colorLabel]
  const startsOn = toISO(from)
  const endsOn = toISO(to)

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
    if (color === 'red' && !day) throw new ImportError(NOT_A_RAMZOR_FILE)
    // Red always has a day. Green and yellow may come without dates (lesson
    // numbers for the whole week); their marks then have no day.
    columns.push({ index: i, lesson, day })
  }
  if (columns.length === 0 && color === 'red' && !day) throw new ImportError(NOT_A_RAMZOR_FILE)

  const students: ParsedStudent[] = []
  const marks: ParsedMark[] = []
  const seen = new Set<string>()
  for (const row of rows.slice(headerIndex + 1)) {
    if (!row || !text(row[idCol])) continue
    const nationalId = normalizeNationalId(row[idCol])
    const fullName = text(row[nameCol]).replace(/\s+/g, ' ')
    if (!nationalId || !fullName) throw new ImportError(NOT_A_RAMZOR_FILE)
    if (seen.has(nationalId)) continue
    seen.add(nationalId)
    students.push({ nationalId, fullName })
    for (const col of columns) {
      if (text(row[col.index])) marks.push({ nationalId, color, day: col.day, lesson: col.lesson })
    }
  }
  if (students.length === 0) throw new ImportError('בקובץ הזה אין תלמידים')

  return { className: className.trim(), color, startsOn, endsOn, students, marks }
}
