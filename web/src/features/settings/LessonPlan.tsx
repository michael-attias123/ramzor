import { useId } from 'react'
import { ChevronDown, ChevronUp, Minus, Plus, RotateCcw, Trash2 } from 'lucide-react'
import type { SubjectCounts } from '@/import/types'
import { lessonsIn, MAX_LESSON, placePlan, planProblem, planWarnings, subjectTitle, type PlanItem } from '@/import/subjects'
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
 * the file (the subject next to the names first, as many lessons as the most
 * marks anyone got), and the teacher fixes what the export got wrong: the
 * order, a subject's number of lessons, or where it starts (a free period).
 * Fewer lessons than marks, or deleting a subject, drops those marks; a
 * subject "in parallel" to another takes the same lessons (two groups).
 */
export function LessonPlan({ subjects, plan, onChange }: {
  subjects: SubjectCounts[]
  plan: PlanItem[]
  onChange: (plan: PlanItem[]) => void
}) {
  const placed = placePlan(plan)
  const problem = planProblem(plan)
  const warnings = problem ? [] : planWarnings(plan, subjects)
  const set = (i: number, item: Partial<PlanItem>) => onChange(plan.map((p, k) => (k === i ? { ...p, ...item } : p)))
  const move = (i: number, by: -1 | 1) => {
    const next = [...plan]
    ;[next[i], next[i + by]] = [next[i + by], next[i]]
    onChange(next)
  }
  const baseId = useId()

  return (
    <div className="flex flex-col gap-3 rounded-xl bg-sunk p-3">
      <div>
        <p className="text-lg font-semibold">שיבוץ שיעורים</p>
        <p className="text-[0.95rem] text-ink-2">
          בקובץ אין מספרי שיעורים. המקצוע הקרוב לשמות הוא השיעורים הראשונים, ו"ירוק: 2" הם שני שיעורים. אפשר לתקן את הסדר, את מספר השיעורים ואת השיעור שבו מקצוע מתחיל.
        </p>
      </div>
      <ol className="flex flex-col gap-2">
        {plan.map((item, i) => {
          const title = subjectTitle(item.name)
          const startId = `${baseId}-start-${i}`
          return (
            <li key={item.name} className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-3">
              <div className="flex items-baseline justify-between gap-3">
                <p className="min-w-0 truncate font-semibold" title={item.name}>{title}</p>
                <p className={cn('shrink-0 font-medium', item.lessons ? 'text-action-hover' : 'text-red-text')}>
                  <span className="num">{lessonsLabel(placed[i].lessons)}</span>
                  {item.parallelWith && item.lessons > 0 && <span className="text-ink-2"> · במקביל</span>}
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
                    disabled={Boolean(item.parallelWith)}
                    onChange={(e) => set(i, { start: e.target.value === '' ? null : Number(e.target.value) })}
                    className={SELECT}
                  >
                    <option value="">{i === 0 ? 'שיעור 1' : 'אחרי הקודם'}</option>
                    {Array.from({ length: MAX_LESSON + 1 }, (_, l) => (
                      <option key={l} value={l}>שיעור {l}</option>
                    ))}
                  </select>
                </div>
                {i > 0 && (
                  <div className="flex items-center gap-2">
                    <label htmlFor={`${baseId}-par-${i}`} className="text-[0.95rem] text-ink-2">במקביל ל</label>
                    <select
                      id={`${baseId}-par-${i}`}
                      value={item.parallelWith ?? ''}
                      onChange={(e) => set(i, { parallelWith: e.target.value || null, start: null })}
                      className={SELECT}
                    >
                      <option value="">אף מקצוע</option>
                      {plan.slice(0, i).filter((p) => !p.parallelWith).map((p) => (
                        <option key={p.name} value={p.name}>{subjectTitle(p.name)}</option>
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
                  <button type="button" className={ICON_BUTTON} aria-label={`להזיז את ${title} למעלה`} disabled={i === 0} onClick={() => move(i, -1)}>
                    <ChevronUp size={18} aria-hidden />
                  </button>
                  <button type="button" className={ICON_BUTTON} aria-label={`להזיז את ${title} למטה`} disabled={i === plan.length - 1} onClick={() => move(i, 1)}>
                    <ChevronDown size={18} aria-hidden />
                  </button>
                </div>
              </div>
            </li>
          )
        })}
      </ol>
      {problem && <ErrorNote>{problem}</ErrorNote>}
      {warnings.length > 0 && (
        <ul className="flex flex-col gap-1 rounded-xl bg-yellow-tint px-3 py-2 text-yellow-text">
          {warnings.map((w) => <li key={w}>{w}</li>)}
        </ul>
      )}
      <p className={cn('text-[0.95rem] text-ink-2', problem && 'sr-only')}>
        אם תלמיד קיבל פחות סימונים ממספר השיעורים במקצוע, השיעורים שנשארו נספרים לו כחיסור. במקצועות מקבילים כל תלמיד נספר במקצוע שבו סומן.
      </p>
    </div>
  )
}

// The last plan for a weekday, on this device: the timetable repeats every
// week, so the next upload of that day usually needs no change. Subject names
// and lesson numbers only; nothing about students.
const PLAN_KEY = (weekday: number) => `ramzor-lessons-${weekday}`

export function rememberedPlan(weekday: number, fresh: PlanItem[]): PlanItem[] {
  try {
    const saved = JSON.parse(localStorage.getItem(PLAN_KEY(weekday)) ?? 'null') as PlanItem[] | null
    if (!saved) return fresh
    const names = (p: PlanItem[]) => p.map((x) => x.name).sort().join('|')
    if (names(saved) !== names(fresh)) return fresh
    // A deleted subject stays deleted; otherwise never fewer lessons than this file needs.
    return saved.map((s) => ({
      ...s,
      parallelWith: s.parallelWith ?? null,
      lessons: s.lessons === 0 ? 0 : Math.max(s.lessons, fresh.find((f) => f.name === s.name)!.lessons),
    }))
  } catch {
    return fresh
  }
}

export function rememberPlan(weekday: number, plan: PlanItem[]) {
  try {
    localStorage.setItem(PLAN_KEY(weekday), JSON.stringify(plan))
  } catch {
    // Not remembered; the next upload starts from the file again.
  }
}
