import { Component, type ErrorInfo, type ReactNode } from 'react'
import { RotateCw } from 'lucide-react'
import { Button } from '@/components/ui/Button'

/**
 * A page that throws while drawing shows one sentence and a reload button,
 * not a blank screen. Nothing is sent anywhere (no telemetry): the error goes
 * to this browser's console only. Pass resetKey (the path) so moving to
 * another tab tries again.
 */
export class CrashBoundary extends Component<{ children: ReactNode; resetKey?: string; fullPage?: boolean }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack)
  }

  componentDidUpdate(prev: { resetKey?: string }) {
    if (this.state.failed && prev.resetKey !== this.props.resetKey) this.setState({ failed: false })
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div
        role="alert"
        className={
          this.props.fullPage
            ? 'mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-4 text-center'
            : 'mx-auto mt-6 flex max-w-md flex-col items-center gap-4 rounded-xl border border-line bg-surface px-6 py-10 text-center'
        }
      >
        <p className="text-lg text-ink">משהו השתבש בדף הזה, נסו לרענן אותו.</p>
        <Button onClick={() => window.location.reload()}>
          <RotateCw size={18} aria-hidden />
          רענון הדף
        </Button>
      </div>
    )
  }
}
