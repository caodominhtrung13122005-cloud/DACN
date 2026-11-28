import { useState } from 'react'
import { AlertCircle, CheckCircle2, Clock } from 'lucide-react'
import type { GrowthStage } from '../types'

export interface GrowthStageTimelineProps {
  stages: GrowthStage[]
  issueNameMap?: Record<string, string>
  selectedStageId?: string
  onSelectStage?: (stageId: string) => void
  className?: string
}

export function GrowthStageTimeline({
  stages,
  issueNameMap = {},
  selectedStageId: controlledStageId,
  onSelectStage,
  className = '',
}: GrowthStageTimelineProps) {
  const [internalStageId, setInternalStageId] = useState<string>(
    stages[0]?.id || ''
  )

  const activeStageId = controlledStageId || internalStageId
  const activeIndex = stages.findIndex((s) => s.id === activeStageId)
  const currentStage = stages[activeIndex >= 0 ? activeIndex : 0]

  const handleStageClick = (stageId: string) => {
    setInternalStageId(stageId)
    onSelectStage?.(stageId)
  }

  if (!stages || stages.length === 0) {
    return (
      <div className="p-5 border border-dashed border-stone-200 rounded-xl bg-stone-50 text-center text-xs text-slate-500">
        Chưa có dữ liệu giai đoạn sinh trưởng cho cây trồng này.
      </div>
    )
  }

  return (
    <div className={`space-y-6 ${className}`}>
      {/* ==================================================================== */}
      {/* 1. TIMELINE NAVIGATION (DESKTOP: HORIZONTAL / MOBILE: VERTICAL)      */}
      {/* ==================================================================== */}

      {/* Desktop Horizontal Timeline (>= 768px) */}
      <div className="hidden md:block">
        <div className="relative">
          {/* Background Connecting Line */}
          <div className="absolute top-5 left-6 right-6 h-0.5 bg-stone-200 -z-0" />

          {/* Stepper Grid */}
          <div className="grid grid-flow-col auto-cols-fr relative z-10">
            {stages.map((stage, idx) => {
              const isSelected = stage.id === activeStageId
              const isPast = idx < (activeIndex >= 0 ? activeIndex : 0)

              return (
                <button
                  key={stage.id}
                  type="button"
                  onClick={() => handleStageClick(stage.id)}
                  className="flex flex-col items-center group cursor-pointer text-center px-2 focus-visible:outline-2 focus-visible:outline-emerald-600 rounded-xl py-1 transition-all"
                  aria-selected={isSelected}
                  role="tab"
                >
                  {/* Step Bubble */}
                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center font-heading font-bold text-xs transition-all ${
                      isSelected
                        ? 'bg-emerald-700 text-white ring-4 ring-emerald-100 shadow-md scale-110'
                        : isPast
                        ? 'bg-emerald-100 text-emerald-800 border-2 border-emerald-600'
                        : 'bg-white text-slate-600 border-2 border-stone-300 group-hover:border-emerald-400 group-hover:text-emerald-700'
                    }`}
                  >
                    {idx + 1}
                  </div>

                  {/* Stage Label */}
                  <span
                    className={`mt-2 text-xs font-medium max-w-[140px] line-clamp-2 leading-tight transition-colors ${
                      isSelected
                        ? 'text-emerald-900 font-bold'
                        : 'text-slate-600 group-hover:text-slate-900'
                    }`}
                  >
                    {stage.name}
                  </span>

                  {stage.approximateDurationDays && (
                    <span className="text-[10px] text-slate-400 font-mono mt-0.5">
                      {stage.approximateDurationDays}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Mobile Horizontal Scrollable Pills (< 768px) */}
      <div className="block md:hidden">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
          {stages.map((stage, idx) => {
            const isSelected = stage.id === activeStageId

            return (
              <button
                key={stage.id}
                type="button"
                onClick={() => handleStageClick(stage.id)}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs shrink-0 cursor-pointer transition-all border ${
                  isSelected
                    ? 'bg-emerald-700 text-white border-emerald-700 font-semibold shadow-xs'
                    : 'bg-white text-slate-700 border-stone-200 hover:bg-stone-50'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                    isSelected
                      ? 'bg-emerald-900 text-white'
                      : 'bg-stone-100 text-slate-700'
                  }`}
                >
                  {idx + 1}
                </span>
                <span className="truncate max-w-[150px]">{stage.name}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* ==================================================================== */}
      {/* 2. ACTIVE STAGE DETAIL PANEL                                         */}
      {/* ==================================================================== */}
      {currentStage && (
        <div className="p-5 sm:p-6 rounded-2xl border border-stone-200/90 bg-white shadow-xs space-y-4 animate-in fade-in duration-200">
          {/* Header of Stage */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-stone-100 pb-3">
            <div className="flex items-center gap-2.5">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                Giai đoạn {stages.indexOf(currentStage) + 1} / {stages.length}
              </span>
              <h4 className="font-heading font-bold text-slate-900 text-base sm:text-lg">
                {currentStage.name}
              </h4>
            </div>

            {currentStage.approximateDurationDays && (
              <div className="inline-flex items-center gap-1.5 text-xs text-slate-500 font-medium bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200/60 self-start sm:self-auto">
                <Clock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                <span>Thời gian: {currentStage.approximateDurationDays}</span>
              </div>
            )}
          </div>

          {/* Description */}
          {currentStage.description && (
            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
              {currentStage.description}
            </p>
          )}

          {/* Grid: Key Tasks (Left) & Sensitive Issues (Right) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            {/* Key Care Tasks */}
            {currentStage.keyCareTasks && currentStage.keyCareTasks.length > 0 && (
              <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200/80 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-950 uppercase tracking-wider">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                  <span>Công việc chăm sóc trọng tâm</span>
                </div>
                <ul className="space-y-1.5 text-xs text-emerald-950">
                  {currentStage.keyCareTasks.map((task, tIdx) => (
                    <li key={tIdx} className="flex items-start gap-2">
                      <span className="text-emerald-600 font-bold">•</span>
                      <span className="leading-relaxed">{task}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Sensitive Issues */}
            {currentStage.sensitiveIssues && currentStage.sensitiveIssues.length > 0 && (
              <div className="p-4 rounded-xl bg-amber-50/60 border border-amber-200/80 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-950 uppercase tracking-wider">
                  <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
                  <span>Cảnh báo sâu bệnh mẫn cảm</span>
                </div>
                <ul className="space-y-1.5 text-xs text-amber-950">
                  {currentStage.sensitiveIssues.map((issue, iIdx) => (
                    <li key={iIdx} className="flex items-start gap-2">
                      <span className="text-amber-600 font-bold">•</span>
                      <span className="leading-relaxed">
                        {issueNameMap[issue] || issue}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default GrowthStageTimeline
