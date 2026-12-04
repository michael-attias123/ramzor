import { useRef, useState, type DragEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, FileSpreadsheet, Minus, Upload } from 'lucide-react'
import { combineFiles, withPickedDays, type Combined } from '@/import/combine'
import { planFromTimetable, timetableAfter, withSummaryDay, type PlanItem } from '@/import/subjects'
import { LessonPlan } from './LessonPlan'
import { useQueryClient } from '@tanstack/react-query'
import * as api from '@/features/class/api'
import { ImportError } from '@/import/parseWorkbook'
import { COLOR_LABEL, COLORS, type Color } from '@/import/types'
import { addDays, todayISO, weekday, weekStart } from '@/lib/dates'
import { DAY_NAMES, dayMonth, dayName, weekRange } from '@/lib/format'
import { StatusShape } from '@/components/ui/StatusBadge'
import { cn } from '@/lib/cn'
import { Button } from '@/components/ui/Button'
import { ErrorNote, Section } from '@/components/ui/Section'
import { useToast } from '@/components/ui/Toast'
import { useClass } from '@/app/ClassContext'
import { keys, useApplyImport, useUndoBatch } from '@/features/class/hooks'
import { studentKey, type ParsedWeek, type SubjectCounts } from '@/import/types'
import { diff, defaultAnswer, resolve, uploadWeeks, type Answer, type Match, type Review } from '@/import/diff'
import { isStale } from '@/lib/unwrap'
import { UploadReview } from './UploadReview'

type State = { kind: 'idle' } | { kind: 'reading' } | { kind: 'error'; message: string } | { kind: 'ready'; combined: Combined }

/** The comparison with what is saved: loading, or ready with the teacher's answers. */
type Check =
  | { kind: 'none' }
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; week: ParsedWeek; review: Review; answers: Record<string, Answer> }

const STALE = 'הנתונים השתנו מאז, נא לבדוק שוב'

/** "לקחת הכל מהקובץ": every question answered the file's way. */
function fromFile(review: Review): Record<string, Answer> {
  return Object.fromEntries(
    review.questions.map((q) => [q.id, q.kind === 'name' ? 'file' : q.kind === 'missing' ? 'delete' : q.saved ? (q.options[0] ?? 'keep') : defaultAnswer(q)]),
  )
}

const message = (err: unknown) => (err instanceof ImportError ? err.message : 'משהו השתבש בקריאת הקבצים. נסו שוב.')

/**
 * A file without dates (a daily export, or one that doesn't say when): the
 * teacher says which day of the week its marks are from.
 */
function DayPicker({ color, startsOn, value, onChange }: {
  color: Color
  startsOn: string
  value: string
  onChange: (day: string) => void
}) {
  const id = `day-${color}`
  const days = Array.from({ length: 7 }, (_, i) => addDays(startsOn, i))
  return (
    <div className="flex flex-col gap-1.5 rounded-xl bg-yellow-tint/60 p-3">
      <label htmlFor={id} className="flex items-center gap-1.5 font-medium">
        <StatusShape status={color} size={16} />
        בקובץ ה{COLOR_LABEL[color]} אין תאריכים. מאיזה יום הסימונים?
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-12 w-full max-w-xs rounded-lg border border-line bg-surface px-3 text-ink focus:border-focus focus:ring-2 focus:ring-focus/25 focus:outline-none"
      >
        <option value="" disabled>
          בחרו יום
        </option>
        {days.map((d, i) => (
          <option key={d} value={d}>
            יום {DAY_NAMES[i]} {dayMonth(d)}
          </option>
        ))}
      </select>
    </div>
  )
}

