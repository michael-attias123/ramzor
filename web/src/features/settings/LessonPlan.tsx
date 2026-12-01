import { useId } from 'react'
import { ChevronDown, ChevronUp, Minus, Plus, RotateCcw, Trash2 } from 'lucide-react'
import type { SubjectCounts } from '@/import/types'
import { lessonsIn, MAX_LESSON, placePlan, planProblem, planWarnings, subjectTeachers, subjectTitle, type PlanItem } from '@/import/subjects'
import { ErrorNote } from '@/components/ui/Section'
import { cn } from '@/lib/cn'

const ICON_BUTTON =
  'flex size-11 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-ink hover:bg-sunk disabled:cursor-not-allowed disabled:opacity-40'

const lessonsLabel = (lessons: number[]) =>
  lessons.length === 0 ? 'לא יישמר' : lessons.length === 1 ? `שיעור ${lessons[0]}` : `שיעורים ${lessons[0]}–${lessons.at(-1)}`

const SELECT =
  'min-h-11 rounded-lg border border-line bg-surface px-2 text-ink focus:border-focus focus:ring-2 focus:ring-focus/25 focus:outline-none disabled:opacity-55'

/**
 * Which lessons each subject of a "ריכוז התנהגות" file was. It starts from
 * the class timetable for the weekday (import/subjects.ts planFromTimetable),
 * or, the first time, from the file (its order, as many lessons as the most
 * marks anyone got, parallel groups found). The teacher fixes what is wrong:
 * the order, a subject's number of lessons, or where it starts (a free
 * period, or the second lesson of a shorter group). Fewer lessons than marks,
 * or deleting a subject, drops those marks. Subjects no one was marked in
 * today and that have no lessons wait in a closed list.
 */
