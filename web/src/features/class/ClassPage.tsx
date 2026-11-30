import { useDeferredValue, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownRight, ArrowUpLeft, ChevronLeft, FileUp, Search, X } from 'lucide-react'
import { STATUS_ORDER, type Status } from '@/lib/status'
import { cn } from '@/lib/cn'
import { STATUS_WORD, StatusBadge } from '@/components/ui/StatusBadge'
import { ErrorNote } from '@/components/ui/Section'
import { Button } from '@/components/ui/Button'
import { useClassWeek, useSelectedWeek, type StudentWeek } from './hooks'
import { SignalTiles } from './SignalTiles'
import { WeekSwitcher } from './WeekSwitcher'

const collator = new Intl.Collator('he')

export function ClassPage() {
  const { weeks, list, week, previous, index, select } = useSelectedWeek()
  const { rows, loading, error } = useClassWeek(week?.id, previous?.id)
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

  return (
    <div className="flex flex-col gap-5">
      <WeekSwitcher list={list} index={index} onSelect={(s) => { setFilter(null); select(s) }} />
      {error ? (
        <ErrorNote>לא הצלחנו לטעון את נתוני השבוע. נסו לרענן את הדף.</ErrorNote>
      ) : loading ? (
        <p className="text-ink-2">טוען…</p>
      ) : (
        <>
          <SignalTiles counts={counts} filter={filter} onFilter={setFilter} />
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
                className="min-h-12 w-full rounded-xl border border-line bg-surface ps-11 pe-4 placeholder:text-ink-3 focus:border-focus focus:outline-none [&::-webkit-search-cancel-button]:hidden"
              />
            </div>
            <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
              <p className="text-ink-2" aria-live="polite">
                {filter ? <>מוצגים <span className="num">{shown.length}</span> בסטטוס {STATUS_WORD[filter]}</> : <><span className="num">{shown.length}</span> תלמידים</>}
                {previous && <span className="text-ink-3"> · מגמה לעומת השבוע הקודם</span>}
              </p>
              {filter && (
                <Button variant="ghost" onClick={() => setFilter(null)}>
                  <X size={18} aria-hidden />
                  כל הכיתה
                </Button>
              )}
            </div>
            {shown.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-line px-4 py-8 text-center text-ink-2">
                {q ? `אין תלמיד בשם "${q}" בשבוע הזה` : 'אין תלמידים בסטטוס הזה השבוע'}
              </p>
            ) : (
              <ul className="overflow-hidden rounded-2xl border border-line bg-surface">
                {shown.map((r) => (
                  <StudentRow key={r.id} row={r} weekStartsOn={week.starts_on} />
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  )
}

function Count({ n, tone, label }: { n: number; tone: string; label: string }) {
  if (!n) return null
  return (
    <span className={cn('whitespace-nowrap', tone)}>
      <span className="num font-semibold">{n}</span> {label}
    </span>
  )
}

function StudentRow({ row, weekStartsOn }: { row: StudentWeek; weekStartsOn: string }) {
  return (
    <li className="border-b border-line last:border-b-0">
      <Link
        to={`/student/${row.id}?week=${weekStartsOn}`}
        className="flex min-h-16 items-center gap-3 px-3 py-2.5 hover:bg-sunk focus-visible:-outline-offset-3 sm:px-4"
      >
        <StatusBadge status={row.status} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-lg font-medium" title={row.name}>{row.name}</span>
          <span className="flex flex-wrap gap-x-3 text-[0.95rem]">
            <Count n={row.counts.red} tone="text-red-text" label="אדום" />
            <Count n={row.counts.yellow} tone="text-yellow-text" label="צהוב" />
            <Count n={row.counts.green} tone="text-green-text" label="ירוק" />
            {!row.counts.red && !row.counts.yellow && !row.counts.green && <span className="text-ink-3">אין סימונים</span>}
          </span>
        </span>
        {row.trend !== 0 && (
          <span className={cn('flex items-center gap-1 text-[0.95rem] font-medium whitespace-nowrap', row.trend < 0 ? 'text-green-text' : 'text-red-text')}>
            {row.trend < 0 ? <ArrowUpLeft size={18} aria-hidden /> : <ArrowDownRight size={18} aria-hidden />}
            {row.trend < 0 ? 'השתפר' : 'החמיר'}
          </span>
        )}
        <ChevronLeft size={20} aria-hidden className="shrink-0 text-ink-3" />
      </Link>
    </li>
  )
}

function FirstRun() {
  return (
    <div className="mx-auto mt-6 flex max-w-md flex-col items-center gap-4 rounded-2xl border border-line bg-surface px-6 py-10 text-center">
      <FileUp size={40} aria-hidden className="text-action" />
      <h1 className="text-2xl font-semibold">עוד לא הועלה אף שבוע</h1>
      <p className="text-ink-2">
        העלו את שלושת קובצי האקסל של השבוע (ירוק, צהוב ואדום), ותראו כאן מי צריך תשומת לב.
      </p>
      <Link to="/manage#upload" className="inline-flex min-h-14 items-center rounded-xl bg-action px-6 text-lg font-medium text-action-ink hover:bg-action-hover">
        להעלאת הקבצים
      </Link>
    </div>
  )
}
