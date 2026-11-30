// What the files and images made in the browser are drawn with: the light
// theme's colors (they end up on white paper or in a chat), the traffic-light
// shapes, and a few DOM helpers. Used by the day report's downloads and by
// sharing a student's day.
import type { Color } from '@/import/types'

export const WORD: Record<Color, string> = { red: 'אדום', yellow: 'צהוב', green: 'ירוק' }
export const TINT: Record<Color, string> = { red: '#fee2e2', yellow: '#fef3c7', green: '#dcfce7' }
export const TEXT: Record<Color, string> = { red: '#b91c1c', yellow: '#92400e', green: '#166534' }
export const SHAPE: Record<Color, string> = {
  red: '<polygon points="6,1 14,1 19,6 19,14 14,19 6,19 1,14 1,6" fill="#dc2626"/>',
  yellow: '<polygon points="10,1.5 19,18 1,18" fill="#f5b301" stroke="#2a2000" stroke-opacity="0.35" stroke-linejoin="round"/>',
  green: '<circle cx="10" cy="10" r="9" fill="#15803d"/>',
}
export const LINE = '#e5e7eb'
export const INK = '#111827'
export const INK_2 = '#4b5563'
export const FONT = "'Rubik Variable',Rubik,Arial,sans-serif"

/** "30/11/2026" */
export const fullDate = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, style: string, text?: string) {
  const e = document.createElement(tag)
  e.setAttribute('style', style)
  if (text !== undefined) e.textContent = text
  return e
}

export function shape(color: Color, size = 14) {
  const span = el('span', `display:inline-block;width:${size}px;height:${size}px;vertical-align:-2px`)
  // Constant markup only; names and other data always go through textContent.
  span.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 20 20">${SHAPE[color]}</svg>`
  return span
}

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Renders a node off screen (through a wrapper, so it sits at its own origin) and hands it to `draw`. */
export async function offscreen<T>(node: HTMLElement, draw: (node: HTMLElement) => Promise<T>): Promise<T> {
  const holder = el('div', 'position:fixed;top:0;left:-20000px')
  holder.append(node)
  document.body.append(holder)
  try {
    return await draw(node)
  } finally {
    holder.remove()
  }
}
