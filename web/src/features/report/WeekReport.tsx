import { useState } from 'react'
import { ArrowDown, ArrowUp, FileDown, FileText, Hand, UserX } from 'lucide-react'
import type { Color } from '@/import/types'
import type { WeekReport as Report, WeekCard } from '@/lib/weekReport'
import { weekday } from '@/lib/dates'
import { DAY_LETTERS, dayMonth, dayName, studentsPhrase } from '@/lib/format'
import { cn } from '@/lib/cn'
import { Button } from '@/components/ui/Button'
import { ErrorNote } from '@/components/ui/Section'
import { STATUS_WORD, StatusBadge, StatusShape } from '@/components/ui/StatusBadge'
import { ShareWeekButton } from '@/features/share/ShareWeekButton'

const TINT: Record<Color, string> = { red: 'bg-red-tint', yellow: 'bg-yellow-tint', green: 'bg-green-tint' }
const TEXT: Record<Color, string> = { red: 'text-red-text', yellow: 'text-yellow-text', green: 'text-green-text' }
const COUNTS = ['red', 'yellow', 'green'] as const

/**
 * The whole class over one week: a row per student with each day's color,
 * the counts, the absences, the week's status and the change from last week,
 * then the totals. Downloads as PDF or Word; each student's week can be shared
 * from their row.
 */
export function WeekReport({ report, cardOf }: { report: Report; cardOf: (studentId: string) => WeekCard }) {
  const [busy, setBusy] = useState<'pdf' | 'docx' | null>(null)
  const [failed, setFailed] = useState(false)
  const save = async (kind: 'pdf' | 'docx') => {
    setBusy(kind)
    setFailed(false)
    try {
      const { downloadWeekDocx, downloadWeekPdf } = await import('./exportWeekReport')
      await (kind === 'pdf' ? downloadWeekPdf(report) : downloadWeekDocx(report))
    } catch {
      setFailed(true)
    } finally {
      setBusy(null)
    }
  }
  const marked = report.totals.colors.some((t) => t.marks > 0) || report.totals.absent.lessons > 0

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">כל הכיתה, כל השבוע</h2>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={!!busy || !report.rows.length} onClick={() => save('pdf')}>
            <FileDown size={18} aria-hidden />
            {busy === 'pdf' ? 'מכינים…' : 'הורדה כ־PDF'}
          </Button>
          <Button variant="secondary" disabled={!!busy || !report.rows.length} onClick={() => save('docx')}>
            <FileText size={18} aria-hidden />
            {busy === 'docx' ? 'מכינים…' : 'הורדה כ־Word'}
          </Button>
        </div>
      </div>
      {failed && <ErrorNote>הקובץ לא נוצר. נסו שוב, ואם זה חוזר נסו בדפדפן אחר.</ErrorNote>}
      {!marked && <p className="text-ink-2">אין סימונים בשבוע הזה.</p>}
      <WeekTable report={report} cardOf={cardOf} />
      <p className="max-w-[54ch] text-[0.95rem] text-ink-2">
        בכל יום: צבע היום, לפי הסימונים והכללים בניהול כיתה. יד ליד הצבע: המורה קבע אותו בדף התלמיד. הסטטוס של השבוע נקבע לפי הכללים
        השבועיים, והחץ משווה לשבוע הקודם. חיסור לא משנה צבע. הקבצים והתמונות נוצרים במכשיר הזה ולא נשלחים לשום מקום.
      </p>
    </>
  )
}

function TrendCell({ trend }: { trend: -1 | 0 | 1 }) {
  if (trend === 0) return <span className="text-ink-3" aria-label="בלי שינוי">–</span>
  const better = trend === -1
  const Icon = better ? ArrowUp : ArrowDown
  return (
    <span className={cn('inline-flex items-center gap-0.5 text-[0.9rem] font-medium', better ? 'text-green-text' : 'text-red-text')}>
      <Icon size={16} aria-hidden />
      {better ? 'השתפר' : 'ירד'}
    </span>
  )
}

