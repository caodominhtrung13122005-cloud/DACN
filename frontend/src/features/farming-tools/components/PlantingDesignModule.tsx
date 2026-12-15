import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  Copy,
  HelpCircle,
  LayoutGrid,
  MapPin,
  Printer,
  SlidersHorizontal,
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

  const layoutAreaConversion = useMemo(() => {
    if (!layoutOutcome.metrics) return null
    const outcome = evaluateSouthernArea(String(layoutOutcome.metrics.totalAreaSqm), 'm2')
    return outcome.status === 'valid' ? outcome.data : null
  }, [layoutOutcome.metrics])

  const layoutAllocation = useMemo(() => {
    const m = layoutOutcome.metrics
    if (!m || m.totalAreaSqm <= 0) return null
    const plantablePct = Math.max(0, Math.min(100, (m.plantableAreaSqm / m.totalAreaSqm) * 100))
    const nonPlantablePct = Math.max(0, 100 - plantablePct)
    return {
      totalAreaSqm: m.totalAreaSqm,
      plantableAreaSqm: m.plantableAreaSqm,
      nonPlantableAreaSqm: m.nonPlantableAreaSqm,
      plantablePct,
      nonPlantablePct,
    }
  }, [layoutOutcome.metrics])

  const riceAllocation = useMemo(() => {
    if (
      areaOutcome.status !== 'valid' ||
      !areaOutcome.data ||
      riceOutcome.status !== 'valid' ||
      !riceOutcome.data ||
      areaOutcome.data.sqm <= 0
    ) {
      return null
    }
    const totalAreaSqm = areaOutcome.data.sqm
    const plantableAreaSqm = riceOutcome.data.effectiveAreaSqm
    const nonPlantableAreaSqm = Math.max(0, totalAreaSqm - plantableAreaSqm)
    const plantablePct = Math.max(0, Math.min(100, (plantableAreaSqm / totalAreaSqm) * 100))
    const nonPlantablePct = Math.max(0, 100 - plantablePct)
    return {
      totalAreaSqm,
      plantableAreaSqm,
      nonPlantableAreaSqm,
      plantablePct,
      nonPlantablePct,
    }
  }, [areaOutcome, riceOutcome])

  const areaErrorText = areaOutcome.status === 'invalid_input' ? areaOutcome.errorMessage : null
  const subMode: DesignSubMode = workspace.designSubMode
  const isRice = workspace.calculationMethod === 'rice_kg_ha'
  const isAreaOnly = workspace.calculationMethod === 'area_only'
  const isRowSpacing = workspace.calculationMethod === 'row_spacing'
  const hasMissingSpacing =
    isRowSpacing &&
    (workspace.rowSpacingM.trim() === '' || workspace.plantSpacingM.trim() === '')
  const spacingIsFromSource =
    workspace.spacingOrigin === 'verified_source' && workspace.fieldAvailability.hasVerifiedSpacing
  const bedCanalIsFromSource =
    workspace.spacingOrigin === 'verified_source' && workspace.fieldAvailability.hasVerifiedBedOrCanal
  const [printDateVi] = useState<string>(() =>
    new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(new Date())
  )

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

  const renderConversionStrip = (
    data: { ha: number; sqm: number; congLon: number; congNho: number },
    title = 'Quy đổi diện tích khu đất'
  ) => (
    <div className="farming-tools-print-avoid-break space-y-2">
      <div className="text-[13px] font-bold text-[#334155]">{title}</div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="p-3 rounded-xl bg-[#F8FAF9] border border-[#DCEAE1]">
          <div className="text-[12.5px] font-medium text-[#475569]">Hecta</div>
          <div className="text-[15px] font-bold text-[#0F172A] tabular-nums mt-0.5">
            {formatAreaValueVi(data.ha, 'ha')} ha
          </div>
        </div>
        <div className="p-3 rounded-xl bg-[#F8FAF9] border border-[#DCEAE1]">
          <div className="text-[12.5px] font-medium text-[#475569]">Mét vuông</div>
          <div className="text-[15px] font-bold text-[#0F172A] tabular-nums mt-0.5">
            {formatAreaValueVi(data.sqm, 'm2')} m²
          </div>
        </div>
        <div className="p-3 rounded-xl bg-[#F8FAF9] border border-[#DCEAE1]">
          <div className="text-[12.5px] font-medium text-[#475569]">Công lớn (1.296 m²)</div>
          <div className="text-[15px] font-bold text-[#0F172A] tabular-nums mt-0.5">
            {formatAreaValueVi(data.congLon, 'cong_lon')}
          </div>
        </div>
        <div className="p-3 rounded-xl bg-[#F8FAF9] border border-[#DCEAE1]">
          <div className="text-[12.5px] font-medium text-[#475569]">Công nhỏ (1.000 m²)</div>
          <div className="text-[15px] font-bold text-[#0F172A] tabular-nums mt-0.5">
            {formatAreaValueVi(data.congNho, 'cong_nho')}
          </div>
        </div>
      </div>
    </div>
  )

  const renderAllocationBlock = (
    alloc: {
      totalAreaSqm: number
      plantableAreaSqm: number
      nonPlantableAreaSqm: number
      plantablePct: number
      nonPlantablePct: number
    },
    usableLabel: string,
    nonUsableLabel: string,
    totalSubLabel?: string
  ) => (
    <div
      data-testid="design-area-allocation"
      className="farming-tools-print-avoid-break rounded-xl border border-[#DCEAE1] bg-[#F8FBF9] p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[13.5px] font-bold text-[#063D2C]">Phân bổ diện tích sử dụng</span>
        <span className="text-[12.5px] font-semibold text-[#475569] tabular-nums">
          Trồng {formatViNumber(alloc.plantablePct, 1)}% · Mương/lối đi{' '}
          {formatViNumber(alloc.nonPlantablePct, 1)}%
        </span>
      </div>

      {/* Real Proportional Allocation Bar */}
      <div
        className="w-full h-3 rounded-full overflow-hidden bg-[#E2E8F0] flex"
        role="img"
        aria-label={`Phân bổ diện tích: ${formatViNumber(alloc.plantablePct, 1)}% trồng cây, ${formatViNumber(alloc.nonPlantablePct, 1)}% mương và lối đi`}
      >
        <div
          className="h-full bg-[#166534] transition-[width] duration-200"
          style={{ width: `${alloc.plantablePct}%` }}
        />
        <div
          className="h-full bg-[#60A5FA] transition-[width] duration-200"
          style={{ width: `${alloc.nonPlantablePct}%` }}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="rounded-xl bg-white border border-[#DCEAE1] p-3">
          <div className="text-[12.5px] font-medium text-[#475569]">Tổng diện tích đất</div>
          <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums mt-0.5">
            {formatAreaValueVi(alloc.totalAreaSqm, 'm2')} m²
          </div>
          {totalSubLabel && (
            <div className="text-[12.5px] text-[#64748B] tabular-nums mt-0.5">{totalSubLabel}</div>
          )}
        </div>

        <div className="rounded-xl bg-white border border-[#B7DEC4] p-3">
          <div className="flex items-center gap-1.5 text-[12.5px] font-medium text-[#14532D]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#166534] shrink-0" aria-hidden="true" />
            <span>{usableLabel}</span>
          </div>
          <div className="text-[16px] font-extrabold text-[#166534] tabular-nums mt-0.5">
            {formatAreaValueVi(alloc.plantableAreaSqm, 'm2')} m²
          </div>
          <div className="text-[12.5px] font-semibold text-[#166534] tabular-nums mt-0.5">
            Chiếm {formatViNumber(alloc.plantablePct, 1)}%
          </div>
        </div>

        <div className="rounded-xl bg-white border border-[#BFDBFE] p-3">
          <div className="flex items-center gap-1.5 text-[12.5px] font-medium text-[#1E3A8A]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#60A5FA] shrink-0" aria-hidden="true" />
            <span>{nonUsableLabel}</span>
          </div>
          <div className="text-[16px] font-extrabold text-[#1E3A8A] tabular-nums mt-0.5">
            {formatAreaValueVi(alloc.nonPlantableAreaSqm, 'm2')} m²
          </div>
          <div className="text-[12.5px] font-semibold text-[#1D4ED8] tabular-nums mt-0.5">
            Chiếm {formatViNumber(alloc.nonPlantablePct, 1)}%
          </div>
        </div>
      </div>
    </div>
  )

  return (
    <div className="farming-tools-printable space-y-5">
      {/* Print-Only Header & Input Parameters Summary Sheet */}
      <section
        aria-label="Thông tin phiếu in thiết kế vùng trồng"
        className="farming-tools-print-only rounded-xl border border-[#CBD5E1] p-4 space-y-3 bg-white"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] pb-2.5">
          <div>
            <div className="text-[12px] font-bold uppercase tracking-wider text-[#166534]">
              MEKAGREEN · Phiếu thiết kế vùng trồng
            </div>
            <h2 className="font-heading font-extrabold text-[22px] text-[#063D2C] mt-0.5">
              {workspace.cropName}
              {workspace.activeAreaName ? ` — ${workspace.activeAreaName}` : ''}
            </h2>
          </div>
          <div className="text-right text-[12.5px] text-[#475569] tabular-nums">
            <div>Ngày in: {printDateVi}</div>
            <div>
              {isRice
                ? 'Chế độ: Lúa nước (kg/ha)'
                : isAreaOnly
                  ? 'Chế độ: Quy đổi diện tích'
                  : subMode === 'layout'
                    ? 'Chế độ: Bố trí liếp & mương (2D)'
                    : 'Chế độ: Ước tính nhanh'}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[13px] text-[#334155]">
          <div>
            <strong>Diện tích nhập:</strong> {workspace.areaInput || '—'}{' '}
            {AREA_UNIT_LABELS[workspace.areaUnit].shortLabel}{' '}
            <span className="text-[#64748B]">(Người dùng nhập)</span>
          </div>
          <div>
            <strong>Giống dự phòng:</strong> {workspace.reservePercent || '0'}%
          </div>
          {isRowSpacing && (
            <>
              <div>
                <strong>Khoảng cách trồng:</strong> Hàng {workspace.rowSpacingM || '—'} m × Cây{' '}
                {workspace.plantSpacingM || '—'} m{' '}
                <span className="text-[#64748B]">
                  ({spacingIsFromSource ? 'Dữ liệu tham chiếu' : 'Người dùng nhập'})
                </span>
              </div>
              {subMode === 'layout' && (
                <>
                  <div>
                    <strong>Kích thước đất:</strong> Dài {workspace.lengthM || '—'} m × Rộng{' '}
                    {workspace.widthM || '—'} m
                  </div>
                  <div>
                    <strong>Liếp / Mương / Lối đi:</strong> {workspace.bedWidthM || '0'} m /{' '}
                    {workspace.canalWidthM || '0'} m / {workspace.pathWidthM || '0'} m
                  </div>
                  <div>
                    <strong>Kiểu bố trí:</strong>{' '}
                    {workspace.pattern === 'staggered' ? 'So le (nanh sấu)' : 'Hàng thẳng'}
                  </div>
                </>
              )}
            </>
          )}
          {isRice && (
            <>
              <div>
                <strong>Lượng lúa giống:</strong> {workspace.riceRateKgHa || '—'} kg/ha
              </div>
              <div>
                <strong>Trừ bờ, mương:</strong> {workspace.riceCanalLossPercent || '0'}%
              </div>
            </>
          )}
        </div>
      </section>

      {/* Page Title Row + "? Hướng dẫn" button */}
      <div className="farming-tools-no-print flex items-start justify-between gap-4">
        <div>
          <h1 className="font-heading font-extrabold text-[26px] sm:text-[30px] text-[#063D2C] leading-tight tracking-tight">
            {isRice
              ? 'Thiết kế vùng trồng — Lúa nước'
              : isAreaOnly
                ? 'Quy đổi diện tích đất trồng'
                : 'Thiết kế vùng trồng'}
          </h1>
          <p className="text-[15px] text-[#475569] mt-1">
            {isRice
              ? 'Nhập diện tích ruộng, tỷ lệ bờ mương và lượng lúa giống gieo sạ.'
              : isAreaOnly
                ? 'Quy đổi nhanh sang ha, m², công lớn (1.296 m²) và công nhỏ (1.000 m²).'
                : 'Ước tính nhanh số cây giống hoặc bố trí liếp, mương và xem sơ đồ 2D đúng tỷ lệ.'}
          </p>
        </div>

        <button
          type="button"
          id="open-design-guide-btn"
          onClick={() => setIsGuideOpen(true)}
          className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DCEAE1] bg-white hover:bg-[#F4FAF6] text-[#334155] text-sm font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
        >
          <HelpCircle className="w-4 h-4 text-[#64748B] shrink-0" aria-hidden="true" />
          <span>Hướng dẫn</span>
        </button>
      </div>

      {/* Cross-tool Soil & Water Alert (non-blocking) */}
      <div className="farming-tools-no-print">
        <CrossToolConditionNotice
          notice={overview.condition}
          onGoToCondition={() => onNavigateTool('condition')}
          onAskMekaAi={handleAskMekaAi}
        />
      </div>

      {/* 2 Clean Side-by-Side White Cards */}
      <div className="farming-tools-print-grid grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT CARD: Mode Switcher + Core Inputs */}
        <section
          aria-label="Nhập thông số trồng"
          className="farming-tools-no-print lg:col-span-5 bg-white rounded-2xl border border-[#DCEAE1] shadow-[0_1px_3px_rgba(6,61,44,0.05)] p-5 sm:p-6 space-y-4"
        >
          {/* Prominent 2-Mode Switcher for Spaced-Row Crops (Never hidden in accordion) */}
          {isRowSpacing && (
            <div className="space-y-1.5">
              <span className="block text-[13.5px] font-bold text-[#063D2C]">
                Chế độ thiết kế
              </span>
              <div
                role="tablist"
                aria-label="Chọn chế độ thiết kế vùng trồng"
                className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#F4FAF6] border border-[#CFE7D7]"
              >
                <button
                  type="button"
                  role="tab"
                  id="mode-quick-btn"
                  aria-selected={subMode === 'quick'}
                  onClick={() => onPatchDesign({ designSubMode: 'quick' })}
                  className={`min-h-[54px] px-3 py-2 rounded-lg text-left transition-colors cursor-pointer flex items-start gap-2 ${
                    subMode === 'quick'
                      ? 'bg-[#166534] text-white shadow-xs'
                      : 'bg-transparent text-[#334155] hover:bg-white/80'
                  }`}
                >
                  <SlidersHorizontal
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      subMode === 'quick' ? 'text-emerald-100' : 'text-[#166534]'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="min-w-0">
                    <span className="block text-[14px] font-bold leading-tight">
                      Ước tính nhanh
                    </span>
                    <span
                      className={`block text-[12px] leading-snug mt-0.5 ${
                        subMode === 'quick' ? 'text-emerald-100' : 'text-[#475569]'
                      }`}
                    >
                      Diện tích &amp; mật độ
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  role="tab"
                  id="open-2d-layout-btn"
                  aria-selected={subMode === 'layout'}
                  onClick={() => onPatchDesign({ designSubMode: 'layout' })}
                  className={`min-h-[54px] px-3 py-2 rounded-lg text-left transition-colors cursor-pointer flex items-start gap-2 ${
                    subMode === 'layout'
                      ? 'bg-[#166534] text-white shadow-xs'
                      : 'bg-transparent text-[#334155] hover:bg-white/80'
                  }`}
                >
                  <LayoutGrid
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      subMode === 'layout' ? 'text-emerald-100' : 'text-[#166534]'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="min-w-0">
                    <span className="block text-[14px] font-bold leading-tight">
                      Liếp &amp; mương (2D)
                    </span>
                    <span
                      className={`block text-[12px] leading-snug mt-0.5 ${
                        subMode === 'layout' ? 'text-emerald-100' : 'text-[#475569]'
                      }`}
                    >
                      Sơ đồ đúng tỷ lệ
                    </span>
                  </span>
                </button>
              </div>
            </div>
          )}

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
                className="w-full h-12 px-3 text-sm font-medium bg-[#FAFCFB] border border-[#CBD5E1] rounded-xl text-[#0F172A] focus:outline-none focus:border-[#15803D]"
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
            <div className="flex items-center justify-between gap-2">
              <span className="block text-sm font-semibold text-[#334155]">Cây trồng</span>
              <span
                className={`inline-flex px-2 py-0.5 rounded-full text-[12px] font-semibold ${
                  workspace.hasVerifiedProfile
                    ? 'bg-[#DCFCE7] text-[#166534]'
                    : 'bg-[#FEF3C7] text-[#92400E]'
                }`}
              >
                {workspace.hasVerifiedProfile ? 'Hồ sơ chuẩn' : 'Cây tham chiếu'}
              </span>
            </div>
            <button
              type="button"
              id="open-crop-picker-btn"
              onClick={onOpenCropPicker}
              className="w-full h-12 px-3.5 rounded-xl border border-[#CBD5E1] bg-white hover:border-[#166534] flex items-center justify-between gap-2 transition-colors cursor-pointer"
            >
              <span className="font-bold text-base text-[#0F172A] truncate">
                {workspace.cropName}
              </span>
              <span className="text-sm font-semibold text-[#14532D] inline-flex items-center gap-1 shrink-0">
                <span>Đổi cây</span>
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              </span>
            </button>
          </div>

          {/* 2. Area & Unit */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="design-area-input" className="block text-sm font-semibold text-[#334155]">
                Diện tích đất
              </label>
              <span className="inline-flex px-2 py-0.5 rounded-full bg-[#F1F5F9] text-[#475569] text-[12px] font-semibold">
                Người dùng nhập
              </span>
            </div>
            <div className="grid grid-cols-12 gap-2.5">
              <input
                id="design-area-input"
                type="text"
                inputMode="decimal"
                value={workspace.areaInput}
                onChange={(e) => onUpdateArea(e.target.value, workspace.areaUnit)}
                placeholder="VD: 2400"
                className={`col-span-7 h-12 px-3.5 text-base font-bold bg-white border rounded-xl text-[#0F172A] tabular-nums focus:outline-none focus:ring-2 ${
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
                className="col-span-5 h-12 px-2.5 text-sm font-semibold bg-white border border-[#CBD5E1] rounded-xl text-[#0F172A] focus:outline-none focus:border-[#15803D]"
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
                <p className="text-sm text-[#92400E] bg-[#FFFBEB] border border-[#FCD34D] rounded-xl px-3.5 py-2.5">
                  {workspace.cropName} chưa có khoảng cách gợi ý — hãy tự nhập theo thực tế vườn.
                </p>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#334155]">Khoảng cách trồng</span>
                  <span
                    data-testid="design-spacing-origin-badge"
                    className={`inline-flex px-2 py-0.5 rounded-full text-[12px] font-semibold ${
                      spacingIsFromSource
                        ? 'bg-[#DCFCE7] text-[#166534]'
                        : 'bg-[#F1F5F9] text-[#475569]'
                    }`}
                  >
                    {spacingIsFromSource ? 'Dữ liệu tham chiếu' : 'Người dùng nhập'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="design-row-spacing"
                      className="block text-[13.5px] font-semibold text-[#334155]"
                    >
                      Hàng cách hàng (m)
                    </label>
                    <input
                      id="design-row-spacing"
                      type="text"
                      inputMode="decimal"
                      placeholder="VD: 5"
                      value={workspace.rowSpacingM}
                      onChange={(e) => onPatchDesign({ rowSpacingM: e.target.value })}
                      className={`w-full h-12 px-3.5 text-base font-bold bg-white border rounded-xl text-[#0F172A] tabular-nums focus:outline-none focus:ring-2 ${
                        (subMode === 'layout'
                          ? layoutOutcome.errors.rowSpacingM
                          : quickOutcome.errors.rowSpacingM)
                          ? 'border-[#DC2626] focus:ring-[#DC2626]/20'
                          : 'border-[#CBD5E1] focus:border-[#15803D] focus:ring-[#15803D]/15'
                      }`}
                    />
                    {(subMode === 'layout'
                      ? layoutOutcome.errors.rowSpacingM
                      : quickOutcome.errors.rowSpacingM) && (
                      <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                        {subMode === 'layout'
                          ? layoutOutcome.errors.rowSpacingM
                          : quickOutcome.errors.rowSpacingM}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="design-plant-spacing"
                      className="block text-[13.5px] font-semibold text-[#334155]"
                    >
                      Cây cách cây (m)
                    </label>
                    <input
                      id="design-plant-spacing"
                      type="text"
                      inputMode="decimal"
                      placeholder="VD: 4"
                      value={workspace.plantSpacingM}
                      onChange={(e) => onPatchDesign({ plantSpacingM: e.target.value })}
                      className={`w-full h-12 px-3.5 text-base font-bold bg-white border rounded-xl text-[#0F172A] tabular-nums focus:outline-none focus:ring-2 ${
                        (subMode === 'layout'
                          ? layoutOutcome.errors.plantSpacingM
                          : quickOutcome.errors.plantSpacingM)
                          ? 'border-[#DC2626] focus:ring-[#DC2626]/20'
                          : 'border-[#CBD5E1] focus:border-[#15803D] focus:ring-[#15803D]/15'
                      }`}
                    />
                    {(subMode === 'layout'
                      ? layoutOutcome.errors.plantSpacingM
                      : quickOutcome.errors.plantSpacingM) && (
                      <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                        {subMode === 'layout'
                          ? layoutOutcome.errors.plantSpacingM
                          : quickOutcome.errors.plantSpacingM}
                      </p>
                    )}
                  </div>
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
                      className={`h-11 rounded-xl text-sm font-bold border transition-colors cursor-pointer ${
                        workspace.reservePercent === preset
                          ? 'bg-[#ECF8F0] text-[#14532D] border-[#166534]'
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
                    className="h-11 px-2 text-center text-sm font-bold bg-white border border-[#CBD5E1] rounded-xl text-[#0F172A] tabular-nums focus:outline-none focus:border-[#15803D]"
                  />
                </div>
              </div>

              {/* 2D Bed & Canal Inputs Panel (Directly visible whenever in `layout` mode) */}
              {subMode === 'layout' && (
                <div
                  data-testid="design-2d-inputs-panel"
                  className="rounded-xl border border-[#CFE7D7] bg-[#F8FBF9] p-4 space-y-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[14px] font-bold text-[#063D2C]">
                      Thông số bố trí liếp &amp; mương (2D)
                    </span>
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-full text-[12px] font-semibold ${
                        bedCanalIsFromSource
                          ? 'bg-[#DCFCE7] text-[#166534]'
                          : 'bg-white border border-[#CBD5E1] text-[#475569]'
                      }`}
                    >
                      {bedCanalIsFromSource ? 'Gợi ý tham chiếu' : 'Người dùng nhập'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label htmlFor="design-length-m" className="block text-[13.5px] font-semibold text-[#334155]">
                        Chiều dài đất (m)
                      </label>
                      <input
                        id="design-length-m"
                        type="text"
                        inputMode="decimal"
                        value={workspace.lengthM}
                        onChange={(e) => onUpdateDimensions(e.target.value, workspace.widthM)}
                        className={`w-full h-12 px-3 text-base font-bold bg-white border rounded-xl tabular-nums focus:outline-none ${
                          layoutOutcome.errors.lengthM
                            ? 'border-[#DC2626]'
                            : 'border-[#CBD5E1] focus:border-[#15803D]'
                        }`}
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="design-width-m" className="block text-[13.5px] font-semibold text-[#334155]">
                        Chiều rộng đất (m)
                      </label>
                      <input
                        id="design-width-m"
                        type="text"
                        inputMode="decimal"
                        value={workspace.widthM}
                        onChange={(e) => onUpdateDimensions(workspace.lengthM, e.target.value)}
                        className={`w-full h-12 px-3 text-base font-bold bg-white border rounded-xl tabular-nums focus:outline-none ${
                          layoutOutcome.errors.widthM
                            ? 'border-[#DC2626]'
                            : 'border-[#CBD5E1] focus:border-[#15803D]'
                        }`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="space-y-1">
                      <label htmlFor="design-bed-width" className="block text-[13.5px] font-semibold text-[#334155]">
                        Liếp (m)
                      </label>
                      <input
                        id="design-bed-width"
                        type="text"
                        inputMode="decimal"
                        value={workspace.bedWidthM}
                        onChange={(e) => onPatchDesign({ bedWidthM: e.target.value })}
                        className="w-full h-12 px-3 text-base font-bold bg-white border border-[#CBD5E1] rounded-xl tabular-nums focus:outline-none focus:border-[#15803D]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="design-canal-width" className="block text-[13.5px] font-semibold text-[#334155]">
                        Mương (m)
                      </label>
                      <input
                        id="design-canal-width"
                        type="text"
                        inputMode="decimal"
                        value={workspace.canalWidthM}
                        onChange={(e) => onPatchDesign({ canalWidthM: e.target.value })}
                        className="w-full h-12 px-3 text-base font-bold bg-white border border-[#CBD5E1] rounded-xl tabular-nums focus:outline-none focus:border-[#15803D]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="design-path-width" className="block text-[13.5px] font-semibold text-[#334155]">
                        Lối đi (m)
                      </label>
                      <input
                        id="design-path-width"
                        type="text"
                        inputMode="decimal"
                        value={workspace.pathWidthM}
                        onChange={(e) => onPatchDesign({ pathWidthM: e.target.value })}
                        className="w-full h-12 px-3 text-base font-bold bg-white border border-[#CBD5E1] rounded-xl tabular-nums focus:outline-none focus:border-[#15803D]"
                      />
                    </div>
                  </div>

                  {(layoutOutcome.errors.lengthM ||
                    layoutOutcome.errors.widthM ||
                    layoutOutcome.errors.bedWidthM ||
                    layoutOutcome.errors.canalWidthM ||
                    layoutOutcome.errors.pathWidthM) && (
                    <p role="alert" className="text-[13px] font-medium text-[#B91C1C]">
                      {layoutOutcome.errors.lengthM ||
                        layoutOutcome.errors.widthM ||
                        layoutOutcome.errors.bedWidthM ||
                        layoutOutcome.errors.canalWidthM ||
                        layoutOutcome.errors.pathWidthM}
                    </p>
                  )}

                  <div className="space-y-1.5">
                    <span className="block text-[13.5px] font-semibold text-[#334155]">
                      Kiểu bố trí hàng cây
                    </span>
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
                          className={`min-h-[44px] rounded-xl text-sm font-bold border transition-colors cursor-pointer ${
                            workspace.pattern === opt.key
                              ? 'bg-[#ECF8F0] border-[#166534] text-[#063D2C]'
                              : 'bg-white border-[#CBD5E1] text-[#334155] hover:border-[#86C9A2]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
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
                  className="w-full h-12 px-3.5 text-base font-bold bg-white border border-[#CBD5E1] rounded-xl tabular-nums focus:outline-none focus:border-[#15803D]"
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
                    className="w-full h-12 px-3.5 text-base font-bold bg-white border border-[#CBD5E1] rounded-xl tabular-nums focus:outline-none focus:border-[#15803D]"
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
                    className="w-full h-12 px-3.5 text-base font-bold bg-white border border-[#CBD5E1] rounded-xl tabular-nums focus:outline-none focus:border-[#15803D]"
                  />
                </div>
              </div>
            </div>
          )}

          {/* 3C. Area-Only Crop Notice */}
          {isAreaOnly && (
            <p className="text-sm text-[#78350F] bg-[#FFFBEB] border border-[#FCD34D] rounded-xl px-3.5 py-2.5 leading-relaxed">
              <strong>{workspace.cropName}</strong> thường trồng dày theo luống, chưa áp dụng công
              thức hàng cây ăn trái.
            </p>
          )}
        </section>

        {/* RIGHT CARD: Upgraded Results + Allocation + 2D Diagram + Print / Copy */}
        <section
          aria-label="Kết quả tính toán"
          className="farming-tools-print-sheet lg:col-span-7 bg-white rounded-2xl border border-[#DCEAE1] shadow-[0_1px_3px_rgba(6,61,44,0.05)] p-5 sm:p-6 space-y-5"
        >
          {/* Clear Result Provenance Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E6EFE9]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex px-2.5 py-1 rounded-full bg-[#ECF8F0] border border-[#CFE7D7] text-[12.5px] font-bold text-[#166534]">
                Kết quả ước tính
              </span>
              {isRowSpacing && (
                <span className="inline-flex px-2.5 py-1 rounded-full bg-[#F1F5F9] text-[12.5px] font-semibold text-[#475569]">
                  {subMode === 'layout'
                    ? 'Đã trừ liếp, mương & lối đi'
                    : 'Chưa trừ mương và lối đi'}
                </span>
              )}
            </div>
            {workspace.activeAreaName && (
              <span className="text-[12.5px] font-semibold text-[#065F46] bg-[#E8F5EC] px-2.5 py-1 rounded-full">
                Vườn: {workspace.activeAreaName}
              </span>
            )}
          </div>

          {/* A. Quick Orchard Result */}
          {isRowSpacing && subMode === 'quick' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <div className="text-[14px] font-semibold text-[#475569]">
                  Cây giống cần chuẩn bị — {workspace.cropName}
                </div>
                {quickOutcome.status === 'valid' && quickOutcome.data ? (
                  <>
                    <div className="font-heading font-extrabold text-[40px] sm:text-[44px] text-[#166534] leading-tight tabular-nums">
                      {formatViNumber(quickOutcome.data.totalPlants, 0)}{' '}
                      <span className="text-2xl font-bold">cây</span>
                    </div>
                    <div className="text-[15px] font-semibold text-[#1E293B] tabular-nums">
                      {formatViNumber(quickOutcome.data.basePlants, 0)} cây trồng chính ·{' '}
                      {formatViNumber(quickOutcome.data.reservePlants, 0)} cây dự phòng (
                      {workspace.reservePercent || '0'}%)
                    </div>
                  </>
                ) : (
                  <p className="text-base text-[#64748B] pt-1">
                    Nhập diện tích và khoảng cách trồng bên trái để xem số cây giống.
                  </p>
                )}
              </div>

              {areaOutcome.status === 'valid' &&
                areaOutcome.data &&
                renderConversionStrip(areaOutcome.data, 'Quy đổi tổng diện tích (chưa trừ mương, lối đi)')}

              {/* Clean Illustrative Dot Grid + Direct Switch to 2D */}
              <div className="rounded-xl bg-[#F6FAF7] border border-[#DCEAE1] p-4 space-y-3">
                <div className="flex items-center justify-center py-1">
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
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-1 border-t border-[#E6EFE9]">
                  <p className="text-[13.5px] text-[#475569]">
                    Sơ đồ minh họa ước tính nhanh, chưa trừ diện tích mương và lối đi.
                  </p>
                  <button
                    type="button"
                    onClick={() => onPatchDesign({ designSubMode: 'layout' })}
                    className="farming-tools-no-print min-h-[40px] px-3.5 py-1.5 rounded-xl bg-white border border-[#166534] hover:bg-[#ECF8F0] text-[#063D2C] text-[13.5px] font-bold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors cursor-pointer"
                  >
                    <LayoutGrid className="w-4 h-4 text-[#166534]" aria-hidden="true" />
                    <span>Vẽ sơ đồ liếp &amp; mương 2D</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* B. Detailed 2D Layout Result */}
          {isRowSpacing && subMode === 'layout' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <div className="text-[14px] font-semibold text-[#475569]">
                  Cây giống cần chuẩn bị (đã trừ liếp, mương &amp; lối đi) — {workspace.cropName}
                </div>
                {layoutOutcome.status === 'valid' && layoutOutcome.metrics ? (
                  <>
                    <div className="font-heading font-extrabold text-[40px] sm:text-[44px] text-[#166534] leading-tight tabular-nums">
                      {formatViNumber(layoutOutcome.metrics.totalSeedlings, 0)}{' '}
                      <span className="text-2xl font-bold">cây</span>
                    </div>
                    <div className="text-[15px] font-semibold text-[#1E293B] tabular-nums">
                      {formatViNumber(layoutOutcome.metrics.plantedTrees, 0)} cây bố trí trên{' '}
                      {layoutOutcome.metrics.bedCount} liếp ·{' '}
                      {formatViNumber(layoutOutcome.metrics.reserveTrees, 0)} cây dự phòng
                    </div>
                  </>
                ) : (
                  <p className="text-base text-[#64748B]">
                    Kiểm tra lại thông số khu đất bên trái để vẽ sơ đồ 2D.
                  </p>
                )}
              </div>

              {layoutAllocation &&
                layoutOutcome.metrics &&
                renderAllocationBlock(
                  layoutAllocation,
                  'Diện tích trồng (trên liếp)',
                  'Mương & lối đi',
                  `Khu đất ${layoutOutcome.metrics.lengthM} × ${layoutOutcome.metrics.widthM} m`
                )}

              {layoutAreaConversion &&
                renderConversionStrip(layoutAreaConversion, 'Quy đổi tổng diện tích khu đất')}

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
              <div className="space-y-1.5">
                <div className="text-[14px] font-semibold text-[#475569]">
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

              {riceAllocation &&
                renderAllocationBlock(
                  riceAllocation,
                  'Diện tích gieo sạ',
                  'Bờ & mương trừ',
                  `Trừ bờ mương ${workspace.riceCanalLossPercent || '0'}%`
                )}

              {areaOutcome.status === 'valid' &&
                areaOutcome.data &&
                renderConversionStrip(areaOutcome.data, 'Quy đổi tổng diện tích ruộng')}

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
            <div className="space-y-4">
              <div className="space-y-1">
                <div className="text-[14px] font-semibold text-[#475569]">
                  Quy đổi diện tích — {workspace.cropName}
                </div>
                {areaOutcome.status === 'valid' && areaOutcome.data ? (
                  <div className="font-heading font-extrabold text-[40px] text-[#166534] leading-tight tabular-nums">
                    {formatAreaValueVi(areaOutcome.data.sqm, 'm2')}{' '}
                    <span className="text-2xl font-bold">m²</span>
                  </div>
                ) : (
                  <p className="text-base text-[#64748B]">Nhập diện tích hợp lệ bên trái.</p>
                )}
              </div>

              {areaOutcome.status === 'valid' &&
                areaOutcome.data &&
                renderConversionStrip(areaOutcome.data, 'Bảng quy đổi đơn vị Nam Bộ')}
            </div>
          )}

          {/* Action Row: "In / Lưu PDF" | "Sao chép kết quả" */}
          <div className="farming-tools-no-print pt-3 border-t border-[#E6EFE9] grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              id="design-print-btn"
              onClick={handlePrint}
              className="min-h-[48px] px-4 py-2.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F4FAF6] hover:border-[#166534] text-[#0F172A] text-[15px] font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4 text-[#166534] shrink-0" aria-hidden="true" />
              <span>In / Lưu PDF</span>
            </button>
            <button
              type="button"
              id="design-copy-btn"
              onClick={() => void handleCopyResult()}
              className="min-h-[48px] px-4 py-2.5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-[15px] font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Sao chép kết quả</span>
            </button>
          </div>

          {isFarmer && prefillParams && (
            <div className="farming-tools-no-print pt-1 flex justify-end">
              <button
                type="button"
                id="design-save-farmer-area-btn"
                onClick={handleGoToCreateArea}
                className="min-h-[40px] px-3 py-1.5 rounded-lg text-[14.5px] font-bold text-[#166534] hover:bg-[#ECF8F0] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>Lưu diện tích vào Cổng Nông dân</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </section>
      </div>

      {/* Quiet Bottom Cross-Links (with right clearance so floating Meka AI button never covers links) */}
      <div className="farming-tools-no-print flex flex-wrap items-center justify-between gap-3 pt-1 sm:pr-44 2xl:pr-0 text-[15px] font-semibold text-[#14532D]">
        <button
          type="button"
          onClick={() => onNavigateTool('season')}
          className="hover:underline inline-flex items-center gap-1 cursor-pointer"
        >
          <span>Kế hoạch mùa vụ</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          id="ask-meka-design-btn"
          onClick={handleAskMekaAi}
          className="hover:underline inline-flex items-center gap-1.5 text-[#087F5B] cursor-pointer"
        >
          <span>Hỏi Meka AI về {workspace.cropName}</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTool('condition')}
          className="hover:underline inline-flex items-center gap-1 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Đánh giá điều kiện canh tác</span>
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
          className="farming-tools-no-print fixed inset-0 z-50 bg-[#063D2C]/45 flex items-center justify-center p-4"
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
