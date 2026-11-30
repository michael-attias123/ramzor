import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { Settings2, Users } from 'lucide-react'
import { isDemo } from '@/lib/supabase'
import { cn } from '@/lib/cn'
import { useClass } from './ClassContext'

function Tab({ to, icon, children }: { to: string; icon: React.ReactNode; children: React.ReactNode }) {
  const { pathname } = useLocation()
  // A student's page belongs to "הכיתה".
  const active = to === '/' ? !pathname.startsWith('/manage') : pathname.startsWith(to)
  return (
    <NavLink
      to={to}
      aria-current={active ? 'page' : undefined}
      className={() =>
        cn(
          'flex min-h-11 items-center gap-2 rounded-t-xl px-4 font-medium transition-colors',
          active ? 'bg-page text-ink' : 'text-shell-ink-2 hover:text-shell-ink',
        )
      }
    >
      {icon}
      {children}
    </NavLink>
  )
}

export function Layout() {
  const cls = useClass()
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="bg-shell pt-safe text-shell-ink">
        {isDemo && (
          <p className="bg-yellow-lamp px-4 py-1 text-center text-[0.95rem] font-medium text-yellow-on-lamp">
            גרסת הדגמה: כל השמות והנתונים בדויים
          </p>
        )}
        <div className="mx-auto max-w-3xl px-4">
          <div className="flex items-center gap-3 pt-4 pb-3">
            <TrafficMark />
            <p className="text-2xl font-semibold">
              כיתה {cls.name}
            </p>
          </div>
          <nav aria-label="ראשי" className="-mb-px flex gap-1">
            <Tab to="/" icon={<Users size={19} aria-hidden />}>הכיתה</Tab>
            <Tab to="/manage" icon={<Settings2 size={19} aria-hidden />}>ניהול כיתה</Tab>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-5 pb-24">
        <Outlet />
      </main>
    </div>
  )
}

/** The app's mark: a small vertical traffic light. */
export function TrafficMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size * 0.55} height={size} viewBox="0 0 18 32" aria-hidden="true">
      <rect x="0.5" y="0.5" width="17" height="31" rx="8.5" fill="#0d1420" stroke="rgb(255 255 255 / 0.25)" />
      <circle cx="9" cy="8" r="4.2" fill="var(--red-lamp)" />
      <circle cx="9" cy="16" r="4.2" fill="var(--yellow-lamp)" />
      <circle cx="9" cy="24" r="4.2" fill="var(--green-lamp)" />
    </svg>
  )
}
