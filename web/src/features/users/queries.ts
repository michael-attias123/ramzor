import { queryOptions } from '@tanstack/react-query'
import * as api from './api'

/** The manager's screen: every user and every class (see features/class/queries.ts on keys). */
export const adminQueries = {
  all: ['admin'] as const,
  users: () => queryOptions({ queryKey: ['admin', 'users'], queryFn: api.listUsers }),
  classes: () => queryOptions({ queryKey: ['admin', 'classes'], queryFn: api.listClasses }),
}
