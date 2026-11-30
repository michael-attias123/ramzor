import { ChevronLeft, ChevronRight } from 'lucide-react'
import { weekRange } from '@/lib/format'
import type { WeekRow } from './api'

/** "שבוע 29/11–05/12" with arrows over the uploaded weeks. Newer is to the left (RTL). */
export function WeekSwitcher({ list, index, onSelect }: { list: WeekRow[]; index: number; onSelect: (startsOn: string) => void }) {
  const week = list[index]
  const older = list[index + 1]
  const newer = list[index - 1]
  const arrow = 'flex size-11 items-center justify-center rounded-xl text-ink hover:bg-sunk disabled:opacity-30 disabled:hover:bg-transparent'
  return (
    <div className="flex items-center gap-1">
      <button type="button" className={arrow} disabled={!older} onClick={() => older && onSelect(older.starts_on)} aria-label="השבוע הקודם">
        <ChevronRight size={24} aria-hidden />
      </button>
      <h1 className="min-w-0 text-center text-xl font-semibold sm:text-2xl">
        שבוע <span className="num">{weekRange(week.starts_on, week.ends_on)}</span>
        {index === 0 && <span className="sr-only"> (השבוע האחרון שהועלה)</span>}
      </h1>
      <button type="button" className={arrow} disabled={!newer} onClick={() => newer && onSelect(newer.starts_on)} aria-label="השבוע הבא">
        <ChevronLeft size={24} aria-hidden />
      </button>
    </div>
  )
}
