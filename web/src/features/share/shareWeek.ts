// A student's week, made on the device: an image for the phone's share sheet
// (shareDay.ts shareImage) and a one-page PDF. Nothing is sent to a server.
// Drawn like the day's image: the light colors whatever the app's theme.
import type { DayItem } from '@/lib/dayCard'
import type { WeekCard } from '@/lib/weekReport'
import { download, el, FONT, fullDate, INK, INK_2, LINE, offscreen, shape, TEXT, TINT, WORD } from '@/features/report/paper'

const TREND = { [-1]: 'השתפר מהשבוע הקודם', 0: '', 1: 'ירד מהשבוע הקודם' } as const

function chip(style: string) {
  return el('span', `display:inline-flex;align-items:center;gap:5px;border-radius:999px;padding:4px 10px;font-size:15px;font-weight:600;${style}`)
}

function itemChip(item: DayItem) {
  if (item.color) {
    const c = chip(`background:${TINT[item.color]};color:${TEXT[item.color]}`)
    c.append(shape(item.color, 13), document.createTextNode(String(item.lesson)))
    return c
  }
  const c = chip(`border:1.5px dashed #9ca3af;color:${INK_2};font-weight:500`)
  c.textContent = `חיסור ${item.lesson}`
  return c
}

/** The card as plain HTML with inline styles, `width` px wide. */
function weekNode(card: WeekCard, width: number) {
  const root = el(
    'div',
    `width:${width}px;box-sizing:border-box;padding:24px 26px;background:#fff;color:${INK};direction:rtl;` +
      `font-family:${FONT};line-height:1.35;border:1px solid ${LINE};border-radius:18px`,
  )
  root.append(el('div', `font-size:14px;color:${INK_2}`, `רמזור · כיתה ${card.className}`))
  const top = el('div', 'display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:4px')
  top.append(el('div', 'font-size:26px;font-weight:600', card.name))
  const status = chip(`background:${TINT[card.status]};color:${TEXT[card.status]};font-size:17px;padding:5px 12px`)
  status.append(shape(card.status, 16), document.createTextNode(`השבוע: ${WORD[card.status]}`))
  top.append(status)
  root.append(top)
  root.append(el('div', `font-size:16px;color:${INK_2};margin-top:2px`, card.heading))
  root.append(el('div', 'font-size:17px;margin-top:10px', card.summary))
  if (TREND[card.trend]) root.append(el('div', `font-size:15px;color:${INK_2};margin-top:2px`, TREND[card.trend]))

  const list = el('div', `margin-top:14px;border-top:1px solid ${LINE}`)
  const row = (label: string, items: DayItem[], allDayAbsent: boolean, dayColor: WeekCard['days'][number]['dayColor'], manual: boolean) => {
    const r = el('div', `display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid ${LINE}`)
    r.append(el('div', 'width:72px;flex-shrink:0;font-size:15px;font-weight:600', label))
    const chips = el('div', 'display:flex;flex-wrap:wrap;gap:6px;flex:1')
    if (allDayAbsent) {
      const c = chip(`border:1.5px dashed #9ca3af;color:${INK_2};font-weight:500`)
      c.textContent = 'חיסור כל היום'
      chips.append(c)
    }
    for (const item of items) chips.append(itemChip(item))
    if (!chips.childElementCount) chips.append(el('span', `font-size:15px;color:${INK_2}`, 'אין סימונים'))
    r.append(chips)
    if (dayColor) {
      const badge = chip(`background:${TINT[dayColor]};color:${TEXT[dayColor]};flex-shrink:0`)
      badge.append(shape(dayColor, 14), document.createTextNode(`${WORD[dayColor]}${manual ? ' (ידני)' : ''}`))
      r.append(badge)
    }
    list.append(r)
  }
  for (const d of card.days) row(d.label, d.items, d.allDayAbsent, d.dayColor, d.manual)
  if (card.undated.length) row('כל השבוע', card.undated, false, null, false)
  if (!card.days.length && !card.undated.length) list.append(el('div', `padding:10px 0;font-size:15px;color:${INK_2}`, 'אין סימונים השבוע'))
  root.append(list)

  if (card.notes.length) {
    const notes = el('div', `margin-top:12px;font-size:15px;color:${INK_2};display:flex;flex-direction:column;gap:2px`)
    notes.append(el('div', `font-weight:600;color:${INK}`, 'הערות המורים'))
    for (const n of card.notes) notes.append(el('div', '', n))
    root.append(notes)
  }
  root.append(
    el('div', `font-size:12px;color:${INK_2};margin-top:12px`, 'המספר בכל סימון הוא מספר השיעור. בצד: צבע היום. חיסור לא משנה את הצבע.'),
  )
  return root
}

const fileName = (card: WeekCard, ext: string) => `${card.name}-שבוע-${fullDate(card.startsOn)}.${ext}`.replace(/[\\/:*?"<>|\s]+/g, '-')

export async function weekImage(card: WeekCard): Promise<File> {
  const { toBlob } = await import('html-to-image')
  await document.fonts.ready
  const blob = await offscreen(weekNode(card, 560), (n) => toBlob(n, { pixelRatio: 2, backgroundColor: '#ffffff' }))
  if (!blob) throw new Error('no image')
  return new File([blob], fileName(card, 'png'), { type: 'image/png' })
}

/** One A4 page, portrait: the same card, wider, scaled to fit. */
export async function downloadWeekPdf(card: WeekCard) {
  const [{ toJpeg }, { jsPDF }] = await Promise.all([import('html-to-image'), import('jspdf')])
  await document.fonts.ready
  const img = await offscreen(weekNode(card, 720), (n) => toJpeg(n, { pixelRatio: 2, quality: 0.92, backgroundColor: '#ffffff' }))
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const { width, height } = pdf.getImageProperties(img)
  let w = 190
  let h = (height * w) / width
  if (h > 277) {
    h = 277
    w = (width * h) / height
  }
  pdf.addImage(img, 'JPEG', (210 - w) / 2, 10, w, h)
  download(pdf.output('blob'), fileName(card, 'pdf'))
}
