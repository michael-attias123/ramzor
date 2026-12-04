import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { CheckCircle2 } from 'lucide-react'

/** A button on the toast, e.g. "ביטול" after a save. */
export interface ToastAction {
  label: string
  onClick: () => void
}

type Show = (message: string, action?: ToastAction) => void
const ToastContext = createContext<Show>(() => {})

export const useToast = () => useContext(ToastContext)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<{ text: string; key: number; action?: ToastAction } | null>(null)
  const show = useCallback<Show>((text, action) => {
    const key = Date.now()
    setMessage({ text, key, action })
    // With an action there is more to read and decide: it stays longer.
    setTimeout(() => setMessage((m) => (m?.key === key ? null : m)), action ? 10000 : 4000)
  }, [])
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4 pb-safe">
        {message && (
          <div
            key={message.key}
            className="toast-in pointer-events-auto flex items-center gap-2 rounded-xl bg-housing py-2 ps-4 pe-2 text-white shadow-[0_6px_24px_rgb(0_0_0/0.25)]"
          >
            <CheckCircle2 size={20} aria-hidden className="shrink-0 text-[#7fd49a]" />
            <span className="py-1">{message.text}</span>
            {message.action ? (
              <button
                type="button"
                onClick={() => {
                  message.action!.onClick()
                  setMessage(null)
                }}
                className="ms-2 min-h-11 shrink-0 rounded-lg px-3 font-medium text-[#9cc7ff] underline-offset-4 hover:bg-white/10 hover:underline"
              >
                {message.action.label}
              </button>
            ) : (
              <span className="pe-2" />
            )}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  )
}
