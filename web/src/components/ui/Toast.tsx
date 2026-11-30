import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { CheckCircle2 } from 'lucide-react'

const ToastContext = createContext<(message: string) => void>(() => {})

export const useToast = () => useContext(ToastContext)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<{ text: string; key: number } | null>(null)
  const show = useCallback((text: string) => {
    const key = Date.now()
    setMessage({ text, key })
    setTimeout(() => setMessage((m) => (m?.key === key ? null : m)), 4000)
  }, [])
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4 pb-safe">
        {message && (
          <div
            key={message.key}
            className="toast-in pointer-events-auto flex items-center gap-2 rounded-xl bg-housing px-4 py-3 text-white shadow-[0_6px_24px_rgb(0_0_0/0.25)]"
          >
            <CheckCircle2 size={20} aria-hidden className="text-[#7fd49a]" />
            {message.text}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  )
}
