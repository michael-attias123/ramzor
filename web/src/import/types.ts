export type Color = 'green' | 'yellow' | 'red'
export const COLORS: Color[] = ['green', 'yellow', 'red']

export const COLOR_LABEL: Record<Color, string> = { green: 'ירוק', yellow: 'צהוב', red: 'אדום' }

export interface ParsedStudent {
  /** 9 digits, used only to match a student across weeks. Never shown. */
  nationalId: string
  fullName: string
}

export interface ParsedMark {
  nationalId: string
  color: Color
  /** ISO date, red marks only. */
  day: string | null
  lesson: number
}

/** One Excel export: a single color for one class and week. */
export interface ParsedFile {
  className: string
  color: Color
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
}
