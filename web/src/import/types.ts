export type Color = 'green' | 'yellow' | 'red'
export const COLORS: Color[] = ['green', 'yellow', 'red']

export const COLOR_LABEL: Record<Color, string> = { green: 'ירוק', yellow: 'צהוב', red: 'אדום' }

export interface ParsedStudent {
  /**
   * 9 digits, used only to match a student across weeks. Never shown. Null
   * for a file without ID numbers ("ריכוז התנהגות"): the name matches then.
   */
  nationalId: string | null
  fullName: string
}

/** How a file's rows refer to a student: the ID, or the name when there is none. */
export const studentKey = (s: { nationalId: string | null; fullName?: string }) => s.nationalId ?? `name:${s.fullName ?? ''}`

export interface ParsedMark {
  nationalId: string | null
  /** Set when there is no ID, to match by name. */
  fullName?: string
  color: Color
  /** ISO date, red marks only. */
  day: string | null
  lesson: number
}

/** One Excel export: a single color for one class and week. */
export interface ParsedFile {
  className: string
  /**
   * The file's color. Null only for a per-subject export with no title whose
   * cells don't tell (no marks, or marks of more than one color).
   */
  color: Color | null
  startsOn: string
  endsOn: string
  students: ParsedStudent[]
  marks: ParsedMark[]
  /**
   * True when the file has lesson columns with no date above them (a daily
   * export, or one that doesn't say when): its marks have no day until the
   * user picks one.
   */
  undated: boolean
  /** The day the title names when it covers a single day (DD/MM/YYYY - same date), else null. */
  suggestedDay: string | null
  /**
   * A "ריכוז התנהגות" export: no dates and no lesson numbers, only a count
   * per subject. Its marks are made once the teacher picks the day and which
   * lessons each subject was (lib: import/subjects.ts).
   */
  dateless?: boolean
  /** The subject columns, in the file's order, with each student's count per color. */
  subjects?: SubjectCounts[]
}

/** One subject of a dateless upload: each student's count per color. */
export interface SubjectCounts {
  name: string
  counts: Record<string, Partial<Record<Color, number>>>
}

/** The three (or fewer) files of one week, combined and checked. */
export interface ParsedWeek {
  className: string
  startsOn: string
  endsOn: string
  colors: Color[]
  students: ParsedStudent[]
  marks: ParsedMark[]
  /** Colors whose file had no dates: the user picks the day before saving. */
  undated: { color: Color; suggestedDay: string | null }[]
  /** Dateless files ("ריכוז התנהגות"): the teacher picks the day and the lessons before saving. */
  dateless?: { suggestedDay: string; subjects: SubjectCounts[] }
  /** Days this upload covers even if they have no marks (a picked day): their old file marks go. */
  coverDays?: string[]
  /**
   * Lessons a student wasn't part of: another group's lesson, when parallel
   * groups differ in length. Not absences (lib/absence.ts).
   */
  otherGroups?: OtherGroupLesson[]
}

export interface OtherGroupLesson {
  nationalId: string | null
  fullName: string
  day: string
  lesson: number
}
