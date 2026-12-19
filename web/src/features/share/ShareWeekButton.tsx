import { useState } from 'react'
import { FileDown } from 'lucide-react'
import type { WeekCard } from '@/lib/weekReport'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/Toast'
import { ShareImageButton } from './ShareImageButton'

/** Shares a student's week as an image (lib/weekReport.ts weekCard, drawn in shareWeek.ts). */
export function ShareWeekButton({ card, icon = false, className }: { card: WeekCard; icon?: boolean; className?: string }) {
  return (
    <ShareImageButton
      make={async () => (await import('./shareWeek')).weekImage(card)}
      text={card.text}
      label="שיתוף השבוע"
      spoken={`שיתוף השבוע של ${card.name}`}
      icon={icon}
      className={className}
    />
  )
}

/** Downloads a student's week as a one-page PDF, made on the device. */
export function WeekPdfButton({ card, className }: { card: WeekCard; className?: string }) {
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  return (
    <Button
      variant="secondary"
      className={className}
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        try {
          await (await import('./shareWeek')).downloadWeekPdf(card)
        } catch {
          toast('הקובץ לא נוצר. נסו שוב.')
        } finally {
          setBusy(false)
        }
      }}
    >
      <FileDown size={18} aria-hidden />
      {busy ? 'מכינים…' : 'הורדה כ־PDF'}
    </Button>
  )
}
