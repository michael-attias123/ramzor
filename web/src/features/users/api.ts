import { supabase, unwrap } from '@/lib/supabase'
import type { ClassRow, SchoolRole } from '@/features/class/api'

/** admin_list_users(): every user, for a manager. */
export interface UserRow {
  user_id: string
  username: string
  is_admin: boolean
  /** A school role: every class, read only. Null for a teacher. */
  role: SchoolRole | null
  last_sign_in_at: string | null
  classes: ClassRow[]
}

export async function listUsers(): Promise<UserRow[]> {
  return unwrap(await supabase.rpc('admin_list_users')) as UserRow[]
}

export async function listClasses(): Promise<ClassRow[]> {
  return unwrap(await supabase.rpc('admin_list_classes')) as ClassRow[]
}

/** Gives the user the class with this name, creating it if it is new. */
export async function grantClass(userId: string, className: string): Promise<void> {
  unwrap(await supabase.rpc('admin_grant_class', { p_user_id: userId, p_class_name: className }))
}

/** Gives a user a school role, or (null) makes them a teacher only. */
export async function setRole(userId: string, role: SchoolRole | null): Promise<void> {
  unwrap(await supabase.rpc('admin_set_role', { p_user_id: userId, p_role: role }))
}

export async function revokeClass(userId: string, classId: string): Promise<void> {
  unwrap(await supabase.rpc('admin_revoke_class', { p_user_id: userId, p_class_id: classId }))
}

/**
 * The admin-users Edge Function (supabase/functions/admin-users). Its
 * refusals are one Hebrew sentence, shown as is.
 */
async function callAdmin(body: Record<string, unknown>): Promise<void> {
  const { error } = await supabase.functions.invoke('admin-users', { body })
  if (!error) return
  const answer = (error as { context?: unknown }).context
  if (answer instanceof Response) {
    const sentence = await answer.json().then((j: { error?: unknown }) => j.error, () => null)
    throw new Error(typeof sentence === 'string' ? sentence : 'משהו השתבש. נסו שוב.')
  }
  throw new Error('אין חיבור לשרת. בדקו את החיבור לאינטרנט ונסו שוב.')
}

/** A teacher needs a class; a school role may have none (they see every class). */
export const createUser = (username: string, password: string, className: string, role: SchoolRole | null) =>
  callAdmin({ action: 'create', username, password, className, role })

export const setPassword = (userId: string, password: string) => callAdmin({ action: 'set_password', userId, password })

export const deleteUser = (userId: string) => callAdmin({ action: 'delete', userId })
