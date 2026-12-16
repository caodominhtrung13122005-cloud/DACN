import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Copy,
  Droplets,
  HelpCircle,
  LayoutGrid,
  MapPin,
  MessageSquare,
  Printer,
  RotateCcw,
  Share2,
  SlidersHorizontal,
  WifiOff,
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
import {
  getVerifiedPlantingDefaults,
  type UnifiedCropDirectoryItem,
} from '../cropDirectoryBridge'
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

const RESERVE_PRESETS = ['0', '5', '10'] as const

function formatViDisplayNumeric(raw: string | number | null | undefined, maxDecimals = 1): string {
  if (raw === null || raw === undefined) return '—'
  const parsed = parseNumericInput(raw)
  if (parsed.status === 'valid' && parsed.value !== null) {
    return formatViNumber(parsed.value, maxDecimals)
  }
  const str = String(raw).trim()
  return str ? str.replace('.', ',') : '—'
}

/**
 * Format numeric input value with Vietnamese comma when unfocused (no thousand separators
 * inside <input> so re-parsing never mistakes "." for a decimal point).
 */
function formatInputViValue(raw: string, isFocused: boolean, maxDecimals?: number): string {
  if (isFocused) return raw
  const trimmed = raw.trim()
  if (!trimmed) return ''
  if (maxDecimals !== undefined) {
    const parsed = parseNumericInput(trimmed)
    if (parsed.status === 'valid' && parsed.value !== null) {
      return String(Number(parsed.value.toFixed(maxDecimals))).replace('.', ',')
    }
  }
  return trimmed.replace('.', ',')
}

