import { useState } from 'react'
import { Share2 } from 'lucide-react'
import type { DayCard } from '@/lib/dayCard'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'

/**
 * Shares a student's day as an image (WhatsApp and the rest of the share
 * sheet), instead of a screenshot cropped by hand. `icon`: a 44px button for a
 * row of the class list; otherwise a labelled button.
 */
export function ShareDayButton({ card, icon = false, className }: { card: DayCard; icon?: boolean; className?: string }) {
  const [busy, setBusy] = useState(false)
  // The image, once made, when the phone wants one more tap to share it.
  const [ready, setReady] = useState<File | null>(null)
  const toast = useToast()

  async function go() {
    setBusy(true)
    try {
      // Loaded on the first share only.
      const { dayImage, shareImage } = await import('./shareDay')
      const file = ready ?? (await dayImage(card))
      const result = await shareImage(card, file)
      setReady(result === 'needs-tap' ? file : null)
      if (result === 'downloaded') toast('התמונה ירדה למכשיר. אפשר לצרף אותה להודעה.')
    } catch {
      setReady(null)
      toast('לא הצלחנו להכין את התמונה. נסו שוב.')
    } finally {
      setBusy(false)
    }
  }

  const label = ready ? 'התמונה מוכנה, לחצו לשליחה' : `שיתוף היום של ${card.name}`
  if (icon && !ready) {
    return (
      <button
        type="button"
        onClick={go}
        disabled={busy}
        aria-label={label}
        title="שיתוף היום"
        className={cn(
          'flex size-11 shrink-0 items-center justify-center rounded-lg text-ink-2 hover:bg-sunk hover:text-action disabled:opacity-55',
          busy && 'animate-pulse',
          className,
        )}
      >
        <Share2 size={20} aria-hidden />
      </button>
    )
  }
  return (
    <Button variant={ready ? 'primary' : 'secondary'} onClick={go} disabled={busy} className={className} aria-label={ready ? label : undefined}>
      <Share2 size={18} aria-hidden />
      {busy ? 'מכינים…' : ready ? 'התמונה מוכנה, לחצו לשליחה' : 'שיתוף היום'}
    </Button>
  )
}
