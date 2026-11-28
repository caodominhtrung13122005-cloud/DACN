import { useState } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  RotateCcw,
  Sprout,
  X,
} from 'lucide-react'
import type {
  StatusType,
  WorkspaceEmptyStateProps,
  WorkspaceErrorStateProps,
  WorkspaceInlineNotificationProps,
  WorkspaceLoadingSkeletonProps,
  WorkspaceStatusIndicatorProps,
} from './types'

// ============================================================================
// 1. WorkspaceEmptyState
// ============================================================================

export function WorkspaceEmptyState({
  title,
  description,
  icon,
  action,
  className = '',
}: WorkspaceEmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center p-8 sm:p-12 border-2 border-dashed border-stone-200/90 rounded-2xl bg-stone-50/50 ${className}`}
    >
      <div className="mb-4 p-3.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/70 flex items-center justify-center">
        {icon || <Sprout className="w-8 h-8 stroke-[1.6]" aria-hidden="true" />}
      </div>
      <h3 className="font-heading font-semibold text-slate-900 text-base sm:text-lg">
        {title}
      </h3>
      {description && (
        <p className="text-xs sm:text-sm text-slate-500 mt-1.5 max-w-md leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

// ============================================================================
// 2. WorkspaceLoadingSkeleton
// ============================================================================

export function WorkspaceLoadingSkeleton({
  variant = 'card',
  count = 3,
  className = '',
}: WorkspaceLoadingSkeletonProps) {
  if (variant === 'kpi') {
    return (
      <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 ${className}`}>
        {Array.from({ length: count }).map((_, i) => (
          <div key={i} className="p-4 sm:p-5 rounded-xl border border-slate-200 bg-white space-y-3 animate-pulse">
            <div className="flex items-center justify-between">
              <div className="h-4 bg-slate-200 rounded w-1/2" />
              <div className="w-8 h-8 rounded-lg bg-slate-100" />
            </div>
            <div className="h-7 bg-slate-200 rounded w-2/3" />
            <div className="h-3 bg-slate-100 rounded w-3/4" />
          </div>
        ))}
      </div>
    )
  }

  if (variant === 'table-rows') {
    return (
      <div className={`border border-slate-200 rounded-xl overflow-hidden bg-white ${className}`}>
        <div className="h-11 bg-slate-50 border-b border-slate-200" />
        <div className="divide-y divide-slate-100">
          {Array.from({ length: count }).map((_, i) => (
            <div key={i} className="h-14 px-4 flex items-center gap-4 animate-pulse">
              <div className="h-4 bg-slate-200 rounded w-1/4" />
              <div className="h-4 bg-slate-200 rounded w-1/3" />
              <div className="h-4 bg-slate-200 rounded w-1/5" />
              <div className="h-4 bg-slate-200 rounded w-1/6 ml-auto" />
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (variant === 'detail-panel') {
    return (
      <div className={`space-y-4 animate-pulse ${className}`}>
        <div className="h-6 bg-slate-200 rounded w-2/3" />
        <div className="h-4 bg-slate-100 rounded w-1/2" />
        <div className="space-y-2 pt-4">
          <div className="h-20 bg-slate-100 rounded-lg" />
          <div className="h-20 bg-slate-100 rounded-lg" />
          <div className="h-20 bg-slate-100 rounded-lg" />
        </div>
      </div>
    )
  }

  // Default: Card
  return (
    <div className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 ${className}`}>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="p-5 rounded-xl border border-slate-200 bg-white space-y-3 animate-pulse">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-slate-200 shrink-0" />
            <div className="space-y-1.5 flex-1">
              <div className="h-4 bg-slate-200 rounded w-3/4" />
              <div className="h-3 bg-slate-100 rounded w-1/2" />
            </div>
          </div>
          <div className="space-y-2 pt-2">
            <div className="h-3 bg-slate-100 rounded w-full" />
            <div className="h-3 bg-slate-100 rounded w-5/6" />
          </div>
        </div>
      ))}
    </div>
  )
}

// ============================================================================
// 3. WorkspaceErrorState
// ============================================================================

export function WorkspaceErrorState({
  title = 'Đã xảy ra sự cố',
  message,
  onRetry,
  retryLabel = 'Thử lại',
  technicalError,
  className = '',
}: WorkspaceErrorStateProps) {
  const [showTechnical, setShowTechnical] = useState(false)

  return (
    <div
      role="alert"
      className={`p-5 sm:p-6 rounded-2xl border border-red-200 bg-red-50/50 space-y-3.5 text-left ${className}`}
    >
      <div className="flex items-start gap-3.5">
        <div className="p-2.5 rounded-full bg-red-100 text-red-700 shrink-0 mt-0.5">
          <AlertCircle className="w-5 h-5" aria-hidden="true" />
        </div>
        <div className="space-y-1 flex-1 min-w-0">
          <h4 className="font-heading font-semibold text-red-900 text-base">
            {title}
          </h4>
          <div className="text-xs sm:text-sm text-red-800 leading-relaxed">
            {message}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-1 pl-11">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700 active:bg-red-800 focus-visible:outline-2 focus-visible:outline-red-600 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{retryLabel}</span>
          </button>
        )}

        {technicalError && (
          <button
            type="button"
            onClick={() => setShowTechnical(!showTechnical)}
            className="inline-flex items-center gap-1 text-xs text-red-700 hover:text-red-900 font-medium cursor-pointer"
          >
            <span>{showTechnical ? 'Ẩn chi tiết kỹ thuật' : 'Xem chi tiết kỹ thuật'}</span>
            {showTechnical ? (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      {showTechnical && technicalError && (
        <div className="mt-2 pl-11">
          <pre className="p-3 bg-red-900/90 text-red-100 rounded-lg text-[11px] font-mono overflow-x-auto whitespace-pre-wrap">
            {technicalError}
          </pre>
        </div>
      )}
    </div>
  )
}

// ============================================================================
// 4. WorkspaceStatusIndicator
// ============================================================================

const statusStyleConfig: Record<
  StatusType,
  { bg: string; text: string; border: string; dot: string }
> = {
  active: {
    bg: 'bg-emerald-50',
    text: 'text-emerald-800',
    border: 'border-emerald-200',
    dot: 'bg-emerald-600',
  },
  draft: {
    bg: 'bg-slate-100',
    text: 'text-slate-700',
    border: 'border-slate-200',
    dot: 'bg-slate-400',
  },
  pending: {
    bg: 'bg-amber-50',
    text: 'text-amber-800',
    border: 'border-amber-200',
    dot: 'bg-amber-500',
  },
  warning: {
    bg: 'bg-orange-50',
    text: 'text-orange-800',
    border: 'border-orange-200',
    dot: 'bg-orange-500',
  },
  error: {
    bg: 'bg-red-50',
    text: 'text-red-800',
    border: 'border-red-200',
    dot: 'bg-red-600',
  },
  info: {
    bg: 'bg-sky-50',
    text: 'text-sky-800',
    border: 'border-sky-200',
    dot: 'bg-sky-600',
  },
  planned: {
    bg: 'bg-purple-50',
    text: 'text-purple-800',
    border: 'border-purple-200',
    dot: 'bg-purple-600',
  },
}

export function WorkspaceStatusIndicator({
  status,
  label,
  size = 'md',
  showDot = true,
  className = '',
}: WorkspaceStatusIndicatorProps) {
  const config = statusStyleConfig[status] || statusStyleConfig.draft
  const sizeClasses =
    size === 'sm' ? 'px-2 py-0.5 text-[11px] gap-1' : 'px-2.5 py-1 text-xs gap-1.5'

  return (
    <span
      className={`inline-flex items-center font-medium border rounded-full select-none ${config.bg} ${config.text} ${config.border} ${sizeClasses} ${className}`}
    >
      {showDot && (
        <span
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${config.dot}`}
          aria-hidden="true"
        />
      )}
      <span>{label}</span>
    </span>
  )
}

// ============================================================================
// 5. WorkspaceInlineNotification
// ============================================================================

const notificationStyles = {
  info: {
    bg: 'bg-sky-50 text-sky-900 border-sky-200',
    icon: <Info className="w-5 h-5 text-sky-600" aria-hidden="true" />,
  },
  success: {
    bg: 'bg-emerald-50 text-emerald-900 border-emerald-200',
    icon: <CheckCircle2 className="w-5 h-5 text-emerald-600" aria-hidden="true" />,
  },
  warning: {
    bg: 'bg-amber-50 text-amber-900 border-amber-200',
    icon: <AlertTriangle className="w-5 h-5 text-amber-600" aria-hidden="true" />,
  },
  error: {
    bg: 'bg-red-50 text-red-900 border-red-200',
    icon: <AlertCircle className="w-5 h-5 text-red-600" aria-hidden="true" />,
  },
}

export function WorkspaceInlineNotification({
  variant = 'info',
  title,
  message,
  onDismiss,
  action,
  className = '',
}: WorkspaceInlineNotificationProps) {
  const config = notificationStyles[variant]

  return (
    <div
      role="alert"
      className={`p-4 rounded-xl border flex items-start gap-3 transition-all ${config.bg} ${className}`}
    >
      <div className="shrink-0 mt-0.5">{config.icon}</div>
      <div className="flex-1 min-w-0 space-y-0.5">
        {title && <h5 className="font-semibold text-xs sm:text-sm leading-snug">{title}</h5>}
        <div className="text-xs sm:text-sm opacity-90 leading-relaxed">{message}</div>
        {action && <div className="pt-2">{action}</div>}
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Đóng thông báo"
          className="text-slate-400 hover:text-slate-700 rounded-md p-1 transition-colors shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