export function LessonPlan({ subjects, plan, onChange, weekdayName, fromTimetable }: {
  subjects: SubjectCounts[]
  plan: PlanItem[]
  onChange: (plan: PlanItem[]) => void
  /** "ראשון": the timetable this plan is saved as. */
  weekdayName?: string
  /** The plan started from the class timetable of that weekday, not from the file. */
  fromTimetable?: boolean
}) {
  const placed = placePlan(plan)
  const problem = planProblem(plan)
  const warnings = problem ? [] : planWarnings(plan, subjects)
  const set = (i: number, item: Partial<PlanItem>) => onChange(plan.map((p, k) => (k === i ? { ...p, ...item } : p)))
  const marked = (name: string) => lessonsIn(subjects.find((x) => x.name === name) ?? { name, counts: {} }) > 0
  // A subject with no marks today and no lessons takes no place: it waits in the closed list.
  const shown = plan.map((p, i) => ({ p, i })).filter(({ p }) => p.lessons > 0 || marked(p.name))
  const waiting = plan.map((p, i) => ({ p, i })).filter(({ p }) => p.lessons === 0 && !marked(p.name))
  const move = (at: number, by: -1 | 1) => {
    const i = shown[at].i
    const j = shown[at + by].i
    const next = [...plan]
    ;[next[i], next[j]] = [next[j], next[i]]
    onChange(next)
  }
  const twice = (name: string) => plan.filter((p) => subjectTitle(p.name) === subjectTitle(name)).length > 1
  const baseId = useId()

  return (
    <div className="flex flex-col gap-3 rounded-xl bg-sunk p-3">
      <div>
        <p className="text-lg font-semibold">שיבוץ שיעורים</p>
        <p className="text-[0.95rem] text-ink-2">
          בקובץ אין מספרי שיעורים. "ירוק: 2" הם שני שיעורים,
          {fromTimetable && weekdayName ? ` והסדר נלקח ממערכת השעות של יום ${weekdayName}.` : ' והמקצועות מסודרים לפי הסדר שבקובץ.'} אפשר
          לתקן את הסדר, את מספר השיעורים ואת השיעור שבו מקצוע מתחיל.
          {weekdayName && <> השיבוץ יישמר כמערכת השעות של יום {weekdayName}, להעלאות הבאות ולכל מי שמלמד בכיתה.</>}
        </p>
      </div>
      <ol className="flex flex-col gap-2">
        {shown.map(({ p: item, i }, at) => {
          const title = subjectTitle(item.name)
          const teachers = twice(item.name) ? subjectTeachers(item.name) : ''
          const startId = `${baseId}-start-${i}`
          return (
            <li key={item.name} className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-3">
              <div className="flex items-baseline justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold" title={item.name}>{title}</p>
                  {teachers && <p className="truncate text-[0.9rem] text-ink-2">{teachers}</p>}
                </div>
                <p className={cn('shrink-0 text-end font-medium', item.lessons ? 'text-action-hover' : 'text-red-text')}>
                  <span className="num">{lessonsLabel(placed[i].lessons)}</span>
                  {item.parallelWith && item.lessons > 0 && <span className="text-ink-2"> · במקביל</span>}
                  {!marked(item.name) && <span className="block text-[0.9rem] font-normal text-ink-2">אין סימונים היום</span>}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <div role="group" aria-label={`מספר השיעורים ב${title}`} className="flex items-center gap-1.5">
                  <button type="button" className={ICON_BUTTON} aria-label={`פחות שיעורים ב${title}`} disabled={item.lessons <= 0} onClick={() => set(i, { lessons: item.lessons - 1 })}>
                    <Minus size={18} aria-hidden />
                  </button>
                  <span className="num w-7 text-center text-lg font-semibold" aria-live="polite">{item.lessons}</span>
                  <button type="button" className={ICON_BUTTON} aria-label={`יותר שיעורים ב${title}`} disabled={item.lessons >= MAX_LESSON} onClick={() => set(i, { lessons: item.lessons + 1 })}>
                    <Plus size={18} aria-hidden />
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <label htmlFor={startId} className="text-[0.95rem] text-ink-2">מתחיל ב</label>
                  <select
                    id={startId}
                    value={item.start ?? ''}
                    onChange={(e) => set(i, { start: e.target.value === '' ? null : Number(e.target.value) })}
                    className={SELECT}
                  >
                    <option value="">
                      {item.parallelWith ? `עם ${subjectTitle(item.parallelWith)}` : at === 0 ? 'שיעור 1' : 'אחרי הקודם'}
                    </option>
                    {Array.from({ length: MAX_LESSON + 1 }, (_, l) => (
                      <option key={l} value={l}>שיעור {l}</option>
                    ))}
                  </select>
                </div>
                {at > 0 && (
                  <div className="flex items-center gap-2">
                    <label htmlFor={`${baseId}-par-${i}`} className="text-[0.95rem] text-ink-2">במקביל ל</label>
                    <select
                      id={`${baseId}-par-${i}`}
                      value={item.parallelWith ?? ''}
                      onChange={(e) => set(i, { parallelWith: e.target.value || null, start: null })}
                      className={SELECT}
                    >
                      <option value="">אף מקצוע</option>
                      {plan.slice(0, i).filter((p) => !p.parallelWith && (p.lessons > 0 || marked(p.name))).map((p) => (
                        <option key={p.name} value={p.name}>
                          {subjectTitle(p.name)}
                          {twice(p.name) && subjectTeachers(p.name) ? ` (${subjectTeachers(p.name)})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="ms-auto flex gap-1.5">
                  {item.lessons > 0 ? (
                    <button type="button" className={ICON_BUTTON} aria-label={`מחיקת ${title} וכל הסימונים שלו`} onClick={() => set(i, { lessons: 0 })}>
                      <Trash2 size={18} aria-hidden />
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={ICON_BUTTON}
                      aria-label={`החזרת ${title}`}
                      onClick={() => set(i, { lessons: Math.max(1, lessonsIn(subjects.find((x) => x.name === item.name)!)) })}
                    >
                      <RotateCcw size={18} aria-hidden />
                    </button>
                  )}
                  <button type="button" className={ICON_BUTTON} aria-label={`להזיז את ${title} למעלה`} disabled={at === 0} onClick={() => move(at, -1)}>
                    <ChevronUp size={18} aria-hidden />
                  </button>
                  <button type="button" className={ICON_BUTTON} aria-label={`להזיז את ${title} למטה`} disabled={at === shown.length - 1} onClick={() => move(at, 1)}>
                    <ChevronDown size={18} aria-hidden />
                  </button>
                </div>
              </div>
            </li>
          )
        })}
      </ol>
      {waiting.length > 0 && (
        <details className="rounded-lg border border-line bg-surface px-3 py-2">
          <summary className="min-h-11 cursor-pointer content-center font-medium">
            <span className="num">{waiting.length}</span> מקצועות בלי סימונים היום
          </summary>
          <p className="text-[0.95rem] text-ink-2">אף תלמיד לא סומן בהם, ולכן הם לא נשמרים ולא נספרים כחיסור. אם היה בהם שיעור, הוסיפו אותו.</p>
          <ul className="mt-2 flex flex-col gap-1.5 pb-1">
            {waiting.map(({ p, i }) => (
              <li key={p.name} className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate" title={p.name}>
                  {subjectTitle(p.name)}
                  {twice(p.name) && subjectTeachers(p.name) && <span className="text-ink-2"> · {subjectTeachers(p.name)}</span>}
                </span>
                <button type="button" className={ICON_BUTTON} aria-label={`הוספת שיעור ב${subjectTitle(p.name)}`} onClick={() => set(i, { lessons: 1 })}>
                  <Plus size={18} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
      {problem && <ErrorNote>{problem}</ErrorNote>}
      {warnings.length > 0 && (
        <ul className="flex flex-col gap-1 rounded-xl bg-yellow-tint px-3 py-2 text-yellow-text">
          {warnings.map((w) => <li key={w}>{w}</li>)}
        </ul>
      )}
      <p className={cn('text-[0.95rem] text-ink-2', problem && 'sr-only')}>
        אם תלמיד קיבל פחות סימונים ממספר השיעורים במקצוע, השיעורים שנשארו נספרים לו כחיסור. בקבוצות מקבילות כל תלמיד נספר רק בשיעורים של הקבוצה שבה סומן.
      </p>
    </div>
  )
}
