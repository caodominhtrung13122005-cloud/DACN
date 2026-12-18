import { ChevronRight, Home, MapPin } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { WorkspacePageHeaderProps } from './types'

export function WorkspacePageHeader({
  breadcrumbs,
  title,
  description,
  regionBadge = 'Nam Bộ (ĐBSCL & Đông Nam Bộ)',
  statusBadge,
  primaryAction,
  secondaryActions,
  metadata,
  className = '',
}: WorkspacePageHeaderProps) {
  return (
    <header
      className={`border-b border-stone-200/80 bg-white/80 backdrop-blur-sm px-4 sm:px-6 lg:px-8 py-5 sm:py-6 transition-all ${className}`}
    >
      <div className="max-w-7xl xl:max-w-[1380px] 2xl:max-w-[1440px] mx-auto space-y-4">
        {/* Breadcrumb Navigation */}
        {breadcrumbs && breadcrumbs.length > 0 && (
          <nav aria-label="Đường dẫn điều hướng" className="text-xs text-slate-500 py-0.5">
            <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
              <li className="flex items-center">
                <Link
                  to="/"
                  className="flex items-center gap-1 hover:text-emerald-700 transition-colors focus-visible:outline-2 focus-visible:outline-emerald-600 rounded px-1 py-0.5"
                >
                  <Home className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="sr-only sm:not-sr-only">Trang chủ</span>
                </Link>
              </li>
              {breadcrumbs.map((crumb, idx) => {
                const isLast = idx === breadcrumbs.length - 1 || crumb.current
                const isInternalRoute = Boolean(crumb.href && crumb.href.startsWith('/'))
                return (
                  <li key={idx} className="flex items-center gap-x-1.5">
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                    {isLast ? (
                      <span className="font-medium text-slate-900" aria-current="page">
                        {crumb.label}
                      </span>
                    ) : crumb.href && isInternalRoute ? (
                      <Link
                        to={crumb.href}
                        className="hover:text-emerald-700 transition-colors focus-visible:outline-2 focus-visible:outline-emerald-600 rounded px-1 py-0.5"
                      >
                        {crumb.label}
                      </Link>
                    ) : crumb.href ? (
                      <a
                        href={crumb.href}
                        className="hover:text-emerald-700 transition-colors focus-visible:outline-2 focus-visible:outline-emerald-600 rounded px-1 py-0.5"
                      >
                        {crumb.label}
                      </a>
                    ) : (
                      <span>{crumb.label}</span>
                    )}
                  </li>
                )
              })}
            </ol>
          </nav>
        )}

        {/* Title, Badges & Actions */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {regionBadge && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200/80">
                  <MapPin className="w-3 h-3 text-emerald-600 shrink-0" aria-hidden="true" />
                  <span>{regionBadge}</span>
                </span>
              )}
              {statusBadge}
            </div>

            <h1 className="text-2xl sm:text-3xl font-heading font-bold text-slate-900 tracking-tight leading-tight">
              {title}
            </h1>

            {description && (
              <p className="text-sm sm:text-base text-slate-600 max-w-3xl leading-relaxed">
                {description}
              </p>
            )}
          </div>

          {/* Action Slots */}
          {(primaryAction || secondaryActions) && (
            <div className="flex flex-wrap items-center gap-2.5 shrink-0 pt-1 lg:pt-0">
              {secondaryActions}
              {primaryAction}
            </div>
          )}
        </div>

        {/* Optional Metadata Row */}
        {metadata && (
          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-4 text-xs text-slate-500">
            {metadata}
          </div>
        )}
      </div>
    </header>
  )
}

export default WorkspacePageHeader

