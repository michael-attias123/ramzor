import { useContext } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { ChevronDown, Eye, Users } from 'lucide-react'
import { demoTools, isDemo } from '@/lib/supabase'
import { CrashBoundary } from './CrashBoundary'
import { cn } from '@/lib/cn'
import { ClassContext, useAccount } from './ClassContext'

function Tab({ to, children }: { to: string; children: React.ReactNode }) {
  const { pathname } = useLocation()
  // A student's page belongs to "הכיתה".
  const active = to === '/' ? !['/manage', '/mark', '/report', '/users'].some((p) => pathname.startsWith(p)) : pathname.startsWith(to)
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

/** The class on screen; a picker when the user has more than one. */
function ClassName() {
  const cls = useContext(ClassContext)
  const { classes, selectClass } = useAccount()
  if (!cls) return null
  if (classes.length < 2) return <p className="truncate text-xl text-shell-ink-2">כיתה {cls.name}</p>
  return (
    <label className="relative flex min-w-0 items-center">
      <span className="sr-only">הכיתה שמוצגת</span>
      <select
        value={cls.id}
        onChange={(e) => selectClass(e.target.value)}
        className="min-h-11 max-w-full cursor-pointer appearance-none truncate rounded-lg border border-line bg-transparent ps-3 pe-9 text-xl text-shell-ink hover:bg-sunk focus:border-focus focus:ring-2 focus:ring-focus/25 focus:outline-none"
      >
        {classes.map((c) => (
          <option key={c.id} value={c.id} className="bg-surface text-ink">כיתה {c.name}</option>
        ))}
      </select>
      <ChevronDown size={18} aria-hidden className="pointer-events-none absolute end-3 text-shell-ink-2" />
    </label>
  )
}

/** The manager's link to the users screen. */
function UsersLink() {
  const { pathname } = useLocation()
  const active = pathname.startsWith('/users')
  return (
    <NavLink
      to="/users"
      aria-current={active ? 'page' : undefined}
      className={cn(
        'ms-auto flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2.5 font-medium transition-colors sm:px-3',
        active ? 'bg-action/10 text-action' : 'text-shell-ink-2 hover:bg-sunk hover:text-shell-ink',
      )}
    >
      <Users size={20} aria-hidden />
      {/* On a phone the class name needs the room; the icon stays, the word is read out. */}
      <span className="sr-only sm:not-sr-only">משתמשים</span>
    </NavLink>
  )
}

export function Layout() {
  const cls = useContext(ClassContext)
  const { isAdmin } = useAccount()
  const { pathname } = useLocation()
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
            <p className="shrink-0 text-xl font-semibold">רמזור</p>
            {cls && <span aria-hidden className="h-5 w-px shrink-0 bg-line" />}
            <ClassName />
            {cls && !cls.canEdit && (
              <span className="flex min-h-8 shrink-0 items-center gap-1.5 rounded-full bg-sunk px-2.5 text-[0.9rem] font-medium text-ink-2">
                <Eye size={16} aria-hidden />
                <span className="sr-only sm:not-sr-only">צפייה בלבד</span>
                <span className="sm:hidden" aria-hidden>צפייה</span>
              </span>
            )}
            {isAdmin && <UsersLink />}
          </div>
          {cls ? (
            <nav aria-label="ראשי" className="-mb-px flex gap-1">
              <Tab to="/">הכיתה</Tab>
              {cls.canEdit && <Tab to="/mark">סימון</Tab>}
              <Tab to="/report">דוח יומי</Tab>
              {cls.canEdit && <Tab to="/manage">ניהול כיתה</Tab>}
            </nav>
          ) : (
            <div className="h-2" />
          )}
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-6 pb-24">
        <CrashBoundary resetKey={pathname}>
          <Outlet />
        </CrashBoundary>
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
