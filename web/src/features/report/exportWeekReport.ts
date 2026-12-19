// Downloads of the weekly class report, made in the browser: nothing is sent
// anywhere. The libraries load only when a teacher asks for a file. Built
// like the day report's (exportReport.ts): a PDF of drawn pages, and a real
// right-to-left Word table.
import { ltr, type WeekReport, type WeekReportRow } from '@/lib/weekReport'
import { DAY_LETTERS, dayMonth, studentsPhrase } from '@/lib/format'
import { weekday } from '@/lib/dates'
import { download, el, FONT, fullDate, INK, INK_2, LINE, offscreen, shape, TEXT, TINT, WORD } from './paper'

const NOTE =
  'בכל יום: צבע היום, לפי הסימונים והכללים בניהול כיתה ("ידני": המורה קבע אותו). הסטטוס של השבוע נקבע לפי הכללים השבועיים. חיסור: שיעור שהתקיים בלי סימון לתלמיד, או חיסור מקובץ פירוט האירועים; הוא לא משנה צבע.'
const title = (r: WeekReport) => `דוח שבועי · כיתה ${r.className} · ${ltr(`${fullDate(r.startsOn)}–${fullDate(r.endsOn)}`)}`
const fileName = (r: WeekReport, ext: string) => `דוח-שבועי-${r.className}-${r.startsOn}.${ext}`.replace(/[\\/:*?"<>|\s]+/g, '-')
const dayLabel = (d: string) => `${DAY_LETTERS[weekday(d)]} ${dayMonth(d)}`
const TREND_WORD = { [-1]: 'השתפר', 0: '–', 1: 'ירד' } as const
const COUNTS = ['red', 'yellow', 'green'] as const
/** "כהן דנה, יום ב׳ 30/11, שיעור 3: נכח אבל לא עבד" */
const noteLine = (n: WeekReport['notes'][number]) => `${n.name}, יום ${dayLabel(n.day)}, שיעור ${n.lesson}: ${n.note}`

// ---------------------------------------------------------------------------
// PDF

const ROWS_PER_PAGE = 18

function pageNode(report: WeekReport, rows: WeekReportRow[], last: boolean, page: number, pages: number) {
  const root = el(
    'div',
    `width:1120px;padding:28px;background:#fff;color:${INK};direction:rtl;font-family:${FONT};font-size:15px;line-height:1.35`,
  )
  const head = el('div', 'display:flex;justify-content:space-between;align-items:baseline;margin-bottom:14px')
  head.append(el('div', 'font-size:22px;font-weight:600', title(report)))
  if (pages > 1) head.append(el('div', `color:${INK_2}`, `עמוד ${page + 1} מתוך ${pages}`))
  root.append(head)

  const table = el('table', 'width:100%;border-collapse:collapse;table-layout:fixed')
  const cell = (extra = '') => `border:1px solid ${LINE};padding:5px 4px;text-align:center;height:30px;${extra}`
  const band = 'background:#f1f3f5;font-weight:600'
  const hr = el('tr', '')
  hr.append(el('th', cell(`width:200px;text-align:start;${band}`), 'תלמיד'))
  for (const d of report.days) hr.append(el('th', cell(band), dayLabel(d)))
  for (const c of COUNTS) {
    const th = el('th', cell(`width:64px;${band};color:${TEXT[c]}`))
    th.append(shape(c, 13), document.createTextNode(` ${WORD[c]}`))
    hr.append(th)
  }
  hr.append(el('th', cell(`width:70px;${band}`), 'חיסורים'))
  hr.append(el('th', cell(`width:100px;${band}`), 'השבוע'))
  hr.append(el('th', cell(`width:70px;${band}`), 'מגמה'))
  table.append(hr)

  for (const r of rows) {
    const tr = el('tr', '')
    tr.append(el('td', cell('text-align:start;font-weight:500;white-space:nowrap;overflow:hidden'), r.name))
    for (const d of r.days) {
      const td = el('td', cell(d ? `background:${TINT[d.color]};color:${TEXT[d.color]};font-weight:600;font-size:13px` : `color:#9ca3af`))
      if (d) td.append(shape(d.color, 13), document.createTextNode(d.manual ? ' ידני' : ''))
      else td.textContent = '–'
      tr.append(td)
    }
    for (const c of COUNTS) tr.append(el('td', cell(`font-weight:600;color:${r.counts[c] ? TEXT[c] : '#9ca3af'}`), r.counts[c] ? String(r.counts[c]) : '–'))
    tr.append(el('td', cell(`font-weight:600;color:${r.absent ? INK_2 : '#9ca3af'}`), r.absent ? String(r.absent) : '–'))
    const st = el('td', cell(`background:${TINT[r.status]};color:${TEXT[r.status]};font-weight:600`))
    st.append(shape(r.status, 14), document.createTextNode(` ${WORD[r.status]}`))
    tr.append(st)
    tr.append(el('td', cell(`color:${INK_2}`), TREND_WORD[r.trend]))
    table.append(tr)
  }

  if (last) {
    for (const t of report.totals.colors) {
      const tr = el('tr', '')
      const label = el('td', cell(`text-align:start;font-weight:600;color:${TEXT[t.color]};background:${TINT[t.color]}`))
      label.append(shape(t.color), document.createTextNode(` סה"כ ${WORD[t.color]}`))
      tr.append(label)
      for (const n of t.perDay) tr.append(el('td', cell(`font-weight:600;color:${n ? INK : '#9ca3af'}`), String(n)))
      const marks = el('td', cell(`font-weight:600;color:${TEXT[t.color]}`), `${t.marks} סימונים`)
      marks.colSpan = 4
      tr.append(marks)
      const students = el('td', cell(`font-weight:600;color:${TEXT[t.color]}`), studentsPhrase(t.students))
      students.colSpan = 2
      tr.append(students)
      table.append(tr)
    }
    const tr = el('tr', '')
    tr.append(el('td', cell(`text-align:start;font-weight:600;background:#f1f3f5`), 'סה"כ חיסורים'))
    const lessons = el('td', cell(`font-weight:600`), `${report.totals.absent.lessons} שיעורים`)
    lessons.colSpan = report.days.length + 4
    tr.append(lessons)
    const students = el('td', cell(`font-weight:600;color:${INK_2}`), studentsPhrase(report.totals.absent.students))
    students.colSpan = 2
    tr.append(students)
    table.append(tr)
  }
  root.append(table)
  if (last) {
    if (report.notes.length) {
      const list = el('div', 'margin-top:12px;font-size:14px')
      list.append(el('div', 'font-weight:600;margin-bottom:4px', 'הערות המורים'))
      for (const n of report.notes) list.append(el('div', '', noteLine(n)))
      root.append(list)
    }
    root.append(el('div', `margin-top:10px;color:${INK_2};font-size:13px`, NOTE))
  }
  return root
}

export async function downloadWeekPdf(report: WeekReport) {
  const [{ toJpeg }, { jsPDF }] = await Promise.all([import('html-to-image'), import('jspdf')])
  await document.fonts.ready
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const chunks: WeekReportRow[][] = []
  for (let i = 0; i < Math.max(1, report.rows.length); i += ROWS_PER_PAGE) chunks.push(report.rows.slice(i, i + ROWS_PER_PAGE))

  for (const [i, rows] of chunks.entries()) {
    const node = pageNode(report, rows, i === chunks.length - 1, i, chunks.length)
    const img = await offscreen(node, (n) => toJpeg(n, { pixelRatio: 2, quality: 0.9, backgroundColor: '#ffffff' }))
    if (i > 0) pdf.addPage()
    const { width, height } = pdf.getImageProperties(img)
    let w = 277
    let h = (height * w) / width
    if (h > 190) {
      h = 190
      w = (width * h) / height
    }
    pdf.addImage(img, 'JPEG', (297 - w) / 2, 10, w, h)
  }
  download(pdf.output('blob'), fileName(report, 'pdf'))
}

// ---------------------------------------------------------------------------
// Word: a real table, right to left, landscape. Every color is its word on its
// tint, never color alone.

export async function downloadWeekDocx(report: WeekReport) {
  const d = await import('docx')
  const run = (text: string, opts: { bold?: boolean; color?: string; size?: number } = {}) =>
    new d.TextRun({ text, rightToLeft: true, bold: opts.bold, color: opts.color, size: opts.size ?? 18, font: 'Arial' })
  const para = (children: InstanceType<typeof d.TextRun>[], align: 'center' | 'start' = 'center') =>
    new d.Paragraph({ bidirectional: true, alignment: align === 'center' ? d.AlignmentType.CENTER : d.AlignmentType.START, children })
  const cell = (children: InstanceType<typeof d.Paragraph>[], fill?: string, columnSpan?: number) =>
    new d.TableCell({
      children,
      columnSpan,
      verticalAlign: d.VerticalAlign.CENTER,
      shading: fill ? { type: d.ShadingType.CLEAR, color: 'auto', fill: fill.slice(1) } : undefined,
    })
  const band = '#f1f3f5'
  const quiet = '9CA3AF'

  const header = new d.TableRow({
    tableHeader: true,
    children: [
      cell([para([run('תלמיד', { bold: true })], 'start')], band),
      ...report.days.map((day) => cell([para([run(dayLabel(day), { bold: true })])], band)),
      ...COUNTS.map((c) => cell([para([run(WORD[c], { bold: true, color: TEXT[c].slice(1) })])], band)),
      cell([para([run('חיסורים', { bold: true })])], band),
      cell([para([run('השבוע', { bold: true })])], band),
      cell([para([run('מגמה', { bold: true })])], band),
    ],
  })
  const rows = report.rows.map(
    (r) =>
      new d.TableRow({
        children: [
          cell([para([run(r.name)], 'start')]),
          ...r.days.map((day) =>
            day
              ? cell([para([run(`${WORD[day.color]}${day.manual ? ' (ידני)' : ''}`, { color: TEXT[day.color].slice(1), size: 16 })])], TINT[day.color])
              : cell([para([run('–', { color: quiet })])]),
          ),
          ...COUNTS.map((c) => cell([para([run(r.counts[c] ? String(r.counts[c]) : '–', { bold: true, color: r.counts[c] ? TEXT[c].slice(1) : quiet })])])),
          cell([para([run(r.absent ? String(r.absent) : '–', { bold: true, color: r.absent ? INK_2.slice(1) : quiet })])]),
          cell([para([run(WORD[r.status], { bold: true, color: TEXT[r.status].slice(1) })])], TINT[r.status]),
          cell([para([run(TREND_WORD[r.trend], { color: INK_2.slice(1) })])]),
        ],
      }),
  )
  const totals = report.totals.colors.map(
    (t) =>
      new d.TableRow({
        children: [
          cell([para([run(`סה"כ ${WORD[t.color]}`, { bold: true, color: TEXT[t.color].slice(1) })], 'start')], TINT[t.color]),
          ...t.perDay.map((n) => cell([para([run(String(n), { bold: true })])])),
          cell([para([run(`${t.marks} סימונים`, { bold: true, color: TEXT[t.color].slice(1) })])], undefined, 4),
          cell([para([run(studentsPhrase(t.students), { bold: true, color: TEXT[t.color].slice(1) })])], undefined, 2),
        ],
      }),
  )
  const absentRow = new d.TableRow({
    children: [
      cell([para([run('סה"כ חיסורים', { bold: true })], 'start')], band),
      cell([para([run(`${report.totals.absent.lessons} שיעורים`, { bold: true })])], undefined, report.days.length + 4),
      cell([para([run(studentsPhrase(report.totals.absent.students), { bold: true, color: INK_2.slice(1) })])], undefined, 2),
    ],
  })

  const doc = new d.Document({
    creator: 'רמזור',
    title: title(report),
    sections: [
      {
        properties: { page: { size: { orientation: d.PageOrientation.LANDSCAPE }, margin: { top: 720, bottom: 720, left: 720, right: 720 } } },
        children: [
          para([run(title(report), { bold: true, size: 30 })], 'start'),
          para([]),
          new d.Table({
            visuallyRightToLeft: true,
            width: { size: 100, type: d.WidthType.PERCENTAGE },
            rows: [header, ...rows, ...totals, absentRow],
          }),
          para([]),
          ...(report.notes.length
            ? [para([run('הערות המורים', { bold: true })], 'start'), ...report.notes.map((n) => para([run(noteLine(n))], 'start')), para([])]
            : []),
          para([run(NOTE, { color: '4B5563' })], 'start'),
        ],
      },
    ],
  })
  download(await d.Packer.toBlob(doc), fileName(report, 'docx'))
}
