import { COLOR_LABEL, COLORS, type ParsedFile, type ParsedStudent, type ParsedWeek } from './types'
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
  for (const f of files) for (const s of f.students) if (!students.has(s.nationalId)) students.set(s.nationalId, s)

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
    },
    notes,
  }
}
