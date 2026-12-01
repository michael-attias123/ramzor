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
import { keys, useImportWeek, useWeeks } from '@/features/class/hooks'
import type { SubjectCounts } from '@/import/types'

type State = { kind: 'idle' } | { kind: 'reading' } | { kind: 'error'; message: string } | { kind: 'ready'; combined: Combined }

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
  const weeks = useWeeks()
  const save = useImportWeek()
  const toast = useToast()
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

  async function take(files: File[]) {
    if (files.length === 0) return
    save.reset()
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
  // A ריכוז file belongs to the week of the day the teacher picks.
  const startsOn = dateless && summaryDay ? weekStart(summaryDay) : week?.startsOn
  const exists = week && weeks.data?.some((w) => w.starts_on === startsOn)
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
      description="בחרו את קובצי האקסל, עד שלושה יחד: ירוק, צהוב ואדום. אפשר להעלות כל ערב: כל העלאה מחליפה רק את הימים שבקבצים."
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
        <Button size="lg" onClick={() => input.current?.click()} disabled={state.kind === 'reading' || save.isPending}>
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
                onChange={(d) => setDays((prev) => ({ ...prev, [color]: d }))}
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
                    onChange={(e) => pickSummaryDay(e.target.value, dateless.subjects)}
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
                  onChange={setPlan}
                  weekdayName={summaryDay ? DAY_NAMES[weekday(summaryDay)] : undefined}
                  fromTimetable={Boolean(timetable?.length)}
                />
              </>
            )}
            {exists && (
              <p className="rounded-xl bg-yellow-tint px-3 py-2 text-yellow-text">
                השבוע כבר הועלה. השמירה תחליף רק את הימים שבקבצים, בצבעים שבחרתם. שאר הימים יישארו כמו שהם.
              </p>
            )}
            {saveProblem && <ErrorNote>{saveProblem}</ErrorNote>}
            {save.error && <ErrorNote>השמירה לא הצליחה. בדקו את החיבור ונסו שוב.</ErrorNote>}
            <div className="flex flex-wrap gap-3">
              <Button
                size="lg"
                disabled={save.isPending || !allPicked}
                onClick={() => {
                  let ready
                  try {
                    ready = finished()
                  } catch (err) {
                    setSaveProblem(message(err))
                    return
                  }
                  setSaveProblem(null)
                  const saved = ready
                  save.mutate(saved, {
                    onSuccess: () => {
                      if (dateless) {
                        // The plan becomes the class timetable for this weekday.
                        const wd = weekday(summaryDay)
                        api
                          .saveLessonPlan(cls.id, wd, timetableAfter(plan, timetable))
                          .then(() => qc.invalidateQueries({ queryKey: keys.lessonPlan(cls.id, wd) }))
                          .catch(() => toast('הסימונים נשמרו, אבל מערכת השעות לא נשמרה. בהעלאה הבאה יהיה צריך לסדר שוב.'))
                        toast(`יום ${dayName(summaryDay)} ${dayMonth(summaryDay)} נשמר`)
                        navigate(`/?week=${saved.startsOn}&view=day&day=${summaryDay}`)
                      } else {
                        toast(`שבוע ${weekRange(saved.startsOn, saved.endsOn)} נשמר`)
                        navigate(`/?week=${saved.startsOn}`)
                      }
                      setState({ kind: 'idle' })
                    },
                  })
                }}
              >
                {save.isPending ? 'שומרים…' : 'שמירה'}
              </Button>
              <Button variant="secondary" size="lg" onClick={() => setState({ kind: 'idle' })} disabled={save.isPending}>
                ביטול
              </Button>
            </div>
          </div>
        )}
      </div>
    </Section>
  )
}
