import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  HelpCircle,
  MapPin,
  Minus,
  Plus,
  Sparkles,
  X,
} from 'lucide-react'
import { useToast } from '../../../components/ui'
import { useMekaAiChat } from '../../meka-ai/MekaAiChatContext'
import type { ApiPublicCrop } from '../../farming/types/apiContract'
import type { ProductionArea } from '../../../types/productionArea'
import {
  AREA_UNIT_LABELS,
  buildPlanting2DModel,
  buildProductionAreaPrefillParams,
  evaluateOrchardDesign,
  evaluateRiceDesign,
  evaluateSouthernArea,
  formatAreaValueVi,
  formatViNumber,
  parseNumericInput,
  type SouthernAreaUnit,
} from '../calculators'
import type { UnifiedCropDirectoryItem } from '../cropDirectoryBridge'
import {
  evaluateGardenLayout,
  type PlantingPattern,
} from '../gardenLayoutEngine'
import {
  buildWorkspaceMekaAiPrompt,
  type DerivedWorkspaceOverview,
  type DesignSubMode,
  type FarmingToolsWorkspaceState,
} from '../workspaceState'
import type { FarmingToolKey } from './FarmingToolsBanner'
import { CrossToolConditionNotice } from './CrossToolConditionNotice'
import { PlantingDesign2DCanvas } from './PlantingDesign2DCanvas'
import { PlantingInputsGuideSvg } from './PlantingInputsGuideSvg'
import {
  ECOSYSTEM_PHOTOS,
  buildCropLibraryUrl,
  buildMapFilterUrl,
  buildOutputSupportUrl,
  getCropPhotoAsset,
} from '../ecosystemLinks'
import {
  ToolEcosystemSection,
  type EcosystemCardDescriptor,
} from './ToolEcosystemSection'

interface PlantingDesignModuleProps {
  workspace: FarmingToolsWorkspaceState
  overview: DerivedWorkspaceOverview
  selectedPublishedCrop: ApiPublicCrop | null
  cropDirectory: ReadonlyArray<UnifiedCropDirectoryItem>
  onOpenCropPicker: () => void
  onSelectCrop: (crop: UnifiedCropDirectoryItem) => void
  onUpdateArea: (areaInput: string, areaUnit: SouthernAreaUnit) => void
  onSwitchAreaUnit: (nextUnit: SouthernAreaUnit) => void
  onUpdateDimensions: (lengthM: string, widthM: string) => void
  onPatchDesign: (
    patch: Partial<
      Pick<
        FarmingToolsWorkspaceState,
        | 'designSubMode'
        | 'rowSpacingM'
        | 'plantSpacingM'
        | 'bedWidthM'
        | 'canalWidthM'
        | 'pathWidthM'
        | 'reservePercent'
        | 'pattern'
        | 'riceRateKgHa'
        | 'riceCanalLossPercent'
      >
    >
  ) => void
  onNavigateTool: (tool: FarmingToolKey) => void
  isFarmer: boolean
  isBuyer: boolean
  farmerAreas: ProductionArea[]
  selectedFarmerAreaId: string
  onSelectFarmerAreaId: (areaId: string) => void
}

/**
 * Clean 2-Card Basic Planting Design Utility (Matches Owner's Reference Layout):
 * - Heading row: H1 + 1 short line on left, "? Hướng dẫn" button on right.
 * - Left white card: Core inputs + collapsible "Bố trí vườn có liếp, mương +" accordion.
 * - Right white card: Big green result, illustrative orchard dot grid (or live 2D canvas),
 *   and "In kết quả" / "Sao chép kết quả" buttons (+ Farmer Portal save link).
 * - Bottom quiet cross-links to the other 2 tools.
 */
