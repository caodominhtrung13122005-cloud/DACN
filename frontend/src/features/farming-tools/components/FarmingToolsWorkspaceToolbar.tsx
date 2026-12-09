import { ArrowLeft } from 'lucide-react'
import type { FarmingToolKey } from './FarmingToolsBanner'

const TOOLBAR_ITEMS: Array<{
  key: FarmingToolKey
  label: string
}> = [
  { key: 'design', label: 'Tính số cây' },
  { key: 'season', label: 'Lịch mùa vụ' },
  { key: 'condition', label: 'Đất & nước' },
]

interface FarmingToolsWorkspaceToolbarProps {
  activeTool: FarmingToolKey
  catalogCropSlug?: string
  cropName?: string
  showCropButton?: boolean
  onBackToOverview: () => void
  onSelectTool: (tool: FarmingToolKey) => void
  onOpenCropPicker?: () => void
}

/**
 * Flat, Minimalist Top Bar inside all 3 tools matching the Owner's basic reference layout:
 * - Left: subtle "← Công cụ nông vụ" back link (no heavy outer box).
 * - Right: 3 compact pill tabs ("Tính số cây" · "Lịch mùa vụ" · "Đất & nước").
 */
export function FarmingToolsWorkspaceToolbar({
  activeTool,
  onBackToOverview,
  onSelectTool,
}: FarmingToolsWorkspaceToolbarProps) {
  return (
    <header
      aria-label="Thanh chuyển công cụ nông vụ"
      className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pb-1"
    >
      <button
        type="button"
        onClick={onBackToOverview}
        className="min-h-[40px] px-1 py-1.5 text-[15px] font-medium text-[#475569] hover:text-[#063D2C] inline-flex items-center gap-1.5 self-start transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>Công cụ nông vụ</span>
      </button>

      <nav
        aria-label="Chuyển nhanh giữa 3 công cụ"
        className="grid grid-cols-3 sm:flex sm:items-center gap-1.5"
      >
        {TOOLBAR_ITEMS.map((item) => {
          const isActive = activeTool === item.key
          return (
            <button
              key={item.key}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onSelectTool(item.key)}
              className={`min-h-[42px] px-3.5 py-2 rounded-lg text-sm sm:text-[15px] font-semibold inline-flex items-center justify-center whitespace-nowrap transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#166534] text-white'
                  : 'text-[#334155] hover:bg-[#EAF4EE] hover:text-[#063D2C]'
              }`}
            >
              {item.label}
            </button>
          )
        })}
      </nav>
    </header>
  )
}

export default FarmingToolsWorkspaceToolbar
