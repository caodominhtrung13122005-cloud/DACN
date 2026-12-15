import { ArrowLeft } from 'lucide-react'
import type { FarmingToolKey } from './FarmingToolsBanner'
import type {
  DerivedWorkspaceOverview,
  WorkspaceStatusTone,
} from '../workspaceState'

const TOOLBAR_ITEMS: Array<{
  key: FarmingToolKey
  label: string
}> = [
  { key: 'design', label: 'Thiết kế vườn' },
  { key: 'season', label: 'Lịch mùa vụ' },
  { key: 'condition', label: 'Đất & nước' },
]

interface FarmingToolsWorkspaceToolbarProps {
  activeTool: FarmingToolKey
  overview?: DerivedWorkspaceOverview
  activeAreaName?: string | null
  cropName?: string
  onBackToOverview: () => void
  onSelectTool: (tool: FarmingToolKey) => void
}

function getToneDotClass(tone: WorkspaceStatusTone, isActive: boolean): string {
  if (isActive) {
    if (tone === 'danger') return 'bg-[#FCA5A5]'
    if (tone === 'warning' || tone === 'recheck') return 'bg-[#FDE047]'
    if (tone === 'safe') return 'bg-[#86EFAC]'
    return 'bg-white/60'
  }
  if (tone === 'danger') return 'bg-[#DC2626]'
  if (tone === 'warning' || tone === 'recheck') return 'bg-[#D97706]'
  if (tone === 'safe') return 'bg-[#16A34A]'
  if (tone === 'insufficient') return 'bg-[#64748B]'
  return 'bg-[#CBD5E1]'
}

function getToneTextClass(tone: WorkspaceStatusTone, isActive: boolean): string {
  if (isActive) {
    return 'text-white/90'
  }
  if (tone === 'danger') return 'text-[#B91C1C]'
  if (tone === 'warning' || tone === 'recheck') return 'text-[#B45309]'
  if (tone === 'safe') return 'text-[#15803D]'
  return 'text-[#64748B]'
}

/**
 * Minimalist Integrated Workspace Navigation & Status Stepper:
 * - Left: subtle "← Công cụ nông vụ" back link (+ concise active orchard/crop cue).
 * - Right: 3 compact status-aware tabs ("Đất & nước" · "Tính số cây" · "Lịch mùa vụ")
 *   showing live workspace summary (no duplicate bars or decorative cards).
 * - Mobile 390px: 3 equal-width buttons with short, non-wrapping status text and zero overflow.
 */
export function FarmingToolsWorkspaceToolbar({
  activeTool,
  overview,
  activeAreaName,
  onBackToOverview,
  onSelectTool,
}: FarmingToolsWorkspaceToolbarProps) {
  const getItemStatus = (key: FarmingToolKey): { tone: WorkspaceStatusTone; text: string } => {
    if (!overview) return { tone: 'neutral', text: '' }
    if (key === 'condition') {
      return {
        tone: overview.condition.tone,
        text: overview.condition.shortLabel,
      }
    }
    if (key === 'design') {
      return {
        tone: overview.planting.hasValidResult ? 'safe' : 'neutral',
        text: overview.planting.shortLabel,
      }
    }
    return {
      tone: overview.season.hasPlan ? 'safe' : 'neutral',
      text: overview.season.shortLabel,
    }
  }

  return (
    <header
      aria-label="Thanh chuyển công cụ và tóm tắt phiên làm việc"
      className="farming-tools-no-print flex flex-col md:flex-row md:items-center md:justify-between gap-2.5 pb-1"
    >
      <div className="flex flex-wrap items-center gap-2 min-w-0">
        <button
          type="button"
          onClick={onBackToOverview}
          className="min-h-[40px] px-1 py-1.5 text-[15px] font-medium text-[#475569] hover:text-[#063D2C] inline-flex items-center gap-1.5 self-start transition-colors cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Trung tâm nông vụ</span>
        </button>
        {activeAreaName && (
          <span className="text-xs font-semibold text-[#065F46] bg-[#E8F5EC] border border-[#CBEAD5] px-2.5 py-1 rounded-full truncate max-w-[220px]">
            Vườn: {activeAreaName}
          </span>
        )}
      </div>

      <nav
        aria-label="Chuyển nhanh giữa 3 công cụ"
        className="grid grid-cols-3 gap-1.5 sm:gap-2 w-full md:w-auto"
      >
        {TOOLBAR_ITEMS.map((item) => {
          const isActive = activeTool === item.key
          const status = getItemStatus(item.key)
          return (
            <button
              key={item.key}
              type="button"
              data-testid={`tool-tab-${item.key}`}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onSelectTool(item.key)}
              className={`min-h-[54px] px-1.5 sm:px-3.5 py-1.5 rounded-xl border text-center sm:text-left flex flex-col items-center sm:items-start justify-center min-w-0 transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#166534] border-[#166534] text-white shadow-[0_2px_8px_rgba(22,101,52,0.18)]'
                  : 'bg-white border-[#DCEAE1] text-[#334155] hover:bg-[#F3FAF6] hover:border-[#087F5B]/50 hover:text-[#063D2C]'
              }`}
            >
              <span className="text-[13px] sm:text-sm font-bold leading-tight whitespace-nowrap">
                {item.label}
              </span>
              {status.text && (
                <span
                  data-testid={`tool-tab-status-${item.key}`}
                  className={`mt-0.5 inline-flex items-center gap-1 text-[12px] sm:text-[12.5px] font-medium leading-tight max-w-full ${getToneTextClass(
                    status.tone,
                    isActive
                  )}`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${getToneDotClass(
                      status.tone,
                      isActive
                    )}`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{status.text}</span>
                </span>
              )}
            </button>
          )
        })}
      </nav>
    </header>
  )
}

export default FarmingToolsWorkspaceToolbar
