import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { FileDown, FileText, UserX } from 'lucide-react'
import type { Color } from '@/import/types'
import { buildDayReport, type DayReport } from '@/lib/report'
import { dayColorsOf } from '@/lib/dayColor'
import { dayMonth, dayName, studentsPhrase } from '@/lib/format'
import { cn } from '@/lib/cn'
import { Button } from '@/components/ui/Button'
import { ErrorNote } from '@/components/ui/Section'
import { STATUS_WORD, StatusShape } from '@/components/ui/StatusBadge'
import { useClass } from '@/app/ClassContext'
import { useClassWeek, useDayColors, useDayRule, useSelectedWeek, useView } from '@/features/class/hooks'
import { WeekSwitcher } from '@/features/class/WeekSwitcher'
import { DayColorBadge } from '@/features/marks/DayColorBadge'
import { DayTabs } from '@/features/marks/DayTabs'
import { ViewToggle } from '@/features/marks/ViewToggle'
import { buildWeekReport, studentWeekCard } from '@/lib/weekReport'
import { WeekReport } from './WeekReport'

const TINT: Record<Color, string> = { red: 'bg-red-tint', yellow: 'bg-yellow-tint', green: 'bg-green-tint' }
const TEXT: Record<Color, string> = { red: 'text-red-text', yellow: 'text-yellow-text', green: 'text-green-text' }

/**
 * Reports, daily or weekly (?report=week). Daily: the whole class on one day,
 * a row per student with the mark in each lesson and the day's color, then a
 * total per color. Weekly: the whole class over the week (WeekReport.tsx).
 * Both download as PDF or Word.
 */
export function ReportPage() {
  const cls = useClass()
  const [params, setParams] = useSearchParams()
  const weekly = params.get('report') === 'week'
  const setKind = (kind: 'week' | 'day') =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p)
        if (kind === 'week') next.set('report', 'week')
        else next.delete('report')
        return next
      },
      { replace: true },
    )
  const { weeks, slots, week, previous, index, select } = useSelectedWeek()
  // With last week, for the weekly report's change column.
  const { rows, weekMarks, weekAbsent, otherGroups, missed, loading, error } = useClassWeek(week?.id, previous?.id)
  const { day, setDay } = useView(week?.starts_on, weekMarks.map((m) => m.day))
  const rule = useDayRule()
  const { manual } = useDayColors(week?.id)
  const [busy, setBusy] = useState<'pdf' | 'docx' | null>(null)
  const [failed, setFailed] = useState(false)

  if (weeks.isPending) return <p className="text-ink-2">טוען…</p>
  if (weeks.error) return <ErrorNote>לא הצלחנו לטעון את השבועות. בדקו את החיבור ונסו לרענן.</ErrorNote>
  if (!week) {
    return (
      <p className="rounded-xl border border-dashed border-line bg-surface px-4 py-8 text-center text-ink-2">
        {cls.canEdit ? (
          <>
            עוד אין שבועות. <Link to="/manage#upload" className="font-medium text-action underline">העלו את הקבצים</Link> או סמנו שיעור, והדוח יופיע כאן.
          </>
        ) : (
          'עוד אין שבועות לכיתה הזו. כשהמורים של הכיתה יעלו את הקבצים, הדוח יופיע כאן.'
        )}
      </p>
    )
  }

  const colorOf = dayColorsOf(weekMarks, rule, manual)
  const report = buildDayReport({
    className: cls.name,
    day,
    students: rows.map((r) => ({ id: r.id, name: r.name })),
    marks: weekMarks,
    otherGroups,
    absent: weekAbsent,
    colorOf,
  })
  const marked = report.totals.some((t) => t.marks > 0) || report.rows.some((r) => r.day?.manual)

  const save = async (kind: 'pdf' | 'docx') => {
    setBusy(kind)
    setFailed(false)
    try {
      const { downloadDocx, downloadPdf } = await import('./exportReport')
      await (kind === 'pdf' ? downloadPdf(report) : downloadDocx(report))
    } catch {
      setFailed(true)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <WeekSwitcher list={slots} index={index} onSelect={select} subtitle={<>{weekly ? 'דוח שבועי' : 'דוח יומי'} לכל הכיתה</>} />
      <ViewToggle value={weekly ? 'week' : 'day'} onChange={setKind} />
      {weekly ? (
        error ? (
          <ErrorNote>לא הצלחנו לטעון את נתוני השבוע. נסו לרענן את הדף.</ErrorNote>
        ) : loading ? (
          <p className="text-ink-2">טוען…</p>
        ) : (
          <WeekReport
            report={buildWeekReport({ className: cls.name, startsOn: week.starts_on, students: rows, marks: weekMarks, absent: weekAbsent, colorOf })}
            cardOf={(id) =>
              studentWeekCard({ className: cls.name, startsOn: week.starts_on, student: rows.find((r) => r.id === id)!, marks: weekMarks, absent: weekAbsent, missed, colorOf })
            }
          />
        )
      ) : (
        <>
          <DayTabs startsOn={week.starts_on} value={day} onChange={setDay} marked={new Set(weekMarks.flatMap((m) => (m.day ? [m.day] : [])))} />

          {error ? (
            <ErrorNote>לא הצלחנו לטעון את נתוני השבוע. נסו לרענן את הדף.</ErrorNote>
          ) : loading ? (
            <p className="text-ink-2">טוען…</p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl font-semibold">
                  יום {dayName(day)} <span className="num">{dayMonth(day)}</span>
                </h2>
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" disabled={!!busy || !rows.length} onClick={() => save('pdf')}>
                    <FileDown size={18} aria-hidden />
                    {busy === 'pdf' ? 'מכינים…' : 'הורדה כ־PDF'}
                  </Button>
                  <Button variant="secondary" disabled={!!busy || !rows.length} onClick={() => save('docx')}>
                    <FileText size={18} aria-hidden />
                    {busy === 'docx' ? 'מכינים…' : 'הורדה כ־Word'}
                  </Button>
                </div>
              </div>
              {failed && <ErrorNote>הקובץ לא נוצר. נסו שוב, ואם זה חוזר נסו בדפדפן אחר.</ErrorNote>}
              {!marked && <p className="text-ink-2">אין סימונים ביום הזה, אז אין לו גם צבע יום.</p>}
              <ReportTable report={report} />
              <p className="max-w-[54ch] text-[0.95rem] text-ink-2">
                צבע היום נקבע לפי הסימונים והכללים בניהול כיתה. יד ליד הצבע: המורה קבע אותו בדף התלמיד. חיסור: שיעור שהתקיים בכיתה בלי סימון לתלמיד, והוא לא משנה את הצבע. הקבצים נוצרים במכשיר הזה ולא נשלחים לשום מקום.
              </p>
            </>
          )}
        </>
      )}
    </div>
  )
}

