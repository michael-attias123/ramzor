import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { CrashBoundary } from './CrashBoundary'

function Broken({ broken }: { broken: boolean }): React.ReactNode {
  if (broken) throw new Error('boom')
  return <p>הדף</p>
}

describe('CrashBoundary', () => {
  it('shows one sentence and a reload button instead of a blank page, and tries again on another path', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { rerender } = render(<CrashBoundary resetKey="/mark"><Broken broken /></CrashBoundary>)
    expect(screen.getByRole('alert')).toHaveTextContent('משהו השתבש בדף הזה, נסו לרענן אותו.')
    expect(screen.getByRole('button', { name: 'רענון הדף' })).toBeInTheDocument()

    rerender(<CrashBoundary resetKey="/"><Broken broken={false} /></CrashBoundary>)
    expect(screen.getByText('הדף')).toBeInTheDocument()
    vi.restoreAllMocks()
  })
})
