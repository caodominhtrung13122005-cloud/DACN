import {
  useEffect,
  useId,
  useRef,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { X } from 'lucide-react'

export type ModalSize = 'sm' | 'md' | 'lg' | 'xl'

export interface ModalProps {
  isOpen: boolean
  onClose: () => void
  title?: ReactNode
  description?: ReactNode
  children: ReactNode
  footer?: ReactNode
  size?: ModalSize
  closeOnBackdropClick?: boolean
  closeOnEsc?: boolean
  showCloseButton?: boolean
  className?: string
}

const sizeStyles: Record<ModalSize, string> = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
}

export function Modal({
  isOpen,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  closeOnBackdropClick = true,
  closeOnEsc = true,
  showCloseButton = true,
  className = '',
}: ModalProps) {
  const generatedId = useId()
  const titleId = `${generatedId}-title`
  const descriptionId = `${generatedId}-description`
  const modalRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)

  // Always keep latest onClose callback without re-triggering open/focus effects on parent re-renders
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  // Body scroll lock, ESC handling, and one-time initial focus when modal opens
  useEffect(() => {
    if (!isOpen) return

    const previousActiveElement =
      document.activeElement instanceof HTMLElement ? document.activeElement : null
    const originalOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if (closeOnEsc && e.key === 'Escape') {
        onCloseRef.current()
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    // Focus modal container ONCE upon opening, only if focus is not already inside it
    const frameId = window.requestAnimationFrame(() => {
      const container = modalRef.current
      if (!container) return
      const active = document.activeElement
      if (!active || !container.contains(active)) {
        container.focus({ preventScroll: true })
      }
    })

    return () => {
      document.body.style.overflow = originalOverflow
      window.removeEventListener('keydown', handleKeyDown)
      window.cancelAnimationFrame(frameId)
      if (previousActiveElement && previousActiveElement.isConnected) {
        previousActiveElement.focus({ preventScroll: true })
      }
    }
  }, [isOpen, closeOnEsc])

  if (!isOpen) return null

  const handleBackdropClick = (e: MouseEvent<HTMLDivElement>) => {
    if (closeOnBackdropClick && e.target === e.currentTarget) {
      onCloseRef.current()
    }
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    // Keep focus within modal if Tab is pressed
    if (e.key === 'Tab' && modalRef.current) {
      const focusableElements = modalRef.current.querySelectorAll<HTMLElement>(
        'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
      )
      if (focusableElements.length > 0) {
        const firstElement = focusableElements[0]
        const lastElement = focusableElements[focusableElements.length - 1]

        if (e.shiftKey && (document.activeElement === firstElement || document.activeElement === modalRef.current)) {
          e.preventDefault()
          lastElement.focus()
        } else if (!e.shiftKey && document.activeElement === lastElement) {
          e.preventDefault()
          firstElement.focus()
        }
      }
    }
  }

  return (
    <div
      role="presentation"
      data-lenis-prevent
      onClick={handleBackdropClick}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40"
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        className={`w-full bg-white rounded-[var(--radius-lg,12px)] border border-[var(--color-border-default)] shadow-[var(--shadow-modal)] flex flex-col max-h-[90vh] focus:outline-none ${sizeStyles[size]} ${className}`}
      >
        {(title || showCloseButton) && (
          <div className="flex items-start justify-between p-4 sm:p-5 border-b border-[var(--color-border-subtle)]">
            <div className="flex-1 min-w-0 pr-4">
              {title && (
                <h3
                  id={titleId}
                  className="font-heading font-semibold text-[var(--color-text-primary)] text-lg leading-snug"
                >
                  {title}
                </h3>
              )}
              {description && (
                <p id={descriptionId} className="text-sm text-[var(--color-text-muted)] mt-1">
                  {description}
                </p>
              )}
            </div>
            {showCloseButton && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng hộp thoại"
                className="text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-slate-100 rounded-md p-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-[var(--color-brand-primary)]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        <div className="p-4 sm:p-5 overflow-y-auto flex-1">{children}</div>

        {footer && (
          <div className="p-4 sm:p-5 border-t border-[var(--color-border-subtle)] bg-slate-50/50 rounded-b-[var(--radius-lg,12px)] flex items-center justify-end gap-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}

export default Modal
