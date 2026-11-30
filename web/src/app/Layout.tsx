import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { demoTools, isDemo } from '@/lib/supabase'
import { cn } from '@/lib/cn'
import { useClass } from './ClassContext'

function Tab({ to, children }: { to: string; children: React.ReactNode }) {
  const { pathname } = useLocation()
  // A student's page belongs to "הכיתה".
  const active = to === '/' ? !['/manage', '/mark', '/report'].some((p) => pathname.startsWith(p)) : pathname.startsWith(to)
  return (
    <NavLink
      to={to}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'relative flex min-h-12 items-center px-3 font-medium whitespace-nowrap transition-colors sm:px-4',
        'after:absolute after:inset-x-2 after:bottom-0 after:h-[3px] after:rounded-t-full after:transition-colors',
        active ? 'text-action after:bg-action' : 'text-shell-ink-2 after:bg-transparent hover:bg-sunk hover:text-shell-ink',
      )}
    >
      {children}
    </NavLink>
  )
}

export function Layout() {
  const cls = useClass()
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line bg-shell pt-safe text-shell-ink">
        {isDemo && (
          <p className="bg-action/10 px-4 py-1.5 text-center text-[0.95rem] text-ink">
            {demoTools?.isSampleData()
              ? 'גרסת הדגמה: כל השמות והנתונים בדויים'
              : 'גרסת הדגמה: הנתונים נשמרים רק בדפדפן הזה'}
          </p>
        )}
        <div className="mx-auto max-w-3xl px-4">
          <div className="flex min-h-14 items-center gap-3 pt-2">
            <TrafficMark size={26} />
            <p className="text-xl font-semibold">רמזור</p>
            <span aria-hidden className="h-5 w-px bg-line" />
            <p className="text-xl text-shell-ink-2">כיתה {cls.name}</p>
          </div>
          <nav aria-label="ראשי" className="-mb-px flex gap-1">
            <Tab to="/">הכיתה</Tab>
            <Tab to="/mark">סימון</Tab>
            <Tab to="/report">דוח יומי</Tab>
            <Tab to="/manage">ניהול כיתה</Tab>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-6 pb-24">
        <Outlet />
      </main>
    </div>
  )
}

/** The app's mark: a small vertical traffic light. */
export function TrafficMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size * 0.55} height={size} viewBox="0 0 18 32" aria-hidden="true">
      {/* From tokens, so the body stays visible on the dark app bar too. */}
      <rect x="0.5" y="0.5" width="17" height="31" rx="8.5" fill="var(--housing)" stroke="var(--line)" />
      <circle cx="9" cy="8" r="4.2" fill="var(--red-lamp)" />
      <circle cx="9" cy="16" r="4.2" fill="var(--yellow-lamp)" />
      <circle cx="9" cy="24" r="4.2" fill="var(--green-lamp)" />
    </svg>
  )
}
