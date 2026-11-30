import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { Color } from '@/import/types'
import { todayISO } from '@/lib/dates'
import { dayMonth, weekRange } from '@/lib/format'
import { percent, RANGE_LABEL, studentStats, type Range, type StatMark, type StatPoint, type Stats } from '@/lib/stats'
import { cn } from '@/lib/cn'
import { STATUS_WORD, StatusShape } from '@/components/ui/StatusBadge'

const COLORS: Color[] = ['red', 'yellow', 'green']
const RANGES: Range[] = ['week', 'month', 'quarter', 'all']
const ADJECTIVE: Record<Color, string> = { red: 'אדומים', yellow: 'צהובים', green: 'ירוקים' }
const LINE: Record<Color, string> = { red: 'var(--red-lamp)', yellow: 'var(--yellow-line)', green: 'var(--green-lamp)' }
const ON: Record<Color, string> = {
  red: 'border-red-lamp bg-red-tint text-red-text',
  yellow: 'border-yellow-lamp bg-yellow-tint text-yellow-text',
  green: 'border-green-lamp bg-green-tint text-green-text',
}

const fmt = (n: number) => `${Math.round(n)}%`
const pointLabel = (p: StatPoint, unit: Stats['unit']) => (unit === 'day' ? dayMonth(p.from) : weekRange(p.from, p.to))

/**
 * How a student's lessons went over a time range: the share of marked
 * lessons in the chosen color (red by default), and the same share over time.
 * Lessons with no mark are no data and are left out of every share.
 */
export function StudentStats({ marks }: { marks: StatMark[] }) {
  const [color, setColor] = useState<Color>('red')
  const [range, setRange] = useState<Range>('all')
  const s = studentStats(marks, range, todayISO())
  const p = percent(s.counts, s.total, color)

  const chip = 'flex min-h-11 items-center justify-center gap-1.5 rounded-lg border px-2 font-medium transition-colors'
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <div role="group" aria-label="תקופה" className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={range === r}
              onClick={() => setRange(r)}
              className={cn(chip, range === r ? 'border-action bg-action/10 text-action-hover ring-1 ring-action' : 'border-line bg-surface hover:bg-sunk')}
            >
              {RANGE_LABEL[r]}
            </button>
          ))}
        </div>
        <div role="group" aria-label="איזה צבע" className="grid grid-cols-3 gap-1.5 sm:max-w-96">
          {COLORS.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={color === c}
              onClick={() => setColor(c)}
              className={cn(chip, color === c ? cn(ON[c], 'ring-1 ring-current/30') : 'border-line bg-surface text-ink-2 hover:bg-sunk')}
            >
              <StatusShape status={c} size={15} />
              {STATUS_WORD[c]}
            </button>
          ))}
        </div>
      </div>

      {s.total === 0 ? (
        <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-ink-2">
          אין שיעורים מסומנים {range === 'all' ? 'עדיין' : `ב${RANGE_LABEL[range]}`}.
        </p>
      ) : (
        <>
          <div className="flex flex-col gap-1">
            <p className="flex items-baseline gap-3">
              <span className="text-5xl leading-none font-semibold">{fmt(p!)}</span>
              <span className="text-lg">מהשיעורים שסומנו היו {ADJECTIVE[color]}</span>
            </p>
            <p className="text-ink-2">
              <span className="num">{s.counts[color]}</span> מתוך <span className="num">{s.total}</span> שיעורים מסומנים
              {s.from && (
                <>
                  {' '}· <span className="num">{dayMonth(s.from)}–{dayMonth(s.to)}</span>
                </>
              )}
            </p>
            <p className="flex flex-wrap gap-x-4 gap-y-1 text-[0.95rem] text-ink-2">
              {COLORS.map((c) => (
                <span key={c} className="flex items-center gap-1">
                  <StatusShape status={c} size={13} />
                  {STATUS_WORD[c]} <span className="num">{fmt(percent(s.counts, s.total, c)!)}</span>
                </span>
              ))}
            </p>
          </div>
          {s.points.length > 1 && <ShareChart stats={s} color={color} />}
        </>
      )}
    </div>
  )
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setWidth(el.clientWidth)
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, width] as const
}

