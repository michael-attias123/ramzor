import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

/** A titled block on a page: a surface with one heading, never nested. */
export function Section({ title, description, children, className, id }: {
  title: string
  description?: ReactNode
  children: ReactNode
  className?: string
  id?: string
}) {
  return (
    <section id={id} aria-labelledby={id ? `${id}-title` : undefined} className={cn('rounded-xl border border-line bg-surface p-4 shadow-[0_1px_2px_rgb(16_24_40/0.05)] sm:p-6', className)}>
      <h2 id={id ? `${id}-title` : undefined} className="text-xl font-semibold text-ink">
        {title}
      </h2>
      {description && <p className="mt-1 text-ink-2">{description}</p>}
      <div className="mt-4">{children}</div>
    </section>
  )
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-xl bg-red-tint px-4 py-3 text-red-text">
      {children}
    </p>
  )
}
