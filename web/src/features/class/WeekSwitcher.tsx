import type { ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { weekRange } from '@/lib/format'
import type { WeekSpan } from './hooks'

/** Page title "שבוע 29/11–05/12" with arrows over the weeks of `list` (newest first). Newer is to the left (RTL). */
export function WeekSwitcher({ list, index, onSelect, subtitle }: {
  list: WeekSpan[]
  index: number
  onSelect: (startsOn: string) => void
  subtitle?: ReactNode
}) {
  const week = list[index]
  const older = list[index + 1]
  const newer = list[index - 1]
  const arrow =
    'flex size-11 items-center justify-center rounded-full border border-line bg-surface text-ink hover:bg-sunk disabled:opacity-35 disabled:hover:bg-surface'
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-[1.375rem] font-semibold whitespace-nowrap sm:text-[1.75rem]">
          שבוע <span className="num">{weekRange(week.starts_on, week.ends_on)}</span>
        </h1>
        {subtitle && <p className="mt-0.5 text-ink-2">{subtitle}</p>}
      </div>
      <div className="flex shrink-0 gap-2">
        <button type="button" className={arrow} disabled={!older} onClick={() => older && onSelect(older.starts_on)} aria-label="השבוע הקודם">
          <ChevronRight size={22} aria-hidden />
        </button>
        <button type="button" className={arrow} disabled={!newer} onClick={() => newer && onSelect(newer.starts_on)} aria-label="השבוע הבא">
          <ChevronLeft size={22} aria-hidden />
        </button>
      </div>
    </div>
  )
}