function ReportTable({ report }: { report: DayReport }) {
  const th = 'border-b border-line bg-sunk px-2 py-2 text-[0.9rem] font-medium text-ink-2'
  return (
    <div className="relative overflow-x-auto rounded-xl border border-line bg-surface shadow-[0_1px_2px_rgb(16_24_40/0.05)]">
      <table className="w-full min-w-[36rem] border-collapse text-center">
        <caption className="sr-only">
          הסימונים של כל הכיתה ביום {dayName(report.day)}, לפי שיעור, וצבע היום של כל תלמיד
        </caption>
        <thead>
          <tr>
            <th scope="col" className={cn(th, 'sticky start-0 z-10 text-start')}>תלמיד</th>
            {report.lessons.map((l, i) => (
              <th key={l} scope="col" className={th}>
                <span className="sr-only">שיעור </span>
                <span className="num">{l}</span>
                {report.subjects[i] && (
                  <span className="block max-w-24 truncate text-[0.8rem] font-normal" title={report.subjects[i]!}>
                    {report.subjects[i]}
                  </span>
                )}
              </th>
            ))}
            <th scope="col" className={th}>צבע היום</th>
          </tr>
        </thead>
        <tbody>
          {report.rows.map((r, i) => (
            <tr key={i} className="border-b border-line last:border-b-0">
              <th scope="row" className="sticky start-0 z-10 max-w-40 truncate bg-surface px-3 py-1.5 text-start font-medium" title={r.name}>
                {r.name}
              </th>
              {r.marks.map((m, i) => (
                <td key={i} className="p-0.5">
                  {m === 'absent' ? (
                    <span className="flex h-8 items-center justify-center rounded-md border border-dashed border-ink-3 text-[0.8rem] font-medium text-ink-2">
                      חיסור<span className="sr-only"> בשיעור {report.lessons[i]}</span>
                    </span>
                  ) : m ? (
                    <span role="img" aria-label={`${STATUS_WORD[m]} בשיעור ${report.lessons[i]}`} className={cn('flex h-8 items-center justify-center rounded-md', TINT[m])}>
                      <StatusShape status={m} size={16} />
                    </span>
                  ) : (
                    <span className="block h-8 rounded-md bg-sunk" />
                  )}
                </td>
              ))}
              <td className="px-2 py-1">{r.day ? <DayColorBadge value={r.day} className="text-[0.9rem]" /> : <span className="text-ink-3">–</span>}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          {report.totals.map((t) => (
            <tr key={t.color} className="border-t border-line">
              <th scope="row" className={cn('sticky start-0 z-10 px-3 py-2 text-start font-semibold', TINT[t.color], TEXT[t.color])}>
                <span className="flex items-center gap-1.5 whitespace-nowrap">
                  <StatusShape status={t.color} size={15} />
                  סה״כ {STATUS_WORD[t.color]}
                </span>
              </th>
              {t.perLesson.map((n, i) => (
                <td key={i} className={cn('num py-2 font-semibold', n ? 'text-ink' : 'text-ink-3')}>{n}</td>
              ))}
              <td className={cn('py-2 font-semibold whitespace-nowrap', TEXT[t.color])}>
                {studentsPhrase(t.students)}
              </td>
            </tr>
          ))}
          <tr className="border-t border-line">
            <th scope="row" className="sticky start-0 z-10 bg-sunk px-3 py-2 text-start font-semibold text-ink">
              <span className="flex items-center gap-1.5 whitespace-nowrap">
                <UserX size={16} aria-hidden />
                סה״כ חיסורים
              </span>
            </th>
            {report.absent.perLesson.map((n, i) => (
              <td key={i} className={cn('num py-2 font-semibold', n ? 'text-ink' : 'text-ink-3')}>{n}</td>
            ))}
            <td className="py-2 font-semibold whitespace-nowrap text-ink-2">{studentsPhrase(report.absent.students)}</td>
          </tr>
        </tfoot>
      </table>
      {report.notes.length > 0 && (
        <div className="border-t border-line px-4 py-3">
          <p className="font-semibold">הערות המורים</p>
          <ul className="mt-1 flex flex-col gap-1 text-ink-2">
            {report.notes.map((n) => (
              <li key={`${n.name}|${n.lesson}|${n.note}`}>
                <span className="font-medium text-ink">{n.name}</span>, שיעור <span className="num">{n.lesson}</span>: {n.note}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