function normalizeViText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function areCropNamesDifferent(areaCropName: string, selectedCropName: string): boolean {
  const a = normalizeViText(areaCropName)
  const b = normalizeViText(selectedCropName)
  if (!a || !b) return false
  if (a === b || a.includes(b) || b.includes(a)) return false
  return true
}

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
 * GĐ4.1b Refined Planting Design Utility:
 * - Preserves 100% of calculators, gardenLayoutEngine, PlantingDesign2DCanvas, and 3 branches (row_spacing / rice_kg_ha / area_only).
 * - Compact allocation bar + collapsible area conversion so 2D diagram sits right below the tree count.
 * - Clean 0% / 5% / 10% / "Khác" reserve selector with % suffix.
 * - Honest data-driven defaults & area crop-mismatch warning (never guesses crop from area.name).
 * - Mobile 375–390px sticky result bar with explicit clearance for floating Meka AI button.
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
  const [showAreaConversion, setShowAreaConversion] = useState(false)
  const [hasEditedDimensions, setHasEditedDimensions] = useState(false)
  const [focusedInputKey, setFocusedInputKey] = useState<string | null>(null)
  const lengthInputRef = useRef<HTMLInputElement | null>(null)
  const preCustomAreaRef = useRef<{ areaInput: string; areaUnit: SouthernAreaUnit } | null>(null)
  const [customReserveRequested, setCustomReserveRequested] = useState<boolean>(
    () => !RESERVE_PRESETS.includes(workspace.reservePercent.trim() as (typeof RESERVE_PRESETS)[number])
  )
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  )

  const [printDateVi] = useState<string>(() =>
    new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(new Date())
  )

  useEffect(() => {
    if (typeof window === 'undefined') return
    const handleOnline = () => setIsOffline(false)
    const handleOffline = () => setIsOffline(true)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  useEffect(() => {
    if (!isGuideOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsGuideOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isGuideOpen])

  const handleAskMekaAi = () => {
    openChatWithPrompt({
      cropName: workspace.cropName,
      cropSlug: workspace.publishedCropSlug,
      productionAreaId: selectedFarmerAreaId ? Number(selectedFarmerAreaId) : null,
      prompt: buildWorkspaceMekaAiPrompt(workspace, 'design'),
    })
  }

  const handleLoadFarmerArea = (areaIdStr: string) => {
    setHasEditedDimensions(false)
    onSelectFarmerAreaId(areaIdStr)
    const found = farmerAreas.find((a) => String(a.id) === areaIdStr)
    if (found) {
      toast.success(`Đã nạp diện tích từ vườn "${found.name}".`)
    }
  }

  // Real area crop check (strictly from area.crop_name / current_season.crop_name — NEVER guesses from area.name)
  const selectedFarmerArea = useMemo(
    () => farmerAreas.find((a) => String(a.id) === selectedFarmerAreaId) ?? null,
    [farmerAreas, selectedFarmerAreaId]
  )
  const selectedAreaRealCrop = useMemo(() => {
    if (!selectedFarmerArea) return null
    const raw =
      selectedFarmerArea.crop_name?.trim() ||
      selectedFarmerArea.current_season?.crop_name?.trim() ||
      ''
    return raw || null
  }, [selectedFarmerArea])
  const hasAreaCropMismatch = Boolean(
    selectedAreaRealCrop && areCropNamesDifferent(selectedAreaRealCrop, workspace.cropName)
  )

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

  const isUsingUserEnteredArea = Boolean(
    !hasEditedDimensions && areaOutcome.status === 'valid' && areaOutcome.data
  )

  const effectiveAreaSqmForPrefill =
    workspace.calculationMethod === 'row_spacing' &&
    workspace.designSubMode === 'layout' &&
    layoutOutcome.metrics
      ? isUsingUserEnteredArea && areaOutcome.data
        ? areaOutcome.data.sqm
        : layoutOutcome.metrics.totalAreaSqm
      : areaOutcome.status === 'valid' && areaOutcome.data
        ? areaOutcome.data.sqm
        : 0

  const prefillParams = useMemo(
    () => buildProductionAreaPrefillParams(effectiveAreaSqmForPrefill),
    [effectiveAreaSqmForPrefill]
  )

  const layoutAreaConversion = useMemo(() => {
    if (!layoutOutcome.metrics) return null
    if (isUsingUserEnteredArea && areaOutcome.data) {
      return areaOutcome.data
    }
    const outcome = evaluateSouthernArea(String(layoutOutcome.metrics.totalAreaSqm), 'm2')
    return outcome.status === 'valid' ? outcome.data : null
  }, [layoutOutcome.metrics, isUsingUserEnteredArea, areaOutcome.data])

  const layoutAllocation = useMemo(() => {
    const m = layoutOutcome.metrics
    if (!m || m.totalAreaSqm <= 0) return null
    const baseTotalSqm =
      isUsingUserEnteredArea && areaOutcome.data ? areaOutcome.data.sqm : m.totalAreaSqm
    const plantableRatio = Math.max(0, Math.min(1, m.plantableAreaSqm / m.totalAreaSqm))
    const plantablePct = plantableRatio * 100
    const nonPlantablePct = Math.max(0, 100 - plantablePct)

    let totalAreaSqm: number
    let nonPlantableAreaSqm: number
    let plantableAreaSqm: number
    if (baseTotalSqm >= 100) {
      totalAreaSqm = Math.round(baseTotalSqm)
      nonPlantableAreaSqm = Math.round(totalAreaSqm * (1 - plantableRatio))
      plantableAreaSqm = Math.max(0, totalAreaSqm - nonPlantableAreaSqm)
    } else {
      totalAreaSqm = Number(baseTotalSqm.toFixed(2))
      nonPlantableAreaSqm = Number((totalAreaSqm * (1 - plantableRatio)).toFixed(2))
      plantableAreaSqm = Number(Math.max(0, totalAreaSqm - nonPlantableAreaSqm).toFixed(2))
    }

    return {
      totalAreaSqm,
      plantableAreaSqm,
      nonPlantableAreaSqm,
      plantablePct,
      nonPlantablePct,
    }
  }, [layoutOutcome.metrics, isUsingUserEnteredArea, areaOutcome.data])

  const primaryBedRowCount = useMemo(() => {
    if (layoutOutcome.status !== 'valid') return 0
    return layoutOutcome.svg.bands.find((b) => b.kind === 'bed')?.rowCount ?? 0
  }, [layoutOutcome])

  const singleRowSpacingInfo = useMemo(() => {
    if (
      workspace.designSubMode !== 'layout' ||
      layoutOutcome.status !== 'valid' ||
      !layoutOutcome.metrics
    ) {
      return null
    }
    const m = layoutOutcome.metrics
    if (
      primaryBedRowCount === 1 &&
      m.withinBedRowSpacingM === null &&
      m.acrossCanalRowSpacingM !== null
    ) {
      return {
        acrossCanalRowSpacingM: m.acrossCanalRowSpacingM,
        twoRowMinBedWidthM: Number((m.rowSpacingM * 2).toFixed(1)),
      }
    }
    return null
  }, [workspace.designSubMode, layoutOutcome, primaryBedRowCount])

  const bedStructureInfo = useMemo(() => {
    if (layoutOutcome.status !== 'valid' || !layoutOutcome.metrics) return null
    const m = layoutOutcome.metrics
    if (m.bedCount <= 0) return null
    if (m.canalWidthM <= 1e-9 || m.bedCount === 1) {
      return {
        summaryText: `${m.bedCount} liếp rộng ${formatViNumber(m.bedWidthM, 1)} m`,
        hasNarrowPlantedEdgeBed: false,
      }
    }
    const totalBedWidth =
      m.usableLengthForBedsM > 0 ? m.plantableAreaSqm / m.usableLengthForBedsM : 0
    const fullBeds = m.bedCount - 1
    const lastBedWidthM = totalBedWidth - fullBeds * m.bedWidthM
    const hasPartialEdgeBed = lastBedWidthM > 0.05 && lastBedWidthM < m.bedWidthM - 0.05
    if (!hasPartialEdgeBed) {
      return {
        summaryText: `${m.bedCount} liếp rộng ${formatViNumber(m.bedWidthM, 1)} m`,
        hasNarrowPlantedEdgeBed: false,
      }
    }
    const bedBandsInSvg = layoutOutcome.svg.bands.filter((b) => b.kind === 'bed')
    let edgeBedHasOneRow = false
    if (!layoutOutcome.svg.isRepresentativeSample && bedBandsInSvg.length === m.bedCount) {
      edgeBedHasOneRow = bedBandsInSvg[bedBandsInSvg.length - 1].rowCount === 1
    } else {
      const effectiveRowStep =
        m.pattern === 'staggered' ? m.rowSpacingM * (Math.sqrt(3) / 2) : m.rowSpacingM
      const edgeRowsRaw = Math.floor(Number((lastBedWidthM / effectiveRowStep).toFixed(9)))
      edgeBedHasOneRow =
        edgeRowsRaw === 1 ||
        (edgeRowsRaw === 0 &&
          m.canalWidthM > 1e-9 &&
          lastBedWidthM >= 1.5 - 1e-9 &&
          lastBedWidthM + m.canalWidthM >= m.rowSpacingM - 1e-9)
    }
    return {
      summaryText: `${fullBeds} liếp rộng ${formatViNumber(m.bedWidthM, 1)} m + 1 liếp mép ${formatViNumber(lastBedWidthM, 1)} m`,
      hasNarrowPlantedEdgeBed: edgeBedHasOneRow,
    }
  }, [layoutOutcome])

  const showQuickReductionNote = useMemo(() => {
    if (
      workspace.designSubMode !== 'layout' ||
      quickOutcome.status !== 'valid' ||
      !quickOutcome.data ||
      quickOutcome.data.basePlants <= 0 ||
      layoutOutcome.status !== 'valid' ||
      !layoutOutcome.metrics ||
      layoutOutcome.metrics.plantedTrees <= 0 ||
      primaryBedRowCount <= 0
    ) {
      return false
    }
    return layoutOutcome.metrics.plantedTrees < quickOutcome.data.basePlants * 0.9
  }, [workspace.designSubMode, quickOutcome, layoutOutcome, primaryBedRowCount])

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

  // Grounded verified defaults from cropDirectoryBridge (ONLY real sourced defaults — never hardcoded)
  const verifiedDefaults = useMemo(
    () => getVerifiedPlantingDefaults(workspace.publishedCropSlug),
    [workspace.publishedCropSlug]
  )
  const hasVerifiedSpacingDefaults = Boolean(
    verifiedDefaults?.rowSpacingM && verifiedDefaults?.plantSpacingM
  )
  const hasVerifiedBedCanalDefaults = Boolean(
    verifiedDefaults?.bedWidthM || verifiedDefaults?.canalWidthM
  )

  const isSpacingEdited = useMemo(() => {
    if (!hasVerifiedSpacingDefaults || !verifiedDefaults) return false
    const curRow = parseNumericInput(workspace.rowSpacingM).value
    const curPlant = parseNumericInput(workspace.plantSpacingM).value
    const defRow = Number(verifiedDefaults.rowSpacingM)
    const defPlant = Number(verifiedDefaults.plantSpacingM)
    return curRow !== defRow || curPlant !== defPlant
  }, [hasVerifiedSpacingDefaults, verifiedDefaults, workspace.rowSpacingM, workspace.plantSpacingM])

  const isSpacingTighterThanRecommended = useMemo(() => {
    if (!hasVerifiedSpacingDefaults || !verifiedDefaults) return false
    const curRow = parseNumericInput(workspace.rowSpacingM).value
    const curPlant = parseNumericInput(workspace.plantSpacingM).value
    const defRow = Number(verifiedDefaults.rowSpacingM)
    const defPlant = Number(verifiedDefaults.plantSpacingM)
    if (curRow === null || curPlant === null || curRow <= 0 || curPlant <= 0) return false
    return curRow < defRow || curPlant < defPlant
  }, [hasVerifiedSpacingDefaults, verifiedDefaults, workspace.rowSpacingM, workspace.plantSpacingM])

  const isBedCanalEdited = useMemo(() => {
    if (!hasVerifiedBedCanalDefaults || !verifiedDefaults) return false
    const curBed = parseNumericInput(workspace.bedWidthM).value
    const curCanal = parseNumericInput(workspace.canalWidthM).value
    const defBed = verifiedDefaults.bedWidthM ? Number(verifiedDefaults.bedWidthM) : null
    const defCanal = verifiedDefaults.canalWidthM ? Number(verifiedDefaults.canalWidthM) : null
    if (defBed !== null && curBed !== defBed) return true
    if (defCanal !== null && curCanal !== defCanal) return true
    return false
  }, [hasVerifiedBedCanalDefaults, verifiedDefaults, workspace.bedWidthM, workspace.canalWidthM])

  const isReservePresetSelected = RESERVE_PRESETS.includes(
    workspace.reservePercent.trim() as (typeof RESERVE_PRESETS)[number]
  )
  const isCustomReserveActive = customReserveRequested || !isReservePresetSelected

  const areaErrorText = areaOutcome.status === 'invalid_input' ? areaOutcome.errorMessage : null
  const subMode: DesignSubMode = workspace.designSubMode
  const isRice = workspace.calculationMethod === 'rice_kg_ha'
  const isAreaOnly = workspace.calculationMethod === 'area_only'
  const isRowSpacing = workspace.calculationMethod === 'row_spacing'
  const hasMissingSpacing =
    isRowSpacing &&
    (workspace.rowSpacingM.trim() === '' || workspace.plantSpacingM.trim() === '')

  const farmerPrefillTarget = useMemo(() => {
    const query = prefillParams
      ? new URLSearchParams({
          area_value: prefillParams.area_value,
          area_unit: prefillParams.area_unit,
        }).toString()
      : ''
    return query ? `/farmer/production-areas/new?${query}` : '/farmer/production-areas/new'
  }, [prefillParams])

  const handleGoToCreateArea = () => {
    if (!isFarmer || !prefillParams) return
    navigate(farmerPrefillTarget)
  }

  const handleResetSpacingToDefault = () => {
    if (!verifiedDefaults?.rowSpacingM || !verifiedDefaults?.plantSpacingM) return
    onPatchDesign({
      rowSpacingM: verifiedDefaults.rowSpacingM,
      plantSpacingM: verifiedDefaults.plantSpacingM,
    })
  }

  const handleResetBedCanalToDefault = () => {
    if (!verifiedDefaults) return
    const patch: { bedWidthM?: string; canalWidthM?: string } = {}
    if (verifiedDefaults.bedWidthM) patch.bedWidthM = verifiedDefaults.bedWidthM
    if (verifiedDefaults.canalWidthM) patch.canalWidthM = verifiedDefaults.canalWidthM
    if (Object.keys(patch).length > 0) {
      onPatchDesign(patch)
    }
  }

  const handleStartManualDimensions = () => {
    if (!hasEditedDimensions) {
      preCustomAreaRef.current = {
        areaInput: workspace.areaInput,
        areaUnit: workspace.areaUnit,
      }
    }
    lengthInputRef.current?.focus()
    lengthInputRef.current?.select()
  }

  const handleResetDimensionsToAuto = () => {
    const restoreArea = preCustomAreaRef.current ?? {
      areaInput: workspace.areaInput,
      areaUnit: workspace.areaUnit,
    }
    preCustomAreaRef.current = null
    setHasEditedDimensions(false)
    onUpdateDimensions('3', '2')
    onUpdateArea(restoreArea.areaInput, restoreArea.areaUnit)
  }

  const buildResultSummaryText = (): string | null => {
    let summary = `MEKAGREEN — Thiết kế vùng trồng (${workspace.cropName})\n`
    if (isRice && riceOutcome.status === 'valid' && riceOutcome.data) {
      summary += `Tổng lúa giống: ${formatViNumber(riceOutcome.data.totalKg, 2)} kg (giống chính ${formatViNumber(riceOutcome.data.baseKg, 1)} kg + dự phòng ${formatViNumber(riceOutcome.data.reserveKg, 2)} kg · ${formatViNumber(riceOutcome.data.kgPerCongLon, 2)} kg/công lớn).`
      return summary
    }
    if (isAreaOnly && areaOutcome.status === 'valid' && areaOutcome.data) {
      summary += `Diện tích: ${formatAreaValueVi(areaOutcome.data.sqm, 'm2')} m² (${formatAreaValueVi(areaOutcome.data.ha, 'ha')} ha · ${formatAreaValueVi(areaOutcome.data.congLon, 'cong_lon')} công lớn · ${formatAreaValueVi(areaOutcome.data.congNho, 'cong_nho')} công nhỏ).`
      return summary
    }
    if (subMode === 'layout' && layoutOutcome.status === 'valid' && layoutOutcome.metrics) {
      const m = layoutOutcome.metrics
      summary += `Khu đất ${formatViNumber(m.lengthM, 1)} × ${formatViNumber(m.widthM, 1)} m (liếp rộng ${formatViNumber(m.bedWidthM, 1)} m, mương ${formatViNumber(m.canalWidthM, 1)} m): ${formatViNumber(m.totalSeedlings, 0)} cây giống (${formatViNumber(m.plantedTrees, 0)} cây trên ${m.bedCount} liếp + ${formatViNumber(m.reserveTrees, 0)} dự phòng).`
      return summary
    }
    if (quickOutcome.status === 'valid' && quickOutcome.data) {
      summary += `Cây giống cần chuẩn bị (ước tính, chưa trừ mương và lối đi): ${formatViNumber(quickOutcome.data.totalPlants, 0)} cây (${formatViNumber(quickOutcome.data.basePlants, 0)} cây trồng chính + ${formatViNumber(quickOutcome.data.reservePlants, 0)} dự phòng).`
      return summary
    }
    return null
  }

  const handleCopyResult = async () => {
    const summary = buildResultSummaryText()
    if (!summary) {
      toast.info('Chưa có kết quả hợp lệ để sao chép.')
      return
    }
    try {
      await navigator.clipboard.writeText(summary)
      toast.success('Đã sao chép kết quả thiết kế.')
    } catch {
      toast.info('Không thể sao chép tự động trên trình duyệt này.')
    }
  }

  const handleShareResult = async () => {
    const summary = buildResultSummaryText()
    if (!summary) {
      toast.info('Chưa có kết quả hợp lệ để chia sẻ.')
      return
    }
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `MEKAGREEN — Thiết kế vùng trồng ${workspace.cropName}`,
          text: summary,
        })
        return
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return
        }
      }
    }
    try {
      await navigator.clipboard.writeText(summary)
      toast.success('Đã sao chép nội dung để bạn dán và chia sẻ.')
    } catch {
      toast.info('Không thể chia sẻ tự động trên trình duyệt này.')
    }
  }

  const handlePrint = () => {
    window.print()
  }

  // Mobile Sticky Bottom Summary Bar text
  const mobileStickyBarInfo = useMemo(() => {
    if (isRice && riceOutcome.status === 'valid' && riceOutcome.data) {
      return {
        primary: `${formatViNumber(riceOutcome.data.totalKg, 1)} kg giống`,
        action: 'Xem chi tiết',
      }
    }
    if (isAreaOnly && areaOutcome.status === 'valid' && areaOutcome.data) {
      return {
        primary: `${formatAreaValueVi(areaOutcome.data.sqm, 'm2')} m²`,
        action: 'Xem quy đổi',
      }
    }
    if (isRowSpacing && subMode === 'layout' && layoutOutcome.status === 'valid' && layoutOutcome.metrics) {
      return {
        primary: `${formatViNumber(layoutOutcome.metrics.totalSeedlings, 0)} cây`,
        action: 'Xem sơ đồ',
      }
    }
    if (isRowSpacing && subMode === 'quick' && quickOutcome.status === 'valid' && quickOutcome.data) {
      return {
        primary: `${formatViNumber(quickOutcome.data.totalPlants, 0)} cây`,
        action: 'Xem chi tiết',
      }
    }
    return null
  }, [isRice, isAreaOnly, isRowSpacing, subMode, riceOutcome, areaOutcome, layoutOutcome, quickOutcome])

  const renderCollapsibleConversion = (
    data: { ha: number; sqm: number; congLon: number; congNho: number },
    contextNote?: string
  ) => (
    <div className="farming-tools-print-avoid-break rounded-xl border border-[#DCEAE1] bg-[#F8FAF9] px-3.5 py-2.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[14px] text-[#334155] tabular-nums">
          <strong className="text-[#063D2C]">Quy đổi:</strong>{' '}
          {formatAreaValueVi(data.ha, 'ha')} ha · {formatAreaValueVi(data.sqm, 'm2')} m² ·{' '}
          {formatAreaValueVi(data.congLon, 'cong_lon')} công lớn
          {contextNote ? <span className="text-[#475569]"> ({contextNote})</span> : null}
        </div>
        <button
          type="button"
          id="design-toggle-conversion-btn"
          aria-expanded={showAreaConversion}
          onClick={() => setShowAreaConversion((prev) => !prev)}
          className="farming-tools-no-print min-h-[36px] px-2.5 py-1 rounded-lg text-[13.5px] font-bold text-[#166534] hover:bg-[#ECF8F0] inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
        >
          <span>{showAreaConversion ? 'Thu gọn' : 'Xem quy đổi'}</span>
          {showAreaConversion ? (
            <ChevronUp className="w-4 h-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {showAreaConversion && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[#E2ECE6]">
          <div className="p-2.5 rounded-lg bg-white border border-[#DCEAE1]">
            <div className="text-[12.5px] text-[#475569]">Hecta</div>
            <div className="text-[15px] font-bold text-[#0F172A] tabular-nums">
              {formatAreaValueVi(data.ha, 'ha')} ha
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-white border border-[#DCEAE1]">
            <div className="text-[12.5px] text-[#475569]">Mét vuông</div>
            <div className="text-[15px] font-bold text-[#0F172A] tabular-nums">
              {formatAreaValueVi(data.sqm, 'm2')} m²
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-white border border-[#DCEAE1]">
            <div className="text-[12.5px] text-[#475569]">Công lớn (1.296 m²)</div>
            <div className="text-[15px] font-bold text-[#0F172A] tabular-nums">
              {formatAreaValueVi(data.congLon, 'cong_lon')}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-white border border-[#DCEAE1]">
            <div className="text-[12.5px] text-[#475569]">Công nhỏ (1.000 m²)</div>
            <div className="text-[15px] font-bold text-[#0F172A] tabular-nums">
              {formatAreaValueVi(data.congNho, 'cong_nho')}
            </div>
          </div>
        </div>
      )}
    </div>
  )

  const renderCompactAllocationBar = (
    alloc: {
      totalAreaSqm: number
      plantableAreaSqm: number
      nonPlantableAreaSqm: number
      plantablePct: number
      nonPlantablePct: number
    },
    usableLabel: string,
    nonUsableLabel: string
  ) => (
    <div
      data-testid="design-area-allocation"
      className="farming-tools-print-avoid-break rounded-xl border border-[#DCEAE1] bg-[#F8FBF9] px-4 py-3 space-y-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-[14px]">
        <span className="font-bold text-[#063D2C]">
          Phân bổ {formatAreaValueVi(alloc.totalAreaSqm, 'm2')} m²
        </span>
        <span className="font-semibold text-[#334155] tabular-nums">
          Trồng {formatViNumber(alloc.plantablePct, 1)}% · {nonUsableLabel}{' '}
          {formatViNumber(alloc.nonPlantablePct, 1)}%
        </span>
      </div>

      <div
        className="w-full h-3 rounded-full overflow-hidden bg-[#E2E8F0] flex"
        role="img"
        aria-label={`Phân bổ diện tích: ${formatViNumber(alloc.plantablePct, 1)}% trồng cây, ${formatViNumber(alloc.nonPlantablePct, 1)}% ${nonUsableLabel.toLowerCase()}`}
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

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[14px] text-[#334155] tabular-nums">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#166534] shrink-0" aria-hidden="true" />
          <span>
            {usableLabel}: <strong className="text-[#166534]">{formatAreaValueVi(alloc.plantableAreaSqm, 'm2')} m²</strong>
          </span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#60A5FA] shrink-0" aria-hidden="true" />
          <span>
            {nonUsableLabel}: <strong className="text-[#1E3A8A]">{formatAreaValueVi(alloc.nonPlantableAreaSqm, 'm2')} m²</strong>
          </span>
        </span>
      </div>
    </div>
  )

  return (
    <div className="farming-tools-printable space-y-5 pb-16 lg:pb-0">
      {/* Offline Indicator (real navigator.onLine status) */}
      {isOffline && (
        <div
          role="status"
          data-testid="design-offline-notice"
          className="farming-tools-no-print rounded-xl border border-[#FCD34D] bg-[#FFFBEB] px-4 py-2.5 text-[14px] font-semibold text-[#92400E] flex items-center gap-2"
        >
          <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Đang ngoại tuyến, vẫn tính được.</span>
        </div>
      )}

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
              {workspace.activeAreaName && !hasAreaCropMismatch
                ? ` — ${workspace.activeAreaName}`
                : ''}
            </h2>
          </div>
          <div className="text-right text-[13px] text-[#475569] tabular-nums">
            <div>Ngày in: {printDateVi}</div>
            <div>
              {isRice
                ? 'Chế độ: Lúa nước (kg/ha)'
                : isAreaOnly
                  ? 'Chế độ: Quy đổi diện tích'
                  : subMode === 'layout'
                    ? 'Chế độ: Liếp & mương (2D)'
                    : 'Chế độ: Ước tính nhanh'}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[13.5px] text-[#334155]">
          <div>
            <strong>Diện tích nhập:</strong> {formatViDisplayNumeric(workspace.areaInput, 2)}{' '}
            {AREA_UNIT_LABELS[workspace.areaUnit].shortLabel}
          </div>
          <div>
            <strong>Giống dự phòng:</strong> {formatViDisplayNumeric(workspace.reservePercent, 1)}%
          </div>
          {isRowSpacing && (
            <>
              <div>
                <strong>Khoảng cách trồng:</strong> Hàng{' '}
                {formatViDisplayNumeric(workspace.rowSpacingM, 1)} m × Cây{' '}
                {formatViDisplayNumeric(workspace.plantSpacingM, 1)} m
              </div>
              {subMode === 'layout' && (
                <>
                  <div>
                    <strong>Kích thước đất:</strong> Dài{' '}
                    {formatViDisplayNumeric(workspace.lengthM, 1)} m × Rộng{' '}
                    {formatViDisplayNumeric(workspace.widthM, 1)} m
                  </div>
                  <div>
                    <strong>Liếp / Mương / Lối đi:</strong> Liếp rộng{' '}
                    {formatViDisplayNumeric(workspace.bedWidthM, 1)} m · Mương{' '}
                    {formatViDisplayNumeric(workspace.canalWidthM, 1)} m · Lối đi{' '}
                    {formatViDisplayNumeric(workspace.pathWidthM, 1)} m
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
                <strong>Lượng lúa giống:</strong>{' '}
                {formatViDisplayNumeric(workspace.riceRateKgHa, 1)} kg/ha
              </div>
              <div>
                <strong>Trừ bờ, mương:</strong>{' '}
                {formatViDisplayNumeric(workspace.riceCanalLossPercent, 1)}%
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
                : 'Nhập diện tích và khoảng cách để biết ngay số cây giống hoặc vẽ sơ đồ liếp, mương 2D.'}
          </p>
        </div>

        <button
          type="button"
          id="open-design-guide-btn"
          onClick={() => setIsGuideOpen(true)}
          className="min-h-[48px] px-4 py-2 rounded-xl border border-[#DCEAE1] bg-white hover:bg-[#F4FAF6] text-[#334155] text-[14.5px] font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
        >
          <HelpCircle className="w-4 h-4 text-[#475569] shrink-0" aria-hidden="true" />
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
          className="farming-tools-no-print lg:col-span-5 bg-white rounded-2xl border border-[#DCEAE1] shadow-[0_1px_3px_rgba(6,61,44,0.05)] p-5 sm:p-6 space-y-5"
        >
          {/* Prominent 2-Mode Switcher for Spaced-Row Crops */}
          {isRowSpacing && (
            <div className="space-y-1.5">
              <span className="block text-[14px] font-bold text-[#063D2C]">
                Chọn cách tính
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
                  className={`min-h-[58px] px-3 py-2 rounded-lg text-left transition-colors cursor-pointer flex items-start gap-2 ${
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
                    <span className="block text-[14.5px] font-bold leading-tight">
                      Ước tính nhanh
                    </span>
                    <span
                      className={`block text-[12.5px] leading-snug mt-0.5 ${
                        subMode === 'quick' ? 'text-emerald-100' : 'text-[#475569]'
                      }`}
                    >
                      Biết ngay số cây
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  role="tab"
                  id="open-2d-layout-btn"
                  aria-selected={subMode === 'layout'}
                  onClick={() => onPatchDesign({ designSubMode: 'layout' })}
                  className={`min-h-[58px] px-3 py-2 rounded-lg text-left transition-colors cursor-pointer flex items-start gap-2 ${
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
                    <span className="block text-[14.5px] font-bold leading-tight">
                      Vẽ liếp &amp; mương
                    </span>
                    <span
                      className={`block text-[12.5px] leading-snug mt-0.5 ${
                        subMode === 'layout' ? 'text-emerald-100' : 'text-[#475569]'
                      }`}
                    >
                      Chính xác hơn (2D)
                    </span>
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* 1. Saved Farmer Area (ONLY loads area; warns ONLY when real crop_name differs) */}
          {isFarmer && farmerAreas.length > 0 && (
            <div className="space-y-2">
              <label
                htmlFor="planting-farmer-area"
                className="flex items-center gap-1.5 text-[14px] font-semibold text-[#14532D]"
              >
                <MapPin className="w-4 h-4 text-[#166534] shrink-0" aria-hidden="true" />
                <span>Lấy diện tích từ vườn đã lưu</span>
              </label>
              <select
                id="planting-farmer-area"
                value={selectedFarmerAreaId}
                onChange={(e) => handleLoadFarmerArea(e.target.value)}
                className="w-full h-12 px-3 text-[15px] font-medium bg-[#FAFCFB] border border-[#CBD5E1] rounded-xl text-[#0F172A] focus:outline-none focus:border-[#166534]"
              >
                <option value="">-- Nhập diện tích trực tiếp --</option>
                {farmerAreas.map((area) => (
                  <option key={area.id} value={String(area.id)}>
                    {area.name} ({formatViDisplayNumeric(area.area_value, 2)}{' '}
                    {area.area_unit === 'm2' ? 'm²' : 'ha'})
                  </option>
                ))}
              </select>

              {hasAreaCropMismatch && selectedAreaRealCrop && (
                <div
                  role="status"
                  data-testid="design-area-crop-mismatch-warning"
                  className="rounded-xl border border-[#FCD34D] bg-[#FFFBEB] px-3.5 py-2.5 text-[14px] text-[#92400E] flex items-start gap-2 leading-relaxed"
                >
                  <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    Vườn này đang ghi là <strong>{selectedAreaRealCrop}</strong>. Bạn đang tính cho{' '}
                    <strong>{workspace.cropName}</strong>. Chỉ lấy diện tích.
                  </span>
                </div>
              )}
            </div>
          )}

          {/* 2. Crop Selector */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="block text-[14px] font-semibold text-[#334155]">Cây trồng</span>
              <span
                className={`inline-flex px-2.5 py-0.5 rounded-full text-[12.5px] font-semibold ${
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
              className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#CBD5E1] bg-white hover:border-[#166534] flex items-center justify-between gap-2 transition-colors cursor-pointer"
            >
              <span className="font-bold text-[16px] text-[#0F172A] truncate">
                {workspace.cropName}
              </span>
              <span className="text-[14px] font-bold text-[#166534] inline-flex items-center gap-1 shrink-0">
                <span>Đổi cây</span>
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              </span>
            </button>
          </div>

          {/* 3. Area & Unit */}
          <div className="space-y-1.5">
            <label htmlFor="design-area-input" className="block text-[14px] font-semibold text-[#334155]">
              Diện tích đất
            </label>
            <div className="grid grid-cols-12 gap-2.5">
              <input
                id="design-area-input"
                type="text"
                inputMode="decimal"
                value={formatInputViValue(workspace.areaInput, focusedInputKey === 'area')}
                onFocus={() => setFocusedInputKey('area')}
                onBlur={() => setFocusedInputKey((prev) => (prev === 'area' ? null : prev))}
                onChange={(e) => {
                  preCustomAreaRef.current = null
                  setHasEditedDimensions(false)
                  onUpdateArea(e.target.value, workspace.areaUnit)
                }}
                placeholder="VD: 2400 hoặc 2,5"
                className={`col-span-7 h-12 px-3.5 text-[16px] font-bold bg-white border rounded-xl text-[#0F172A] tabular-nums focus:outline-none focus:ring-2 ${
                  areaErrorText
                    ? 'border-[#DC2626] focus:ring-[#DC2626]/20'
                    : 'border-[#CBD5E1] focus:border-[#166534] focus:ring-[#166534]/15'
                }`}
              />
              <select
                id="design-area-unit"
                aria-label="Đơn vị diện tích"
                value={workspace.areaUnit}
                onChange={(e) => onSwitchAreaUnit(e.target.value as SouthernAreaUnit)}
                className="col-span-5 h-12 px-2.5 text-[14.5px] font-semibold bg-white border border-[#CBD5E1] rounded-xl text-[#0F172A] focus:outline-none focus:border-[#166534]"
              >
                {(Object.keys(AREA_UNIT_LABELS) as SouthernAreaUnit[]).map((unitKey) => (
                  <option key={unitKey} value={unitKey}>
                    {AREA_UNIT_LABELS[unitKey].shortLabel}
                  </option>
                ))}
              </select>
            </div>
            {areaErrorText && (
              <p role="alert" className="text-[14px] font-medium text-[#B91C1C]">
                {areaErrorText}
              </p>
            )}
          </div>

          {/* 4A. Spaced-Row Crop Inputs */}
          {isRowSpacing && (
            <>
              {hasMissingSpacing && (
                <p className="text-[14.5px] text-[#92400E] bg-[#FFFBEB] border border-[#FCD34D] rounded-xl px-3.5 py-2.5">
                  {workspace.cropName} chưa có khoảng cách gợi ý trong hồ sơ — hãy tự nhập theo thực
                  tế vườn.
                </p>
              )}

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[14px] font-semibold text-[#334155]">Khoảng cách trồng</span>
                  {isSpacingEdited && (
                    <div className="inline-flex items-center gap-2">
                      <span
                        data-testid="design-spacing-edited-badge"
                        className="inline-flex px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] text-[12px] font-semibold"
                      >
                        Đã chỉnh
                      </span>
                      <button
                        type="button"
                        id="design-reset-spacing-btn"
                        onClick={handleResetSpacingToDefault}
                        className="text-[13px] font-bold text-[#166534] hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Đặt lại về chuẩn</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="design-row-spacing"
                      className="block text-[14px] font-semibold text-[#334155]"
                    >
                      Hàng cách hàng (m)
                    </label>
                    <input
                      id="design-row-spacing"
                      type="text"
                      inputMode="decimal"
                      placeholder="VD: 5"
                      value={formatInputViValue(workspace.rowSpacingM, focusedInputKey === 'rowSpacing')}
                      onFocus={() => setFocusedInputKey('rowSpacing')}
                      onBlur={() => setFocusedInputKey((prev) => (prev === 'rowSpacing' ? null : prev))}
                      onChange={(e) => onPatchDesign({ rowSpacingM: e.target.value })}
                      className={`w-full h-12 px-3.5 text-[16px] font-bold bg-white border rounded-xl text-[#0F172A] tabular-nums focus:outline-none focus:ring-2 ${
                        (subMode === 'layout'
                          ? layoutOutcome.errors.rowSpacingM
                          : quickOutcome.errors.rowSpacingM)
                          ? 'border-[#DC2626] focus:ring-[#DC2626]/20'
                          : 'border-[#CBD5E1] focus:border-[#166534] focus:ring-[#166534]/15'
                      }`}
                    />
                    {(subMode === 'layout'
                      ? layoutOutcome.errors.rowSpacingM
                      : quickOutcome.errors.rowSpacingM) && (
                      <p role="alert" className="text-[13.5px] font-medium text-[#B91C1C]">
                        {subMode === 'layout'
                          ? layoutOutcome.errors.rowSpacingM
                          : quickOutcome.errors.rowSpacingM}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="design-plant-spacing"
                      className="block text-[14px] font-semibold text-[#334155]"
                    >
                      Cây cách cây (m)
                    </label>
                    <input
                      id="design-plant-spacing"
                      type="text"
                      inputMode="decimal"
                      placeholder="VD: 4"
                      value={formatInputViValue(workspace.plantSpacingM, focusedInputKey === 'plantSpacing')}
                      onFocus={() => setFocusedInputKey('plantSpacing')}
                      onBlur={() => setFocusedInputKey((prev) => (prev === 'plantSpacing' ? null : prev))}
                      onChange={(e) => onPatchDesign({ plantSpacingM: e.target.value })}
                      className={`w-full h-12 px-3.5 text-[16px] font-bold bg-white border rounded-xl text-[#0F172A] tabular-nums focus:outline-none focus:ring-2 ${
                        (subMode === 'layout'
                          ? layoutOutcome.errors.plantSpacingM
                          : quickOutcome.errors.plantSpacingM)
                          ? 'border-[#DC2626] focus:ring-[#DC2626]/20'
                          : 'border-[#CBD5E1] focus:border-[#166534] focus:ring-[#166534]/15'
                      }`}
                    />
                    {(subMode === 'layout'
                      ? layoutOutcome.errors.plantSpacingM
                      : quickOutcome.errors.plantSpacingM) && (
                      <p role="alert" className="text-[13.5px] font-medium text-[#B91C1C]">
                        {subMode === 'layout'
                          ? layoutOutcome.errors.plantSpacingM
                          : quickOutcome.errors.plantSpacingM}
                      </p>
                    )}
                  </div>
                </div>

                {/* Item 1: Single-row-per-bed explanation directly under "Hàng cách hàng" in 2D mode */}
                {singleRowSpacingInfo && (
                  <div
                    role="status"
                    data-testid="design-single-row-explanation"
                    className="rounded-xl border border-[#FCD34D] bg-[#FFFBEB] px-3.5 py-2.5 text-[15px] text-[#92400E] leading-relaxed"
                  >
                    Mỗi liếp chỉ trồng 1 hàng nên khoảng cách thực tế giữa 2 hàng là{' '}
                    <strong>{formatViNumber(singleRowSpacingInfo.acrossCanalRowSpacingM, 1)} m</strong>{' '}
                    (liếp + mương). Muốn 2 hàng/liếp, cần liếp rộng từ{' '}
                    <strong>{formatViNumber(singleRowSpacingInfo.twoRowMinBedWidthM, 1)} m</strong>.
                  </div>
                )}

                {/* Sourced Recommended Spacing Hint (ONLY for crops with verifiedPlantingDefaults.rowSpacingM/plantSpacingM) */}
                {hasVerifiedSpacingDefaults && verifiedDefaults?.rowSpacingM && verifiedDefaults?.plantSpacingM && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[13.5px] text-[#334155] pt-0.5">
                    <span>
                      Gợi ý cho {workspace.cropName}:{' '}
                      <strong className="text-[#063D2C] tabular-nums">
                        {formatViDisplayNumeric(verifiedDefaults.rowSpacingM, 1)} ×{' '}
                        {formatViDisplayNumeric(verifiedDefaults.plantSpacingM, 1)} m
                      </strong>
                    </span>
                    {isSpacingEdited && (
                      <button
                        type="button"
                        onClick={handleResetSpacingToDefault}
                        className="font-bold text-[#166534] hover:underline cursor-pointer"
                      >
                        Dùng khoảng cách chuẩn
                      </button>
                    )}
                  </div>
                )}

                {/* Non-blocking tighter-than-recommended warning (grounded wording ONLY — zero disease claims) */}
                {isSpacingTighterThanRecommended &&
                  verifiedDefaults?.rowSpacingM &&
                  verifiedDefaults?.plantSpacingM && (
                    <div
                      role="status"
                      data-testid="design-tight-spacing-warning"
                      className="rounded-xl border border-[#FCD34D] bg-[#FFFBEB] px-3.5 py-2 text-[14px] text-[#92400E] flex items-start gap-2"
                    >
                      <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        Nhỏ hơn khoảng cách gợi ý{' '}
                        {formatViDisplayNumeric(verifiedDefaults.rowSpacingM, 1)} ×{' '}
                        {formatViDisplayNumeric(verifiedDefaults.plantSpacingM, 1)} m trong hồ sơ.
                      </span>
                    </div>
                  )}
              </div>

              {/* 5. Reserve % — Clean 0% / 5% / 10% / Khác */}
              <div className="space-y-2">
                <span className="block text-[14px] font-semibold text-[#334155]">
                  Giống dự phòng
                </span>
                <div className="grid grid-cols-4 gap-2">
                  {RESERVE_PRESETS.map((preset) => {
                    const isActive = !isCustomReserveActive && workspace.reservePercent.trim() === preset
                    return (
                      <button
                        key={preset}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => {
                          setCustomReserveRequested(false)
                          onPatchDesign({ reservePercent: preset })
                        }}
                        className={`min-h-[48px] rounded-xl text-[15px] font-bold border transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-[#ECF8F0] text-[#063D2C] border-[#166534]'
                            : 'bg-white text-[#334155] border-[#CBD5E1] hover:border-[#86C9A2]'
                        }`}
                      >
                        {preset}%
                      </button>
                    )
                  })}
                  <button
                    type="button"
                    id="design-reserve-other-btn"
                    aria-pressed={isCustomReserveActive}
                    onClick={() => setCustomReserveRequested(true)}
                    className={`min-h-[48px] rounded-xl text-[15px] font-bold border transition-colors cursor-pointer ${
                      isCustomReserveActive
                        ? 'bg-[#ECF8F0] text-[#063D2C] border-[#166534]'
                        : 'bg-white text-[#334155] border-[#CBD5E1] hover:border-[#86C9A2]'
                    }`}
                  >
                    Khác
                  </button>
                </div>

                {isCustomReserveActive && (
                  <div className="relative max-w-[180px]">
                    <input
                      id="design-reserve-percent"
                      type="text"
                      inputMode="decimal"
                      aria-label="Nhập phần trăm giống dự phòng"
                      placeholder="VD: 8"
                      value={formatInputViValue(workspace.reservePercent, focusedInputKey === 'reserve')}
                      onFocus={() => setFocusedInputKey('reserve')}
                      onBlur={() => setFocusedInputKey((prev) => (prev === 'reserve' ? null : prev))}
                      onChange={(e) => onPatchDesign({ reservePercent: e.target.value })}
                      className="w-full h-12 pl-3.5 pr-9 text-[16px] font-bold bg-white border border-[#166534] rounded-xl text-[#0F172A] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#166534]/15"
                    />
                    <span
                      aria-hidden="true"
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[15px] font-bold text-[#475569] pointer-events-none"
                    >
                      %
                    </span>
                  </div>
                )}
              </div>

              {/* 2D Bed & Canal Inputs Panel */}
              {subMode === 'layout' && (
                <div
                  data-testid="design-2d-inputs-panel"
                  className="rounded-xl border border-[#CFE7D7] bg-[#F8FBF9] p-4 space-y-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[14.5px] font-bold text-[#063D2C]">
                      Kích thước khu đất, liếp và mương
                    </span>
                    {isBedCanalEdited && (
                      <div className="inline-flex items-center gap-2">
                        <span className="inline-flex px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] text-[12px] font-semibold">
                          Đã chỉnh
                        </span>
                        <button
                          type="button"
                          onClick={handleResetBedCanalToDefault}
                          className="text-[13px] font-bold text-[#166534] hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Đặt lại về chuẩn</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {hasEditedDimensions ? (
                        <div className="inline-flex items-center gap-2">
                          <span
                            data-testid="design-dimensions-edited-badge"
                            className="inline-flex px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] text-[12px] font-semibold"
                          >
                            Đã chỉnh
                          </span>
                          <button
                            type="button"
                            id="design-reset-dimensions-btn"
                            onClick={handleResetDimensionsToAuto}
                            className="text-[13.5px] font-bold text-[#166534] hover:underline inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Đặt lại về tự tính</span>
                          </button>
                        </div>
                      ) : (
                        <>
                          <span
                            data-testid="design-dimensions-auto-note"
                            className="text-[13.5px] text-[#475569] leading-snug"
                          >
                            Tự tính từ diện tích (giả định hình chữ nhật 3:2)
                          </span>
                          <button
                            type="button"
                            id="design-edit-dimensions-btn"
                            onClick={handleStartManualDimensions}
                            className="text-[13.5px] font-bold text-[#166534] hover:underline cursor-pointer shrink-0"
                          >
                            Nhập kích thước thật
                          </button>
                        </>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label htmlFor="design-length-m" className="block text-[14px] font-semibold text-[#334155]">
                          Chiều dài đất (m)
                        </label>
                        <input
                          ref={lengthInputRef}
                          id="design-length-m"
                          type="text"
                          inputMode="decimal"
                          value={formatInputViValue(
                            workspace.lengthM,
                            focusedInputKey === 'lengthM',
                            hasEditedDimensions ? undefined : 1
                          )}
                          onFocus={() => setFocusedInputKey('lengthM')}
                          onBlur={() => setFocusedInputKey((prev) => (prev === 'lengthM' ? null : prev))}
                          onChange={(e) => {
                            if (!hasEditedDimensions && !preCustomAreaRef.current) {
                              preCustomAreaRef.current = {
                                areaInput: workspace.areaInput,
                                areaUnit: workspace.areaUnit,
                              }
                            }
                            setHasEditedDimensions(true)
                            onUpdateDimensions(e.target.value, workspace.widthM)
                          }}
                          className={`w-full h-12 px-3 text-[16px] font-bold bg-white border rounded-xl tabular-nums focus:outline-none ${
                            layoutOutcome.errors.lengthM
                              ? 'border-[#DC2626]'
                              : 'border-[#CBD5E1] focus:border-[#166534]'
                          }`}
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="design-width-m" className="block text-[14px] font-semibold text-[#334155]">
                          Chiều rộng đất (m)
                        </label>
                        <input
                          id="design-width-m"
                          type="text"
                          inputMode="decimal"
                          value={formatInputViValue(
                            workspace.widthM,
                            focusedInputKey === 'widthM',
                            hasEditedDimensions ? undefined : 1
                          )}
                          onFocus={() => setFocusedInputKey('widthM')}
                          onBlur={() => setFocusedInputKey((prev) => (prev === 'widthM' ? null : prev))}
                          onChange={(e) => {
                            if (!hasEditedDimensions && !preCustomAreaRef.current) {
                              preCustomAreaRef.current = {
                                areaInput: workspace.areaInput,
                                areaUnit: workspace.areaUnit,
                              }
                            }
                            setHasEditedDimensions(true)
                            onUpdateDimensions(workspace.lengthM, e.target.value)
                          }}
                          className={`w-full h-12 px-3 text-[16px] font-bold bg-white border rounded-xl tabular-nums focus:outline-none ${
                            layoutOutcome.errors.widthM
                              ? 'border-[#DC2626]'
                              : 'border-[#CBD5E1] focus:border-[#166534]'
                          }`}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5 items-end">
                    <div className="space-y-1">
                      <label htmlFor="design-bed-width" className="block text-[14px] font-semibold text-[#334155]">
                        Liếp rộng (m)
                      </label>
                      <input
                        id="design-bed-width"
                        type="text"
                        inputMode="decimal"
                        value={formatInputViValue(workspace.bedWidthM, focusedInputKey === 'bedWidth')}
                        onFocus={() => setFocusedInputKey('bedWidth')}
                        onBlur={() => setFocusedInputKey((prev) => (prev === 'bedWidth' ? null : prev))}
                        onChange={(e) => onPatchDesign({ bedWidthM: e.target.value })}
                        className="w-full h-12 px-3 text-[16px] font-bold bg-white border border-[#CBD5E1] rounded-xl tabular-nums focus:outline-none focus:border-[#166534]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="design-canal-width" className="block text-[14px] font-semibold text-[#334155]">
                        Mương (m)
                      </label>
                      <input
                        id="design-canal-width"
                        type="text"
                        inputMode="decimal"
                        value={formatInputViValue(workspace.canalWidthM, focusedInputKey === 'canalWidth')}
                        onFocus={() => setFocusedInputKey('canalWidth')}
                        onBlur={() => setFocusedInputKey((prev) => (prev === 'canalWidth' ? null : prev))}
                        onChange={(e) => onPatchDesign({ canalWidthM: e.target.value })}
                        className="w-full h-12 px-3 text-[16px] font-bold bg-white border border-[#CBD5E1] rounded-xl tabular-nums focus:outline-none focus:border-[#166534]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="design-path-width" className="block text-[14px] font-semibold text-[#334155]">
                        Lối đi (m)
                      </label>
                      <input
                        id="design-path-width"
                        type="text"
                        inputMode="decimal"
                        value={formatInputViValue(workspace.pathWidthM, focusedInputKey === 'pathWidth')}
                        onFocus={() => setFocusedInputKey('pathWidth')}
                        onBlur={() => setFocusedInputKey((prev) => (prev === 'pathWidth' ? null : prev))}
                        onChange={(e) => onPatchDesign({ pathWidthM: e.target.value })}
                        className="w-full h-12 px-3 text-[16px] font-bold bg-white border border-[#CBD5E1] rounded-xl tabular-nums focus:outline-none focus:border-[#166534]"
                      />
                    </div>
                  </div>

                  {(layoutOutcome.errors.lengthM ||
                    layoutOutcome.errors.widthM ||
                    layoutOutcome.errors.bedWidthM ||
                    layoutOutcome.errors.canalWidthM ||
                    layoutOutcome.errors.pathWidthM) && (
                    <p role="alert" className="text-[14px] font-medium text-[#B91C1C]">
                      {layoutOutcome.errors.lengthM ||
                        layoutOutcome.errors.widthM ||
                        layoutOutcome.errors.bedWidthM ||
                        layoutOutcome.errors.canalWidthM ||
                        layoutOutcome.errors.pathWidthM}
                    </p>
                  )}

                  <div className="space-y-1.5">
                    <span className="block text-[14px] font-semibold text-[#334155]">
                      Kiểu hàng cây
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
                          className={`min-h-[48px] rounded-xl text-[14.5px] font-bold border transition-colors cursor-pointer ${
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

          {/* 4B. Rice Mode Inputs */}
          {isRice && (
            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <label htmlFor="design-rice-rate" className="block text-[14px] font-semibold text-[#334155]">
                  Lượng lúa giống gieo sạ (kg/ha)
                </label>
                <input
                  id="design-rice-rate"
                  type="text"
                  inputMode="decimal"
                  value={workspace.riceRateKgHa}
                  onChange={(e) => onPatchDesign({ riceRateKgHa: e.target.value })}
                  className="w-full h-12 px-3.5 text-[16px] font-bold bg-white border border-[#CBD5E1] rounded-xl tabular-nums focus:outline-none focus:border-[#166534]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="design-rice-canal" className="block text-[14px] font-semibold text-[#334155]">
                    Trừ bờ, mương (%)
                  </label>
                  <input
                    id="design-rice-canal"
                    type="text"
                    inputMode="decimal"
                    value={workspace.riceCanalLossPercent}
                    onChange={(e) => onPatchDesign({ riceCanalLossPercent: e.target.value })}
                    className="w-full h-12 px-3.5 text-[16px] font-bold bg-white border border-[#CBD5E1] rounded-xl tabular-nums focus:outline-none focus:border-[#166534]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="design-rice-reserve" className="block text-[14px] font-semibold text-[#334155]">
                    Dự phòng (%)
                  </label>
                  <input
                    id="design-rice-reserve"
                    type="text"
                    inputMode="decimal"
                    value={workspace.reservePercent}
                    onChange={(e) => onPatchDesign({ reservePercent: e.target.value })}
                    className="w-full h-12 px-3.5 text-[16px] font-bold bg-white border border-[#CBD5E1] rounded-xl tabular-nums focus:outline-none focus:border-[#166534]"
                  />
                </div>
              </div>
            </div>
          )}

          {/* 4C. Area-Only Crop Notice */}
          {isAreaOnly && (
            <p className="text-[15px] text-[#78350F] bg-[#FFFBEB] border border-[#FCD34D] rounded-xl px-3.5 py-2.5 leading-relaxed">
              <strong>{workspace.cropName}</strong> thường trồng dày theo luống, chưa áp dụng công
              thức hàng cây ăn trái.
            </p>
          )}
        </section>

        {/* RIGHT CARD: Big Result + Compact Allocation + 2D Diagram + Role-Aware Actions */}
        <section
          id="design-result-card"
          aria-label="Kết quả tính toán"
          className="farming-tools-print-sheet lg:col-span-7 bg-white rounded-2xl border border-[#DCEAE1] shadow-[0_1px_3px_rgba(6,61,44,0.05)] p-5 sm:p-6 space-y-4 scroll-mt-24"
        >
          {/* Result Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E6EFE9]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex px-2.5 py-1 rounded-full bg-[#ECF8F0] border border-[#CFE7D7] text-[13px] font-bold text-[#166534]">
                {isRowSpacing
                  ? subMode === 'layout'
                    ? 'Đã trừ liếp, mương & lối đi'
                    : 'Ước tính, chưa trừ mương và lối đi'
                  : 'Kết quả ước tính'}
              </span>
            </div>
            {workspace.activeAreaName && !hasAreaCropMismatch && (
              <span className="text-[13px] font-semibold text-[#065F46] bg-[#E8F5EC] px-2.5 py-1 rounded-full">
                Vườn: {workspace.activeAreaName}
              </span>
            )}
          </div>

          {/* A. Quick Orchard Result */}
          {isRowSpacing && subMode === 'quick' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <div className="text-[15px] font-semibold text-[#475569]">
                  Cây giống cần chuẩn bị — {workspace.cropName}
                </div>
                {quickOutcome.status === 'valid' && quickOutcome.data ? (
                  <>
                    <div className="font-heading font-extrabold text-[44px] sm:text-[48px] text-[#166534] leading-none tabular-nums">
                      {formatViNumber(quickOutcome.data.totalPlants, 0)}{' '}
                      <span className="text-[24px] font-bold">cây</span>
                    </div>
                    <p className="text-[15px] font-semibold text-[#1E293B] tabular-nums pt-0.5">
                      {formatViNumber(quickOutcome.data.basePlants, 0)} cây trồng +{' '}
                      {formatViNumber(quickOutcome.data.reservePlants, 0)} cây dự phòng ={' '}
                      {formatViNumber(quickOutcome.data.totalPlants, 0)} cây giống cần mua
                    </p>
                    <p className="text-[14.5px] text-[#475569]">
                      Tính cho đất hình chữ nhật, khoảng cách{' '}
                      {formatViDisplayNumeric(workspace.rowSpacingM, 1)} ×{' '}
                      {formatViDisplayNumeric(workspace.plantSpacingM, 1)} m.
                    </p>
                  </>
                ) : (
                  <p className="text-[15px] text-[#475569] pt-1">
                    Nhập diện tích và khoảng cách trồng bên trái để thấy ngay số cây giống.
                  </p>
                )}
              </div>

              {areaOutcome.status === 'valid' &&
                areaOutcome.data &&
                renderCollapsibleConversion(areaOutcome.data, 'chưa trừ mương')}

              {/* Compact Quick Preview + Upgrade Prompt to 2D */}
              <div className="rounded-xl bg-[#F6FAF7] border border-[#DCEAE1] p-4 space-y-3">
                <div className="flex items-center justify-center py-1">
                  <svg
                    viewBox="0 0 340 120"
                    className="w-full max-w-[340px] h-auto block"
                    role="img"
                    aria-label="Minh họa 1 góc vườn hàng cây trồng"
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
                    {[34, 62, 90].map((cy) =>
                      [44, 86, 128, 170, 212, 254, 296].map((cx) => (
                        <g key={`${cx}-${cy}`}>
                          <circle cx={cx} cy={cy} r="9" fill="#9FD9B6" opacity="0.55" />
                          <circle cx={cx} cy={cy} r="5.5" fill="#166534" />
                        </g>
                      ))
                    )}
                    {workspace.plantSpacingM.trim() && (
                      <text x="65" y="23" textAnchor="middle" fontSize="11" fontWeight="700" fill="#063D2C">
                        {formatViDisplayNumeric(workspace.plantSpacingM, 1)} m
                      </text>
                    )}
                  </svg>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pt-2 border-t border-[#E6EFE9]">
                  <p className="text-[14.5px] text-[#334155]">
                    <strong>Muốn chính xác hơn?</strong> Vẽ liếp và mương để trừ phần đất không
                    trồng.
                  </p>
                  <button
                    type="button"
                    onClick={() => onPatchDesign({ designSubMode: 'layout' })}
                    className="farming-tools-no-print min-h-[48px] px-4 py-2 rounded-xl bg-white border border-[#166534] hover:bg-[#ECF8F0] text-[#063D2C] text-[14.5px] font-bold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors cursor-pointer"
                  >
                    <LayoutGrid className="w-4 h-4 text-[#166534]" aria-hidden="true" />
                    <span>Vẽ liếp &amp; mương</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* B. Detailed 2D Layout Result — Diagram IMMEDIATELY below Tree Count + Compact Allocation Bar */}
          {isRowSpacing && subMode === 'layout' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <div className="text-[15px] font-semibold text-[#475569]">
                  Cây giống cần mua — {workspace.cropName}
                </div>
                {layoutOutcome.status === 'valid' && layoutOutcome.metrics ? (
                  <>
                    <div className="font-heading font-extrabold text-[44px] sm:text-[48px] text-[#166534] leading-none tabular-nums">
                      {formatViNumber(layoutOutcome.metrics.totalSeedlings, 0)}{' '}
                      <span className="text-[24px] font-bold">cây</span>
                    </div>
                    <p
                      data-testid="design-2d-tree-breakdown"
                      className="text-[15px] font-semibold text-[#1E293B] tabular-nums pt-0.5"
                    >
                      {formatViNumber(layoutOutcome.metrics.plantedTrees, 0)} cây trồng +{' '}
                      {formatViNumber(layoutOutcome.metrics.reserveTrees, 0)} cây dự phòng ={' '}
                      {formatViNumber(layoutOutcome.metrics.totalSeedlings, 0)} cây giống cần mua
                    </p>
                    {bedStructureInfo && (
                      <div className="space-y-0.5 text-[15px] text-[#334155]">
                        <p data-testid="design-2d-bed-structure" className="tabular-nums">
                          Cấu trúc liếp: <strong className="text-[#063D2C]">{bedStructureInfo.summaryText}</strong>
                        </p>
                        {bedStructureInfo.hasNarrowPlantedEdgeBed && (
                          <p data-testid="design-2d-edge-bed-note" className="text-[14px] text-[#475569]">
                            Liếp mép hẹp vẫn trồng 1 hàng.
                          </p>
                        )}
                      </div>
                    )}
                    {showQuickReductionNote && (
                      <p
                        data-testid="design-2d-quick-diff-note"
                        className="text-[15px] text-[#334155] bg-[#F4FAF6] border border-[#CFE7D7] rounded-xl px-3.5 py-2 leading-relaxed"
                      >
                        Ít hơn ước tính nhanh vì đã trừ mương, lối đi và mỗi liếp chỉ trồng{' '}
                        {primaryBedRowCount} hàng.
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-[15px] text-[#475569]">
                    Kiểm tra lại thông số khu đất bên trái để vẽ sơ đồ 2D.
                  </p>
                )}
              </div>

              {layoutAllocation &&
                renderCompactAllocationBar(
                  layoutAllocation,
                  'Trồng trên liếp',
                  'Mương & lối đi'
                )}

              <PlantingDesign2DCanvas
                mode="orchard"
                orchardSvg={layoutOutcome.svg}
                riceModel={null}
                riceCanalLossPercent={0}
                isSingleRowExplainedInForm={Boolean(singleRowSpacingInfo)}
              />

              {layoutAreaConversion && renderCollapsibleConversion(layoutAreaConversion)}
            </div>
          )}

          {/* C. Rice Mode Result */}
          {isRice && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <div className="text-[15px] font-semibold text-[#475569]">
                  Tổng lượng lúa giống cần chuẩn bị
                </div>
                {riceOutcome.status === 'valid' && riceOutcome.data ? (
                  <>
                    <div className="font-heading font-extrabold text-[44px] sm:text-[48px] text-[#166534] leading-none tabular-nums">
                      {formatViNumber(riceOutcome.data.totalKg, 2)}{' '}
                      <span className="text-[24px] font-bold">kg</span>
                    </div>
                    <p className="text-[15px] font-semibold text-[#1E293B] tabular-nums pt-0.5">
                      {formatViNumber(riceOutcome.data.baseKg, 1)} kg giống chính +{' '}
                      {formatViNumber(riceOutcome.data.reserveKg, 2)} kg dự phòng ·{' '}
                      {formatViNumber(riceOutcome.data.kgPerCongLon, 2)} kg / công lớn
                    </p>
                  </>
                ) : (
                  <p className="text-[15px] text-[#475569]">
                    Nhập diện tích và lượng lúa giống (kg/ha) bên trái.
                  </p>
                )}
              </div>

              {riceAllocation &&
                renderCompactAllocationBar(riceAllocation, 'Diện tích gieo sạ', 'Bờ & mương')}

              <PlantingDesign2DCanvas
                mode="rice"
                orchardSvg={null}
                riceModel={riceSvgModel}
                riceCanalLossPercent={riceCanalPctNumeric}
              />

              {areaOutcome.status === 'valid' &&
                areaOutcome.data &&
                renderCollapsibleConversion(areaOutcome.data)}
            </div>
          )}

          {/* D. Area-Only Result */}
          {isAreaOnly && (
            <div className="space-y-4">
              <div className="space-y-1">
                <div className="text-[15px] font-semibold text-[#475569]">
                  Quy đổi diện tích — {workspace.cropName}
                </div>
                {areaOutcome.status === 'valid' && areaOutcome.data ? (
                  <>
                    <div className="font-heading font-extrabold text-[44px] text-[#166534] leading-none tabular-nums">
                      {formatAreaValueVi(areaOutcome.data.sqm, 'm2')}{' '}
                      <span className="text-[24px] font-bold">m²</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2">
                      <div className="p-3 rounded-xl bg-[#F8FAF9] border border-[#DCEAE1]">
                        <div className="text-[13px] text-[#475569]">Hecta</div>
                        <div className="text-[15px] font-bold text-[#0F172A] tabular-nums mt-0.5">
                          {formatAreaValueVi(areaOutcome.data.ha, 'ha')} ha
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-[#F8FAF9] border border-[#DCEAE1]">
                        <div className="text-[13px] text-[#475569]">Mét vuông</div>
                        <div className="text-[15px] font-bold text-[#0F172A] tabular-nums mt-0.5">
                          {formatAreaValueVi(areaOutcome.data.sqm, 'm2')} m²
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-[#F8FAF9] border border-[#DCEAE1]">
                        <div className="text-[13px] text-[#475569]">Công lớn (1.296 m²)</div>
                        <div className="text-[15px] font-bold text-[#0F172A] tabular-nums mt-0.5">
                          {formatAreaValueVi(areaOutcome.data.congLon, 'cong_lon')}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-[#F8FAF9] border border-[#DCEAE1]">
                        <div className="text-[13px] text-[#475569]">Công nhỏ (1.000 m²)</div>
                        <div className="text-[15px] font-bold text-[#0F172A] tabular-nums mt-0.5">
                          {formatAreaValueVi(areaOutcome.data.congNho, 'cong_nho')}
                        </div>
                      </div>
                    </div>
                  </>
                ) : (
                  <p className="text-[15px] text-[#475569]">Nhập diện tích hợp lệ bên trái.</p>
                )}
              </div>
            </div>
          )}

          {/* Role-Aware Action Bar (Farmer: Save Primary | Guest: Copy Primary + Secondary Save | Buyer: No Save) */}
          <div className="farming-tools-no-print pt-3 border-t border-[#E6EFE9] space-y-2.5">
            {isFarmer ? (
              <>
                <button
                  type="button"
                  id="design-save-farmer-area-btn"
                  disabled={!prefillParams}
                  onClick={handleGoToCreateArea}
                  className="w-full min-h-[48px] px-5 py-2.5 rounded-xl bg-[#166534] hover:bg-[#14532D] disabled:bg-[#94A3B8] text-white text-[15.5px] font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  <span>Lưu vào Cổng Nông dân</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    id="design-share-btn"
                    onClick={() => void handleShareResult()}
                    className="min-h-[48px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F4FAF6] hover:border-[#166534] text-[#0F172A] text-[14.5px] font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Share2 className="w-4 h-4 text-[#166534] shrink-0" aria-hidden="true" />
                    <span>Chia sẻ</span>
                  </button>
                  <button
                    type="button"
                    id="design-print-btn"
                    onClick={handlePrint}
                    className="min-h-[48px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F4FAF6] hover:border-[#166534] text-[#0F172A] text-[14.5px] font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Printer className="w-4 h-4 text-[#166534] shrink-0" aria-hidden="true" />
                    <span>In / Lưu PDF</span>
                  </button>
                  <button
                    type="button"
                    id="design-copy-btn"
                    onClick={() => void handleCopyResult()}
                    className="min-h-[48px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F4FAF6] hover:border-[#166534] text-[#0F172A] text-[14.5px] font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Copy className="w-4 h-4 text-[#166534] shrink-0" aria-hidden="true" />
                    <span>Sao chép kết quả</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    id="design-copy-btn"
                    onClick={() => void handleCopyResult()}
                    className="min-h-[48px] px-3.5 py-2 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-[15px] font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Sao chép kết quả</span>
                  </button>
                  <button
                    type="button"
                    id="design-share-btn"
                    onClick={() => void handleShareResult()}
                    className="min-h-[48px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F4FAF6] hover:border-[#166534] text-[#0F172A] text-[14.5px] font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Share2 className="w-4 h-4 text-[#166534] shrink-0" aria-hidden="true" />
                    <span>Chia sẻ</span>
                  </button>
                  <button
                    type="button"
                    id="design-print-btn"
                    onClick={handlePrint}
                    className="min-h-[48px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F4FAF6] hover:border-[#166534] text-[#0F172A] text-[14.5px] font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Printer className="w-4 h-4 text-[#166534] shrink-0" aria-hidden="true" />
                    <span>In / Lưu PDF</span>
                  </button>
                </div>

                {!isBuyer && (
                  <div className="rounded-xl bg-[#F4FAF6] border border-[#DCEAE1] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <span className="text-[14px] text-[#334155]">
                      Cần đăng nhập tài khoản Nông dân để lưu vùng trồng vào Cổng Nông dân.
                    </span>
                    <Link
                      id="design-guest-save-login-link"
                      to={`/login?redirect=${encodeURIComponent(farmerPrefillTarget)}`}
                      className="min-h-[42px] px-3.5 py-1.5 rounded-xl border border-[#166534] bg-white hover:bg-[#ECF8F0] text-[#063D2C] text-[14px] font-bold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
                    >
                      <span>Lưu vào Cổng Nông dân</span>
                      <ArrowRight className="w-4 h-4 text-[#166534]" aria-hidden="true" />
                    </Link>
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      </div>

      {/* Unified "Bước tiếp theo" Card (replaces 3 scattered footer links) */}
      <section
        aria-labelledby="design-next-steps-heading"
        className="farming-tools-no-print bg-white rounded-2xl border border-[#DCEAE1] p-5 space-y-3"
      >
        <h2
          id="design-next-steps-heading"
          className="font-heading font-bold text-[18px] text-[#063D2C]"
        >
          Bước tiếp theo
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => onNavigateTool('season')}
            className="min-h-[52px] px-4 py-3 rounded-xl border border-[#CFE7D7] bg-[#F4FAF6] hover:bg-[#E8F5E9] hover:border-[#166534] text-[#063D2C] text-[15px] font-bold inline-flex items-center justify-between gap-2 transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-[#166534] shrink-0" aria-hidden="true" />
              <span>Lập lịch mùa vụ</span>
            </span>
            <ArrowRight className="w-4 h-4 text-[#166534] shrink-0" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onNavigateTool('condition')}
            className="min-h-[52px] px-4 py-3 rounded-xl border border-[#CFE7D7] bg-[#F4FAF6] hover:bg-[#E8F5E9] hover:border-[#166534] text-[#063D2C] text-[15px] font-bold inline-flex items-center justify-between gap-2 transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Droplets className="w-4 h-4 text-[#166534] shrink-0" aria-hidden="true" />
              <span>Kiểm tra đất và nước</span>
            </span>
            <ArrowRight className="w-4 h-4 text-[#166534] shrink-0" aria-hidden="true" />
          </button>

          <button
            type="button"
            id="ask-meka-design-btn"
            onClick={handleAskMekaAi}
            className="min-h-[52px] px-4 py-3 rounded-xl border border-[#CFE7D7] bg-[#ECF8F0] hover:bg-[#DCFCE7] hover:border-[#166534] text-[#063D2C] text-[15px] font-bold inline-flex items-center justify-between gap-2 transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <MessageSquare className="w-4 h-4 text-[#166534] shrink-0" aria-hidden="true" />
              <span className="truncate">Hỏi Meka AI về {workspace.cropName}</span>
            </span>
            <ArrowRight className="w-4 h-4 text-[#166534] shrink-0" aria-hidden="true" />
          </button>
        </div>
      </section>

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
                  to: isFarmer
                    ? farmerPrefillTarget
                    : `/login?redirect=${encodeURIComponent(farmerPrefillTarget)}`,
                },
          ] satisfies EcosystemCardDescriptor[]
        }
      />

      {/* Mobile Sticky Bottom Result Bar (right-[76px] guarantees ZERO overlap with floating Meka AI button) */}
      {mobileStickyBarInfo && (
        <div
          data-testid="design-mobile-sticky-bar"
          className="farming-tools-no-print fixed bottom-3 left-3 right-[76px] z-30 lg:hidden"
        >
          <button
            type="button"
            onClick={() =>
              document
                .getElementById('design-result-card')
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }
            className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-[#063D2C] hover:bg-[#14532D] text-white shadow-[0_6px_18px_rgba(6,61,44,0.28)] border border-[#166534] flex items-center justify-between gap-2 text-[15px] font-bold cursor-pointer"
          >
            <span className="tabular-nums truncate">{mobileStickyBarInfo.primary}</span>
            <span className="text-emerald-200 text-[14px] inline-flex items-center gap-1 shrink-0">
              <span>{mobileStickyBarInfo.action}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </span>
          </button>
        </div>
      )}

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
                className="w-10 h-10 rounded-xl border border-[#DCEAE1] bg-white hover:bg-[#ECF8F0] text-[#334155] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="p-4 rounded-xl bg-[#F4FAF6] border border-[#CFE7D7] space-y-2 text-[15px] text-[#1E293B] leading-relaxed">
              <ol className="space-y-1.5 list-none p-0 m-0">
                <li>
                  <strong className="text-[#063D2C]">Bước 1:</strong> Nhập diện tích và chọn cây.
                </li>
                <li>
                  <strong className="text-[#063D2C]">Bước 2:</strong> Nhập bề rộng liếp, mương, lối đi theo vườn của bạn.
                </li>
                <li>
                  <strong className="text-[#063D2C]">Bước 3:</strong> Nhập khoảng cách cây cách cây.
                </li>
                <li>
                  <strong className="text-[#063D2C]">Bước 4:</strong> Xem số cây giống cần mua và sơ đồ.
                </li>
              </ol>
              <p className="pt-2 border-t border-[#CFE7D7] text-[15px] text-[#14532D]">
                <strong>Ví dụ:</strong> Đất 2 ha, liếp 6 m, mương 2 m: mỗi liếp trồng 1 hàng, hai hàng cách nhau 8 m (3 m + 2 m + 3 m).
              </p>
            </div>

            {isRowSpacing && <PlantingInputsGuideSvg variant="layout" />}

            <div className="p-4 rounded-xl bg-[#F8FAF9] border border-[#E2ECE6] space-y-1.5 text-[15px] text-[#334155] leading-relaxed">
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
                  className="font-bold text-[#166534] hover:underline"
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
