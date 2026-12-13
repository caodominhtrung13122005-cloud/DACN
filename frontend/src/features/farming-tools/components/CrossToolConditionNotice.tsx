import { AlertTriangle, CheckCircle2, Info, RefreshCw, Sparkles } from 'lucide-react'
import type { WorkspaceConditionNotice } from '../workspaceState'

interface CrossToolConditionNoticeProps {
  notice: WorkspaceConditionNotice
  onGoToCondition: () => void
  onAskMekaAi?: () => void
}

/**
 * Compact, non-blocking cross-tool status strip rendered inside Planting Design & Season Planner
 * whenever Soil & Water check has a measurement (safe, warning, danger, insufficient data, or needs recheck).
 */
export function CrossToolConditionNotice({
  notice,
  onGoToCondition,
  onAskMekaAi,
}: CrossToolConditionNoticeProps) {
  if (!notice.bannerTitle || !notice.bannerMessage) {
    return null
  }

  const isSafe = notice.tone === 'safe'
  const isDanger = notice.tone === 'danger'
  const isWarning = notice.tone === 'warning' || notice.tone === 'recheck'
  const isInsufficient = notice.tone === 'insufficient'

  const containerClass = isSafe
    ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#14532D]'
    : isDanger
      ? 'bg-[#FEF2F2] border-[#FECACA] text-[#7F1D1D]'
      : isWarning
        ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#78350F]'
        : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#334155]'

  const iconClass = isSafe
    ? 'text-[#16A34A]'
    : isDanger
      ? 'text-[#DC2626]'
      : isWarning
        ? 'text-[#D97706]'
        : 'text-[#475569]'

  return (
    <div
      role={isDanger || isWarning ? 'alert' : 'status'}
      data-testid="cross-tool-condition-notice"
      data-tone={notice.tone}
      className={`rounded-xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${containerClass}`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        {isSafe ? (
          <CheckCircle2 className={`w-4 h-4 shrink-0 mt-0.5 ${iconClass}`} aria-hidden="true" />
        ) : isInsufficient ? (
          <Info className={`w-4 h-4 shrink-0 mt-0.5 ${iconClass}`} aria-hidden="true" />
        ) : notice.tone === 'recheck' ? (
          <RefreshCw className={`w-4 h-4 shrink-0 mt-0.5 ${iconClass}`} aria-hidden="true" />
        ) : (
          <AlertTriangle className={`w-4 h-4 shrink-0 mt-0.5 ${iconClass}`} aria-hidden="true" />
        )}
        <div className="min-w-0 text-xs sm:text-[13px] leading-relaxed">
          <strong className="font-bold block">{notice.bannerTitle}</strong>
          <span>{notice.bannerMessage}</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onGoToCondition}
          className="min-h-[34px] px-3 py-1.5 rounded-lg bg-white border border-black/10 hover:bg-black/5 text-xs font-semibold text-[#0F172A] transition-colors cursor-pointer"
        >
          {isSafe ? 'Xem lại số đo' : notice.tone === 'recheck' ? 'Đánh giá lại' : 'Kiểm tra lại'}
        </button>
        {!isSafe && notice.isValidForAi && onAskMekaAi && (
          <button
            type="button"
            onClick={onAskMekaAi}
            className="min-h-[34px] px-3 py-1.5 rounded-lg bg-[#087F5B] hover:bg-[#06694B] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Hỏi Meka AI</span>
          </button>
        )}
      </div>
    </div>
  )
}

export default CrossToolConditionNotice
