import { useRef, type KeyboardEvent } from 'react'
import type { WorkspaceTabsProps } from './types'

export function WorkspaceTabs({
  tabs,
  activeTab,
  onTabChange,
  variant = 'underline',
  size = 'md',
  className = '',
}: WorkspaceTabsProps) {
  const tablistRef = useRef<HTMLDivElement>(null)

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const container = tablistRef.current
    if (!container) return

    const triggers = Array.from(
      container.querySelectorAll<HTMLButtonElement>('[role="tab"]:not([disabled])')
    )
    if (triggers.length === 0) return

    const currentIndex = triggers.findIndex((el) => el.getAttribute('data-tab-id') === activeTab)
    if (currentIndex === -1) return

    let nextIndex = currentIndex

    if (e.key === 'ArrowRight') {
      e.preventDefault()
      nextIndex = (currentIndex + 1) % triggers.length
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      nextIndex = (currentIndex - 1 + triggers.length) % triggers.length
    } else if (e.key === 'Home') {
      e.preventDefault()
      nextIndex = 0
    } else if (e.key === 'End') {
      e.preventDefault()
      nextIndex = triggers.length - 1
    }

    if (nextIndex !== currentIndex) {
      const nextTab = triggers[nextIndex]
      const tabId = nextTab.getAttribute('data-tab-id')
      if (tabId) {
        onTabChange(tabId)
        nextTab.focus()
      }
    }
  }

  const sizeClasses = size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-xs sm:text-sm'

  return (
    <div
      ref={tablistRef}
      role="tablist"
      onKeyDown={handleKeyDown}
      className={`flex items-center overflow-x-auto overflow-y-hidden [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden ${
        variant === 'segmented'
          ? 'p-1 rounded-xl bg-slate-100 border border-slate-200'
          : variant === 'underline'
          ? 'border-b border-stone-200/80 gap-1 sm:gap-2 pt-1'
          : 'gap-1.5 sm:gap-2 py-1'
      } ${className}`}
    >
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id

        let variantStyle = ''
        if (variant === 'segmented') {
          variantStyle = isActive
            ? 'bg-white text-emerald-800 font-semibold shadow-xs rounded-lg'
            : 'text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-200/60'
        } else if (variant === 'underline') {
          variantStyle = isActive
            ? 'border-b-2 border-emerald-700 text-emerald-800 font-semibold'
            : 'border-b-2 border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
        } else {
          // pills
          variantStyle = isActive
            ? 'bg-emerald-700 text-white font-medium shadow-xs rounded-full'
            : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-300 rounded-full'
        }

        return (
          <button
            key={tab.id}
            role="tab"
            type="button"
            data-tab-id={tab.id}
            disabled={tab.disabled}
            aria-selected={isActive}
            aria-controls={`panel-${tab.id}`}
            id={`tab-${tab.id}`}
            tabIndex={isActive ? 0 : -1}
            onClick={() => onTabChange(tab.id)}
            className={`inline-flex items-center gap-2 shrink-0 transition-all cursor-pointer font-medium select-none focus-visible:outline-2 focus-visible:outline-emerald-600 disabled:opacity-50 disabled:cursor-not-allowed ${sizeClasses} ${variantStyle}`}
          >
            {tab.icon && <span className="shrink-0">{tab.icon}</span>}
            <span>{tab.label}</span>
            {tab.badge !== undefined && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold leading-none ${
                  isActive
                    ? variant === 'pills'
                      ? 'bg-emerald-800 text-emerald-100'
                      : 'bg-emerald-100 text-emerald-800'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {tab.badge}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

export default WorkspaceTabs

