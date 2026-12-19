import { useDeferredValue, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowUp, FileUp, PencilLine, Search, Table2, Trash2, UserX, X } from 'lucide-react'
import { STATUS_ORDER, countMarks, emptyCounts, type Counts, type Status } from '@/lib/status'
import { cn } from '@/lib/cn'
import { toISO, todayISO } from '@/lib/dates'
import { dayMonth, dayName, missesPhrase } from '@/lib/format'
import { absencePhrase } from '@/lib/absence'
import { STATUS_WORD, StatusBadge, StatusShape } from '@/components/ui/StatusBadge'
import { ErrorNote } from '@/components/ui/Section'
import { Button } from '@/components/ui/Button'
import { useClassWeek, useDayColors, useDayRule, useSelectedWeek, useView, type StudentWeek } from './hooks'
import { dayColorsOf, type DayColor } from '@/lib/dayColor'
import { DayColorBadge } from '@/features/marks/DayColorBadge'
import type { AbsentRow, MarkRow } from './api'
import { DayTabs } from '@/features/marks/DayTabs'
import { ViewToggle } from '@/features/marks/ViewToggle'
import { SummaryCards } from './SummaryCards'
import { WeekSwitcher } from './WeekSwitcher'
import { ShareDayButton } from '@/features/share/ShareDayButton'
import { ShareWeekButton } from '@/features/share/ShareWeekButton'
import { studentWeekCard, type WeekCard } from '@/lib/weekReport'
import { dayCard } from '@/lib/dayCard'
import { useClass } from '@/app/ClassContext'
import { DeleteDaySheet } from './DeleteDaySheet'

const collator = new Intl.Collator('he')
const uploadedOn = { format: (d: Date) => dayMonth(toISO(d)) }

