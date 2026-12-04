import { useId, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown, Eye, EyeOff, KeyRound, Plus, Trash2, UserPlus, X } from 'lucide-react'
import { useAccount } from '@/app/ClassContext'
import type { ClassRow, SchoolRole } from '@/features/class/api'
import { Button } from '@/components/ui/Button'
import { ConfirmButton } from '@/components/ui/ConfirmButton'
import { Field } from '@/components/ui/Field'
import { ErrorNote, Section } from '@/components/ui/Section'
import { useToast } from '@/components/ui/Toast'
import { relativeDay, todayISO } from '@/lib/dates'
import * as api from './api'

const MIN_PASSWORD = 8

/** The roles a manager gives. A school role sees every class and changes none it doesn't teach. */
const ROLES: { value: SchoolRole | ''; label: string; hint: string }[] = [
  { value: '', label: 'מורה', hint: 'רואים ומשנים רק את הכיתות שלהם' },
  { value: 'principal', label: 'הנהלה', hint: 'רואים את כל הכיתות, בלי לשנות' },
  { value: 'counselor', label: 'ייעוץ', hint: 'רואים את כל הכיתות, בלי לשנות' },
]
export const ROLE_LABEL: Record<SchoolRole, string> = { principal: 'הנהלה', counselor: 'ייעוץ' }

/** The role as a native select, styled like the fields. */
function RoleSelect({ id, value, onChange, disabled }: { id: string; value: SchoolRole | ''; onChange: (r: SchoolRole | '') => void; disabled?: boolean }) {
  return (
    <span className="relative flex">
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value as SchoolRole | '')}
        className="min-h-12 w-full cursor-pointer appearance-none rounded-lg border border-line bg-surface ps-4 pe-10 text-ink focus:border-focus focus:ring-2 focus:ring-focus/25 focus:outline-none disabled:opacity-55"
      >
        {ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
      </select>
      <ChevronDown size={18} aria-hidden className="pointer-events-none absolute inset-y-0 end-3 my-auto text-ink-2" />
    </span>
  )
}

const keys = {
  all: ['admin'] as const,
  users: ['admin', 'users'] as const,
  classes: ['admin', 'classes'] as const,
}

/** After any change: the lists here, and the manager's own classes in the header. */
function useRefresh() {
  const qc = useQueryClient()
  return () => Promise.all([qc.invalidateQueries({ queryKey: keys.all }), qc.invalidateQueries({ queryKey: ['my-classes'] })])
}

function passwordProblem(password: string): string | null {
  return password.length < MIN_PASSWORD ? `הסיסמה צריכה להיות באורך ${MIN_PASSWORD} תווים לפחות.` : null
}

/** A password input with a show/hide toggle: the manager types it for someone else. */
function PasswordField({ value, onChange, label = 'סיסמה', hint }: {
  value: string
  onChange: (v: string) => void
  label?: string
  hint?: string
}) {
  const [show, setShow] = useState(false)
  return (
    <Field
      label={label}
      hint={hint}
      type={show ? 'text' : 'password'}
      autoComplete="new-password"
      dir="auto"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      end={
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? 'הסתרת הסיסמה' : 'הצגת הסיסמה'}
          aria-pressed={show}
          className="flex size-11 items-center justify-center rounded-lg text-ink-2 hover:bg-sunk"
        >
          {show ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
        </button>
      }
    />
  )
}

/** Existing class names, offered while typing one (a new name is fine too). */
function ClassOptions({ id, classes }: { id: string; classes: ClassRow[] }) {
  return (
    <datalist id={id}>
      {classes.map((c) => <option key={c.id} value={c.name} />)}
    </datalist>
  )
}