export function UploadCard() {
  const cls = useClass()
  const save = useApplyImport()
  const undo = useUndoBatch()
  const toast = useToast()
  const [check, setCheck] = useState<Check>({ kind: 'none' })
  const navigate = useNavigate()
  const input = useRef<HTMLInputElement>(null)
  const [state, setState] = useState<State>({ kind: 'idle' })
  const [dragging, setDragging] = useState(false)
  // The day the teacher picked for each file that had no dates.
  const [days, setDays] = useState<Partial<Record<Color, string>>>({})
  // A "ריכוז התנהגות" upload: its day, and which lessons each subject was.
  const [summaryDay, setSummaryDay] = useState('')
  const [plan, setPlan] = useState<PlanItem[]>([])
  // The class timetable for that weekday, as loaded (null: none yet).
  const [timetable, setTimetable] = useState<PlanItem[] | null>(null)
  const [saveProblem, setSaveProblem] = useState<string | null>(null)
  const qc = useQueryClient()

  /** The timetable of the day's weekday, shared by the class's teachers; null when there is none or it can't be read. */
  async function timetableOf(day: string): Promise<PlanItem[] | null> {
    const wd = weekday(day)
    try {
      return await qc.fetchQuery({ queryKey: keys.lessonPlan(cls.id, wd), queryFn: () => api.fetchLessonPlan(cls.id, wd) })
    } catch {
      return null
    }
  }

  /** Another day picked: start from that weekday's timetable, if the class has one; else keep the teacher's plan. */
  async function pickSummaryDay(day: string, subjects: SubjectCounts[]) {
    setSummaryDay(day)
    if (!day) return
    const saved = await timetableOf(day)
    setTimetable(saved)
    if (saved) setPlan(planFromTimetable(saved, subjects))
  }

  /** Compares the upload with what is saved for its weeks (import/diff.ts). */
  async function compare(week: ParsedWeek, notice?: string) {
    setCheck({ kind: 'loading' })
    try {
      const all = await api.fetchWeeks(cls.id)
      const wanted = new Set(uploadWeeks(week))
      const touched = all.filter((w) => wanted.has(w.starts_on))
      const [saved, matched] = await Promise.all([
        api.fetchSavedMarks(cls.id, touched.map((w) => w.id)),
        api.matchStudents(cls.id, week.students),
      ])
      const matches = new Map<string, Match>(matched.map((m) => [studentKey(week.students[m.idx]), { studentId: m.student_id, fullName: m.full_name }]))
      const review = diff(week, matches, saved, new Map(touched.map((w) => [w.id, w.starts_on])))
      setCheck({ kind: 'ready', week, review, answers: {} })
      if (notice) setSaveProblem(notice)
      return review
    } catch {
      setCheck({ kind: 'error', message: 'לא הצלחנו להשוות עם מה ששמור. בדקו את החיבור ונסו שוב.' })
      return null
    }
  }

  function store(week: ParsedWeek, review: Review, answers: Record<string, Answer>) {
    setSaveProblem(null)
    const toSave = resolve(week, review, answers)
    save.mutate(toSave, {
      onSuccess: (batch) => {
        const undoIt = {
          label: 'ביטול',
          onClick: () =>
            undo.mutate(batch, {
              onSuccess: () => toast('ההעלאה בוטלה'),
              onError: (err) => toast(isStale(err) ? 'אי אפשר לבטל, כי היו שינויים מאז.' : 'הביטול לא הצליח. נסו שוב מניהול כיתה.'),
            }),
        }
        if (week.dateless) {
          // The plan becomes the class timetable for this weekday.
          const wd = weekday(summaryDay)
          api
            .saveLessonPlan(cls.id, wd, timetableAfter(plan, timetable))
            .then(() => qc.invalidateQueries({ queryKey: keys.lessonPlan(cls.id, wd) }))
            .catch(() => toast('הסימונים נשמרו, אבל מערכת השעות לא נשמרה. בהעלאה הבאה יהיה צריך לסדר שוב.'))
          toast(`יום ${dayName(summaryDay)} ${dayMonth(summaryDay)} נשמר`, undoIt)
          navigate(`/?week=${week.startsOn}&view=day&day=${summaryDay}`)
        } else if (week.events) {
          const last = review.days.at(-1)!
          toast(review.days.length === 1 ? `יום ${dayName(last)} ${dayMonth(last)} נשמר` : `${review.days.length} ימים נשמרו`, undoIt)
          navigate(`/?week=${weekStart(last)}&view=day&day=${last}`)
        } else {
          toast(`שבוע ${weekRange(week.startsOn, week.endsOn)} נשמר`, undoIt)
          navigate(`/?week=${week.startsOn}`)
        }
        setCheck({ kind: 'none' })
        setState({ kind: 'idle' })
      },
      onError: (err) => {
        if (isStale(err)) compare(week, STALE)
      },
    })
  }

  async function take(files: File[]) {
    if (files.length === 0) return
    save.reset()
    setCheck({ kind: 'none' })
    setState({ kind: 'reading' })
    try {
      // read-excel-file is loaded only when someone uploads.
      const { readFile } = await import('@/import/readFile')
      const parsed = []
      for (const f of files) {
        try {
          parsed.push(await readFile(f))
        } catch (err) {
          throw new ImportError(`${f.name}: ${message(err)}`)
        }
      }
      const combined = combineFiles(parsed, cls.name)
      // A daily file's title names its day: start from it, the teacher confirms or changes it.
      setDays(Object.fromEntries(combined.week.undated.filter((u) => u.suggestedDay).map((u) => [u.color, u.suggestedDay!])))
      if (combined.week.dateless) {
        const day = combined.week.dateless.suggestedDay
        const saved = await timetableOf(day)
        setSummaryDay(day)
        setTimetable(saved)
        setPlan(planFromTimetable(saved, combined.week.dateless.subjects))
      }
      setSaveProblem(null)
      setState({ kind: 'ready', combined })
      // Nothing to pick: compare with what is saved right away.
      if (combined.week.undated.length === 0 && !combined.week.dateless) compare(combined.week)
    } catch (err) {
      setState({ kind: 'error', message: message(err) })
    }
  }

  function onDrop(e: DragEvent) {
    e.preventDefault()
    setDragging(false)
    take([...e.dataTransfer.files])
  }

  const week = state.kind === 'ready' ? state.combined.week : null
  const dateless = week?.dateless
  // An upload with something to pick shows the old preview until "המשך".
  const picking = Boolean(week && (week.undated.length > 0 || dateless))

  function cancel() {
    setCheck({ kind: 'none' })
    setState({ kind: 'idle' })
  }
  /** A choice changed after the comparison: compare again on save. */
  const changed = () => setCheck((c) => (picking && c.kind !== 'loading' ? { kind: 'none' } : c))
  const allPicked = !week || (week.undated.every(({ color }) => Boolean(days[color])) && (!dateless || Boolean(summaryDay)))

  /** The upload as it will be saved: picked days, and for a ריכוז file its marks. Throws a sentence when something is missing. */
  function finished() {
    if (!week) throw new ImportError('לא נבחרו קבצים')
    if (!dateless) return withPickedDays(week, days)
    if (!summaryDay) throw new ImportError('בחרו מאיזה יום הקבצים')
    return withSummaryDay(week, summaryDay, plan)
  }

  return (
    <Section
      id="upload"
      title="העלאת קבצים"
      description="בחרו את קובצי האקסל: עד שלושה יחד (ירוק, צהוב ואדום), או קובץ פירוט אירועים. אפשר להעלות כל ערב. לפני השמירה תראו מה חדש, ושום דבר ששמור לא ישתנה בלי שתאשרו."
    >
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          '-m-2 flex flex-col items-center gap-3 rounded-xl px-4 py-6 text-center transition-colors',
          dragging && 'bg-sunk outline-2 outline-action outline-dashed',
        )}
      >
        <FileSpreadsheet size={36} aria-hidden className="text-action" />
        <p className="text-ink-2">אפשר גם לגרור את הקבצים לכאן</p>
        <Button size="lg" onClick={() => input.current?.click()} disabled={state.kind === 'reading' || save.isPending || check.kind === 'loading'}>
          <Upload size={20} aria-hidden />
          בחירת קבצים
        </Button>
        <input
          ref={input}
          type="file"
          multiple
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="sr-only"
          tabIndex={-1}
          aria-label="בחירת קבצים"
          onChange={(e) => {
            take([...(e.target.files ?? [])])
            e.target.value = ''
          }}
        />
      </div>

      <div aria-live="polite" className="mt-4 flex flex-col gap-3 empty:hidden">
        {state.kind === 'reading' && <p className="text-ink-2">קוראים את הקבצים…</p>}
        {state.kind === 'error' && <ErrorNote>{state.message}</ErrorNote>}
        {state.kind === 'ready' && week && (
          <div className="flex flex-col gap-3 border-t border-line pt-4" data-testid="preview">
            <ul className="flex flex-wrap gap-x-5 gap-y-1 text-lg font-medium">
              {COLORS.map((c) => {
                const on = week.colors.includes(c)
                return (
                  <li key={c} className={cn('flex items-center gap-1.5', !on && 'text-ink-3')}>
                    {on ? <Check size={20} aria-hidden className="text-green-text" /> : <Minus size={20} aria-hidden />}
                    {COLOR_LABEL[c]}
                    {!on && <span className="sr-only">לא נבחר</span>}
                  </li>
                )
              })}
            </ul>
            <p className="text-lg">
              {week.className} · {dateless ? 'יום אחד' : <span className="num">{weekRange(week.startsOn, week.endsOn)}</span>} ·{' '}
              <span className="num">{week.students.length}</span> תלמידים
            </p>
            {state.combined.notes.map((n) => <p key={n} className="text-ink-2">{n}</p>)}
            {week.undated.map(({ color }) => (
              <DayPicker
                key={color}
                color={color}
                startsOn={week.startsOn}
                value={days[color] ?? ''}
                onChange={(d) => { setDays((prev) => ({ ...prev, [color]: d })); changed() }}
              />
            ))}
            {dateless && (
              <>
                <div className="flex flex-col gap-1.5 rounded-xl bg-yellow-tint/60 p-3">
                  <label htmlFor="summary-day" className="font-medium">בקבצים אין תאריך. מאיזה יום הם?</label>
                  <input
                    id="summary-day"
                    type="date"
                    value={summaryDay}
                    max={todayISO()}
                    onChange={(e) => { pickSummaryDay(e.target.value, dateless.subjects); changed() }}
                    className="num min-h-12 w-full max-w-xs rounded-lg border border-line bg-surface px-3 text-ink focus:border-focus focus:ring-2 focus:ring-focus/25 focus:outline-none"
                  />
                  {summaryDay && (
                    <p className="text-[0.95rem] text-ink-2">
                      יום {dayName(summaryDay)}, <span className="num">{dayMonth(summaryDay)}</span>
                    </p>
                  )}
                </div>
                <LessonPlan
                  subjects={dateless.subjects}
                  plan={plan}
                  onChange={(p) => { setPlan(p); changed() }}
                  weekdayName={summaryDay ? DAY_NAMES[weekday(summaryDay)] : undefined}
                  fromTimetable={Boolean(timetable?.length)}
                />
              </>
            )}
            {saveProblem && <ErrorNote>{saveProblem}</ErrorNote>}
            {check.kind === 'loading' && <p className="text-ink-2">משווים עם מה שכבר שמור…</p>}
            {check.kind === 'error' && <ErrorNote>{check.message}</ErrorNote>}
            {save.error && !isStale(save.error) && <ErrorNote>השמירה לא הצליחה. בדקו את החיבור ונסו שוב.</ErrorNote>}
            {check.kind === 'ready' ? (
              <UploadReview
                review={check.review}
                answers={check.answers}
                onAnswer={(id, a) => setCheck({ ...check, answers: { ...check.answers, [id]: a } })}
                onAll={(to) => setCheck({ ...check, answers: to === 'keep' ? {} : fromFile(check.review) })}
                saving={save.isPending}
                onSave={() => store(check.week, check.review, check.answers)}
                onCancel={cancel}
              />
            ) : (
              picking && (
                <div className="flex flex-wrap gap-3">
                  <Button
                    size="lg"
                    disabled={save.isPending || !allPicked || check.kind === 'loading'}
                    onClick={async () => {
                      let ready
                      try {
                        ready = finished()
                      } catch (err) {
                        setSaveProblem(message(err))
                        return
                      }
                      setSaveProblem(null)
                      const review = await compare(ready)
                      // Nothing to ask: save at once, as before.
                      if (review && review.questions.length === 0) store(ready, review, {})
                    }}
                  >
                    {save.isPending ? 'שומרים…' : 'שמירה'}
                  </Button>
                  <Button variant="secondary" size="lg" onClick={cancel} disabled={save.isPending}>
                    ביטול
                  </Button>
                </div>
              )
            )}
          </div>
        )}
      </div>
    </Section>
  )
}
