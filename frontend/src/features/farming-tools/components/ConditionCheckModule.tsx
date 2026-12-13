import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  HelpCircle,
  MapPin,
  Minus,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react'
import { useMekaAiChat } from '../../meka-ai/MekaAiChatContext'
import type { ApiPublicCrop } from '../../farming/types/apiContract'
import type { ProductionArea } from '../../../types/productionArea'
import { formatViNumber } from '../calculators'
import {
  CROP_SALINITY_PROFILES,
  evaluateSalinityCondition,
  type SalinityUnit,
} from '../salinityThresholds'
import { evaluateSoilPhCondition } from '../soilPhThresholds'
import {
  buildWorkspaceMekaAiPrompt,
  type FarmingToolsWorkspaceState,
  type WorkspaceConditionInput,
} from '../workspaceState'
import type { FarmingToolKey } from './FarmingToolsBanner'
import {
  ECOSYSTEM_PHOTOS,
  buildCropLibraryUrl,
  getCropPhotoAsset,
} from '../ecosystemLinks'
import {
  ToolEcosystemSection,
  type EcosystemCardDescriptor,
} from './ToolEcosystemSection'

interface ConditionCheckModuleProps {
  workspace: FarmingToolsWorkspaceState
  selectedPublishedCrop: ApiPublicCrop | null
  onOpenCropPicker: () => void
  onNavigateTool: (tool: FarmingToolKey) => void
  onUpdateCondition: (patch: Partial<WorkspaceConditionInput>) => void
  onReevaluateCondition: () => void
  isFarmer: boolean
  farmerAreas: ProductionArea[]
  selectedFarmerAreaId: string
  onSelectFarmerArea: (areaId: string) => void
}

/**
 * GĐ7.5 Soil & Water Condition Check Module (2-Card Basic Layout):
 * - 100% powered by GĐ7.2 `evaluateSalinityCondition` & `evaluateSoilPhCondition`.
 * - Persists raw measurements & evaluated results in shared `workspaceState` across tabs.
 * - Preserves raw measurements on crop switch while strictly invalidating old conclusions (`conditionNeedsRecheck`).
 * - Context-aware Meka AI handoff with valid, non-stale workspace readings.
 */
