import { QueryClient } from '@tanstack/react-query'

// Unlike house-manager, nothing is persisted to localStorage: the data is
// about minors and the laptop may be shared. A reload refetches.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: true },
  },
})