function NewUser({ classes }: { classes: ClassRow[] }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [className, setClassName] = useState('')
  const [role, setRole] = useState<SchoolRole | ''>('')
  const [error, setError] = useState<string | null>(null)
  const listId = useId()
  const roleId = useId()
  const refresh = useRefresh()
  const toast = useToast()
  const create = useMutation({
    mutationFn: () => api.createUser(username.trim(), password, className.trim(), role || null),
    onSuccess: async () => {
      toast(`המשתמש ${username.trim()} נוצר`)
      setUsername('')
      setPassword('')
      setClassName('')
      setRole('')
      setError(null)
      await refresh()
    },
    onError: (e) => setError(e.message),
  })

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!username.trim()) return setError('צריך לכתוב שם משתמש.')
    const problem = passwordProblem(password)
    if (problem) return setError(problem)
    if (!className.trim() && !role) return setError('צריך לבחור כיתה.')
    create.mutate()
  }

  return (
    <Section
      title="משתמש חדש"
      description="אפשר להיכנס מיד עם שם המשתמש והסיסמה שתקבעו כאן. מסרו אותם למשתמש בעצמכם."
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field
            label="שם משתמש"
            hint="בעברית או באנגלית, בלי רווחים"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            dir="auto"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
          <PasswordField value={password} onChange={setPassword} hint={`לפחות ${MIN_PASSWORD} תווים`} />
          <Field
            label="כיתה"
            hint={role ? 'לא חובה: רק כיתה שהם גם מלמדים בה' : 'כיתה קיימת, או שם לכיתה חדשה'}
            list={listId}
            autoComplete="off"
            value={className}
            onChange={(e) => setClassName(e.target.value)}
          />
          <ClassOptions id={listId} classes={classes} />
        </div>
        <div className="flex flex-col gap-1.5 sm:max-w-xs">
          <label htmlFor={roleId} className="font-medium">תפקיד</label>
          <RoleSelect id={roleId} value={role} onChange={setRole} />
          <p className="text-[0.95rem] text-ink-2">{ROLES.find((r) => r.value === role)!.hint}</p>
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        <div>
          <Button type="submit" disabled={create.isPending}>
            <UserPlus size={18} aria-hidden />
            {create.isPending ? 'יוצרים…' : 'יצירת משתמש'}
          </Button>
        </div>
      </form>
    </Section>
  )
}