const H = 200
const TOP = 14
const BOTTOM = 26
const AXIS = 40 // room for the percent labels, on the start (right) side

/**
 * The chosen color's share per day or week, as one line from 0% to 100%.
 * Time runs right to left, newest on the left, like the week strip. A day or
 * week with no marked lesson has no point and breaks the line.
 */
function ShareChart({ stats, color }: { stats: Stats; color: Color }) {
  const [ref, width] = useWidth()
  const [active, setActive] = useState<number | null>(null)
  const pts = stats.points
  const values = pts.map((p) => percent(p.counts, p.total, color))
  const n = pts.length
  const plotW = Math.max(0, width - AXIS - 16)
  // Index 0 (oldest) sits at the start edge (right).
  const x = (i: number) => (n === 1 ? 16 + plotW / 2 : width - AXIS - (i * plotW) / (n - 1))
  const y = (v: number) => TOP + ((100 - v) / 100) * (H - TOP - BOTTOM)

  // Runs of consecutive points with data.
  const runs: number[][] = []
  values.forEach((v, i) => {
    if (v === null) return
    const last = runs.at(-1)
    if (last && last.at(-1) === i - 1) last.push(i)
    else runs.push([i])
  })
  const newest = values.findLastIndex((v) => v !== null)
  const ticks = labelIndexes(n, stats.unit)

  const pick = (e: PointerEvent<SVGRectElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const px = e.clientX - box.left
    let best = 0
    for (let i = 1; i < n; i++) if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i
    setActive(best)
  }
  const keys = (e: KeyboardEvent) => {
    // Right is older (the start side), left is newer.
    if (e.key === 'ArrowLeft') setActive((a) => Math.min(n - 1, (a ?? newest) + 1))
    else if (e.key === 'ArrowRight') setActive((a) => Math.max(0, (a ?? newest) - 1))
    else return
    e.preventDefault()
  }
  const a = active !== null ? pts[active] : null
  const av = active !== null ? values[active] : null
  const unitWord = stats.unit === 'day' ? 'יום' : 'שבוע'

  return (
    <div className="flex flex-col gap-2">
      <p className="font-medium">
        {STATUS_WORD[color]} לאורך הזמן <span className="text-ink-2">(לפי {unitWord})</span>
      </p>
      <div ref={ref} className="relative">
        {width > 0 && (
          <svg
            width={width}
            height={H}
            role="img"
            tabIndex={0}
            aria-label={`אחוז הסימונים ה${ADJECTIVE[color]} לפי ${unitWord}. חצים ימינה ושמאלה עוברים בין הנקודות; הנתונים מופיעים גם בטבלה שמתחת.`}
            onKeyDown={keys}
            onBlur={() => setActive(null)}
            className="block overflow-visible rounded-md focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            {[0, 50, 100].map((v) => (
              <g key={v}>
                <line x1={16} x2={width - AXIS} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeWidth={1} />
                <text x={width - AXIS + 6} y={y(v)} dominantBaseline="middle" textAnchor="start" fontSize={12} fill="var(--ink-2)" direction="ltr">
                  {v}%
                </text>
              </g>
            ))}
            {ticks.map((i) => (
              <text key={i} x={x(i)} y={H - 6} textAnchor="middle" fontSize={12} fill="var(--ink-2)" direction="ltr">
                {dayMonth(pts[i].from)}
              </text>
            ))}
            {runs.map((run) => {
              if (run.length < 2) return null
              const line = run.map((i) => `${x(i)},${y(values[i]!)}`).join(' L')
              const area = `M${x(run[0])},${y(0)} L${line} L${x(run.at(-1)!)},${y(0)} Z`
              return (
                <g key={run[0]}>
                  <path d={area} fill={LINE[color]} opacity={0.1} />
                  <path d={`M${line}`} fill="none" stroke={LINE[color]} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                </g>
              )
            })}
            {/* A point with no neighbours would be invisible as a line, so it gets a dot. */}
            {runs.filter((r) => r.length === 1).map(([i]) => (
              <circle key={i} cx={x(i)} cy={y(values[i]!)} r={4} fill={LINE[color]} stroke="var(--surface)" strokeWidth={2} />
            ))}
            {newest >= 0 && (
              <>
                <circle cx={x(newest)} cy={y(values[newest]!)} r={4.5} fill={LINE[color]} stroke="var(--surface)" strokeWidth={2} />
                <text
                  x={x(newest)}
                  y={y(values[newest]!) - 10}
                  textAnchor="middle"
                  fontSize={13}
                  fontWeight={600}
                  fill="var(--ink)"
                  direction="ltr"
                >
                  {fmt(values[newest]!)}
                </text>
              </>
            )}
            {active !== null && (
              <>
                <line x1={x(active)} x2={x(active)} y1={TOP} y2={H - BOTTOM} stroke="var(--ink-3)" strokeWidth={1} />
                {av !== null && <circle cx={x(active)} cy={y(av)} r={5} fill={LINE[color]} stroke="var(--surface)" strokeWidth={2} />}
              </>
            )}
            <rect
              x={0}
              y={0}
              width={width}
              height={H}
              fill="transparent"
              onPointerMove={pick}
              onPointerDown={pick}
              onPointerLeave={() => setActive(null)}
            />
          </svg>
        )}
        {a && width > 0 && (
          <div
            role="status"
            className="pointer-events-none absolute top-0 z-10 min-w-36 -translate-x-1/2 rounded-lg border border-line bg-surface px-3 py-2 shadow-[0_4px_16px_rgb(16_24_40/0.14)]"
            style={{ left: Math.min(Math.max(x(active!), 76), width - 76) }}
          >
            <p className="flex items-center gap-1.5 text-lg font-semibold">
              <span aria-hidden className="h-0.5 w-3 rounded-full" style={{ background: LINE[color] }} />
              {av === null ? 'אין סימונים' : fmt(av)}
            </p>
            <p className="text-[0.9rem] text-ink-2">
              <span className="num">{pointLabel(a, stats.unit)}</span>
              {a.total > 0 && (
                <>
                  {' '}· <span className="num">{a.counts[color]}</span> מתוך <span className="num">{a.total}</span>
                </>
              )}
            </p>
          </div>
        )}
      </div>
      <details className="text-[0.95rem]">
        <summary className="min-h-11 cursor-pointer content-center font-medium text-action">הצגה כטבלה</summary>
        <table className="mt-2 w-full text-start">
          <thead>
            <tr className="border-b border-line text-ink-2">
              <th scope="col" className="py-1.5 text-start font-medium">{unitWord}</th>
              <th scope="col" className="py-1.5 text-start font-medium">שיעורים מסומנים</th>
              <th scope="col" className="py-1.5 text-start font-medium">{STATUS_WORD[color]}</th>
            </tr>
          </thead>
          <tbody>
            {[...pts].reverse().map((pt, i) => {
              const v = percent(pt.counts, pt.total, color)
              return (
                <tr key={i} className="border-b border-line last:border-b-0">
                  <td className="num py-1.5">{pointLabel(pt, stats.unit)}</td>
                  <td className="num py-1.5">{pt.total}</td>
                  <td className="py-1.5">{v === null ? <span className="text-ink-2">אין נתונים</span> : <span className="num">{fmt(v)} ({pt.counts[color]})</span>}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </details>
    </div>
  )
}

/** A few evenly spaced points to name on the time axis: every day for a week, about five for longer. */
function labelIndexes(n: number, unit: Stats['unit']): number[] {
  if (unit === 'day' || n <= 5) return Array.from({ length: n }, (_, i) => i)
  const step = (n - 1) / 4
  return [...new Set([0, 1, 2, 3, 4].map((k) => Math.round(k * step)))]
}