export function PlantingDesignModule({
  workspace,
  overview,
  selectedPublishedCrop,
  onOpenCropPicker,
  onUpdateArea,
  onSwitchAreaUnit,
  onUpdateDimensions,
  onPatchDesign,
  onNavigateTool,
  isFarmer,
  isBuyer,
  farmerAreas,
  selectedFarmerAreaId,
  onSelectFarmerAreaId,
}: PlantingDesignModuleProps) {
  const navigate = useNavigate()
  const toast = useToast()
  const { openChatWithPrompt } = useMekaAiChat()
  const [isGuideOpen, setIsGuideOpen] = useState(false)

  const handleAskMekaAi = () => {
    openChatWithPrompt({
      cropName: workspace.cropName,
      cropSlug: workspace.publishedCropSlug,
      productionAreaId: selectedFarmerAreaId ? Number(selectedFarmerAreaId) : null,
      prompt: buildWorkspaceMekaAiPrompt(workspace, 'design'),
    })
  }

  useEffect(() => {
    if (!isGuideOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsGuideOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isGuideOpen])

  const handleLoadFarmerArea = (areaIdStr: string) => {
    onSelectFarmerAreaId(areaIdStr)
    const found = farmerAreas.find((a) => String(a.id) === areaIdStr)
    if (found) {
      toast.success(`Đã chọn khu vườn "${found.name}" và nạp diện tích.`)
    }
  }

  const areaOutcome = useMemo(
    () => evaluateSouthernArea(workspace.areaInput, workspace.areaUnit),
    [workspace.areaInput, workspace.areaUnit]
  )

  const quickOutcome = useMemo(
    () =>
      evaluateOrchardDesign({
        areaSqm: areaOutcome.status === 'valid' ? areaOutcome.data?.sqm ?? null : null,
        rowSpacingM: workspace.rowSpacingM,
        plantSpacingM: workspace.plantSpacingM,
        canalLossPercent: '0',
        reservePercent: workspace.reservePercent,
      }),
    [areaOutcome, workspace.rowSpacingM, workspace.plantSpacingM, workspace.reservePercent]
  )

  const layoutOutcome = useMemo(
    () =>
      evaluateGardenLayout({
        lengthM: workspace.lengthM,
        widthM: workspace.widthM,
        rowSpacingM: workspace.rowSpacingM,
        plantSpacingM: workspace.plantSpacingM,
        bedWidthM: workspace.bedWidthM,
        canalWidthM: workspace.canalWidthM,
        pathWidthM: workspace.pathWidthM,
        reservePercent: workspace.reservePercent,
        pattern: workspace.pattern,
      }),
    [
      workspace.lengthM,
      workspace.widthM,
      workspace.rowSpacingM,
      workspace.plantSpacingM,
      workspace.bedWidthM,
      workspace.canalWidthM,
      workspace.pathWidthM,
      workspace.reservePercent,
      workspace.pattern,
    ]
  )

  const riceOutcome = useMemo(
    () =>
      evaluateRiceDesign({
        areaSqm: areaOutcome.status === 'valid' ? areaOutcome.data?.sqm ?? null : null,
        seedRateKgPerHa: workspace.riceRateKgHa,
        canalLossPercent: workspace.riceCanalLossPercent,
        reservePercent: workspace.reservePercent,
      }),
    [areaOutcome, workspace.riceRateKgHa, workspace.riceCanalLossPercent, workspace.reservePercent]
  )

  const riceSvgModel = useMemo(
    () =>
      buildPlanting2DModel({
        mode: 'rice',
        orchardOutcome: quickOutcome,
        riceOutcome,
        seedRateKgPerHa: parseNumericInput(workspace.riceRateKgHa).value,
      }),
    [quickOutcome, riceOutcome, workspace.riceRateKgHa]
  )

  const riceCanalPctNumeric = useMemo(() => {
    const p = parseNumericInput(workspace.riceCanalLossPercent)
    return p.status === 'valid' && p.value !== null ? p.value : 0
  }, [workspace.riceCanalLossPercent])

  const effectiveAreaSqmForPrefill =
    workspace.calculationMethod === 'row_spacing' &&
    workspace.designSubMode === 'layout' &&
    layoutOutcome.metrics
      ? layoutOutcome.metrics.totalAreaSqm
      : areaOutcome.status === 'valid' && areaOutcome.data
        ? areaOutcome.data.sqm
        : 0

  const prefillParams = useMemo(
    () => buildProductionAreaPrefillParams(effectiveAreaSqmForPrefill),
    [effectiveAreaSqmForPrefill]
  )

  const areaErrorText = areaOutcome.status === 'invalid_input' ? areaOutcome.errorMessage : null
  const subMode: DesignSubMode = workspace.designSubMode
  const isRice = workspace.calculationMethod === 'rice_kg_ha'
  const isAreaOnly = workspace.calculationMethod === 'area_only'
  const isRowSpacing = workspace.calculationMethod === 'row_spacing'
  const hasMissingSpacing =
    isRowSpacing &&
    (workspace.rowSpacingM.trim() === '' || workspace.plantSpacingM.trim() === '')

  const handleGoToCreateArea = () => {
    if (!isFarmer || !prefillParams) return
    const query = new URLSearchParams({
      area_value: prefillParams.area_value,
      area_unit: prefillParams.area_unit,
    })
    navigate(`/farmer/production-areas/new?${query.toString()}`)
  }

  const handleCopyResult = async () => {
    let summary = `MEKAGREEN — ${workspace.cropName}\n`
    if (isRice && riceOutcome.status === 'valid' && riceOutcome.data) {
      summary += `Tổng lúa giống: ${formatViNumber(riceOutcome.data.totalKg, 2)} kg (chính ${formatViNumber(riceOutcome.data.baseKg, 1)} kg + dự phòng ${formatViNumber(riceOutcome.data.reserveKg, 2)} kg).`
    } else if (isAreaOnly && areaOutcome.status === 'valid' && areaOutcome.data) {
      summary += `Diện tích: ${formatAreaValueVi(areaOutcome.data.sqm, 'm2')} m² (${formatAreaValueVi(areaOutcome.data.ha, 'ha')} ha · ${formatAreaValueVi(areaOutcome.data.congLon, 'cong_lon')} công lớn).`
    } else if (subMode === 'layout' && layoutOutcome.status === 'valid' && layoutOutcome.metrics) {
      summary += `Khu đất ${layoutOutcome.metrics.lengthM} × ${layoutOutcome.metrics.widthM} m (liếp ${layoutOutcome.metrics.bedWidthM} m, mương ${layoutOutcome.metrics.canalWidthM} m): ${layoutOutcome.metrics.totalSeedlings} cây giống (${layoutOutcome.metrics.plantedTrees} cây bố trí + ${layoutOutcome.metrics.reserveTrees} dự phòng).`
    } else if (quickOutcome.status === 'valid' && quickOutcome.data) {
      summary += `Cây giống cần chuẩn bị (ước tính): ${quickOutcome.data.totalPlants} cây (${quickOutcome.data.basePlants} cây trồng + ${quickOutcome.data.reservePlants} dự phòng). Chưa trừ mương và lối đi.`
    } else {
      toast.info('Chưa có kết quả hợp lệ để sao chép.')
      return
    }
    try {
      await navigator.clipboard.writeText(summary)
      toast.success('Đã sao chép kết quả.')
    } catch {
      toast.info('Không thể sao chép tự động trên trình duyệt này.')
    }
  }

  const handlePrint = () => {
    window.print()
  }

  return (
    <div className="space-y-5">
      {/* Page Title Row + "? Hướng dẫn" button */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-heading font-extrabold text-[26px] sm:text-[30px] text-[#063D2C] leading-tight tracking-tight">
            {isRice
              ? 'Tính lượng lúa giống'
              : isAreaOnly
                ? 'Quy đổi diện tích đất trồng'
                : 'Tính số cây giống'}
          </h1>
          <p className="text-[15px] text-[#64748B] mt-1">
            {isRice
              ? 'Nhập diện tích ruộng và lượng lúa giống gieo sạ.'
              : isAreaOnly
                ? 'Quy đổi nhanh sang ha, m², công lớn và công nhỏ.'
                : 'Nhập diện tích và khoảng cách trồng.'}
          </p>
        </div>

        <button
          type="button"
          id="open-design-guide-btn"
          onClick={() => setIsGuideOpen(true)}
          className="min-h-[42px] px-3.5 py-2 rounded-lg border border-[#DCEAE1] bg-white hover:bg-[#F4FAF6] text-[#334155] text-sm font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
        >
          <HelpCircle className="w-4 h-4 text-[#64748B] shrink-0" aria-hidden="true" />
          <span>Hướng dẫn</span>
        </button>
      </div>

      {/* Cross-tool Soil & Water Alert (non-blocking) */}
      <CrossToolConditionNotice
        notice={overview.condition}
        onGoToCondition={() => onNavigateTool('condition')}
        onAskMekaAi={handleAskMekaAi}
      />

      {/* 2 Clean Side-by-Side White Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT CARD: Core Inputs */}
        <section
          aria-label="Nhập thông số trồng"
          className="lg:col-span-5 bg-white rounded-2xl border border-[#E2ECE6] p-5 sm:p-6 space-y-4"
        >
          {isFarmer && farmerAreas.length > 0 && (
            <div className="space-y-1.5">
              <label
                htmlFor="planting-farmer-area"
                className="flex items-center gap-1.5 text-sm font-semibold text-[#14532D]"
              >
                <MapPin className="w-4 h-4 text-[#15803D] shrink-0" aria-hidden="true" />
                <span>Lấy từ vùng trồng đã lưu</span>
              </label>
              <select
                id="planting-farmer-area"
                value={selectedFarmerAreaId}
                onChange={(e) => handleLoadFarmerArea(e.target.value)}
                className="w-full h-11 px-3 text-sm font-medium bg-[#FAFCFB] border border-[#CBD5E1] rounded-lg text-[#0F172A] focus:outline-none focus:border-[#15803D]"
              >
                <option value="">-- Nhập thủ công --</option>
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
              id="open-crop-picker-btn"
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

          {/* 2. Area & Unit */}
          <div className="space-y-1.5">
            <label htmlFor="design-area-input" className="block text-sm font-semibold text-[#334155]">
              Diện tích đất
            </label>
            <div className="grid grid-cols-12 gap-2.5">
              <input
                id="design-area-input"
                type="text"
                inputMode="decimal"
                value={workspace.areaInput}
                onChange={(e) => onUpdateArea(e.target.value, workspace.areaUnit)}
                placeholder="VD: 2400"
                className={`col-span-7 h-12 px-3.5 text-base font-bold bg-white border rounded-lg text-[#0F172A] tabular-nums focus:outline-none focus:ring-2 ${
                  areaErrorText
                    ? 'border-[#DC2626] focus:ring-[#DC2626]/20'
                    : 'border-[#CBD5E1] focus:border-[#15803D] focus:ring-[#15803D]/15'
                }`}
              />
              <select
                id="design-area-unit"
                aria-label="Đơn vị diện tích"
                value={workspace.areaUnit}
                onChange={(e) => onSwitchAreaUnit(e.target.value as SouthernAreaUnit)}
                className="col-span-5 h-12 px-2.5 text-sm font-semibold bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] focus:outline-none focus:border-[#15803D]"
              >
                {(Object.keys(AREA_UNIT_LABELS) as SouthernAreaUnit[]).map((unitKey) => (
                  <option key={unitKey} value={unitKey}>
                    {AREA_UNIT_LABELS[unitKey].shortLabel}
                  </option>
                ))}
              </select>
            </div>
            {areaErrorText && (
              <p role="alert" className="text-sm font-medium text-[#B91C1C]">
                {areaErrorText}
              </p>
            )}
          </div>

          {/* 3A. Spaced-Row Crop Inputs */}
          {isRowSpacing && (
            <>
              {hasMissingSpacing && (
                <p className="text-sm text-[#92400E] bg-[#FFFBEB] border border-[#FCD34D] rounded-lg px-3 py-2">
                  {workspace.cropName} chưa có khoảng cách gợi ý — hãy tự nhập theo thực tế vườn.
                </p>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="design-row-spacing" className="block text-sm font-semibold text-[#334155]">
                    Hàng cách hàng (m)
                  </label>
                  <input
                    id="design-row-spacing"
                    type="text"
                    inputMode="decimal"
                    placeholder="VD: 5"
                    value={workspace.rowSpacingM}
                    onChange={(e) => onPatchDesign({ rowSpacingM: e.target.value })}
                    className={`w-full h-12 px-3.5 text-base font-bold bg-white border rounded-lg text-[#0F172A] tabular-nums focus:outline-none focus:ring-2 ${
                      (subMode === 'layout' ? layoutOutcome.errors.rowSpacingM : quickOutcome.errors.rowSpacingM)
                        ? 'border-[#DC2626] focus:ring-[#DC2626]/20'
                        : 'border-[#CBD5E1] focus:border-[#15803D] focus:ring-[#15803D]/15'
                    }`}
                  />
                  {(subMode === 'layout' ? layoutOutcome.errors.rowSpacingM : quickOutcome.errors.rowSpacingM) && (
                    <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                      {subMode === 'layout' ? layoutOutcome.errors.rowSpacingM : quickOutcome.errors.rowSpacingM}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="design-plant-spacing" className="block text-sm font-semibold text-[#334155]">
                    Cây cách cây (m)
                  </label>
                  <input
                    id="design-plant-spacing"
                    type="text"
                    inputMode="decimal"
                    placeholder="VD: 4"
                    value={workspace.plantSpacingM}
                    onChange={(e) => onPatchDesign({ plantSpacingM: e.target.value })}
                    className={`w-full h-12 px-3.5 text-base font-bold bg-white border rounded-lg text-[#0F172A] tabular-nums focus:outline-none focus:ring-2 ${
                      (subMode === 'layout' ? layoutOutcome.errors.plantSpacingM : quickOutcome.errors.plantSpacingM)
                        ? 'border-[#DC2626] focus:ring-[#DC2626]/20'
                        : 'border-[#CBD5E1] focus:border-[#15803D] focus:ring-[#15803D]/15'
                    }`}
                  />
                  {(subMode === 'layout' ? layoutOutcome.errors.plantSpacingM : quickOutcome.errors.plantSpacingM) && (
                    <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                      {subMode === 'layout' ? layoutOutcome.errors.plantSpacingM : quickOutcome.errors.plantSpacingM}
                    </p>
                  )}
                </div>
              </div>

              {/* Reserve % */}
              <div className="space-y-1.5">
                <label htmlFor="design-reserve-percent" className="block text-sm font-semibold text-[#334155]">
                  Giống dự phòng (%)
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {['0', '5', '10'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => onPatchDesign({ reservePercent: preset })}
                      className={`h-11 rounded-lg text-sm font-bold border transition-colors cursor-pointer ${
                        workspace.reservePercent === preset
                          ? 'bg-[#ECF8F0] text-[#14532D] border-[#86C9A2]'
                          : 'bg-white text-[#334155] border-[#CBD5E1] hover:border-[#86C9A2]'
                      }`}
                    >
                      {preset}%
                    </button>
                  ))}
                  <input
                    id="design-reserve-percent"
                    type="text"
                    inputMode="decimal"
                    aria-label="Phần trăm giống dự phòng tùy chỉnh"
                    value={workspace.reservePercent}
                    onChange={(e) => onPatchDesign({ reservePercent: e.target.value })}
                    className="h-11 px-2 text-center text-sm font-bold bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] tabular-nums focus:outline-none focus:border-[#15803D]"
                  />
                </div>
              </div>

              {/* Collapsible Accordion: "Bố trí vườn có liếp, mương   +" */}
              <div className="pt-2 border-t border-[#E6EFE9]">
                <button
                  type="button"
                  id="open-2d-layout-btn"
                  aria-expanded={subMode === 'layout'}
                  onClick={() =>
                    onPatchDesign({ designSubMode: subMode === 'layout' ? 'quick' : 'layout' })
                  }
                  className="w-full min-h-[44px] flex items-center justify-between gap-2 text-[15px] font-semibold text-[#0F172A] hover:text-[#166534] transition-colors cursor-pointer"
                >
                  <span>Bố trí vườn có liếp, mương</span>
                  {subMode === 'layout' ? (
                    <Minus className="w-4 h-4 text-[#475569] shrink-0" aria-hidden="true" />
                  ) : (
                    <Plus className="w-4 h-4 text-[#475569] shrink-0" aria-hidden="true" />
                  )}
                </button>

                {subMode === 'layout' && (
                  <div className="pt-3 space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label htmlFor="design-length-m" className="block text-sm font-semibold text-[#334155]">
                          Chiều dài đất (m)
                        </label>
                        <input
                          id="design-length-m"
                          type="text"
                          inputMode="decimal"
                          value={workspace.lengthM}
                          onChange={(e) => onUpdateDimensions(e.target.value, workspace.widthM)}
                          className={`w-full h-11 px-3 text-base font-bold bg-white border rounded-lg tabular-nums focus:outline-none ${
                            layoutOutcome.errors.lengthM
                              ? 'border-[#DC2626]'
                              : 'border-[#CBD5E1] focus:border-[#15803D]'
                          }`}
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="design-width-m" className="block text-sm font-semibold text-[#334155]">
                          Chiều rộng đất (m)
                        </label>
                        <input
                          id="design-width-m"
                          type="text"
                          inputMode="decimal"
                          value={workspace.widthM}
                          onChange={(e) => onUpdateDimensions(workspace.lengthM, e.target.value)}
                          className={`w-full h-11 px-3 text-base font-bold bg-white border rounded-lg tabular-nums focus:outline-none ${
                            layoutOutcome.errors.widthM
                              ? 'border-[#DC2626]'
                              : 'border-[#CBD5E1] focus:border-[#15803D]'
                          }`}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5">
                      <div className="space-y-1">
                        <label htmlFor="design-bed-width" className="block text-sm font-semibold text-[#334155]">
                          Liếp (m)
                        </label>
                        <input
                          id="design-bed-width"
                          type="text"
                          inputMode="decimal"
                          value={workspace.bedWidthM}
                          onChange={(e) => onPatchDesign({ bedWidthM: e.target.value })}
                          className="w-full h-11 px-3 text-base font-bold bg-white border border-[#CBD5E1] rounded-lg tabular-nums focus:outline-none focus:border-[#15803D]"
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="design-canal-width" className="block text-sm font-semibold text-[#334155]">
                          Mương (m)
                        </label>
                        <input
                          id="design-canal-width"
                          type="text"
                          inputMode="decimal"
                          value={workspace.canalWidthM}
                          onChange={(e) => onPatchDesign({ canalWidthM: e.target.value })}
                          className="w-full h-11 px-3 text-base font-bold bg-white border border-[#CBD5E1] rounded-lg tabular-nums focus:outline-none focus:border-[#15803D]"
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="design-path-width" className="block text-sm font-semibold text-[#334155]">
                          Lối đi (m)
                        </label>
                        <input
                          id="design-path-width"
                          type="text"
                          inputMode="decimal"
                          value={workspace.pathWidthM}
                          onChange={(e) => onPatchDesign({ pathWidthM: e.target.value })}
                          className="w-full h-11 px-3 text-base font-bold bg-white border border-[#CBD5E1] rounded-lg tabular-nums focus:outline-none focus:border-[#15803D]"
                        />
                      </div>
                    </div>
                    {(layoutOutcome.errors.lengthM ||
                      layoutOutcome.errors.widthM ||
                      layoutOutcome.errors.bedWidthM ||
                      layoutOutcome.errors.canalWidthM ||
                      layoutOutcome.errors.pathWidthM) && (
                      <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                        {layoutOutcome.errors.lengthM ||
                          layoutOutcome.errors.widthM ||
                          layoutOutcome.errors.bedWidthM ||
                          layoutOutcome.errors.canalWidthM ||
                          layoutOutcome.errors.pathWidthM}
                      </p>
                    )}

                    <div className="grid grid-cols-2 gap-2.5">
                      {(
                        [
                          { key: 'grid', label: 'Hàng thẳng' },
                          { key: 'staggered', label: 'So le (nanh sấu)' },
                        ] as Array<{ key: PlantingPattern; label: string }>
                      ).map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => onPatchDesign({ pattern: opt.key })}
                          className={`h-10 rounded-lg text-sm font-semibold border transition-colors cursor-pointer ${
                            workspace.pattern === opt.key
                              ? 'bg-[#ECF8F0] border-[#86C9A2] text-[#14532D]'
                              : 'bg-white border-[#CBD5E1] text-[#334155] hover:border-[#86C9A2]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {/* 3B. Rice Mode Inputs */}
          {isRice && (
            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <label htmlFor="design-rice-rate" className="block text-sm font-semibold text-[#334155]">
                  Lượng lúa giống gieo sạ (kg/ha)
                </label>
                <input
                  id="design-rice-rate"
                  type="text"
                  inputMode="decimal"
                  value={workspace.riceRateKgHa}
                  onChange={(e) => onPatchDesign({ riceRateKgHa: e.target.value })}
                  className="w-full h-12 px-3.5 text-base font-bold bg-white border border-[#CBD5E1] rounded-lg tabular-nums focus:outline-none focus:border-[#15803D]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="design-rice-canal" className="block text-sm font-semibold text-[#334155]">
                    Trừ bờ, mương (%)
                  </label>
                  <input
                    id="design-rice-canal"
                    type="text"
                    inputMode="decimal"
                    value={workspace.riceCanalLossPercent}
                    onChange={(e) => onPatchDesign({ riceCanalLossPercent: e.target.value })}
                    className="w-full h-12 px-3.5 text-base font-bold bg-white border border-[#CBD5E1] rounded-lg tabular-nums focus:outline-none focus:border-[#15803D]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="design-rice-reserve" className="block text-sm font-semibold text-[#334155]">
                    Dự phòng (%)
                  </label>
                  <input
                    id="design-rice-reserve"
                    type="text"
                    inputMode="decimal"
                    value={workspace.reservePercent}
                    onChange={(e) => onPatchDesign({ reservePercent: e.target.value })}
                    className="w-full h-12 px-3.5 text-base font-bold bg-white border border-[#CBD5E1] rounded-lg tabular-nums focus:outline-none focus:border-[#15803D]"
                  />
                </div>
              </div>
            </div>
          )}

          {/* 3C. Area-Only Crop Notice */}
          {isAreaOnly && (
            <p className="text-sm text-[#78350F] bg-[#FFFBEB] border border-[#FCD34D] rounded-lg px-3.5 py-2.5 leading-relaxed">
              <strong>{workspace.cropName}</strong> thường trồng dày theo luống, chưa áp dụng công
              thức hàng cây ăn trái.
            </p>
          )}
        </section>

        {/* RIGHT CARD: Big Result + Clean Diagram + Print / Copy */}
        <section
          aria-label="Kết quả tính toán"
          className="lg:col-span-7 bg-white rounded-2xl border border-[#E2ECE6] p-5 sm:p-6 space-y-4"
        >
          {/* A. Quick Orchard Result */}
          {isRowSpacing && subMode === 'quick' && (
            <>
              <div className="space-y-1">
                <div className="text-sm font-medium text-[#475569]">
                  Cây giống cần chuẩn bị (ước tính)
                </div>
                {quickOutcome.status === 'valid' && quickOutcome.data ? (
                  <>
                    <div className="font-heading font-extrabold text-[40px] sm:text-[44px] text-[#166534] leading-tight tabular-nums">
                      {formatViNumber(quickOutcome.data.totalPlants, 0)}{' '}
                      <span className="text-2xl font-bold">cây</span>
                    </div>
                    <div className="text-[15px] font-semibold text-[#1E293B] tabular-nums">
                      {formatViNumber(quickOutcome.data.basePlants, 0)} cây trồng ·{' '}
                      {formatViNumber(quickOutcome.data.reservePlants, 0)} cây dự phòng
                    </div>
                  </>
                ) : (
                  <p className="text-base text-[#64748B] pt-1">
                    Nhập diện tích và khoảng cách trồng bên trái để xem số cây giống.
                  </p>
                )}
                {areaOutcome.status === 'valid' && areaOutcome.data && (
                  <p className="text-sm text-[#64748B] pt-0.5 tabular-nums">
                    Chưa trừ mương và lối đi · {formatAreaValueVi(areaOutcome.data.sqm, 'm2')} m² (
                    {formatAreaValueVi(areaOutcome.data.ha, 'ha')} ha ·{' '}
                    {formatAreaValueVi(areaOutcome.data.congLon, 'cong_lon')} công lớn).
                  </p>
                )}
              </div>

              {/* Clean Illustrative Orchard Dot Grid (Exact match to reference image!) */}
              <div className="rounded-xl bg-[#F6FAF7] border border-[#E6EFE9] p-5 flex items-center justify-center">
                <svg
                  viewBox="0 0 340 120"
                  className="w-full max-w-[360px] h-auto block"
                  role="img"
                  aria-label="Sơ đồ minh họa hàng cây trồng"
                >
                  <rect
                    x="10"
                    y="10"
                    width="320"
                    height="100"
                    rx="10"
                    fill="#EBF6EE"
                    stroke="#C5E4CE"
                    strokeWidth="1.2"
                  />
                  {[34, 60, 86].map((cy) =>
                    [44, 86, 128, 170, 212, 254, 296].map((cx) => (
                      <g key={`${cx}-${cy}`}>
                        <circle cx={cx} cy={cy} r="9" fill="#9FD9B6" opacity="0.55" />
                        <circle cx={cx} cy={cy} r="5.5" fill="#166534" />
                      </g>
                    ))
                  )}
                </svg>
              </div>
              <p className="text-xs text-[#64748B] -mt-2">
                Sơ đồ minh họa, không theo tỷ lệ. Mở mục “Bố trí vườn có liếp, mương” bên trái để
                xem sơ đồ đúng tỷ lệ đất.
              </p>
            </>
          )}

          {/* B. Detailed 2D Layout Result */}
          {isRowSpacing && subMode === 'layout' && (
            <div className="space-y-4">
              <div className="space-y-1">
                <div className="text-sm font-medium text-[#475569]">
                  Cây giống cần chuẩn bị (đã trừ liếp, mương)
                </div>
                {layoutOutcome.status === 'valid' && layoutOutcome.metrics ? (
                  <>
                    <div className="font-heading font-extrabold text-[38px] sm:text-[42px] text-[#166534] leading-tight tabular-nums">
                      {formatViNumber(layoutOutcome.metrics.totalSeedlings, 0)}{' '}
                      <span className="text-2xl font-bold">cây</span>
                    </div>
                    <div className="text-[15px] font-semibold text-[#1E293B] tabular-nums">
                      {formatViNumber(layoutOutcome.metrics.plantedTrees, 0)} cây bố trí ·{' '}
                      {formatViNumber(layoutOutcome.metrics.reserveTrees, 0)} dự phòng · Mương &amp;
                      lối đi {formatAreaValueVi(layoutOutcome.metrics.nonPlantableAreaSqm, 'm2')} m²
                    </div>
                  </>
                ) : (
                  <p className="text-base text-[#64748B]">
                    Kiểm tra lại thông số khu đất bên trái để vẽ sơ đồ 2D.
                  </p>
                )}
              </div>

              <PlantingDesign2DCanvas
                mode="orchard"
                orchardSvg={layoutOutcome.svg}
                riceModel={null}
                riceCanalLossPercent={0}
              />
            </div>
          )}

          {/* C. Rice Mode Result */}
          {isRice && (
            <div className="space-y-4">
              <div className="space-y-1">
                <div className="text-sm font-medium text-[#475569]">
                  Tổng lượng lúa giống cần chuẩn bị
                </div>
                {riceOutcome.status === 'valid' && riceOutcome.data ? (
                  <>
                    <div className="font-heading font-extrabold text-[40px] sm:text-[44px] text-[#166534] leading-tight tabular-nums">
                      {formatViNumber(riceOutcome.data.totalKg, 2)}{' '}
                      <span className="text-2xl font-bold">kg</span>
                    </div>
                    <div className="text-[15px] font-semibold text-[#1E293B] tabular-nums">
                      {formatViNumber(riceOutcome.data.baseKg, 1)} kg giống chính · +
                      {formatViNumber(riceOutcome.data.reserveKg, 2)} kg dự phòng ·{' '}
                      {formatViNumber(riceOutcome.data.kgPerCongLon, 2)} kg / công lớn
                    </div>
                  </>
                ) : (
                  <p className="text-base text-[#64748B]">
                    Nhập diện tích và lượng lúa giống (kg/ha) bên trái.
                  </p>
                )}
              </div>

              <PlantingDesign2DCanvas
                mode="rice"
                orchardSvg={null}
                riceModel={riceSvgModel}
                riceCanalLossPercent={riceCanalPctNumeric}
              />
            </div>
          )}

          {/* D. Area-Only Result */}
          {isAreaOnly && (
            <div className="space-y-3">
              <div className="text-sm font-medium text-[#475569]">
                Quy đổi diện tích — {workspace.cropName}
              </div>
              {areaOutcome.status === 'valid' && areaOutcome.data ? (
                <>
                  <div className="font-heading font-extrabold text-[40px] text-[#166534] leading-tight tabular-nums">
                    {formatAreaValueVi(areaOutcome.data.sqm, 'm2')}{' '}
                    <span className="text-2xl font-bold">m²</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                    <div className="p-3 rounded-lg bg-[#F8FAF9] border border-[#E2ECE6]">
                      <div className="text-xs text-[#64748B]">Hecta</div>
                      <div className="text-base font-bold text-[#0F172A] tabular-nums">
                        {formatAreaValueVi(areaOutcome.data.ha, 'ha')} ha
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-[#F8FAF9] border border-[#E2ECE6]">
                      <div className="text-xs text-[#64748B]">Mét vuông</div>
                      <div className="text-base font-bold text-[#0F172A] tabular-nums">
                        {formatAreaValueVi(areaOutcome.data.sqm, 'm2')} m²
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-[#F8FAF9] border border-[#E2ECE6]">
                      <div className="text-xs text-[#64748B]">Công lớn</div>
                      <div className="text-base font-bold text-[#0F172A] tabular-nums">
                        {formatAreaValueVi(areaOutcome.data.congLon, 'cong_lon')}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-[#F8FAF9] border border-[#E2ECE6]">
                      <div className="text-xs text-[#64748B]">Công nhỏ</div>
                      <div className="text-base font-bold text-[#0F172A] tabular-nums">
                        {formatAreaValueVi(areaOutcome.data.congNho, 'cong_nho')}
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <p className="text-base text-[#64748B]">Nhập diện tích hợp lệ bên trái.</p>
              )}
            </div>
          )}

          {/* Action Row: "In kết quả" | "Sao chép kết quả" (Exact match to reference image) */}
          <div className="pt-3 border-t border-[#E6EFE9] grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handlePrint}
              className="min-h-[46px] px-4 py-2.5 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAF9] text-[#1E293B] text-[15px] font-semibold transition-colors cursor-pointer"
            >
              In kết quả
            </button>
            <button
              type="button"
              onClick={() => void handleCopyResult()}
              className="min-h-[46px] px-4 py-2.5 rounded-lg bg-[#166534] hover:bg-[#14532D] text-white text-[15px] font-semibold transition-colors cursor-pointer"
            >
              Sao chép kết quả
            </button>
          </div>

          {isFarmer && prefillParams && (
            <div className="pt-1 text-right">
              <button
                type="button"
                onClick={handleGoToCreateArea}
                className="text-sm font-semibold text-[#166534] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Lưu vào Cổng Nông dân</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </section>
      </div>

      {/* Quiet Bottom Cross-Links (with right clearance so floating Meka AI button never covers links) */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 sm:pr-44 2xl:pr-0 text-[15px] font-semibold text-[#14532D]">
        <button
          type="button"
          onClick={() => onNavigateTool('condition')}
          className="hover:underline inline-flex items-center gap-1 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Kiểm tra đất và nước</span>
        </button>

        <button
          type="button"
          id="ask-meka-design-btn"
          onClick={handleAskMekaAi}
          className="hover:underline inline-flex items-center gap-1.5 text-[#087F5B] cursor-pointer"
        >
          <Sparkles className="w-4 h-4" aria-hidden="true" />
          <span>Hỏi Meka AI</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTool('season')}
          className="hover:underline inline-flex items-center gap-1 cursor-pointer"
        >
          <span>Lập lịch mùa vụ</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Real-Photo Lower Ecosystem Band ("Tiếp tục với [Tên cây]") */}
      <ToolEcosystemSection
        tool="design"
        workspace={workspace}
        contextSummary={
          effectiveAreaSqmForPrefill > 0
            ? `${workspace.cropName} · ${formatViNumber(effectiveAreaSqmForPrefill, 0)} m²${
                !isRice && workspace.designSubMode === 'layout' && layoutOutcome.metrics
                  ? ` · ${formatViNumber(layoutOutcome.metrics.totalSeedlings, 0)} cây`
                  : !isRice && quickOutcome.status === 'valid' && quickOutcome.data
                    ? ` · ${formatViNumber(quickOutcome.data.totalPlants, 0)} cây`
                    : isRice && riceOutcome.status === 'valid' && riceOutcome.data
                      ? ` · ${formatViNumber(riceOutcome.data.totalKg, 1)} kg giống`
                      : ''
              }`
            : `${workspace.cropName} · Thiết kế vùng trồng`
        }
        cards={
          [
            {
              key: 'crop-technique',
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
              title: 'Kỹ thuật canh tác',
              description: workspace.hasVerifiedProfile
                ? `Tìm hiểu mật độ trồng, đào hố và chăm sóc ${workspace.cropName} theo hồ sơ đã thẩm định.`
                : `${workspace.cropName} là cây tham chiếu — mở Thư viện để tham khảo nhóm cây trồng Nam Bộ.`,
              ctaLabel: workspace.hasVerifiedProfile
                ? `Xem kỹ thuật ${workspace.cropName}`
                : 'Mở Thư viện cây trồng',
              to: buildCropLibraryUrl(workspace, 'overview'),
            },
            {
              key: 'map-regions',
              imageSrc: ECOSYSTEM_PHOTOS.mapLandscape,
              imageAlt: 'Bản đồ phân bố vùng trồng nông nghiệp Nam Bộ',
              title: 'Vùng trồng trên Bản đồ',
              description: `Khám phá phân bố vùng trồng và nguồn cung công bố của ${workspace.cropName} tại 8 tỉnh/thành Nam Bộ.`,
              ctaLabel: 'Xem bản đồ',
              to: buildMapFilterUrl(workspace, selectedPublishedCrop, null),
            },
            isBuyer
              ? {
                  key: 'buyer-output-support',
                  imageSrc: ECOSYSTEM_PHOTOS.outputHandshake,
                  imageAlt: 'Kết nối nguồn cung nông sản Nam Bộ cho đơn vị thu mua',
                  title: 'Nguồn cung tại Hỗ trợ đầu ra',
                  description: `Tài khoản Thương nhân có thể xem nguồn cung ${workspace.cropName} đã kiểm duyệt thay vì tạo vùng trồng.`,
                  ctaLabel: 'Xem nguồn cung',
                  to: buildOutputSupportUrl(workspace, selectedPublishedCrop, null),
                }
              : {
                  key: 'farmer-create-area',
                  imageSrc: ECOSYSTEM_PHOTOS.digitalFarmer,
                  imageAlt: 'Nhà vườn lưu diện tích khu vườn vào Cổng Nông dân trên điện thoại',
                  title: 'Quản lý khu vườn',
                  description:
                    effectiveAreaSqmForPrefill > 0
                      ? `Lưu ngay diện tích ${formatViNumber(effectiveAreaSqmForPrefill, 0)} m² (${formatAreaValueVi(effectiveAreaSqmForPrefill / 10000, 'ha')} ha) vào Cổng Nông dân để theo dõi mùa vụ.`
                      : 'Tạo vùng trồng trong Cổng Nông dân để lưu diện tích và theo dõi lịch chăm sóc.',
                  ctaLabel: isFarmer ? 'Tạo vùng trồng' : 'Đăng nhập để tạo vùng trồng',
                  to: (() => {
                    const query = prefillParams
                      ? new URLSearchParams({
                          area_value: prefillParams.area_value,
                          area_unit: prefillParams.area_unit,
                        }).toString()
                      : ''
                    const target = query
                      ? `/farmer/production-areas/new?${query}`
                      : '/farmer/production-areas/new'
                    return isFarmer ? target : `/login?redirect=${encodeURIComponent(target)}`
                  })(),
                },
          ] satisfies EcosystemCardDescriptor[]
        }
      />

      {/* On-Demand Guide & Source Modal */}
      {isGuideOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="design-guide-modal-title"
          className="fixed inset-0 z-50 bg-[#063D2C]/45 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsGuideOpen(false)
          }}
        >
          <div className="bg-white rounded-2xl border border-[#DCEAE1] shadow-2xl w-full max-w-2xl max-h-[88vh] overflow-y-auto p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#E6EFE9]">
              <h2 id="design-guide-modal-title" className="font-heading font-bold text-xl text-[#063D2C]">
                Hướng dẫn cách đo &amp; nguồn tham chiếu
              </h2>
              <button
                type="button"
                onClick={() => setIsGuideOpen(false)}
                aria-label="Đóng hướng dẫn"
                className="w-9 h-9 rounded-lg border border-[#DCEAE1] bg-white hover:bg-[#ECF8F0] text-[#334155] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {isRowSpacing && <PlantingInputsGuideSvg variant="layout" />}

            <div className="p-4 rounded-xl bg-[#F8FAF9] border border-[#E2ECE6] space-y-1.5 text-sm text-[#334155] leading-relaxed">
              <div className="font-bold text-[#063D2C]">Nguồn tham chiếu — {workspace.cropName}</div>
              {workspace.spacingSourceTitle ? (
                <>
                  <div className="font-semibold text-[#14532D]">{workspace.spacingSourceTitle}</div>
                  <div>Đơn vị ban hành: {workspace.spacingSourceOrg}</div>
                  {workspace.spacingSourceNote && <div>{workspace.spacingSourceNote}</div>}
                </>
              ) : (
                <div>
                  Chưa có khoảng cách trồng định lượng trích dẫn riêng cho{' '}
                  <strong>{workspace.cropName}</strong> trong bộ tài liệu hiện có; thông số do nhà
                  vườn tự điều chỉnh theo thực tế đất.
                </div>
              )}
              <div className="pt-1">
                <Link
                  to={buildCropLibraryUrl(workspace, 'overview')}
                  onClick={() => setIsGuideOpen(false)}
                  className="font-semibold text-[#166534] hover:underline"
                >
                  {workspace.hasVerifiedProfile
                    ? 'Xem tài liệu kỹ thuật trong Giải pháp canh tác →'
                    : 'Mở Thư viện cây trồng trong Giải pháp canh tác →'}
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default PlantingDesignModule
