import { useDeferredValue, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowUp, FileUp, Search, X } from 'lucide-react'
import { STATUS_ORDER, type Status } from '@/lib/status'
import { cn } from '@/lib/cn'
import { toISO } from '@/lib/dates'
import { dayMonth } from '@/lib/format'
import { STATUS_WORD, StatusBadge } from '@/components/ui/StatusBadge'
import { ErrorNote } from '@/components/ui/Section'
import { Button } from '@/components/ui/Button'
import { useClassWeek, useSelectedWeek, type StudentWeek } from './hooks'
import { SummaryCards } from './SummaryCards'
import { WeekSwitcher } from './WeekSwitcher'

const collator = new Intl.Collator('he')
const uploadedOn = { format: (d: Date) => dayMonth(toISO(d)) }

export function ClassPage() {
  const { weeks, list, week, previous, index, select } = useSelectedWeek()
  const { rows, previousCounts, loading, error } = useClassWeek(week?.id, previous?.id)
  const [filter, setFilter] = useState<Status | null>(null)
  const [query, setQuery] = useState('')
  const q = useDeferredValue(query.trim())

  if (weeks.isPending) return <p className="text-ink-2">טוען…</p>
  if (weeks.error) return <ErrorNote>לא הצלחנו לטעון את השבועות. בדקו את החיבור ונסו לרענן.</ErrorNote>
  if (!week) return <FirstRun />

  const counts = { red: 0, yellow: 0, green: 0 }
  for (const r of rows) counts[r.status]++
  const shown = rows
    .filter((r) => (!filter || r.status === filter) && (!q || r.name.includes(q)))
    .sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || collator.compare(a.name, b.name))

  const subtitle = loading || error ? null : (
    <>
      <span className="num">{rows.length}</span> תלמידים · הועלה ב־<span className="num">{uploadedOn.format(new Date(week.imported_at))}</span>
    </>
  )

  return (
    <div className="flex flex-col gap-5">
      <WeekSwitcher list={list} index={index} subtitle={subtitle} onSelect={(s) => { setFilter(null); select(s) }} />
      {error ? (
        <ErrorNote>לא הצלחנו לטעון את נתוני השבוע. נסו לרענן את הדף.</ErrorNote>
      ) : loading ? (
        <p className="text-ink-2">טוען…</p>
      ) : (
        <>
          <SummaryCards counts={counts} previous={previousCounts} filter={filter} onFilter={setFilter} />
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
                  מוצגים <span className="num">{shown.length}</span> בסטטוס {STATUS_WORD[filter]}
                </p>
                <Button variant="ghost" onClick={() => setFilter(null)}>
                  <X size={18} aria-hidden />
                  הצגת כל הכיתה
                </Button>
              </div>
            )}
            {shown.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line bg-surface px-4 py-8 text-center text-ink-2">
                {q ? `אין תלמיד בשם "${q}" בשבוע הזה` : 'אין תלמידים בסטטוס הזה השבוע'}
              </p>
            ) : (
              <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-[0_1px_2px_rgb(16_24_40/0.05)]">
                {/* From sm up the rows read as a table; this is its header (rows carry their own labels for screen readers). */}
                <div aria-hidden className="hidden items-center gap-3 border-b border-line bg-sunk px-4 py-2 text-[0.9rem] font-medium text-ink-2 sm:flex">
                  <span className="flex-1">תלמיד</span>
                  <span className={COUNT_COL}>אדום</span>
                  <span className={COUNT_COL}>צהוב</span>
                  <span className={COUNT_COL}>ירוק</span>
                  <span className={TREND_COL}>מגמה</span>
                  <span className={STATUS_COL}>סטטוס</span>
                </div>
                <ul>
                  {shown.map((r) => (
                    <StudentRow key={r.id} row={r} weekStartsOn={week.starts_on} />
                  ))}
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

function StudentRow({ row, weekStartsOn }: { row: StudentWeek; weekStartsOn: string }) {
  return (
    <li className="border-b border-line last:border-b-0">
      <Link
        to={`/student/${row.id}?week=${weekStartsOn}`}
        className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-sunk focus-visible:-outline-offset-3"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-lg font-medium" title={row.name}>{row.name}</span>
          {/* Phone: one quiet line under the name. */}
          <span className="flex flex-wrap items-center gap-x-2 text-[0.95rem] text-ink-2 sm:hidden">
            <span>{countsLine(row.counts)}</span>
            <Trend trend={row.trend} />
          </span>
        </span>
        <CountCell n={row.counts.red} status="red" />
        <CountCell n={row.counts.yellow} status="yellow" />
        <CountCell n={row.counts.green} status="green" />
        <span className={cn('hidden sm:block', TREND_COL)}>
          <Trend trend={row.trend} />
        </span>
        <span className="flex shrink-0 sm:w-[5.5rem]">
          <StatusBadge status={row.status} />
        </span>
      </Link>
    </li>
  )
}

function FirstRun() {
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
