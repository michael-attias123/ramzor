import { useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { countMarks, emptyCounts, statusOf, type Thresholds } from '@/lib/status'
import { Button } from '@/components/ui/Button'
import { ErrorNote, Section } from '@/components/ui/Section'
import { StatusShape } from '@/components/ui/StatusBadge'
import { useToast } from '@/components/ui/Toast'
import { useClassWeek, useSaveThresholds, useSettings, useWeeks } from '@/features/class/hooks'
import { dayMonth, dayName, weekRange } from '@/lib/format'

function Stepper({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (v: number) => void; label: string }) {
  const btn = 'flex size-11 items-center justify-center rounded-xl border border-line bg-surface hover:bg-sunk disabled:opacity-35'
  return (
    <span role="group" aria-label={label} className="inline-flex items-center gap-1 align-middle">
      <button type="button" className={btn} onClick={() => onChange(value - 1)} disabled={value <= min} aria-label={`פחות (${label})`}>
        <Minus size={18} aria-hidden />
      </button>
      <output aria-live="polite" className="num min-w-8 text-center text-xl font-semibold">{value}</output>
      <button type="button" className={btn} onClick={() => onChange(value + 1)} disabled={value >= max} aria-label={`יותר (${label})`}>
        <Plus size={18} aria-hidden />
      </button>
    </span>
  )
}

function Rule({ status, word, children }: { status: 'red' | 'yellow' | 'green'; word: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 py-3 first:pt-0 sm:flex-row sm:items-start sm:gap-4">
      <p className="flex min-w-20 items-center gap-2 pt-2 text-lg font-semibold">
        <StatusShape status={status} size={20} />
        {word}
      </p>
      <div className="flex flex-col gap-1">{children}</div>
    </div>
  )
}

function Line({ children }: { children: React.ReactNode }) {
  return <p className="flex flex-wrap items-center gap-x-1 text-lg">{children}</p>
}

const COPY = {
  week: {
    title: 'מתי תלמיד באדום או בצהוב בשבוע',
    description: 'הכללים חלים על כל שבוע בנפרד.',
    unit: 'בשבוע',
    min: 2,
  },
  day: {
    title: 'צבע היום של כל תלמיד',
    description: 'הצבע של כל יום נקבע אוטומטית לפי הסימונים של אותו יום. אפשר לשנות אותו ידנית בדף התלמיד, בתצוגה היומית.',
    unit: 'ביום',
    min: 1,
  },
} as const

/** The rule that sets the color of a week (kind "week") or of a single day (kind "day"). */
export function ThresholdsCard({ kind }: { kind: 'week' | 'day' }) {
  const settings = useSettings()
  const saved = settings[kind]
  const [draft, setDraft] = useState<Thresholds | null>(null)
  const t = draft ?? saved
  const save = useSaveThresholds()
  const toast = useToast()
  const weeks = useWeeks()
  const latest = weeks.data?.[0]
  const { rows, weekMarks } = useClassWeek(latest?.id, undefined)
  const dirty = draft !== null && JSON.stringify(draft) !== JSON.stringify(saved)
  const copy = COPY[kind]

  const set = (patch: Partial<Thresholds>) => {
    const next = { ...t, ...patch }
    // A red threshold at or below the yellow one would make "yellow by red" impossible.
    if (next.yellow_min_red >= next.red_min_red) next.yellow_min_red = Math.max(1, next.red_min_red - 1)
    setDraft(next)
  }

  // The live preview: the latest week, or (daily) the latest day with marks in it.
  const lastDay = weekMarks.flatMap((m) => (m.day ? [m.day] : [])).sort().pop()
  const dayCounts = countMarks(weekMarks.filter((m) => m.day === lastDay))
  const live = { red: 0, yellow: 0, green: 0 }
  for (const r of rows) live[statusOf(kind === 'week' ? r.counts : (dayCounts.get(r.id) ?? emptyCounts()), t)]++
  const showLive = kind === 'week' ? !!latest : !!lastDay

  return (
    <Section title={copy.title} description={copy.description}>
      <div className="flex flex-col divide-y divide-line">
        <Rule status="red" word="אדום">
          <Line>
            מ־
            <Stepper label="סימונים אדומים לאדום" value={t.red_min_red} min={copy.min} max={20} onChange={(v) => set({ red_min_red: v })} />
            סימונים אדומים {copy.unit}
          </Line>
        </Rule>
        <Rule status="yellow" word="צהוב">
          {t.red_min_red > 1 && (
            <Line>
              מ־
              <Stepper label="סימונים אדומים לצהוב" value={t.yellow_min_red} min={1} max={t.red_min_red - 1} onChange={(v) => set({ yellow_min_red: v })} />
              סימונים אדומים,
            </Line>
          )}
          <Line>
            {t.red_min_red > 1 ? 'או מ־' : 'מ־'}
            <Stepper label="סימונים צהובים לצהוב" value={t.yellow_min_yellow} min={1} max={20} onChange={(v) => set({ yellow_min_yellow: v })} />
            סימונים צהובים
          </Line>
        </Rule>
        <Rule status="green" word="ירוק">
          <p className="py-1 text-lg">כל השאר</p>
        </Rule>
      </div>
      {showLive && (
        <p className="mt-2 border-t border-line pt-4 text-lg" aria-live="polite">
          {kind === 'week' ? (
            <>עם הכללים האלה, בשבוע <span className="num">{weekRange(latest!.starts_on, latest!.ends_on)}</span>:{' '}</>
          ) : (
            <>עם הכללים האלה, ביום {dayName(lastDay!)} <span className="num">{dayMonth(lastDay!)}</span>:{' '}</>
          )}
          <span className="num font-semibold text-red-text">{live.red}</span> באדום,{' '}
          <span className="num font-semibold text-yellow-text">{live.yellow}</span> בצהוב,{' '}
          <span className="num font-semibold text-green-text">{live.green}</span> בירוק.
        </p>
      )}
      {save.error && <div className="mt-3"><ErrorNote>השמירה לא הצליחה. נסו שוב.</ErrorNote></div>}
      {/* Saving appears only once something changed, so the screen keeps one primary action (the upload). */}
      {(dirty || save.isPending) && (
        <div className="mt-4 flex flex-wrap gap-3">
          <Button
            disabled={save.isPending}
            onClick={() => save.mutate({ kind, rule: t }, { onSuccess: () => { setDraft(null); toast('הכללים נשמרו') } })}
          >
            {save.isPending ? 'שומרים…' : 'שמירת הכללים'}
          </Button>
          <Button variant="secondary" disabled={save.isPending} onClick={() => setDraft(null)}>ביטול השינוי</Button>
        </div>
      )}
    </Section>
  )
}