function WeekTable({ report, cardOf }: { report: Report; cardOf: (studentId: string) => WeekCard }) {
  const th = 'border-b border-line bg-sunk px-2 py-2 text-[0.9rem] font-medium text-ink-2'
  const span = report.days.length
  return (
    <div className="relative overflow-x-auto rounded-xl border border-line bg-surface shadow-[0_1px_2px_rgb(16_24_40/0.05)]">
      <table className="w-full min-w-[44rem] border-collapse text-center">
        <caption className="sr-only">כל הכיתה בשבוע: צבע כל יום, הסימונים לפי צבע, החיסורים, הסטטוס של השבוע והשינוי מהשבוע הקודם</caption>
        <thead>
          <tr>
            <th scope="col" className={cn(th, 'sticky start-0 z-10 text-start')}>תלמיד</th>
            {report.days.map((d) => (
              <th key={d} scope="col" className={th}>
                <span aria-hidden>{DAY_LETTERS[weekday(d)]}</span>
                <span className="sr-only">יום {dayName(d)}</span>
                <span className="num block text-[0.8rem] font-normal">{dayMonth(d)}</span>
              </th>
            ))}
            {COUNTS.map((c) => (
              <th key={c} scope="col" className={cn(th, TEXT[c])}>
                <span className="inline-flex items-center gap-1">
                  <StatusShape status={c} size={13} />
                  {STATUS_WORD[c]}
                </span>
              </th>
            ))}
            <th scope="col" className={th}>חיסורים</th>
            <th scope="col" className={th}>השבוע</th>
            <th scope="col" className={th}>מגמה</th>
            <th scope="col" className={th}><span className="sr-only">שיתוף</span></th>
          </tr>
        </thead>
        <tbody>
          {report.rows.map((r) => (
            <tr key={r.id} className="border-b border-line last:border-b-0">
              <th scope="row" className="sticky start-0 z-10 max-w-40 truncate bg-surface px-3 py-1.5 text-start font-medium" title={r.name}>
                {r.name}
              </th>
              {r.days.map((d, i) => (
                <td key={i} className="p-0.5">
                  {d ? (
                    <span
                      role="img"
                      aria-label={`יום ${dayName(report.days[i])}: ${STATUS_WORD[d.color]}${d.manual ? ', נקבע ידנית' : ''}`}
                      className={cn('flex h-8 min-w-10 items-center justify-center gap-0.5 rounded-md', TINT[d.color], TEXT[d.color])}
                    >
                      <StatusShape status={d.color} size={15} />
                      {d.manual && <Hand size={12} aria-hidden />}
                    </span>
                  ) : (
                    <span className="block h-8 min-w-10 rounded-md bg-sunk" />
                  )}
                </td>
              ))}
              {COUNTS.map((c) => (
                <td key={c} className="px-1">
                  {r.counts[c] ? <span className={cn('num font-semibold', TEXT[c])}>{r.counts[c]}</span> : <span aria-hidden className="text-ink-3">–</span>}
                  <span className="sr-only"> {r.counts[c] ? '' : '0 '}{STATUS_WORD[c]}</span>
                </td>
              ))}
              <td className="px-1">
                {r.absent ? <span className="num font-semibold text-ink-2">{r.absent}</span> : <span aria-hidden className="text-ink-3">–</span>}
                <span className="sr-only"> {r.absent ? '' : '0 '}חיסורים</span>
              </td>
              <td className="px-1 py-1"><StatusBadge status={r.status} className="text-[0.9rem]" /></td>
              <td className="px-1"><TrendCell trend={r.trend} /></td>
              <td className="px-0.5"><ShareWeekButton icon card={cardOf(r.id)} /></td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          {report.totals.colors.map((t) => (
            <tr key={t.color} className="border-t border-line">
              <th scope="row" className={cn('sticky start-0 z-10 px-3 py-2 text-start font-semibold', TINT[t.color], TEXT[t.color])}>
                <span className="flex items-center gap-1.5 whitespace-nowrap">
                  <StatusShape status={t.color} size={15} />
                  סה״כ {STATUS_WORD[t.color]}
                </span>
              </th>
              {t.perDay.map((n, i) => (
                <td key={i} className={cn('num py-2 font-semibold', n ? 'text-ink' : 'text-ink-3')}>{n}</td>
              ))}
              <td colSpan={4} className={cn('py-2 font-semibold whitespace-nowrap', TEXT[t.color])}>
                <span className="num">{t.marks}</span> סימונים
              </td>
              <td colSpan={3} className={cn('py-2 font-semibold whitespace-nowrap', TEXT[t.color])}>{studentsPhrase(t.students)}</td>
            </tr>
          ))}
          <tr className="border-t border-line">
            <th scope="row" className="sticky start-0 z-10 bg-sunk px-3 py-2 text-start font-semibold text-ink">
              <span className="flex items-center gap-1.5 whitespace-nowrap">
                <UserX size={16} aria-hidden />
                סה״כ חיסורים
              </span>
            </th>
            <td colSpan={span + 4} className="py-2 font-semibold">
              <span className="num">{report.totals.absent.lessons}</span> שיעורים
            </td>
            <td colSpan={3} className="py-2 font-semibold whitespace-nowrap text-ink-2">{studentsPhrase(report.totals.absent.students)}</td>
          </tr>
        </tfoot>
      </table>
      {report.notes.length > 0 && (
        <div className="border-t border-line px-4 py-3">
          <p className="font-semibold">הערות המורים</p>
          <ul className="mt-1 flex flex-col gap-1 text-ink-2">
            {report.notes.map((n) => (
              <li key={`${n.name}|${n.day}|${n.lesson}|${n.note}`}>
                <span className="font-medium text-ink">{n.name}</span>, יום {dayName(n.day)} <span className="num">{dayMonth(n.day)}</span>, שיעור{' '}
                <span className="num">{n.lesson}</span>: {n.note}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
