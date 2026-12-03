/** What the event-detail export says about a lesson (null for other files and the app). */
export interface LessonDetails {
  subject?: string | null
  teacher_name?: string | null
  note?: string | null
}

/** "אנגלית · ענבר נדיר · נכח אבל לא עבד": a lesson's subject, teacher and notes, from its rows. */
export function lessonDetails(rows: LessonDetails[]): string {
  const first = (k: keyof LessonDetails) => rows.map((r) => r[k]).find(Boolean) ?? null
  const notes = [...new Set(rows.map((r) => r.note).filter(Boolean))]
  return [first('subject'), first('teacher_name'), ...notes].filter(Boolean).join(' · ')
}