export function ConditionCheckModule({
  workspace,
  onOpenCropPicker,
  onNavigateTool,
  onUpdateCondition,
  onReevaluateCondition,
  isFarmer,
  farmerAreas,
  selectedFarmerAreaId,
  onSelectFarmerArea,
}: ConditionCheckModuleProps) {
  const { openChatWithPrompt } = useMekaAiChat()

  const salinityCrop = useMemo(
    () => CROP_SALINITY_PROFILES.find((c) => c.id === workspace.publishedCropSlug) ?? null,
    [workspace.publishedCropSlug]
  )

  const { salinityInput, salinityUnit, salinityStageKey, soilPhInput } = workspace.conditionInput
  const needsRecheck = workspace.conditionNeedsRecheck
  const [showSources, setShowSources] = useState<boolean>(false)
  const [isMeasureGuideOpen, setIsMeasureGuideOpen] = useState<boolean>(false)

  // Derive valid stage key cleanly during render (zero effect cascades)
  const validStageKeys = salinityCrop?.stages.map((s) => s.key) ?? []
  const effectiveStageKey = validStageKeys.includes(salinityStageKey)
    ? salinityStageKey
    : (salinityCrop?.stages[0]?.key ?? 'general')

  useEffect(() => {
    if (!isMeasureGuideOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMeasureGuideOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isMeasureGuideOpen])

  const salinityEval = useMemo(
    () =>
      evaluateSalinityCondition({
        cropSlug: workspace.publishedCropSlug,
        rawValue: salinityInput,
        unit: salinityUnit,
        stageKey: effectiveStageKey,
      }),
    [workspace.publishedCropSlug, salinityInput, salinityUnit, effectiveStageKey]
  )

  const soilPhEval = useMemo(
    () => evaluateSoilPhCondition(workspace.publishedCropSlug, soilPhInput),
    [workspace.publishedCropSlug, soilPhInput]
  )

  const handleAskMekaAi = () => {
    openChatWithPrompt({
      cropName: workspace.cropName,
      cropSlug: workspace.publishedCropSlug,
      productionAreaId: selectedFarmerAreaId ? Number(selectedFarmerAreaId) : null,
      prompt: buildWorkspaceMekaAiPrompt(workspace, 'condition'),
    })
  }

  return (
    <div className="space-y-5">
      {/* Title Row + "? Cách đo" */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-heading font-extrabold text-[26px] sm:text-[30px] text-[#063D2C] leading-tight tracking-tight">
            Kiểm tra đất và nước
          </h1>
          <p className="text-[15px] text-[#64748B] mt-1">
            Nhập số đo để xem mức độ phù hợp với cây.
          </p>
        </div>

        <button
          type="button"
          id="open-measure-guide-btn"
          onClick={() => setIsMeasureGuideOpen(true)}
          className="min-h-[42px] px-3.5 py-2 rounded-lg border border-[#DCEAE1] bg-white hover:bg-[#F4FAF6] text-[#334155] text-sm font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
        >
          <HelpCircle className="w-4 h-4 text-[#64748B] shrink-0" aria-hidden="true" />
          <span>Cách đo</span>
        </button>
      </div>

      {/* 2 Side-by-Side Clean White Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT CARD: Measurements */}
        <section
          aria-label="Nhập số đo độ mặn và pH đất"
          className="lg:col-span-5 bg-white border border-[#E2ECE6] rounded-2xl p-5 sm:p-6 space-y-4"
        >
          {isFarmer && farmerAreas.length > 0 && (
            <div className="space-y-1.5">
              <label
                htmlFor="condition-farmer-area"
                className="flex items-center gap-1.5 text-sm font-semibold text-[#14532D]"
              >
                <MapPin className="w-4 h-4 text-[#15803D] shrink-0" aria-hidden="true" />
                <span>Áp dụng cho vùng trồng (tuỳ chọn)</span>
              </label>
              <select
                id="condition-farmer-area"
                value={selectedFarmerAreaId}
                onChange={(e) => onSelectFarmerArea(e.target.value)}
                className="w-full h-11 px-3 text-sm font-medium bg-[#FAFCFB] border border-[#CBD5E1] rounded-lg text-[#0F172A] focus:outline-none focus:border-[#15803D]"
              >
                <option value="">-- Đo chung (không gắn vườn) --</option>
                {farmerAreas.map((area) => (
                  <option key={area.id} value={String(area.id)}>
                    {area.name} ({area.area_value} {area.area_unit})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* 1. Crop Selector */}
          <div className="space-y-1.5">
            <span className="block text-sm font-semibold text-[#334155]">Cây trồng</span>
            <button
              type="button"
              id="condition-crop-picker-btn"
              onClick={onOpenCropPicker}
              className="w-full h-12 px-3.5 rounded-lg border border-[#CBD5E1] bg-white hover:border-[#166534] flex items-center justify-between gap-2 transition-colors cursor-pointer"
            >
              <span className="font-bold text-base text-[#0F172A] truncate">
                {workspace.cropName}
              </span>
              <span className="text-sm font-medium text-[#475569] inline-flex items-center gap-1 shrink-0">
                <span>Đổi cây</span>
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              </span>
            </button>
          </div>

          {/* Stage Selector (only when crop has stage-specific thresholds like Lúa nước) */}
          {salinityCrop && salinityCrop.stages.length > 1 && (
            <div className="space-y-1.5">
              <label htmlFor="salinity-stage" className="block text-sm font-semibold text-[#334155]">
                Giai đoạn sinh trưởng
              </label>
              <select
                id="salinity-stage"
                value={effectiveStageKey}
                onChange={(e) => onUpdateCondition({ salinityStageKey: e.target.value })}
                className="w-full h-12 px-3 text-[15px] font-medium bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#15803D]"
              >
                {salinityCrop.stages.map((st) => (
                  <option key={st.key} value={st.key}>
                    {st.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* 2. Salinity Input + Unit (‰ | mS/cm) */}
          <div className="space-y-1.5">
            <label htmlFor="salinity-ppt" className="block text-sm font-semibold text-[#334155]">
              Độ mặn nước tưới
            </label>
            <div className="grid grid-cols-12 gap-2.5">
              <input
                id="salinity-ppt"
                type="text"
                inputMode="decimal"
                placeholder="VD: 0,6"
                value={salinityInput}
                onChange={(e) => onUpdateCondition({ salinityInput: e.target.value })}
                className={`col-span-7 h-12 px-3.5 text-base font-bold bg-white border rounded-lg tabular-nums focus:outline-none ${
                  !needsRecheck && salinityEval.status === 'invalid_input'
                    ? 'border-[#DC2626]'
                    : 'border-[#CBD5E1] focus:border-[#15803D]'
                }`}
              />
              <select
                id="salinity-unit"
                aria-label="Đơn vị đo độ mặn"
                value={salinityUnit}
                onChange={(e) =>
                  onUpdateCondition({ salinityUnit: e.target.value as SalinityUnit })
                }
                className="col-span-5 h-12 px-2.5 text-sm font-semibold bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] focus:outline-none focus:border-[#15803D]"
              >
                <option value="ppt">‰ (g/L)</option>
                <option value="ec_ms_cm">mS/cm (EC)</option>
              </select>
            </div>
          </div>

          {/* 3. Soil pH Input */}
          <div className="space-y-1.5">
            <label htmlFor="soil-ph-input" className="block text-sm font-semibold text-[#334155]">
              Độ pH đất (0–14)
            </label>
            <input
              id="soil-ph-input"
              type="text"
              inputMode="decimal"
              placeholder="VD: 6,0"
              value={soilPhInput}
              onChange={(e) => onUpdateCondition({ soilPhInput: e.target.value })}
              className={`w-full h-12 px-3.5 text-base font-bold bg-white border rounded-lg tabular-nums focus:outline-none ${
                !needsRecheck && soilPhEval.status === 'invalid_input'
                  ? 'border-[#DC2626]'
                  : 'border-[#CBD5E1] focus:border-[#15803D]'
              }`}
            />
          </div>

          <button
            type="button"
            id="condition-submit-check-btn"
            onClick={() => {
              onReevaluateCondition()
              document
                .getElementById('condition-result-card')
                ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
            }}
            className="w-full min-h-[46px] px-4 py-2.5 rounded-lg bg-[#166534] hover:bg-[#14532D] text-white text-[15px] font-semibold transition-colors cursor-pointer"
          >
            {needsRecheck ? `Đánh giá lại cho ${workspace.cropName}` : 'Kiểm tra'}
          </button>

          <button
            type="button"
            onClick={() => {
              onUpdateCondition({ salinityInput: '', soilPhInput: '' })
              setIsMeasureGuideOpen(true)
            }}
            className="w-full text-center text-sm font-semibold text-[#475569] hover:text-[#14532D] cursor-pointer pt-0.5"
          >
            Tôi chưa có kết quả đo
          </button>
        </section>

        {/* RIGHT CARD: Grounded Evaluation */}
        <section
          id="condition-result-card"
          aria-label="Kết quả kiểm tra đất và nước"
          className="lg:col-span-7 bg-white border border-[#E2ECE6] rounded-2xl p-5 sm:p-6 space-y-5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="text-sm font-medium text-[#475569]">Kết quả kiểm tra</div>
            {workspace.activeAreaName && (
              <span className="text-xs font-semibold text-[#065F46] bg-[#E8F5EC] px-2.5 py-0.5 rounded-full">
                {workspace.activeAreaName}
              </span>
            )}
          </div>

          {needsRecheck ? (
            <div
              role="status"
              data-testid="condition-recheck-panel"
              className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-4 sm:p-5 space-y-3"
            >
              <div className="flex items-start gap-2.5 text-[#78350F]">
                <RefreshCw className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1 text-sm leading-relaxed">
                  <strong className="font-bold block">
                    Cần đánh giá lại cho {workspace.cropName}
                  </strong>
                  <p>
                    Hệ thống giữ lại số đo đất/nước bạn đã nhập tại vườn (
                    {[
                      salinityInput.trim()
                        ? `mặn ${salinityInput.trim()} ${salinityUnit === 'ppt' ? '‰' : 'mS/cm'}`
                        : null,
                      soilPhInput.trim() ? `pH ${soilPhInput.trim()}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                    ) nhưng đã vô hiệu hóa kết luận của cây trồng trước để tránh đánh giá nhầm.
                  </p>
                </div>
              </div>
              <button
                type="button"
                id="condition-reevaluate-btn"
                onClick={onReevaluateCondition}
                className="min-h-[42px] px-4 py-2 rounded-lg bg-[#166534] hover:bg-[#14532D] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>Đánh giá lại theo ngưỡng {workspace.cropName}</span>
              </button>
            </div>
          ) : (
            <>
              {/* Block 1: Water Salinity */}
          <div className="space-y-2.5 pb-4 border-b border-[#E6EFE9]">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-heading font-bold text-lg text-[#0F172A]">Độ mặn nước</h2>
              <span
                className={`text-sm font-bold ${
                  salinityEval.status === 'empty' || salinityEval.status === 'insufficient_data'
                    ? 'text-[#64748B]'
                    : salinityEval.status === 'invalid_input'
                      ? 'text-[#B91C1C]'
                      : salinityEval.level === 'safe'
                        ? 'text-[#166534]'
                        : salinityEval.level === 'warning'
                          ? 'text-[#B45309]'
                          : 'text-[#B91C1C]'
                }`}
              >
                {salinityEval.status === 'empty' ? '—' : salinityEval.levelLabel}
              </span>
            </div>

            {salinityEval.status === 'empty' ? (
              <p className="text-sm text-[#64748B]">Chưa có số đo</p>
            ) : salinityEval.status === 'invalid_input' ? (
              <p role="alert" className="text-sm font-medium text-[#B91C1C]">
                {salinityEval.detail}
              </p>
            ) : salinityEval.status === 'insufficient_data' ? (
              <p className="text-sm text-[#475569] leading-relaxed">
                <strong className="text-[#0F172A]">{salinityEval.headline}.</strong>{' '}
                {salinityEval.detail}
              </p>
            ) : (
              <div className="space-y-2">
                <p className="text-sm text-[#334155] leading-relaxed">
                  <strong className="text-[#0F172A]">{salinityEval.headline}.</strong>{' '}
                  {salinityEval.detail}
                </p>

                {salinityEval.exceedsStandardIrrigationRange && salinityEval.rangeContextNote && (
                  <div
                    role="status"
                    className="p-3 rounded-lg bg-[#FFFBEB] border border-[#FCD34D] flex items-start gap-2 text-xs sm:text-sm text-[#92400E] leading-relaxed"
                  >
                    <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{salinityEval.rangeContextNote}</span>
                  </div>
                )}

                {salinityEval.actions.length > 0 && (
                  <ul className="text-sm text-[#334155] list-disc pl-5 space-y-1">
                    {salinityEval.actions.slice(0, 2).map((act) => (
                      <li key={act}>{act}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Clean 3-Zone Bar */}
            <div className="grid grid-cols-3 gap-1 h-2 rounded-full overflow-hidden pt-0.5">
              <div className="bg-[#A7E0BD] rounded-l-full" />
              <div className="bg-[#FDE68A]" />
              <div className="bg-[#FCA5A5] rounded-r-full" />
            </div>

            {salinityEval.status === 'evaluated' && salinityEval.stage && (
              <div className="flex justify-between text-xs text-[#64748B] tabular-nums">
                <span>An toàn ≤ {formatViNumber(salinityEval.stage.safeMaxPpt, 1)}‰</span>
                <span>
                  Cảnh báo {formatViNumber(salinityEval.stage.safeMaxPpt, 1)}–
                  {formatViNumber(salinityEval.stage.warningMaxPpt, 1)}‰
                </span>
                <span>Ngưng tưới &gt; {formatViNumber(salinityEval.stage.warningMaxPpt, 1)}‰</span>
              </div>
            )}
          </div>

          {/* Block 2: Soil pH */}
          <div className="space-y-1.5 pb-4 border-b border-[#E6EFE9]">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-heading font-bold text-lg text-[#0F172A]">Độ pH đất</h2>
              <span
                className={`text-sm font-bold ${
                  soilPhEval.status === 'empty' || soilPhEval.status === 'insufficient_data'
                    ? 'text-[#64748B]'
                    : soilPhEval.status === 'invalid_input'
                      ? 'text-[#B91C1C]'
                      : soilPhEval.level === 'suitable'
                        ? 'text-[#166534]'
                        : 'text-[#B45309]'
                }`}
              >
                {soilPhEval.status === 'empty' ? '—' : soilPhEval.levelLabel}
              </span>
            </div>

            {soilPhEval.status === 'empty' ? (
              <p className="text-sm text-[#64748B]">
                Chưa có số đo. Hệ thống không tự kết luận pH phù hợp khi chưa nhập số đo.
              </p>
            ) : soilPhEval.status === 'invalid_input' ? (
              <p role="alert" className="text-sm font-medium text-[#B91C1C]">
                {soilPhEval.detail}
              </p>
            ) : (
              <p className="text-sm text-[#334155] leading-relaxed">
                <strong className="text-[#0F172A]">{soilPhEval.headline}.</strong>{' '}
                {soilPhEval.detail}
              </p>
            )}
          </div>
            </>
          )}

          <p className="text-xs text-[#64748B]">
            Kết quả chỉ dựa trên chỉ số bạn đã nhập và ngưỡng đối chiếu hiện có.
          </p>

          {/* Grounded Quick-Reference Threshold Summary (Balances card height & informs before measuring) */}
          <div className="px-3.5 py-2.5 rounded-xl bg-[#F8FAF9] border border-[#E2ECE6] text-xs sm:text-[13px] text-[#334155] leading-relaxed">
            {salinityCrop || soilPhEval.profile ? (
              <>
                <strong className="text-[#063D2C]">Ngưỡng đối chiếu {workspace.cropName}:</strong>{' '}
                {salinityCrop
                  ? `Mặn an toàn ≤ ${formatViNumber(salinityCrop.stages.find((s) => s.key === effectiveStageKey)?.safeMaxPpt ?? salinityCrop.stages[0].safeMaxPpt, 1)}‰`
                  : 'Mặn: chưa có ngưỡng định lượng'}
                {' · '}
                {soilPhEval.profile
                  ? `pH ${formatViNumber(soilPhEval.profile.minPh, 1)} – ${formatViNumber(soilPhEval.profile.maxPh, 1)}`
                  : 'pH đất: chưa có ngưỡng định lượng'}
              </>
            ) : (
              <>
                {workspace.cropName} thuộc nhóm cây tham chiếu — hệ thống chưa có ngưỡng độ mặn và
                pH đất định lượng riêng cho cây này.
              </>
            )}
          </div>

          {/* Expandable "Xem nguồn và giới hạn +" */}
          <div className="pt-1 border-t border-[#E6EFE9]">
            <button
              type="button"
              id="toggle-condition-sources-btn"
              aria-expanded={showSources}
              onClick={() => setShowSources((prev) => !prev)}
              className="w-full min-h-[40px] flex items-center justify-between gap-2 text-sm font-semibold text-[#0F172A] hover:text-[#166534] cursor-pointer"
            >
              <span>Xem nguồn và giới hạn</span>
              {showSources ? (
                <Minus className="w-4 h-4 text-[#475569]" aria-hidden="true" />
              ) : (
                <Plus className="w-4 h-4 text-[#475569]" aria-hidden="true" />
              )}
            </button>
            {showSources && (
              <div className="mt-2 p-3.5 rounded-lg bg-[#F8FAF9] border border-[#E2ECE6] text-xs text-[#475569] space-y-1.5 leading-relaxed">
                {salinityCrop ? (
                  <div>
                    <strong>Nguồn độ mặn:</strong> {salinityCrop.sourceTitle} ({salinityCrop.sourceOrg}).
                  </div>
                ) : (
                  <div>
                    <strong>Nguồn độ mặn:</strong> Chưa có dữ liệu ngưỡng mặn định lượng cho{' '}
                    {workspace.cropName}.
                  </div>
                )}
                {soilPhEval.profile ? (
                  <div>
                    <strong>Nguồn pH đất:</strong> {soilPhEval.profile.source.title} (
                    {soilPhEval.profile.source.organization}).
                  </div>
                ) : (
                  <div>
                    <strong>Nguồn pH đất:</strong> Chưa có dữ liệu khoảng pH đất định lượng cho{' '}
                    {workspace.cropName}.
                  </div>
                )}
                <div>
                  <strong>Giới hạn:</strong> Đơn vị EC (mS/cm) không tự quy đổi sang ‰ do phụ thuộc
                  nhiệt độ và thành phần ion nguồn nước.
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Quiet Bottom Cross-Links (with right clearance so floating Meka AI button never covers links) */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 sm:pr-44 2xl:pr-0 text-[15px] font-semibold text-[#14532D]">
        <button
          type="button"
          onClick={() => onNavigateTool('design')}
          className="hover:underline inline-flex items-center gap-1 cursor-pointer"
        >
          <span>Tính số cây cần trồng</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          id="ask-meka-condition-btn"
          onClick={handleAskMekaAi}
          className="hover:underline inline-flex items-center gap-1 cursor-pointer"
        >
          <span>Hướng dẫn xử lý</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Real-Photo Lower Ecosystem Band ("Tiếp tục với [Tên cây]") */}
      <ToolEcosystemSection
        tool="condition"
        workspace={workspace}
        contextSummary={
          salinityInput.trim() || soilPhInput.trim()
            ? [
                workspace.cropName,
                salinityInput.trim()
                  ? `Mặn ${salinityInput.trim()}${salinityUnit === 'ppt' ? '‰' : ' mS/cm'}`
                  : null,
                soilPhInput.trim() ? `pH ${soilPhInput.trim()}` : null,
              ]
                .filter(Boolean)
                .join(' · ')
            : `${workspace.cropName} · Sẵn sàng đối chiếu`
        }
        cards={
          [
            {
              key: 'soil-water-guide',
              imageSrc: getCropPhotoAsset(
                workspace.catalogCropSlug,
                workspace.cropName,
                workspace.publishedCropSlug
              ).src,
              imageAlt: getCropPhotoAsset(
                workspace.catalogCropSlug,
                workspace.cropName,
                workspace.publishedCropSlug
              ).alt,
              title: 'Yêu cầu đất & nước',
              description: workspace.hasVerifiedProfile
                ? `Xem yêu cầu thổ nhưỡng, pH và tưới tiêu đã thẩm định nguồn cho ${workspace.cropName}.`
                : `${workspace.cropName} thuộc nhóm cây tham chiếu — mở Thư viện để tra cứu nhóm cây tương đương.`,
              ctaLabel: workspace.hasVerifiedProfile
                ? `Xem hồ sơ ${workspace.cropName}`
                : 'Mở Thư viện cây trồng',
              to: buildCropLibraryUrl(workspace, 'overview'),
            },
            {
              key: 'pest-stress-guide',
              imageSrc: ECOSYSTEM_PHOTOS.pestInspect,
              imageAlt: 'Nhà vườn Nam Bộ kiểm tra sớm dấu hiệu sâu bệnh trên tán lá cây trồng',
              title: 'Sâu bệnh khi cây suy yếu',
              description: workspace.hasVerifiedProfile
                ? `Kiểm tra các đối tượng sâu bệnh dễ phát sinh trên ${workspace.cropName} khi gặp hạn mặn hoặc đất chua.`
                : 'Tra cứu tài liệu sâu bệnh hại Nam Bộ trong Thư viện Giải pháp canh tác.',
              ctaLabel: workspace.hasVerifiedProfile ? 'Xem sâu bệnh hại' : 'Tra cứu sâu bệnh',
              to: buildCropLibraryUrl(workspace, 'issues'),
            },
            {
              key: 'meka-ai-treatment',
              imageSrc: ECOSYSTEM_PHOTOS.digitalFarmer,
              imageAlt: 'Nhà vườn sử dụng điện thoại tra cứu hướng dẫn xử lý vườn với Meka AI',
              title: 'Hỏi cách xử lý với Meka AI',
              description:
                salinityInput.trim() || soilPhInput.trim()
                  ? 'Mở khung chat Meka AI mang đầy đủ tên cây, số đo và mức đánh giá bạn vừa kiểm tra.'
                  : 'Hỏi Meka AI hướng dẫn đo kiểm, rửa mặn và cải tạo đất an toàn cho vườn.',
              ctaLabel:
                salinityInput.trim() || soilPhInput.trim()
                  ? 'Mở chat Meka AI kèm số đo'
                  : 'Hỏi Meka AI ngay',
              onClick: () => {
                handleAskMekaAi()
              },
            },
          ] satisfies EcosystemCardDescriptor[]
        }
      />

      {/* On-Demand Measurement Guide Modal */}
      {isMeasureGuideOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-[#063D2C]/45 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsMeasureGuideOpen(false)
          }}
        >
          <div className="bg-white rounded-2xl border border-[#DCEAE1] shadow-2xl w-full max-w-lg p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#E6EFE9]">
              <h2 className="font-heading font-bold text-lg text-[#063D2C]">
                Cách đo độ mặn nước &amp; pH đất tại vườn
              </h2>
              <button
                type="button"
                onClick={() => setIsMeasureGuideOpen(false)}
                aria-label="Đóng hướng dẫn đo"
                className="w-9 h-9 rounded-lg border border-[#DCEAE1] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-bold text-[#14532D]">
                1. Nếu nhà vườn có dụng cụ đo
              </h3>
              <ul className="text-sm text-[#334155] space-y-2 list-disc pl-5 leading-relaxed">
                <li>
                  <strong>Độ mặn nước (‰ hoặc g/L):</strong> Lấy mẫu nước tại mương/sông ở độ sâu
                  20–30 cm vào lúc triều lên, đo bằng bút đo độ mặn hoặc khúc xạ kế trước khi mở
                  cống bơm tưới.
                </li>
                <li>
                  <strong>Độ pH đất (0–14):</strong> Lấy đất sâu 15–20 cm tại 3–5 điểm quanh tán
                  cây, trộn đều để đo bằng bút đo pH đất hoặc pha với nước sạch rồi nhúng giấy quỳ
                  so bảng màu.
                </li>
              </ul>
            </div>

            <div className="rounded-xl bg-[#F4FAF6] border border-[#DCEAE1] p-3.5 space-y-2">
              <h3 className="text-sm font-bold text-[#063D2C]">
                2. Nếu chưa có máy đo thì lấy số liệu ở đâu?
              </h3>
              <ul className="text-sm text-[#334155] space-y-1.5 list-disc pl-5 leading-relaxed">
                <li>
                  <strong>Độ mặn nước:</strong> Lấy số đo theo ngày từ bản tin thủy lợi xã / Trạm
                  Khuyến nông gần nhất, hoặc mang chai nước mương ra Hợp tác xã, đại lý vật tư nhờ
                  đo nhanh bằng bút đo.
                </li>
                <li>
                  <strong>Độ pH đất:</strong> Dùng giấy quỳ / bộ test pH bán tại cửa hàng vật tư
                  nông nghiệp, hoặc mang mẫu đất ra Trạm Khuyến nông nhờ đo kiểm.
                </li>
                <li>
                  <strong>Lưu ý quan trọng:</strong> Không dựa vào cảm giác nếm nước thay số đo —
                  mức 0,5–1,0‰ lưỡi người khó nhận ra mặn nhưng đã đủ gây hại cây nhạy mặn như sầu
                  riêng, chôm chôm.
                </li>
              </ul>
            </div>

            <p className="text-xs text-[#64748B] leading-relaxed">
              Nếu dụng cụ chỉ hiện đơn vị <strong>EC (mS/cm)</strong>, hãy xem bảng quy đổi đi kèm
              máy hoặc hỏi trực tiếp Meka AI.
            </p>

            <div className="pt-2 border-t border-[#E6EFE9] flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsMeasureGuideOpen(false)
                  openChatWithPrompt({
                    cropName: workspace.cropName,
                    cropSlug: workspace.publishedCropSlug,
                    productionAreaId: selectedFarmerAreaId ? Number(selectedFarmerAreaId) : null,
                    prompt: `Tôi chưa có máy đo chuyên dụng cho vườn ${workspace.cropName}. Nhờ Meka AI hướng dẫn chi tiết cách lấy mẫu nước, mẫu đất để đo độ mặn và pH đất đơn giản nhất tại vườn.`,
                  })
                }}
                className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#087F5B] hover:bg-[#06694B] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                Hỏi Meka AI hướng dẫn đo
              </button>
              <button
                type="button"
                onClick={() => setIsMeasureGuideOpen(false)}
                className="min-h-[40px] px-4 py-2 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAF9] text-[#334155] text-sm font-semibold transition-colors cursor-pointer"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default ConditionCheckModule