/** Which users can open each class: they all see and edit the same data. */
function ClassesOverview({ classes, users }: { classes: ClassRow[]; users: api.UserRow[] }) {
  const everyClass = users.filter((u) => u.role)
  return (
    <Section
      title="מי משתמש בכל כיתה"
      description="כל המשתמשים של אותה כיתה רואים את אותם נתונים, וכל שינוי של אחד מהם מופיע אצל כולם."
    >
      {everyClass.length > 0 && (
        <p className="mb-3 rounded-xl bg-sunk px-3 py-2">
          <span className="font-semibold">רואים את כל הכיתות, בלי לשנות: </span>
          {everyClass.map((u, i) => <span key={u.user_id}>{i > 0 && ', '}<bdi>{u.username}</bdi> ({ROLE_LABEL[u.role!]})</span>)}
        </p>
      )}
      {classes.length === 0 ? (
        <p className="text-ink-2">עוד אין כיתות. הן נוצרות כשנותנים כיתה למשתמש.</p>
      ) : (
        <ul className="divide-y divide-line">
          {classes.map((c) => {
            const names = users.filter((u) => u.classes.some((x) => x.id === c.id)).map((u) => u.username)
            return (
              <li key={c.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-3">
                <span className="min-w-20 font-semibold">כיתה {c.name}</span>
                <span className={names.length ? 'text-ink' : 'text-ink-2'}>
                  {names.length ? names.map((n, i) => <span key={n}>{i > 0 && ', '}<bdi>{n}</bdi></span>) : 'אף משתמש עוד לא משויך לכיתה הזו'}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </Section>
  )
}

function lastSeen(at: string | null): string {
  if (!at) return 'עוד לא נכנסו עם המשתמש הזה'
  return `כניסה אחרונה: ${relativeDay(todayISO(new Date(at)))}`
}

function UserItem({ user, classes, isMe }: { user: api.UserRow; classes: ClassRow[]; isMe: boolean }) {
  const [panel, setPanel] = useState<'class' | 'password' | null>(null)
  const [className, setClassName] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const listId = useId()
  const roleId = useId()
  const refresh = useRefresh()
  const toast = useToast()

  const changeRole = useMutation({
    mutationFn: (role: SchoolRole | null) => api.setRole(user.user_id, role),
    onSuccess: async (_, role) => {
      toast(role ? `${user.username}: ${ROLE_LABEL[role]}, רואים את כל הכיתות` : `${user.username}: מורה`)
      await refresh()
    },
    onError: () => setError('לא הצלחנו לשנות את התפקיד. נסו שוב.'),
  })

  const open = (p: 'class' | 'password') => {
    setPanel((cur) => (cur === p ? null : p))
    setError(null)
  }
  const grant = useMutation({
    mutationFn: () => api.grantClass(user.user_id, className.trim()),
    onSuccess: async () => {
      toast(`כיתה ${className.trim()} נוספה ל-${user.username}`)
      setClassName('')
      setPanel(null)
      await refresh()
    },
    onError: () => setError('לא הצלחנו להוסיף את הכיתה. נסו שוב.'),
  })
  const revoke = useMutation({
    mutationFn: (c: ClassRow) => api.revokeClass(user.user_id, c.id),
    onSuccess: refresh,
    onError: () => setError('לא הצלחנו להסיר את הכיתה. נסו שוב.'),
  })
  const changePassword = useMutation({
    mutationFn: () => api.setPassword(user.user_id, password),
    onSuccess: () => {
      toast(`הסיסמה של ${user.username} שונתה`)
      setPassword('')
      setPanel(null)
    },
    onError: (e) => setError(e.message),
  })
  const remove = useMutation({
    mutationFn: () => api.deleteUser(user.user_id),
    onSuccess: async () => {
      toast(`המשתמש ${user.username} נמחק`)
      await refresh()
    },
    onError: (e) => setError(e.message),
  })

  return (
    <li className="flex flex-col gap-3 py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="flex flex-wrap items-baseline gap-2">
          <bdi className="text-lg font-semibold">{user.username}</bdi>
          {user.is_admin && <span className="rounded-full bg-action/10 px-2.5 py-0.5 text-[0.9rem] font-medium text-action">הרשאת ניהול</span>}
          {user.role && <span className="rounded-full bg-sunk px-2.5 py-0.5 text-[0.9rem] font-medium text-ink">{ROLE_LABEL[user.role]}</span>}
          {isMe && <span className="text-ink-2">(המשתמש שלכם)</span>}
        </p>
        <p className="text-[0.95rem] text-ink-2">{lastSeen(user.last_sign_in_at)}</p>
      </div>

      <ul aria-label={`הכיתות של ${user.username}`} className="flex flex-wrap gap-2">
        {user.classes.length === 0 && (
          <li className="text-ink-2">{user.role ? 'רואים את כל הכיתות, בלי לשנות. אפשר לתת כיתה שהם גם מלמדים בה.' : 'אין כיתות. בלי כיתה אי אפשר לראות נתונים.'}</li>
        )}
        {user.classes.map((c) => (
          <li key={c.id} className="flex min-h-11 items-center gap-1 rounded-full border border-line bg-sunk ps-3.5 pe-1">
            <span>כיתה {c.name}</span>
            <button
              type="button"
              onClick={() => revoke.mutate(c)}
              disabled={revoke.isPending}
              aria-label={`הסרת ${user.username} מכיתה ${c.name}`}
              className="flex size-9 items-center justify-center rounded-full text-ink-2 hover:bg-surface hover:text-ink disabled:opacity-55"
            >
              <X size={16} aria-hidden />
            </button>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor={roleId} className="font-medium">תפקיד</label>
        <div className="min-w-40">
          <RoleSelect id={roleId} value={user.role ?? ''} disabled={changeRole.isPending} onChange={(r) => changeRole.mutate(r || null)} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <Button variant="secondary" className="whitespace-nowrap px-2.5 sm:px-4" aria-expanded={panel === 'class'} onClick={() => open('class')}>
          <Plus size={18} aria-hidden className="shrink-0" />
          הוספת כיתה
        </Button>
        <Button variant="secondary" className="whitespace-nowrap px-2.5 sm:px-4" aria-expanded={panel === 'password'} onClick={() => open('password')}>
          <KeyRound size={18} aria-hidden className="shrink-0" />
          סיסמה חדשה
        </Button>
        {!isMe && (
          <ConfirmButton
            variant="ghost"
            className="col-span-2 justify-self-start"
            confirmLabel="למחוק? לחצו שוב"
            onConfirm={() => remove.mutate()}
            disabled={remove.isPending}
          >
            <Trash2 size={18} aria-hidden />
            מחיקת המשתמש
          </ConfirmButton>
        )}
      </div>

      {panel === 'class' && (
        <form
          noValidate
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (!className.trim()) return setError('צריך לבחור כיתה.')
            if (className.trim().length > 40) return setError('שם הכיתה ארוך מדי.')
            grant.mutate()
          }}
        >
          <Field
            className="min-w-48 flex-1 sm:max-w-xs"
            label={`כיתה ל-${user.username}`}
            list={listId}
            autoComplete="off"
            value={className}
            onChange={(e) => setClassName(e.target.value)}
          />
          <ClassOptions id={listId} classes={classes.filter((c) => !user.classes.some((x) => x.id === c.id))} />
          <Button type="submit" disabled={grant.isPending}>{grant.isPending ? 'מוסיפים…' : 'הוספה'}</Button>
        </form>
      )}

      {panel === 'password' && (
        <form
          noValidate
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            const problem = passwordProblem(password)
            if (problem) return setError(problem)
            changePassword.mutate()
          }}
        >
          <div className="min-w-48 flex-1 sm:max-w-xs">
            <PasswordField label={`סיסמה חדשה ל-${user.username}`} value={password} onChange={setPassword} />
          </div>
          <Button type="submit" disabled={changePassword.isPending}>{changePassword.isPending ? 'שומרים…' : 'שמירה'}</Button>
        </form>
      )}

      {error && <ErrorNote>{error}</ErrorNote>}
    </li>
  )
}

export function UsersPage() {
  const { userId } = useAccount()
  const users = useQuery({ queryKey: keys.users, queryFn: api.listUsers })
  const classes = useQuery({ queryKey: keys.classes, queryFn: api.listClasses })
  const classList = classes.data ?? []
  const userList = users.data ?? []
  const failed = users.error || classes.error

  return (
    <div className="flex flex-col gap-5">
      <h1 className="sr-only">משתמשים</h1>
      <NewUser classes={classList} />
      {failed ? (
        <ErrorNote>לא הצלחנו לטעון את המשתמשים. בדקו את החיבור לאינטרנט ורעננו את הדף.</ErrorNote>
      ) : users.isPending || classes.isPending ? (
        <p className="text-ink-2">טוען…</p>
      ) : (
        <>
          <ClassesOverview classes={classList} users={userList} />
          <Section title="משתמשים" description={<>כאן קובעים את התפקיד והכיתות של כל משתמש. מורים רואים ומשנים את הכיתות שלהם; הנהלה וייעוץ רואים את כל הכיתות בלי לשנות. <span className="num">{userList.length}</span> משתמשים.</>}>
            <ul className="-my-4 divide-y divide-line">
              {userList.map((u) => <UserItem key={u.user_id} user={u} classes={classList} isMe={u.user_id === userId} />)}
            </ul>
          </Section>
        </>
      )}
    </div>
  )
}
