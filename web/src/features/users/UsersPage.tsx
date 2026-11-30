import { useId, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Eye, EyeOff, KeyRound, Plus, Trash2, UserPlus, X } from 'lucide-react'
import { useAccount } from '@/app/ClassContext'
import type { ClassRow } from '@/features/class/api'
import { Button } from '@/components/ui/Button'
import { ConfirmButton } from '@/components/ui/ConfirmButton'
import { Field } from '@/components/ui/Field'
import { ErrorNote, Section } from '@/components/ui/Section'
import { useToast } from '@/components/ui/Toast'
import { relativeDay, todayISO } from '@/lib/dates'
import * as api from './api'

const MIN_PASSWORD = 8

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
  const [error, setError] = useState<string | null>(null)
  const listId = useId()
  const refresh = useRefresh()
  const toast = useToast()
  const create = useMutation({
    mutationFn: () => api.createUser(username.trim(), password, className.trim()),
    onSuccess: async () => {
      toast(`המשתמש ${username.trim()} נוצר`)
      setUsername('')
      setPassword('')
      setClassName('')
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
    if (!className.trim()) return setError('צריך לבחור כיתה.')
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
            hint="כיתה קיימת, או שם לכיתה חדשה"
            list={listId}
            autoComplete="off"
            value={className}
            onChange={(e) => setClassName(e.target.value)}
          />
          <ClassOptions id={listId} classes={classes} />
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
  return (
    <Section
      title="מי משתמש בכל כיתה"
      description="כל המשתמשים של אותה כיתה רואים את אותם נתונים, וכל שינוי של אחד מהם מופיע אצל כולם."
    >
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
  const refresh = useRefresh()
  const toast = useToast()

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
          {isMe && <span className="text-ink-2">(המשתמש שלכם)</span>}
        </p>
        <p className="text-[0.95rem] text-ink-2">{lastSeen(user.last_sign_in_at)}</p>
      </div>

      <ul aria-label={`הכיתות של ${user.username}`} className="flex flex-wrap gap-2">
        {user.classes.length === 0 && <li className="text-ink-2">אין כיתות. בלי כיתה אי אפשר לראות נתונים.</li>}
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
          <Section title="משתמשים" description={<>כאן קובעים לאילו כיתות יש לכל משתמש גישה. <span className="num">{userList.length}</span> משתמשים.</>}>
            <ul className="-my-4 divide-y divide-line">
              {userList.map((u) => <UserItem key={u.user_id} user={u} classes={classList} isMe={u.user_id === userId} />)}
            </ul>
          </Section>
        </>
      )}
    </div>
  )
}
