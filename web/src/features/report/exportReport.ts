// Downloads of the day report, made in the browser: nothing is sent anywhere.
// The libraries load only when a teacher asks for a file.
import type { DayReport, DayReportRow } from '@/lib/report'
import { dayName, studentsPhrase } from '@/lib/format'
import { download, el, FONT, fullDate, INK, INK_2, LINE, offscreen, shape, TEXT, TINT, WORD } from './paper'

const NOTE = 'צבע היום נקבע לפי הסימונים והכללים בניהול כיתה. "ידני": המורה קבע אותו. חיסור: שיעור שהתקיים בכיתה בלי סימון לתלמיד.'
const title = (r: DayReport) => `דוח יומי · כיתה ${r.className} · יום ${dayName(r.day)} ${fullDate(r.day)}`
const fileName = (r: DayReport, ext: string) => `דוח-יומי-${r.className}-${r.day}.${ext}`.replace(/[\\/:*?"<>|\s]+/g, '-')


// ---------------------------------------------------------------------------
// PDF: each page is the table drawn as HTML (so Hebrew and right-to-left come
// out exactly as on screen), turned into an image and placed on an A4 page.

const ROWS_PER_PAGE = 18


function pageNode(report: DayReport, rows: DayReportRow[], last: boolean, page: number, pages: number) {
  const root = el(
    'div',
    `width:1120px;padding:28px;background:#fff;color:${INK};direction:rtl;` +
      `font-family:${FONT};font-size:15px;line-height:1.35`,
  )
  const head = el('div', 'display:flex;justify-content:space-between;align-items:baseline;margin-bottom:14px')
  head.append(el('div', 'font-size:22px;font-weight:600', title(report)))
  if (pages > 1) head.append(el('div', `color:${INK_2}`, `עמוד ${page + 1} מתוך ${pages}`))
  root.append(head)

  const table = el('table', `width:100%;border-collapse:collapse;table-layout:fixed`)
  const cell = (extra = '') => `border:1px solid ${LINE};padding:5px 4px;text-align:center;height:30px;${extra}`
  const hr = el('tr', '')
  hr.append(el('th', cell(`width:210px;text-align:start;background:#f1f3f5;font-weight:600`), 'תלמיד'))
  report.lessons.forEach((l, i) => {
    const th = el('th', cell('background:#f1f3f5;font-weight:600'), `שיעור ${l}`)
    const subject = report.subjects[i]
    if (subject) th.append(el('div', `font-size:12px;font-weight:400;color:${INK_2};overflow:hidden;white-space:nowrap`, subject))
    hr.append(th)
  })
  hr.append(el('th', cell('width:120px;background:#f1f3f5;font-weight:600'), 'צבע היום'))
  table.append(hr)

  for (const r of rows) {
    const tr = el('tr', '')
    tr.append(el('td', cell('text-align:start;font-weight:500;white-space:nowrap;overflow:hidden'), r.name))
    for (const m of r.marks) {
      if (m === 'absent') {
        tr.append(el('td', cell(`color:${INK_2};font-size:13px;border:1px dashed #9ca3af`), 'חיסור'))
        continue
      }
      const td = el('td', cell(m ? `background:${TINT[m]}` : ''))
      if (m) td.append(shape(m))
      tr.append(td)
    }
    const d = el('td', cell(r.day ? `background:${TINT[r.day.color]};color:${TEXT[r.day.color]};font-weight:600` : ''))
    if (r.day) {
      d.append(shape(r.day.color), document.createTextNode(` ${WORD[r.day.color]}${r.day.manual ? ' (ידני)' : ''}`))
    } else d.textContent = '–'
    tr.append(d)
    table.append(tr)
  }

  if (last) {
    for (const t of report.totals) {
      const tr = el('tr', '')
      const label = el('td', cell(`text-align:start;font-weight:600;color:${TEXT[t.color]};background:${TINT[t.color]}`))
      label.append(shape(t.color), document.createTextNode(` סה"כ ${WORD[t.color]}`))
      tr.append(label)
      for (const n of t.perLesson) tr.append(el('td', cell(`font-weight:600;color:${n ? INK : '#9ca3af'}`), String(n)))
      tr.append(el('td', cell(`font-weight:600;color:${TEXT[t.color]}`), studentsPhrase(t.students)))
      table.append(tr)
    }
    const tr = el('tr', '')
    tr.append(el('td', cell(`text-align:start;font-weight:600;background:#f1f3f5`), 'סה"כ חיסורים'))
    for (const n of report.absent.perLesson) tr.append(el('td', cell(`font-weight:600;color:${n ? INK : '#9ca3af'}`), String(n)))
    tr.append(el('td', cell(`font-weight:600;color:${INK_2}`), studentsPhrase(report.absent.students)))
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
    root.append(
      el('div', `margin-top:10px;color:${INK_2};font-size:13px`, NOTE),
    )
  }
  return root
}

/** "כהן דנה, שיעור 3: נכח אבל לא עבד" */
const noteLine = (n: DayReport['notes'][number]) => `${n.name}, שיעור ${n.lesson}: ${n.note}`

export async function downloadPdf(report: DayReport) {
  const [{ toJpeg }, { jsPDF }] = await Promise.all([import('html-to-image'), import('jspdf')])
  await document.fonts.ready
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const chunks: DayReportRow[][] = []
  for (let i = 0; i < Math.max(1, report.rows.length); i += ROWS_PER_PAGE) chunks.push(report.rows.slice(i, i + ROWS_PER_PAGE))

  for (const [i, rows] of chunks.entries()) {
    const node = pageNode(report, rows, i === chunks.length - 1, i, chunks.length)
    // JPEG keeps a page to a few hundred KB; a PNG of the same page runs to megabytes.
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
// Word: a real table (editable, opens in Word and in Google Docs), right to
// left, landscape. Each mark is its word on its tint, never color alone.

export async function downloadDocx(report: DayReport) {
  const d = await import('docx')
  const run = (text: string, opts: { bold?: boolean; color?: string; size?: number } = {}) =>
    new d.TextRun({ text, rightToLeft: true, bold: opts.bold, color: opts.color, size: opts.size ?? 18, font: 'Arial' })
  const para = (children: InstanceType<typeof d.TextRun>[], align: 'center' | 'start' = 'center') =>
    new d.Paragraph({ bidirectional: true, alignment: align === 'center' ? d.AlignmentType.CENTER : d.AlignmentType.START, children })
  const cell = (children: InstanceType<typeof d.Paragraph>[], fill?: string) =>
    new d.TableCell({
      children,
      verticalAlign: d.VerticalAlign.CENTER,
      shading: fill ? { type: d.ShadingType.CLEAR, color: 'auto', fill: fill.slice(1) } : undefined,
    })

  const header = new d.TableRow({
    tableHeader: true,
    children: [
      cell([para([run('תלמיד', { bold: true })], 'start')], '#f1f3f5'),
      ...report.lessons.map((l, i) =>
        cell(
          [para([run(`שיעור ${l}`, { bold: true })]), ...(report.subjects[i] ? [para([run(report.subjects[i]!, { color: INK_2.slice(1), size: 14 })])] : [])],
          '#f1f3f5',
        ),
      ),
      cell([para([run('צבע היום', { bold: true })])], '#f1f3f5'),
    ],
  })
  const rows = report.rows.map(
    (r) =>
      new d.TableRow({
        children: [
          cell([para([run(r.name)], 'start')]),
          ...r.marks.map((m) =>
            m === 'absent'
              ? cell([para([run('חיסור', { color: INK_2.slice(1), size: 16 })])])
              : m
                ? cell([para([run(WORD[m], { color: TEXT[m].slice(1), size: 16 })])], TINT[m])
                : cell([para([])]),
          ),
          r.day
            ? cell(
                [para([run(`${WORD[r.day.color]}${r.day.manual ? ' (ידני)' : ''}`, { bold: true, color: TEXT[r.day.color].slice(1) })])],
                TINT[r.day.color],
              )
            : cell([para([run('–')])]),
        ],
      }),
  )
  const totals = report.totals.map(
    (t) =>
      new d.TableRow({
        children: [
          cell([para([run(`סה"כ ${WORD[t.color]}`, { bold: true, color: TEXT[t.color].slice(1) })], 'start')], TINT[t.color]),
          ...t.perLesson.map((n) => cell([para([run(String(n), { bold: true })])])),
          cell([para([run(studentsPhrase(t.students), { bold: true, color: TEXT[t.color].slice(1) })])]),
        ],
      }),
  )

  const absentRow = new d.TableRow({
    children: [
      cell([para([run('סה"כ חיסורים', { bold: true })], 'start')], '#f1f3f5'),
      ...report.absent.perLesson.map((n) => cell([para([run(String(n), { bold: true })])])),
      cell([para([run(studentsPhrase(report.absent.students), { bold: true, color: INK_2.slice(1) })])]),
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
