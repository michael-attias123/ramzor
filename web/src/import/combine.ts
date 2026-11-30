import { COLOR_LABEL, COLORS, studentKey, type Color, type ParsedFile, type ParsedStudent, type ParsedWeek, type SubjectCounts } from './types'
import { ImportError } from './parseWorkbook'
import { addDays } from '@/lib/dates'

const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

export interface Combined {
  week: ParsedWeek
  /** A soft note, e.g. a color that was not uploaded. Not an error. */
  notes: string[]
}

/** Checks that the files belong together and to this teacher's class, then merges them. */
export function combineFiles(files: ParsedFile[], teacherClass: string): Combined {
  if (files.length === 0) throw new ImportError('לא נבחרו קבצים')
  if (files.length > 3) throw new ImportError('אפשר להעלות עד שלושה קבצים: ירוק, צהוב ואדום')

  for (const color of COLORS) {
    if (files.filter((f) => f.color === color).length > 1) {
      throw new ImportError(`נבחרו שני קבצים בצבע ${COLOR_LABEL[color]}. צריך קובץ אחד מכל צבע`)
    }
  }

  const dateless = files.filter((f) => f.dateless)
  if (dateless.length && dateless.length !== files.length) {
    throw new ImportError('אפשר להעלות יחד רק קבצים מאותו סוג: טבלה שבועית, או ריכוז התנהגות')
  }

  const [first] = files
  for (const f of files) {
    if (f.className !== first.className) {
      throw new ImportError(`הקבצים שייכים לכיתות שונות: ${first.className} ו־${f.className}`)
    }
    if (f.startsOn !== first.startsOn || f.endsOn !== first.endsOn) {
      throw new ImportError(
        `הקבצים שייכים לשבועות שונים: ${dm(first.startsOn)}–${dm(first.endsOn)} ו־${dm(f.startsOn)}–${dm(f.endsOn)}`,
      )
    }
  }
  if (first.className.replace(/\s/g, '') !== teacherClass.replace(/\s/g, '')) {
    throw new ImportError(`הקובץ הזה של כיתה ${first.className}, והכיתה שלך היא ${teacherClass}`)
  }
  if (addDays(first.startsOn, 6) !== first.endsOn) throw new ImportError('טווח התאריכים בקובץ אינו שבוע אחד')

  const students = new Map<string, ParsedStudent>()
  for (const f of files) for (const s of f.students) if (!students.has(studentKey(s))) students.set(studentKey(s), s)

  const colors = COLORS.filter((c) => files.some((f) => f.color === c))
  const missing = COLORS.filter((c) => !colors.includes(c))
  const notes = missing.length
    ? [`לא הועלה קובץ ${missing.map((c) => COLOR_LABEL[c]).join(' ו')}. הסימונים הקיימים בצבע הזה יישארו כמו שהם.`]
    : []

  return {
    week: {
      className: first.className,
      startsOn: first.startsOn,
      endsOn: first.endsOn,
      colors,
      students: [...students.values()],
      marks: files.flatMap((f) => f.marks),
      undated: COLORS.flatMap((c) =>
        files.filter((f) => f.color === c && f.undated).map((f) => ({ color: c, suggestedDay: f.suggestedDay ?? onlyDatedDay(files) })),
      ),
      ...(dateless.length ? { dateless: { suggestedDay: first.suggestedDay ?? first.startsOn, subjects: mergeSubjects(files) } } : {}),
    },
    notes,
  }
}

/**
 * The subjects of the color files, by name, in the files' order: a subject
 * only one file has (no green in it, say) goes after the one before it there.
 */
function mergeSubjects(files: ParsedFile[]): SubjectCounts[] {
  const ordered = [...files].sort((a, b) => (b.subjects?.length ?? 0) - (a.subjects?.length ?? 0))
  const names: string[] = []
  for (const f of ordered) {
    let after = -1
    for (const s of f.subjects ?? []) {
      const at = names.indexOf(s.name)
      if (at >= 0) after = at
      else names.splice(++after, 0, s.name)
    }
  }
  return names.map((name) => {
    const counts: SubjectCounts['counts'] = {}
    for (const f of files) {
      for (const [key, n] of Object.entries(f.subjects?.find((s) => s.name === name)?.counts ?? {})) {
        counts[key] = { ...counts[key], [f.color]: n }
      }
    }
    return { name, counts }
  })
}

/**
 * Gives the marks of the undated colors the day the user picked, so every
 * mark is saved with its day. Throws if a color still has no day.
 */
export function withPickedDays(week: ParsedWeek, days: Partial<Record<Color, string>>): ParsedWeek {
  for (const { color } of week.undated) {
    const day = days[color]
    if (!day) throw new ImportError(`בחרו באיזה יום היו הסימונים ה${COLOR_ADJECTIVE[color]}`)
    if (day < week.startsOn || day > week.endsOn) throw new ImportError('היום שנבחר לא נמצא בשבוע של הקבצים')
  }
  return {
    ...week,
    marks: week.marks.map((m) => (m.day === null && days[m.color] ? { ...m, day: days[m.color]! } : m)),
    undated: [],
    // A picked day is covered even if its file had no marks: what was there from an earlier upload goes.
    coverDays: [...new Set([...(week.coverDays ?? []), ...week.undated.flatMap(({ color }) => (days[color] ? [days[color]!] : []))])],
  }
}

/**
 * When every dated mark across the files is on one day, that day is the
 * likely one for the undated files too (an export taken after a single day of
 * lessons gives green and yellow without dates). Only a suggestion: the
 * teacher confirms it in the preview.
 */
function onlyDatedDay(files: ParsedFile[]): string | null {
  const days = new Set(files.flatMap((f) => f.marks.flatMap((m) => (m.day ? [m.day] : []))))
  return days.size === 1 ? [...days][0] : null
}

/** "הסימונים האדומים" */
const COLOR_ADJECTIVE: Record<Color, string> = { red: 'אדומים', yellow: 'צהובים', green: 'ירוקים' }
