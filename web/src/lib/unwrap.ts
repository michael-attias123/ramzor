/** A database error, with its SQLSTATE code when there is one (e.g. 40001: changed since read). */
export class DbError extends Error {
  constructor(message: string, public code?: string) {
    super(message)
    this.name = 'DbError'
  }
}

/** Throws the PostgREST error, so TanStack Query can surface it. */
export function unwrap<T>(result: { data: T; error: { message: string; code?: string } | null }): T {
  if (result.error) throw new DbError(result.error.message, result.error.code)
  return result.data
}

/** The data changed since it was shown (apply_import, undo_batch). */
export const isStale = (err: unknown) => err instanceof DbError && err.code === '40001'
