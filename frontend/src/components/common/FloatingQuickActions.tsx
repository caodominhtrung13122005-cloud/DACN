import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Sparkles, Sprout, X } from 'lucide-react'

/**
 * FloatingQuickActions — Compact collapsible Meka AI status & shortcut widget.
 * - Collapsed by default to a single clean circular Sprout button
 * - Expanded state honestly displays roadmap status ("Đang phát triển") for Meka AI and links to /farming-solutions/ai
 * - Full mouse, touch, keyboard (Enter/Space/Tab/Escape), and outside-click support
 * - Zero fake chatbot input or fake operational AI claims
 */
export function FloatingQuickActions() {
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef<HTMLElement | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)

  const handleClose = () => {
    setIsOpen(false)
    triggerRef.current?.focus()
  }

  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setIsOpen(false)
        triggerRef.current?.focus()
      }
    }

    const handlePointerDownOutside = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    document.addEventListener('pointerdown', handlePointerDownOutside)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('pointerdown', handlePointerDownOutside)
    }
  }, [isOpen])

  return (
    <aside
      ref={containerRef}
      aria-label="Tiện ích nông nghiệp số"
      className="fixed right-4 sm:right-6 bottom-4 sm:bottom-6 z-40 flex flex-col items-end select-none"
    >
      {/* Expanded Roadmap Status Panel */}
      {isOpen && (
        <div
          id="floating-quick-actions-panel"
          role="dialog"
          aria-modal="false"
          aria-label="Trạng thái tiện ích nông nghiệp số"
          className="mb-2.5 w-[288px] sm:w-[300px] max-w-[calc(100vw-2rem)] rounded-2xl bg-white border border-stone-200/95 shadow-xl p-3.5 text-stone-900"
        >
          <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-stone-100">
            <span className="font-heading font-bold text-xs uppercase tracking-wider text-[#063D2C]">
              Tiện ích nông nghiệp số
            </span>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Đóng bảng tiện ích"
              className="w-7 h-7 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-100 flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#087F5B]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-2">
            {/* Meka AI — trợ lý hỗ trợ tham khảo (liên kết tới /farming-solutions/ai) */}
            <Link
              to="/farming-solutions/ai"
              onClick={() => setIsOpen(false)}
              className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-[#F8FAF6] hover:bg-[#EAF4EC]/70 border border-stone-200/75 hover:border-[#087F5B]/35 transition-colors focus-visible:outline-2 focus-visible:outline-[#087F5B]"
            >
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-[#EAF4EC] text-[#087F5B] flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                </div>
                <span className="font-heading font-bold text-xs sm:text-[13px] text-stone-900 truncate">
                  Meka AI
                </span>
              </div>
              <span className="text-[10px] font-semibold text-[#087F5B] bg-[#EAF4EC] border border-emerald-200/80 px-2 py-0.5 rounded-full shrink-0 whitespace-nowrap">
                Trợ lý tham khảo
              </span>
            </Link>
          </div>

          <p className="mt-2.5 text-[11px] text-stone-500 leading-snug">
            Trợ lý hỏi đáp kỹ thuật cây trồng dạng tham khảo dựa trên tài liệu đã thẩm định trên MEKAGREEN.
          </p>
        </div>
      )}

      {/* Single Compact Circular Toggle Button */}
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-controls="floating-quick-actions-panel"
        aria-label={isOpen ? 'Thu gọn tiện ích nông nghiệp số' : 'Mở tiện ích nông nghiệp số'}
        title="Tiện ích nông nghiệp số MEKAGREEN"
        className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-gradient-to-br from-[#087F5B] to-[#063D2C] hover:from-[#099268] hover:to-[#074d38] text-white flex items-center justify-center shadow-md border border-emerald-300/40 cursor-pointer transition-[transform,box-shadow] active:scale-95 focus-visible:outline-2 focus-visible:outline-[#087F5B] focus-visible:outline-offset-2"
      >
        {isOpen ? (
          <X className="w-5 h-5 stroke-[2.2] text-white" aria-hidden="true" />
        ) : (
          <Sprout className="w-5 h-5 stroke-[2.2] text-white" aria-hidden="true" />
        )}
      </button>
    </aside>
  )
}

export default FloatingQuickActions
