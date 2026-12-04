// A student's day as an image, made on the device and handed to the phone's
// share sheet (WhatsApp and the rest). Nothing is sent to a server. Where the
// browser can't share files (a computer, mostly), the image is downloaded.
import type { DayCard } from '@/lib/dayCard'
import { download, el, FONT, fullDate, INK, INK_2, LINE, offscreen, shape, TEXT, TINT, WORD } from '@/features/report/paper'

function chip(style: string) {
  return el('span', `display:inline-flex;align-items:center;gap:6px;border-radius:999px;padding:5px 12px;font-size:17px;font-weight:600;${style}`)
}

/** The card, drawn as plain HTML with inline styles: the light colors, whatever theme the app is in. */
function cardNode(card: DayCard) {
  const root = el(
    'div',
    `width:560px;box-sizing:border-box;padding:24px 26px;background:#fff;color:${INK};direction:rtl;` +
      `font-family:${FONT};line-height:1.35;border:1px solid ${LINE};border-radius:18px`,
  )
  root.append(el('div', `font-size:14px;color:${INK_2}`, `רמזור · כיתה ${card.className}`))
  root.append(el('div', 'font-size:26px;font-weight:600;margin-top:4px', card.name))
  root.append(el('div', `font-size:16px;color:${INK_2};margin-top:2px`, card.heading))

  const chips = el('div', 'display:flex;flex-wrap:wrap;gap:8px;margin-top:16px')
  if (card.allDayAbsent) {
    chips.append(chip(`border:1.5px dashed #9ca3af;color:${INK_2}`))
    chips.lastElementChild!.textContent = 'חיסור כל היום'
  }
  for (const item of card.items) {
    if (item.color) {
      const c = chip(`background:${TINT[item.color]};color:${TEXT[item.color]}`)
      c.append(shape(item.color, 15), document.createTextNode(String(item.lesson)))
      chips.append(c)
    } else {
      const c = chip(`border:1.5px dashed #9ca3af;color:${INK_2};font-weight:500`)
      c.textContent = `חיסור ${item.lesson}`
      chips.append(c)
    }
  }
  if (chips.childElementCount) root.append(chips)
  if (card.notes.length) {
    const notes = el('div', `margin-top:12px;font-size:15px;color:${INK_2};display:flex;flex-direction:column;gap:2px`)
    for (const n of card.notes) notes.append(el('div', '', n))
    root.append(notes)
  }

  const foot = el('div', `display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:16px;padding-top:12px;border-top:1px solid ${LINE}`)
  foot.append(el('div', `font-size:15px;color:${INK_2}`, card.summary))
  if (card.dayColor) {
    const badge = chip(`background:${TINT[card.dayColor]};color:${TEXT[card.dayColor]}`)
    badge.append(shape(card.dayColor, 16), document.createTextNode(`צבע היום: ${WORD[card.dayColor]}`))
    foot.append(badge)
  }
  root.append(foot)
  if (card.items.length) root.append(el('div', `font-size:12px;color:${INK_2};margin-top:8px`, 'המספר בכל סימון הוא מספר השיעור'))
  return root
}

const fileName = (card: DayCard) => `${card.name}-${fullDate(card.day)}.png`.replace(/[\\/:*?"<>|\s]+/g, '-')

export async function dayImage(card: DayCard): Promise<File> {
  const { toBlob } = await import('html-to-image')
  await document.fonts.ready
  const blob = await offscreen(cardNode(card), (n) => toBlob(n, { pixelRatio: 2, backgroundColor: '#ffffff' }))
  if (!blob) throw new Error('no image')
  return new File([blob], fileName(card), { type: 'image/png' })
}

/**
 * 'needs-tap': the phone refused because too long passed since the tap (iOS
 * wants the share and the tap together); the image is ready, and one more tap
 * shares it at once.
 */
export type ShareResult = 'shared' | 'downloaded' | 'cancelled' | 'needs-tap'

export async function shareImage(card: DayCard, file: File): Promise<ShareResult> {
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text: card.text })
      return 'shared'
    } catch (err) {
      const name = (err as { name?: string }).name
      if (name === 'AbortError') return 'cancelled'
      if (name === 'NotAllowedError') return 'needs-tap'
      throw err
    }
  }
  download(file, file.name)
  return 'downloaded'
}
