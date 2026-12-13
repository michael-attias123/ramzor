import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ClassContext } from '@/app/ClassContext'
import { useClassWeek, useWeekData } from './hooks'

const mark = { id: 1, week_id: 'w1', class_id: 'c1', student_id: 's1', color: 'red', day: '2026-12-13', lesson: 2, source: 'app' }

vi.mock('./api', async (importOriginal) => {
  const real = await importOriginal<typeof import('./api')>()
  return {
    ...real,
    fetchSettings: async () => ({ week: { red_min_red: 3, yellow_min_red: 1, yellow_min_yellow: 2 }, day: { red_min_red: 2, yellow_min_red: 1, yellow_min_yellow: 1 } }),
    fetchStudents: async () => [{ id: 's1', full_name: 'תלמיד' }],
    fetchSavedMarks: async () => [mark],
    fetchMarks: async () => [mark],
    fetchRoster: async () => [{ week_id: 'w1', student_id: 's1' }],
    fetchOtherGroups: async () => [],
  }
})

describe('marks queries', () => {
  // The class page (or the day report) on one week, then the marking page on
  // the same week, in one cache: the marking page must still get an array.
  it('keeps the class view and the marking page apart', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={qc}>
        <ClassContext.Provider value={{ id: 'c1', name: 'ח1' } as never}>{children}</ClassContext.Provider>
      </QueryClientProvider>
    )
    const cls = renderHook(() => useClassWeek('w1', undefined), { wrapper })
    await waitFor(() => expect(cls.result.current.loading).toBe(false))
    expect(cls.result.current.weekMarks).toHaveLength(1)

    const mark = renderHook(() => useWeekData('w1', 'w1'), { wrapper })
    await waitFor(() => expect(mark.result.current.marks.isSuccess).toBe(true))
    expect(Array.isArray(mark.result.current.marks.data)).toBe(true)
  })
})
