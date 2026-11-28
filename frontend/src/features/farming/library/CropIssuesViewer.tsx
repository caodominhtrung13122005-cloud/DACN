import { useState } from 'react'
import {
  AlertTriangle,
  Bug,
  ChevronDown,
  ChevronUp,
  Droplets,
  Layers,
  ShieldCheck,
  Stethoscope,
  Thermometer,
} from 'lucide-react'
import type { PlantIssue, PlantIssueType, PublicPlantIssue } from '../types'

export interface CropIssuesViewerProps {
  issues: Array<PlantIssue | PublicPlantIssue>
  cropName?: string
  className?: string
}

const issueTypeLabels: Record<PlantIssueType, { label: string; icon: typeof Bug; color: string }> = {
  pest: { label: 'Sâu hại', icon: Bug, color: 'bg-amber-50 text-amber-800 border-amber-200' },
  disease: { label: 'Bệnh hại', icon: Stethoscope, color: 'bg-rose-50 text-rose-800 border-rose-200' },
  soil_root: { label: 'Đất & rễ', icon: Layers, color: 'bg-stone-100 text-stone-800 border-stone-200' },
  water: { label: 'Nước tưới & Mặn', icon: Droplets, color: 'bg-sky-50 text-sky-800 border-sky-200' },
  nutrition: { label: 'Dinh dưỡng', icon: AlertTriangle, color: 'bg-teal-50 text-teal-800 border-teal-200' },
  growth: { label: 'Sinh trưởng', icon: AlertTriangle, color: 'bg-purple-50 text-purple-800 border-purple-200' },
  weather: { label: 'Thời tiết', icon: Thermometer, color: 'bg-orange-50 text-orange-800 border-orange-200' },
  harvest_storage: { label: 'Bảo quản', icon: ShieldCheck, color: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
}

export function CropIssuesViewer({
  issues,
  cropName,
  className = '',
}: CropIssuesViewerProps) {
  const [activeType, setActiveType] = useState<PlantIssueType | 'all'>('all')
  const [expandedIssueIds, setExpandedIssueIds] = useState<Record<string, boolean>>({})

  const toggleExpand = (id: string) => {
    setExpandedIssueIds((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  const filteredIssues = issues.filter(
    (issue) => activeType === 'all' || issue.issueType === activeType
  )

  if (!issues || issues.length === 0) {
    return (
      <div className="p-6 border border-dashed border-stone-200 rounded-xl bg-stone-50 text-center text-xs text-slate-500">
        Chưa có dữ liệu sâu bệnh hại phổ biến được phê duyệt cho cây {cropName || 'này'}.
      </div>
    )
  }

  return (
    <div className={`space-y-4 ${className}`} aria-label={cropName ? `Sâu bệnh hại ${cropName}` : undefined}>
      {/* Category Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1">
        <button
          type="button"
          onClick={() => setActiveType('all')}
          className={`px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors border ${
            activeType === 'all'
              ? 'bg-emerald-700 text-white border-emerald-700 font-semibold shadow-xs'
              : 'bg-white text-slate-700 border-stone-200 hover:bg-stone-50'
          }`}
        >
          Tất cả ({issues.length})
        </button>

        {(['pest', 'disease', 'soil_root', 'water', 'nutrition'] as PlantIssueType[]).map((type) => {
          const count = issues.filter((i) => i.issueType === type).length
          if (count === 0) return null

          const config = issueTypeLabels[type]
          const isSelected = activeType === type

          return (
            <button
              key={type}
              type="button"
              onClick={() => setActiveType(type)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors border flex items-center gap-1.5 ${
                isSelected
                  ? 'bg-emerald-700 text-white border-emerald-700 font-semibold shadow-xs'
                  : 'bg-white text-slate-700 border-stone-200 hover:bg-stone-50'
              }`}
            >
              <span>{config.label}</span>
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${isSelected ? 'bg-emerald-900 text-white' : 'bg-stone-100 text-slate-600'}`}>
                {count}
              </span>
            </button>
          )
        })}
      </div>

      {/* Issues Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredIssues.map((issue) => {
          const isExpanded = Boolean(expandedIssueIds[issue.id])
          const typeConfig = issueTypeLabels[issue.issueType] || issueTypeLabels.disease
          const Icon = typeConfig.icon

          return (
            <div
              key={issue.id}
              className="p-5 rounded-2xl border border-stone-200/90 bg-white shadow-xs space-y-3.5 hover:border-emerald-300 transition-all"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${typeConfig.color}`}>
                      <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>{typeConfig.label}</span>
                    </span>
                  </div>

                  <h4 className="font-heading font-bold text-slate-900 text-base leading-snug">
                    {issue.name}
                  </h4>
                  {issue.scientificName && (
                    <p className="text-xs italic text-slate-500 font-serif">
                      {issue.scientificName}
                    </p>
                  )}
                </div>
              </div>

              {/* Symptoms Preview */}
              {issue.symptoms && issue.symptoms.length > 0 && (
                <div className="space-y-1.5 text-xs text-slate-700">
                  <span className="font-semibold text-slate-900 block">Triệu chứng nhận diện:</span>
                  <ul className="space-y-1">
                    {issue.symptoms.slice(0, 3).map((sym, sIdx) => (
                      <li key={sIdx} className="flex items-start gap-1.5 leading-relaxed text-slate-600">
                        <span className="text-rose-500 font-bold">•</span>
                        <span>{sym}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Prevention Measures (Always visible preview) */}
              {issue.preventionMeasures && issue.preventionMeasures.length > 0 && (
                <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200/70 text-xs text-emerald-950 space-y-1">
                  <span className="font-semibold block flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                    <span>Phòng ngừa an toàn sinh học:</span>
                  </span>
                  <div className="leading-relaxed">
                    {issue.preventionMeasures[0]}
                  </div>
                </div>
              )}

              {/* Expandable Details (Causes, Favorable conditions, Handling) */}
              {isExpanded && (
                <div className="pt-2 border-t border-stone-100 space-y-3 text-xs text-slate-700 animate-in fade-in duration-150">
                  {issue.favorableConditions && issue.favorableConditions.length > 0 && (
                    <div>
                      <span className="font-semibold text-slate-900 block mb-1">
                        Điều kiện phát sinh tại Nam Bộ:
                      </span>
                      <ul className="list-disc list-inside space-y-0.5 text-slate-600 pl-1">
                        {issue.favorableConditions.map((cond, cIdx) => (
                          <li key={cIdx}>{cond}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {issue.handlingGuidance && issue.handlingGuidance.length > 0 && (
                    <div className="p-3 rounded-xl bg-amber-50/60 border border-amber-200/70 text-amber-950 space-y-1">
                      <span className="font-semibold block">Khuyến cáo xử lý:</span>
                      <ul className="list-disc list-inside space-y-0.5 pl-1">
                        {issue.handlingGuidance.map((guide, gIdx) => (
                          <li key={gIdx}>{guide}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Toggle Button */}
              <button
                type="button"
                onClick={() => toggleExpand(issue.id)}
                className="w-full pt-2 flex items-center justify-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-900 transition-colors cursor-pointer border-t border-stone-100"
              >
                <span>{isExpanded ? 'Thu gọn chi tiết' : 'Xem chi tiết xử lý'}</span>
                {isExpanded ? (
                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default CropIssuesViewer
