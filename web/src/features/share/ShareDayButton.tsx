import type { DayCard } from '@/lib/dayCard'
import { ShareImageButton } from './ShareImageButton'

/** Shares a student's day as an image (lib/dayCard.ts, drawn in shareDay.ts). */
export function ShareDayButton({ card, icon = false, className }: { card: DayCard; icon?: boolean; className?: string }) {
  return (
    <ShareImageButton
      make={async () => (await import('./shareDay')).dayImage(card)}
      text={card.text}
      label="שיתוף היום"
      spoken={`שיתוף היום של ${card.name}`}
      icon={icon}
      className={className}
    />
  )
}