export function ClassPage() {
  const cls = useClass()
  const { weeks, slots, span, week, previous, index, select } = useSelectedWeek({ thisWeek: true })
  const { rows, weekMarks, weekAbsent, missed, previousCounts, loading, error } = useClassWeek(week?.id, week ? previous?.id : undefined)
  const { view, setView, day, setDay } = useView(week?.starts_on, weekMarks.map((m) => m.day))
  const dayRule = useDayRule()
  const { manual } = useDayColors(week?.id)
  const [filter, setFilter] = useState<Status | null>(null)
  const [query, setQuery] = useState('')
  const [deleting, setDeleting] = useState(false)
  const q = useDeferredValue(query.trim())

  if (weeks.isPending) return <p className="text-ink-2">טוען…</p>
  if (weeks.error) return <ErrorNote>לא הצלחנו לטעון את השבועות. בדקו את החיבור ונסו לרענן.</ErrorNote>
  if (!span) return <FirstRun canEdit={cls.canEdit} />
  if (!week) {
    return (
      <div className="flex flex-col gap-5">
        <WeekSwitcher list={slots} index={index} onSelect={select} />
        <EmptyWeek canEdit={cls.canEdit} />
      </div>
    )
  }

  const counts = { red: 0, yellow: 0, green: 0 }
  for (const r of rows) counts[r.status]++

  // The daily view: each student's marks on the chosen day, and how many students got each color.
  const dayMarks = weekMarks.filter((m) => m.day === day)
  // Everything a day delete would remove: its colors and its explicit absences.
  const dayRows = [...dayMarks, ...weekAbsent.filter((a) => a.day === day).map((a) => ({ ...a, color: 'absent' as const }))]
  const dayCounts = countMarks(dayMarks)
  const onDay = (id: string) => dayCounts.get(id) ?? emptyCounts()
  const withColor = { red: 0, yellow: 0, green: 0 }
  for (const r of rows) for (const c of ['red', 'yellow', 'green'] as const) if (onDay(r.id)[c] > 0) withColor[c]++

  const daily = view === 'day'
  const colorOf = dayColorsOf(weekMarks, dayRule, manual)
  const shown = rows
    .filter((r) => (!filter || (daily ? onDay(r.id)[filter] > 0 : r.status === filter)) && (!q || r.name.includes(q)))
    .sort(daily ? byDay(onDay) : (a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || collator.compare(a.name, b.name))
  const search = `?week=${week.starts_on}&view=${view}${daily ? `&day=${day}` : ''}`

  const subtitle = loading || error ? null : (
    <>
      <span className="num">{rows.length}</span> תלמידים · הועלה ב־<span className="num">{uploadedOn.format(new Date(week.imported_at))}</span>
    </>
  )

  return (
    <div className="flex flex-col gap-5">
      <WeekSwitcher list={slots} index={index} subtitle={subtitle} onSelect={(s) => { setFilter(null); select(s) }} />
      <ViewToggle value={view} onChange={(v) => { setFilter(null); setView(v) }} />
      {daily && (
        <div className="flex flex-col gap-3">
          <DayTabs
            startsOn={week.starts_on}
            value={day}
            onChange={(d) => { setFilter(null); setDay(d) }}
            marked={new Set([...weekMarks, ...weekAbsent].flatMap((m) => (m.day ? [m.day] : [])))}
          />
          <div className="flex flex-wrap gap-2">
            {cls.canEdit && day <= todayISO() && (
              <Link to={`/mark?day=${day}`} className={LINK_BUTTON}>
                <PencilLine size={18} aria-hidden />
                סימון שיעור
              </Link>
            )}
            <Link to={`/report?week=${week.starts_on}&day=${day}`} className={LINK_BUTTON}>
              <Table2 size={18} aria-hidden />
              דוח יומי להורדה
            </Link>
            {cls.canEdit && dayRows.length > 0 && (
              <button
                type="button"
                onClick={() => setDeleting(true)}
                className="ms-auto inline-flex min-h-11 items-center gap-2 rounded-lg px-3 font-medium text-ink-2 hover:bg-sunk hover:text-red-text"
              >
                <Trash2 size={18} aria-hidden />
                מחיקת היום
              </button>
            )}
          </div>
          {deleting && <DeleteDaySheet day={day} rows={dayRows} onClose={() => setDeleting(false)} />}
        </div>
      )}
      {error ? (
        <ErrorNote>לא הצלחנו לטעון את נתוני השבוע. נסו לרענן את הדף.</ErrorNote>
      ) : loading ? (
        <p className="text-ink-2">טוען…</p>
      ) : (
        <>
          {daily ? (
            <SummaryCards counts={withColor} previous={null} caption="תלמידים עם סימון" filter={filter} onFilter={setFilter} />
          ) : (
            <SummaryCards counts={counts} previous={previousCounts} filter={filter} onFilter={setFilter} />
          )}
          <div className="flex flex-col gap-3">
            <div className="relative">
              <Search size={20} aria-hidden className="pointer-events-none absolute inset-y-0 start-3.5 my-auto text-ink-3" />
              <label htmlFor="student-search" className="sr-only">חיפוש תלמיד לפי שם</label>
              <input
                id="student-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="חיפוש לפי שם"
                className="min-h-12 w-full rounded-lg border border-line bg-surface ps-11 pe-4 placeholder:text-ink-3 focus:border-focus focus:ring-2 focus:ring-focus/25 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
              />
            </div>
            {filter && (
              <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
                <p className="text-ink-2" aria-live="polite">
                  מוצגים <span className="num">{shown.length}</span>{' '}
                  {daily ? `עם סימון ${STATUS_WORD[filter]} ביום ${dayName(day)}` : `בסטטוס ${STATUS_WORD[filter]}`}
                </p>
                <Button variant="ghost" onClick={() => setFilter(null)}>
                  <X size={18} aria-hidden />
                  הצגת כל הכיתה
                </Button>
              </div>
            )}
            {shown.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line bg-surface px-4 py-8 text-center text-ink-2">
                {q ? `אין תלמיד בשם "${q}" בשבוע הזה` : daily ? 'אין תלמידים עם סימון כזה ביום הזה' : 'אין תלמידים בסטטוס הזה השבוע'}
              </p>
            ) : (
              <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-[0_1px_2px_rgb(16_24_40/0.05)]">
                {daily ? (
                  <p className="border-b border-line bg-sunk px-4 py-2 text-[0.9rem] text-ink-2">
                    ליד כל שם: הסימונים ביום {dayName(day)} לפי מספר השיעור, ובצד צבע היום
                  </p>
                ) : (
                  /* From sm up the rows read as a table; this is its header (rows carry their own labels for screen readers). */
                  <div aria-hidden className="hidden items-center gap-3 border-b border-line bg-sunk px-4 py-2 text-[0.9rem] font-medium text-ink-2 sm:flex">
                  <span className="flex-1">תלמיד</span>
                  <span className={COUNT_COL}>אדום</span>
                  <span className={COUNT_COL}>צהוב</span>
                  <span className={COUNT_COL}>ירוק</span>
                  <span className={COUNT_COL}>חיסור</span>
                  <span className={TREND_COL}>מגמה</span>
                  <span className={STATUS_COL}>סטטוס</span>
                </div>
                )}
                <ul>
                  {shown.map((r) =>
                    daily ? (
                      <DayRow
                        key={r.id}
                        row={r}
                        marks={dayMarks.filter((m) => m.student_id === r.id)}
                        absent={missed.on(r.id, day)}
                        absentRows={weekAbsent.filter((a) => a.student_id === r.id && a.day === day)}
                        held={missed.held(day)}
                        day={day}
                        color={colorOf(r.id, day)}
                        search={search}
                      />
                    ) : (
                      <StudentRow
                        key={r.id}
                        row={r}
                        search={search}
                        card={studentWeekCard({ className: cls.name, startsOn: week.starts_on, student: r, marks: weekMarks, absent: weekAbsent, missed, colorOf })}
                      />
                    ),
                  )}
                </ul>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}

/** "3 אדום · 2 צהוב · 1 ירוק", or "אין סימונים". */
function countsLine({ red, yellow, green }: StudentWeek['counts']) {
  const parts = [
    red ? `${red} אדום` : '',
    yellow ? `${yellow} צהוב` : '',
    green ? `${green} ירוק` : '',
  ].filter(Boolean)
  return parts.length ? parts.join(' · ') : 'אין סימונים'
}

const LINK_BUTTON =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-line bg-surface px-4 font-medium text-ink hover:bg-sunk'
const COUNT_COL = 'w-16 shrink-0 text-center'
const TREND_COL = 'w-24 shrink-0'
const STATUS_COL = 'w-[5.5rem] shrink-0'

function Trend({ trend }: { trend: StudentWeek['trend'] }) {
  if (trend === 0) return null
  return (
    <span className={cn('flex items-center gap-0.5 font-medium whitespace-nowrap', trend < 0 ? 'text-green-text' : 'text-red-text')}>
      {trend < 0 ? <ArrowUp size={15} aria-hidden /> : <ArrowDown size={15} aria-hidden />}
      {trend < 0 ? 'השתפר' : 'החמיר'}
    </span>
  )
}

const COUNT_TONE = { red: 'text-red-text', yellow: 'text-yellow-text', green: 'text-green-text' } as const

/** A table cell from sm up: the number in its color, a quiet dash for zero, the word for screen readers. */
function CountCell({ n, status }: { n: number; status: Status }) {
  return (
    <span className={cn('hidden sm:block', COUNT_COL)}>
      {n ? <span className={cn('num font-semibold', COUNT_TONE[status])}>{n}</span> : <span aria-hidden className="text-ink-3">–</span>}
      <span className="sr-only"> {n ? '' : '0 '}{STATUS_WORD[status]}</span>
    </span>
  )
}

function StudentRow({ row, search, card }: { row: StudentWeek; search: string; card: WeekCard }) {
  return (
    <li className="flex items-center border-b border-line last:border-b-0">
      <Link
        to={`/student/${row.id}${search}`}
        className="flex min-h-16 min-w-0 flex-1 items-center gap-3 py-3 ps-4 pe-2 hover:bg-sunk focus-visible:-outline-offset-3"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-lg font-medium" title={row.name}>{row.name}</span>
          {/* Phone: one quiet line under the name. */}
          <span className="flex flex-wrap items-center gap-x-2 text-[0.95rem] text-ink-2 sm:hidden">
            <span>{countsLine(row.counts)}{row.absent > 0 && ` · ${missesPhrase(row.absent)}`}</span>
            <Trend trend={row.trend} />
          </span>
        </span>
        <CountCell n={row.counts.red} status="red" />
        <CountCell n={row.counts.yellow} status="yellow" />
        <CountCell n={row.counts.green} status="green" />
        <span className={cn('hidden sm:block', COUNT_COL)}>
          {row.absent ? <span className="num font-semibold text-ink-2">{row.absent}</span> : <span aria-hidden className="text-ink-3">–</span>}
          <span className="sr-only"> {row.absent ? '' : '0 '}חיסורים</span>
        </span>
        <span className={cn('hidden sm:block', TREND_COL)}>
          <Trend trend={row.trend} />
        </span>
        <span className="flex shrink-0 sm:w-[5.5rem]">
          <StatusBadge status={row.status} />
        </span>
      </Link>
      {/* Outside the link: sharing the student's week, for WhatsApp. */}
      <ShareWeekButton icon className="me-1.5" card={card} />
    </li>
  )
}

/** Most red first, then yellow, then green, then by name. */
function byDay(onDay: (id: string) => Counts) {
  return (a: StudentWeek, b: StudentWeek) => {
    const x = onDay(a.id)
    const y = onDay(b.id)
    return y.red - x.red || y.yellow - x.yellow || y.green - x.green || collator.compare(a.name, b.name)
  }
}

const CHIP_TONE = { red: 'bg-red-tint text-red-text', yellow: 'bg-yellow-tint text-yellow-text', green: 'bg-green-tint text-green-text' } as const

/** A student on one day: the name, and one chip per marked lesson (shape and lesson number). */
function DayRow({ row, marks, absent, absentRows, held, day, color, search }: {
  row: StudentWeek
  marks: MarkRow[]
  /** Explicit absences that day (the event-detail export), for their notes in the shared image. */
  absentRows: AbsentRow[]
  /** Lessons the class had with no mark for this student; held: every lesson the class had. */
  absent: number[]
  held: number[]
  day: string
  color: DayColor | null
  search: string
}) {
  const cls = useClass()
  const sorted = [...marks].sort((a, b) => a.lesson - b.lesson)
  // A whole day missed reads as one chip, not eight.
  const allDay = absent.length > 1 && absent.length === held.length
  return (
    <li className="flex items-center border-b border-line last:border-b-0">
      <Link
        to={`/student/${row.id}${search}`}
        className="flex min-h-16 min-w-0 flex-1 items-center gap-3 py-3 ps-4 pe-2 hover:bg-sunk focus-visible:-outline-offset-3"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="block truncate text-lg font-medium" title={row.name}>{row.name}</span>
        {sorted.length === 0 && absent.length === 0 ? (
          <span className="text-[0.95rem] text-ink-2">אין סימונים</span>
        ) : (
          <span className="flex flex-wrap gap-1.5">
            {allDay ? (
              <AbsenceChip label="חיסור כל היום" spoken={absencePhrase(absent, held)} />
            ) : (
              // Ordered by lesson among the marks (flex order), so the chips read as the day went.
              absent.map((l) => <AbsenceChip key={`absent-${l}`} order={l} label={<span className="num">{l}</span>} spoken={`חיסור בשיעור ${l}`} />)
            )}
            {sorted.map((m) => (
              <span
                key={`${m.color}-${m.lesson}`}
                style={{ order: m.lesson }}
                className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.9rem] font-medium', CHIP_TONE[m.color])}
              >
                <StatusShape status={m.color} size={13} />
                <span aria-hidden className="num">{m.lesson}</span>
                <span className="sr-only">{STATUS_WORD[m.color]} בשיעור {m.lesson}</span>
              </span>
            ))}
          </span>
        )}
        </span>
        {color && <DayColorBadge value={color} className="shrink-0" />}
      </Link>
      {/* Outside the link: sharing the day, for WhatsApp, instead of a cropped screenshot. */}
      <ShareDayButton
        icon
        className="me-1.5"
        card={dayCard({ className: cls.name, name: row.name, day, marks, absentRows, absent, held, dayColor: color })}
      />
    </li>
  )
}

/** An absence among the day's chips: no traffic-light color, a dashed outline and a crossed-out person. */
function AbsenceChip({ label, spoken, order = 0 }: { label: ReactNode; spoken: string; order?: number }) {
  return (
    <span style={{ order }} className="inline-flex items-center gap-1 rounded-full border border-dashed border-ink-3 px-2 py-0.5 text-[0.9rem] font-medium text-ink-2">
      <UserX size={14} aria-hidden />
      <span aria-hidden>{label}</span>
      <span className="sr-only">{spoken}</span>
    </span>
  )
}

/** This week before anything was saved for it: the two ways to fill it. */
function EmptyWeek({ canEdit }: { canEdit: boolean }) {
  if (!canEdit) {
    return (
      <p className="rounded-xl border border-dashed border-line bg-surface px-6 py-10 text-center text-ink-2">
        עוד אין סימונים לשבוע הזה. כשהמורים של הכיתה יסמנו או יעלו את הקבצים, הם יופיעו כאן.
      </p>
    )
  }
  return (
    <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed border-line bg-surface px-6 py-10 text-center">
      <p className="max-w-sm text-ink-2">
        עוד אין סימונים לשבוע הזה. סמנו שיעור באפליקציה או העלו את הקבצים של השבוע, והכיתה תופיע כאן.
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Link to="/mark" className={LINK_BUTTON}>
          <PencilLine size={18} aria-hidden />
          סימון שיעור
        </Link>
        <Link to="/manage#upload" className={LINK_BUTTON}>
          <FileUp size={18} aria-hidden />
          העלאת קבצים
        </Link>
      </div>
    </div>
  )
}

function FirstRun({ canEdit }: { canEdit: boolean }) {
  if (!canEdit) {
    return (
      <p className="mx-auto mt-6 max-w-md rounded-xl border border-dashed border-line bg-surface px-6 py-10 text-center text-ink-2">
        עוד לא הועלה אף שבוע לכיתה הזו. כשהמורים של הכיתה יעלו את הקבצים, הנתונים יופיעו כאן.
      </p>
    )
  }
  return (
    <div className="mx-auto mt-6 flex max-w-md flex-col items-center gap-4 rounded-xl border border-line bg-surface px-6 py-10 text-center shadow-[0_1px_2px_rgb(16_24_40/0.05)]">
      <span className="flex size-16 items-center justify-center rounded-full bg-action/10 text-action">
        <FileUp size={32} aria-hidden />
      </span>
      <h1 className="text-2xl font-semibold">עוד לא הועלה אף שבוע</h1>
      <p className="text-ink-2">
        העלו את שלושת קובצי האקסל של השבוע (ירוק, צהוב ואדום), ותראו כאן מי צריך תשומת לב.
      </p>
      <Link to="/manage#upload" className="inline-flex min-h-12 items-center rounded-lg bg-action px-6 text-lg font-medium text-action-ink hover:bg-action-hover">
        להעלאת הקבצים
      </Link>
    </div>
  )
}
