import {
  useEffect,
  useId,
  useRef,
  type KeyboardEvent,
  type MouseEvent,
} from 'react'
import { AlertTriangle, CheckCircle2, HelpCircle, Loader2 } from 'lucide-react'
import type { ConfirmDialogProps } from './types'

export function ConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Hủy bỏ',
  variant = 'primary',
  isLoading = false,
  className = '',
}: ConfirmDialogProps) {
  const generatedId = useId()
  const titleId = `${generatedId}-title`
  const messageId = `${generatedId}-message`
  const dialogRef = useRef<HTMLDivElement>(null)
  const cancelButtonRef = useRef<HTMLButtonElement>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!isOpen) return

    previousFocusRef.current = document.activeElement as HTMLElement
    const originalOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape' && !isLoading) {
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    // Focus cancel button by default for safety
    const timer = setTimeout(() => {
      cancelButtonRef.current?.focus()
    }, 50)

    return () => {
      document.body.style.overflow = originalOverflow
      window.removeEventListener('keydown', handleKeyDown)
      clearTimeout(timer)
      previousFocusRef.current?.focus?.()
    }
  }, [isOpen, isLoading, onClose])

  if (!isOpen) return null

  const handleBackdropClick = (e: MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget && !isLoading) {
      onClose()
    }
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Tab' && dialogRef.current) {
      const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
      if (focusable.length > 0) {
        const first = focusable[0]
        const last = focusable[focusable.length - 1]

        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
  }

  const iconConfig = {
    destructive: {
      icon: <AlertTriangle className="w-6 h-6 text-red-600" aria-hidden="true" />,
      bg: 'bg-red-50 text-red-600 border border-red-200',
      confirmButton:
        'bg-red-600 text-white hover:bg-red-700 active:bg-red-800 focus-visible:outline-red-600',
    },
    warning: {
      icon: <AlertTriangle className="w-6 h-6 text-amber-600" aria-hidden="true" />,
      bg: 'bg-amber-50 text-amber-600 border border-amber-200',
      confirmButton:
        'bg-amber-600 text-white hover:bg-amber-700 active:bg-amber-800 focus-visible:outline-amber-600',
    },
    primary: {
      icon: <CheckCircle2 className="w-6 h-6 text-emerald-600" aria-hidden="true" />,
      bg: 'bg-emerald-50 text-emerald-600 border border-emerald-200',
      confirmButton:
        'bg-emerald-700 text-white hover:bg-emerald-800 active:bg-emerald-900 focus-visible:outline-emerald-600',
    },
  }[variant] || {
    icon: <HelpCircle className="w-6 h-6 text-slate-600" aria-hidden="true" />,
    bg: 'bg-slate-50 text-slate-600 border border-slate-200',
    confirmButton: 'bg-emerald-700 text-white hover:bg-emerald-800 focus-visible:outline-emerald-600',
  }

  return (
    <div
      role="presentation"
      onClick={handleBackdropClick}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs transition-opacity"
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={messageId}
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        className={`w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-6 focus:outline-none space-y-4 animate-in fade-in zoom-in-95 duration-150 ${className}`}
      >
        <div className="flex items-start gap-4">
          <div className={`p-3 rounded-full shrink-0 ${iconConfig.bg}`}>
            {iconConfig.icon}
          </div>
          <div className="space-y-1.5 flex-1 min-w-0">
            <h3
              id={titleId}
              className="text-base sm:text-lg font-heading font-semibold text-slate-900 leading-snug"
            >
              {title}
            </h3>
            <div id={messageId} className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {message}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
          <button
            ref={cancelButtonRef}
            type="button"
            disabled={isLoading}
            onClick={onClose}
            className="px-4 py-2 text-xs sm:text-sm font-medium rounded-lg text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 active:bg-slate-100 focus-visible:outline-2 focus-visible:outline-emerald-600 transition-colors disabled:opacity-50 min-h-[40px] cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={isLoading}
            onClick={() => onConfirm()}
            className={`inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50 min-h-[40px] cursor-pointer ${iconConfig.confirmButton}`}
          >
            {isLoading && <Loader2 className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />}
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  )
}

export default ConfirmDialog

