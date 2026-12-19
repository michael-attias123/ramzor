import { useState } from 'react'
import { Share2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'

/**
 * Shares an image made on the device (a student's day or week) to the
 * phone's share sheet (WhatsApp and the rest), instead of a screenshot
 * cropped by hand; downloaded where the browser can't share files. `icon`: a
 * 44px button for a row of a list; otherwise a labelled button.
 */
export function ShareImageButton({ make, text, label, title, spoken, icon = false, className }: {
  /** Makes the image; loaded and drawn on the first tap only. */
  make: () => Promise<File>
  /** The message next to the image. */
  text: string
  /** The button's word: "שיתוף היום". */
  label: string
  /** What the icon button says to a screen reader: "שיתוף היום של <name>". */
  spoken: string
  /** The icon button's tooltip. */
  title?: string
  icon?: boolean
  className?: string
}) {
  const [busy, setBusy] = useState(false)
  // The image, once made, when the phone wants one more tap to share it.
  const [ready, setReady] = useState<File | null>(null)
  const toast = useToast()

  async function go() {
    setBusy(true)
    try {
      const { shareImage } = await import('./shareDay')
      const file = ready ?? (await make())
      const result = await shareImage(text, file)
      setReady(result === 'needs-tap' ? file : null)
      if (result === 'downloaded') toast('התמונה ירדה למכשיר. אפשר לצרף אותה להודעה.')
    } catch {
      setReady(null)
      toast('לא הצלחנו להכין את התמונה. נסו שוב.')
    } finally {
      setBusy(false)
    }
  }

  const readyLabel = 'התמונה מוכנה, לחצו לשליחה'
  if (icon && !ready) {
    return (
      <button
        type="button"
        onClick={go}
        disabled={busy}
        aria-label={spoken}
        title={title ?? label}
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
    <Button variant={ready ? 'primary' : 'secondary'} onClick={go} disabled={busy} className={className} aria-label={ready ? readyLabel : undefined}>
      <Share2 size={18} aria-hidden />
      {busy ? 'מכינים…' : ready ? readyLabel : label}
    </Button>
  )
}
