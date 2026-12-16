import { useMemo } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  ClipboardEdit,
  CloudOff,
  Droplets,
  Info,
  MapPin,
  Sprout,
  Store,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { MEKA_AI_AVATAR_SRC } from '../../../components/meka-ai/MekaAiAvatar'
import { Skeleton } from '../../../components/ui'
import { CropCatalogIcon } from '../../farming/components/CropCatalogIcon'
import { useMekaAiChat } from '../../meka-ai/MekaAiChatContext'
import type { ApiBuyerDemand, ApiPublicCrop } from '../../farming/types/apiContract'
import type { User } from '../../../types/auth'
import type { FarmerDashboardData, FarmerReminder } from '../../../types/farmerPortal'
import type { ProductionArea } from '../../../types/productionArea'
import { formatIsoToViDate } from '../calculators'
import {
  QUICK_POPULAR_CROP_SLUGS,
  findUnifiedCropBySlug,
  type UnifiedCropDirectoryItem,
} from '../cropDirectoryBridge'
import {
  buildTodayAlertModel,
  resolveAreaExactCatalogCrop,
  selectRelevantBuyerDemands,
  selectTopUpcomingReminders,
  type DashboardReminderUrgency,
} from '../dashboardHelpers'
import type {
  DerivedWorkspaceOverview,
  FarmingToolsWorkspaceState,
  WorkspaceStatusTone,
} from '../workspaceState'
import type { FarmingToolKey } from './FarmingToolsBanner'
import {
  buildCropLibraryUrl,
  buildMapFilterUrl,
  buildOutputSupportUrl,
} from '../ecosystemLinks'

interface FarmingToolsHubOverviewProps {
  user: User | null
  isAuthenticated: boolean
  cropDirectory: ReadonlyArray<UnifiedCropDirectoryItem>
  workspace: FarmingToolsWorkspaceState
  workspaceOverview: DerivedWorkspaceOverview
  selectedPublishedCrop: ApiPublicCrop | null
  farmerAreas: ProductionArea[]
  selectedFarmerAreaId: string
  onSelectFarmerArea: (areaId: string) => void
  farmerDashboard: FarmerDashboardData | null
  farmerDashboardLoading: boolean
  farmerDashboardError: boolean
  farmerReminders: FarmerReminder[]
  farmerRemindersLoading: boolean
  farmerRemindersError: boolean
  farmerDemands: ApiBuyerDemand[]
  farmerDemandsLoading: boolean
  farmerDemandsError: boolean
  onSelectTool: (tool: FarmingToolKey) => void
  onSelectCropOnHub: (crop: UnifiedCropDirectoryItem) => void
  onOpenCropPicker: () => void
}

function getConditionStatusPillClass(tone: WorkspaceStatusTone): string {
  if (tone === 'danger') return 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
  if (tone === 'warning' || tone === 'recheck') {
    return 'bg-[#FFF7ED] text-[#C2410C] border-[#FDBA74]'
  }
  if (tone === 'safe') return 'bg-[#ECFEFF] text-[#0E7490] border-[#A5F3FC]'
  return 'bg-[#F0F9FF] text-[#075985] border-[#BAE6FD]'
}

function getSeasonStatusPillClass(hasPlan: boolean): string {
  if (hasPlan) return 'bg-[#ECF8F0] text-[#166534] border-[#BBF7D0]'
  return 'bg-[#F4FAF6] text-[#166534] border-[#D1E7D8]'
}

function getAlertSurfaceClass(tone: WorkspaceStatusTone): string {
  if (tone === 'danger') return 'bg-[#FEF2F2] border-[#FCA5A5] text-[#991B1B]'
  if (tone === 'warning' || tone === 'recheck') {
    return 'bg-[#FFFBEB] border-[#F59E0B]/60 text-[#92400E]'
  }
  if (tone === 'safe') return 'bg-[#F0FDF4] border-[#86EFAC] text-[#14532D]'
  return 'bg-white border-[#E5EFE8] text-[#334155]'
}

function getAlertActionButtonClass(tone: WorkspaceStatusTone): string {
  if (tone === 'danger') return 'bg-[#B91C1C] hover:bg-[#991B1B] text-white'
  if (tone === 'warning' || tone === 'recheck') {
    return 'bg-[#C2410C] hover:bg-[#9A3412] text-white'
  }
  return 'bg-[#166534] hover:bg-[#14532D] text-white'
}

function getReminderBadgeClass(urgency: DashboardReminderUrgency): string {
  if (urgency === 'overdue') return 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
  if (urgency === 'today') return 'bg-[#FFF7ED] text-[#C2410C] border-[#FDBA74]'
  return 'bg-[#ECF8F0] text-[#166534] border-[#BBF7D0]'
}

function formatAreaDisplayName(areaName: string): string {
  const trimmed = areaName.trim()
  if (!trimmed) return ''
  return /^vườn\b/i.test(trimmed) ? trimmed : `Vườn ${trimmed}`
}

/**
 * Farmer-First 8-Section Farming Dashboard (Bước 2B):
 * 1. Header: Greeting + synchronized Area/Crop picker + 1-tap icon crop strip + unlinked-area hint.
 * 2. Today Alert: Area-scoped real readings & alerts, compact 1-line when calm, honest weather notice.
 * 3. Quick Actions: 3 visual cards (Ask Meka AI · Prices & Output · Log Activity), role-aware.
 * 4. Two Core Tools: Ocean-Teal Soil & Water Check + MEKAGREEN Forest-Green Season Planner.
 * 5. Upcoming Tasks: Up to 3 Farmer reminders (Overdue -> Today -> Upcoming) with explicit scope label.
 * 6. My Garden: Clickable farm-wide Farmer KPIs with scope clarification + icons; honest Guest/Buyer states.
 * 7. Reference Prices & Output: Up to 3 matched approved demands + role-gated empty CTAs; Buyer Cách gọn.
 * 8. Technical Docs & Map: Tactile bottom shortcuts (min 48px mobile tap targets).
 */
export function FarmingToolsHubOverview({
  user,
  isAuthenticated,
  cropDirectory,
  workspace,
  workspaceOverview,
  selectedPublishedCrop,
  farmerAreas,
  selectedFarmerAreaId,
  onSelectFarmerArea,
  farmerDashboard,
  farmerDashboardLoading,
  farmerDashboardError,
  farmerReminders,
  farmerRemindersLoading,
  farmerRemindersError,
  farmerDemands,
  farmerDemandsLoading,
  farmerDemandsError,
  onSelectTool,
  onSelectCropOnHub,
  onOpenCropPicker,
}: FarmingToolsHubOverviewProps) {
  const { openChatWithPrompt } = useMekaAiChat()
  const isFarmer = isAuthenticated && user?.role === 'FARMER'
  const isBuyer = isAuthenticated && user?.role === 'BUYER'
  const isFilteringArea = isFarmer && Boolean(selectedFarmerAreaId)

  const quickCrops = useMemo(
    () =>
      QUICK_POPULAR_CROP_SLUGS.slice(0, 6)
        .map((slug) => findUnifiedCropBySlug(cropDirectory, slug))
        .filter((c): c is UnifiedCropDirectoryItem => c !== null),
    [cropDirectory]
  )

  const activeDirectoryCrop = useMemo(
    () => findUnifiedCropBySlug(cropDirectory, workspace.catalogCropSlug),
    [cropDirectory, workspace.catalogCropSlug]
  )

  const selectedFarmerArea = useMemo(
    () =>
      isFilteringArea
        ? (farmerAreas.find((a) => String(a.id) === selectedFarmerAreaId) ?? null)
        : null,
    [isFilteringArea, farmerAreas, selectedFarmerAreaId]
  )

  const selectedAreaHasNoDefaultCrop = useMemo(() => {
    if (!selectedFarmerArea) return false
    return resolveAreaExactCatalogCrop(selectedFarmerArea, cropDirectory) === null
  }, [selectedFarmerArea, cropDirectory])

  const topReminders = useMemo(
    () => (isFarmer ? selectTopUpcomingReminders(farmerReminders, 3) : []),
    [isFarmer, farmerReminders]
  )

  const guestDraftTasks = useMemo(() => {
    if (isFarmer || isBuyer) return []
    const items: Array<{ id: string; title: string; dateVi: string }> = []
    for (const task of workspace.seasonDraft.customTasks.slice(0, 3)) {
      items.push({
        id: task.key,
        title: task.title,
        dateVi: formatIsoToViDate(task.dateIso) || task.dateIso,
      })
    }
    if (items.length < 3 && workspace.seasonDraft.expectedHarvestStartIso) {
      items.push({
        id: 'draft-harvest',
        title: `Dự kiến thu hoạch ${workspace.cropName}`,
        dateVi:
          formatIsoToViDate(workspace.seasonDraft.expectedHarvestStartIso) ||
          workspace.seasonDraft.expectedHarvestStartIso,
      })
    }
    return items.slice(0, 3)
  }, [isFarmer, isBuyer, workspace.seasonDraft, workspace.cropName])

  const relevantDemands = useMemo(() => {
    if (!isFarmer) return []
    return selectRelevantBuyerDemands(
      farmerDemands,
      {
        name: workspace.cropName,
        aliases: activeDirectoryCrop?.aliases ?? [],
        publishedCropId: selectedPublishedCrop?.id ?? null,
      },
      3
    )
  }, [isFarmer, farmerDemands, workspace.cropName, activeDirectoryCrop, selectedPublishedCrop])

  const todayAlert = useMemo(
    () =>
      buildTodayAlertModel({
        conditionOverview: workspaceOverview.condition,
        farmerDashboard,
        topReminders,
        cropName: workspace.cropName,
        isFarmer,
        selectedAreaId: isFilteringArea ? selectedFarmerAreaId : null,
        selectedAreaName: isFilteringArea ? workspace.activeAreaName : null,
      }),
    [
      workspaceOverview.condition,
      farmerDashboard,
      topReminders,
      workspace.cropName,
      workspace.activeAreaName,
      isFarmer,
      isFilteringArea,
      selectedFarmerAreaId,
    ]
  )

  const cropLibraryUrl = buildCropLibraryUrl(workspace, 'overview')
  const mapUrl = buildMapFilterUrl(workspace, selectedPublishedCrop, null)
  const outputSupportUrl = isFarmer
    ? '/farmer/output-support'
    : isBuyer
      ? '/buyer/supplies'
      : buildOutputSupportUrl(workspace, selectedPublishedCrop, null)
  const logActivityUrl = isFarmer
    ? selectedFarmerAreaId
      ? `/farmer/logs?production_area_id=${encodeURIComponent(selectedFarmerAreaId)}`
      : '/farmer/logs'
    : isBuyer
      ? '/buyer/demands'
      : `/login?redirect=${encodeURIComponent('/farmer/logs')}`

  const handleQuickAskPest = () => {
    const areaNote = workspace.activeAreaName ? ` tại vườn "${workspace.activeAreaName}"` : ''
    openChatWithPrompt({
      cropName: workspace.cropName,
      cropSlug: workspace.publishedCropSlug,
      productionAreaId: selectedFarmerAreaId ? Number(selectedFarmerAreaId) : null,
      prompt: `Nhờ Meka AI hướng dẫn nhận biết và phòng trừ sâu bệnh hại chính trên cây ${workspace.cropName}${areaNote}.`,
    })
  }

  const greetingName = user?.full_name?.trim() ? user.full_name.trim() : null
  const formattedAreaName = workspace.activeAreaName
    ? formatAreaDisplayName(workspace.activeAreaName)
    : null

  return (
    <div className="space-y-5">
      {/* ==================================================================== */}
      {/* 1. COMPACT DASHBOARD HEADER: Greeting + Unified Area/Crop Picker      */}
      {/* ==================================================================== */}
      <header
        data-testid="dashboard-header"
        className="bg-white rounded-2xl border border-[#E5EFE8] shadow-[0_1px_3px_rgba(15,23,42,0.06)] px-4 py-4 sm:px-6 sm:py-5 space-y-4"
      >
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5">
          <div className="space-y-1 min-w-0">
            <h1 className="font-heading font-extrabold text-[24px] sm:text-[28px] text-[#063D2C] tracking-[-0.015em] leading-tight">
              {greetingName ? `Chào ${greetingName},` : 'Công cụ nông vụ'}
            </h1>
            <p className="text-[15.5px] text-[#475569] leading-relaxed">
              Đang xem: <strong className="text-[#063D2C]">{workspace.cropName}</strong>
              {formattedAreaName ? (
                <>
                  {' '}
                  · <strong className="text-[#063D2C]">{formattedAreaName}</strong>
                </>
              ) : null}
            </p>
          </div>

          {/* Synchronized Area (Farmer) + Crop (52 crops) Picker */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 shrink-0">
            {isFarmer && farmerAreas.length > 0 && (
              <div className="relative min-w-0 sm:min-w-[220px]">
                <label htmlFor="dashboard-area-select" className="sr-only">
                  Chọn vườn đang theo dõi
                </label>
                <MapPin
                  className="w-4 h-4 text-[#166534] pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <select
                  id="dashboard-area-select"
                  value={selectedFarmerAreaId}
                  onChange={(e) => onSelectFarmerArea(e.target.value)}
                  className="w-full min-h-[48px] pl-10 pr-8 py-2 rounded-xl border border-[#CBD5E1] bg-[#FAFAF7] hover:border-[#166534] text-[15px] font-semibold text-[#063D2C] focus:outline-none focus:border-[#166534] cursor-pointer"
                >
                  <option value="">Tất cả vườn ({farmerAreas.length})</option>
                  {farmerAreas.map((area) => (
                    <option key={area.id} value={String(area.id)}>
                      {area.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="button"
              id="dashboard-crop-picker-btn"
              onClick={onOpenCropPicker}
              className="min-h-[48px] px-4 py-2 rounded-xl border border-[#166534] bg-[#ECF8F0] hover:bg-[#DCFCE7] text-[#063D2C] text-[15px] font-bold inline-flex items-center justify-between sm:justify-center gap-2.5 transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <CropCatalogIcon slug={workspace.catalogCropSlug} className="w-6 h-6 shrink-0" />
                <span className="truncate">{workspace.cropName}</span>
                <span
                  className={`hidden sm:inline-flex px-2 py-0.5 rounded-full text-[12.5px] font-semibold ${
                    workspace.hasVerifiedProfile
                      ? 'bg-white text-[#166534]'
                      : 'bg-[#FEF3C7] text-[#92400E]'
                  }`}
                >
                  {workspace.hasVerifiedProfile ? 'Chuẩn' : 'Tham chiếu'}
                </span>
              </span>
              <ChevronDown className="w-4 h-4 text-[#166534] shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Helpful notice when selected Farmer area has no default crop attached (never guesses from area.name) */}
        {selectedAreaHasNoDefaultCrop && formattedAreaName && (
          <div
            data-testid="dashboard-area-unlinked-notice"
            className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] px-3.5 py-2.5 text-[14.5px] text-[#92400E] flex items-start gap-2.5 leading-snug"
          >
            <Info className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              <strong>{formattedAreaName}</strong> chưa gắn cây mặc định — hiện đang xem theo{' '}
              <strong>{workspace.cropName}</strong>. Bấm chọn nhanh cây bên dưới nếu bạn muốn đổi.
            </span>
          </div>
        )}

        {/* 1-Tap Popular Crop Strip with Botanical Icons (zero horizontal overflow on 390px) */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#EDF4EF]">
          <span className="w-full sm:w-auto text-[14px] font-semibold text-[#475569] sm:mr-0.5">
            Chọn nhanh cây:
          </span>
          {quickCrops.map((crop) => {
            const isSelected = crop.catalogSlug === workspace.catalogCropSlug
            return (
              <button
                key={crop.catalogSlug}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectCropOnHub(crop)}
                className={`min-h-[44px] sm:min-h-[42px] px-3.5 py-1.5 rounded-full text-[14.5px] font-semibold border inline-flex items-center gap-1.5 max-w-full transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#166534] text-white border-[#166534]'
                    : 'bg-[#FAFAF7] text-[#1E293B] border-[#DCEAE1] hover:border-[#166534] hover:bg-[#F4FAF6]'
                }`}
              >
                <CropCatalogIcon slug={crop.catalogSlug} className="w-5 h-5 shrink-0" />
                <span className="truncate">{crop.name}</span>
              </button>
            )
          })}
          <button
            type="button"
            onClick={onOpenCropPicker}
            className="min-h-[44px] sm:min-h-[42px] px-3.5 py-1.5 rounded-full text-[14.5px] font-bold text-[#166534] bg-[#F4FAF6] hover:bg-[#DCFCE7] border border-[#CFE7D7] inline-flex items-center gap-1 transition-colors cursor-pointer"
          >
            <span>Xem 52 cây</span>
            <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* ==================================================================== */}
      {/* 2. TODAY ALERT: Area-scoped, compact when calm, no empty card bloat  */}
      {/* ==================================================================== */}
      <section
        aria-label="Cảnh báo hôm nay"
        data-testid="dashboard-today-alert"
        data-compact={todayAlert.isCompact ? 'true' : 'false'}
        className={`rounded-2xl border shadow-[0_1px_2px_rgba(15,23,42,0.04)] px-4 py-3.5 sm:px-5 ${getAlertSurfaceClass(
          todayAlert.overallTone
        )}`}
      >
        {todayAlert.isCompact ? (
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 min-w-0 text-[15px]">
              <span className="inline-flex items-center gap-2 font-bold text-[#063D2C]">
                <Info className="w-4 h-4 text-[#166534] shrink-0" aria-hidden="true" />
                <span>{todayAlert.headingText}</span>
              </span>
              <span className="text-[#475569] text-[14.5px]">
                {todayAlert.soilWaterLabel}: <strong className="text-[#1E293B]">{todayAlert.soilWaterValue}</strong>
              </span>
              <span className="text-[#475569] text-[14.5px] inline-flex items-center gap-1.5">
                <CloudOff className="w-4 h-4 text-[#64748B] shrink-0" aria-hidden="true" />
                <span>
                  Thời tiết: <strong className="text-[#334155]">{todayAlert.weatherValue}</strong>
                </span>
              </span>
            </div>

            <button
              type="button"
              onClick={() => onSelectTool('condition')}
              className="min-h-[48px] md:min-h-[40px] px-4 py-2 rounded-xl bg-[#ECFEFF] hover:bg-[#CFFAFE] border border-[#A5F3FC] text-[#0E7490] text-[15px] font-bold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors cursor-pointer"
            >
              <Droplets className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Đo đất &amp; nước</span>
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Primary real alert / actionable focus */}
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 font-extrabold text-[15.5px]">
                    <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{todayAlert.headingText}</span>
                  </span>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/80 text-[13px] font-semibold">
                    {todayAlert.actionSourceTag}
                  </span>
                </div>
                <p className="text-[16px] font-bold text-[#0F172A] leading-snug">
                  {todayAlert.actionText}
                </p>
              </div>

              {todayAlert.actionTarget === 'calendar' ? (
                <Link
                  to="/farmer/calendar"
                  className={`min-h-[48px] px-4 py-2.5 rounded-xl text-[15px] font-bold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors ${getAlertActionButtonClass(
                    todayAlert.overallTone
                  )}`}
                >
                  <span>{todayAlert.actionLabel}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => onSelectTool(todayAlert.actionTarget as FarmingToolKey)}
                  className={`min-h-[48px] px-4 py-2.5 rounded-xl text-[15px] font-bold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors cursor-pointer ${getAlertActionButtonClass(
                    todayAlert.overallTone
                  )}`}
                >
                  <span>{todayAlert.actionLabel}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Compact secondary status strip (soil/water reading with crop name + honest weather) */}
            <div className="pt-2.5 border-t border-current/15 flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-x-5 gap-y-2 text-[14.5px] text-[#334155]">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <Droplets className="w-4 h-4 text-[#0E7490] shrink-0" aria-hidden="true" />
                <span>
                  <strong className="text-[#0F172A]">{todayAlert.soilWaterLabel}:</strong>{' '}
                  <span className="font-semibold text-[#1E293B]">{todayAlert.soilWaterValue}</span>
                </span>
                {!todayAlert.hasSoilWaterReading && (
                  <button
                    type="button"
                    onClick={() => onSelectTool('condition')}
                    className="min-h-[36px] px-2.5 py-0.5 rounded-lg bg-white/90 hover:bg-white border border-[#A5F3FC] text-[#0E7490] text-[14px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <span>Đo ngay</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="inline-flex items-center gap-1.5 text-[#475569]">
                <CloudOff className="w-4 h-4 text-[#64748B] shrink-0" aria-hidden="true" />
                <span>
                  Thời tiết: <strong className="text-[#334155]">{todayAlert.weatherValue}</strong>
                </span>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* ==================================================================== */}
      {/* MAIN 12-COLUMN GRID (Desktop: 8 Main + 4 Sidebar | Mobile: 1 Column) */}
      {/* ==================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT 8 COLUMNS: Core Tools (4), Quick Actions (3), Reference Prices (7) */}
        <div className="lg:col-span-8 flex flex-col gap-5 min-w-0">
          {/* 3. QUICK ACTIONS (Order 1 on Mobile, Order 2 on Desktop below Core Tools) */}
          <section
            aria-label="Thao tác nhanh"
            data-testid="dashboard-quick-actions"
            className="order-1 lg:order-2 space-y-2.5"
          >
            <h2 className="text-[14px] font-bold uppercase tracking-wider text-[#475569]">
              Thao tác nhanh
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                id="dashboard-quick-ask-ai"
                onClick={handleQuickAskPest}
                className="min-h-[68px] px-4 py-3 rounded-2xl border border-[#86EFAC] bg-[#F0FDF4] hover:bg-[#DCFCE7] hover:border-[#166534] shadow-[0_1px_3px_rgba(15,23,42,0.05)] text-left flex items-center gap-3.5 transition-colors cursor-pointer"
              >
                <img
                  src={MEKA_AI_AVATAR_SRC}
                  alt=""
                  aria-hidden="true"
                  className="w-11 h-11 rounded-xl border border-[#86EFAC] bg-white object-contain p-0.5 shrink-0"
                />
                <span className="min-w-0">
                  <span className="block text-[16px] font-extrabold text-[#063D2C] leading-snug">
                    Hỏi sâu bệnh
                  </span>
                  <span className="block text-[14px] text-[#166534] font-medium leading-snug">
                    Hỏi trợ lý Meka AI
                  </span>
                </span>
              </button>

              <Link
                id="dashboard-quick-output"
                to={outputSupportUrl}
                className="min-h-[68px] px-4 py-3 rounded-2xl border border-[#E5EFE8] bg-white hover:border-[#D97706] hover:bg-[#FFFBEB] shadow-[0_1px_3px_rgba(15,23,42,0.05)] flex items-center gap-3.5 transition-colors"
              >
                <span className="w-11 h-11 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] flex items-center justify-center shrink-0">
                  <Store className="w-5 h-5" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[16px] font-bold text-[#0F172A] leading-snug">
                    {isBuyer ? 'Xem nguồn cung' : 'Xem giá & đầu ra'}
                  </span>
                  <span className="block text-[14px] text-[#475569] leading-snug">
                    {isBuyer ? 'Nguồn hàng sẵn sàng thu mua' : 'Xem nhu cầu thu mua'}
                  </span>
                </span>
              </Link>

              <Link
                id="dashboard-quick-log"
                to={logActivityUrl}
                className="min-h-[68px] px-4 py-3 rounded-2xl border border-[#E5EFE8] bg-white hover:border-[#0E7490] hover:bg-[#F0F9FF] shadow-[0_1px_3px_rgba(15,23,42,0.05)] flex items-center gap-3.5 transition-colors"
              >
                <span className="w-11 h-11 rounded-xl bg-[#ECFEFF] border border-[#A5F3FC] text-[#0E7490] flex items-center justify-center shrink-0">
                  <ClipboardEdit className="w-5 h-5" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[16px] font-bold text-[#0F172A] leading-snug">
                    {isBuyer ? 'Nhu cầu thu mua' : 'Ghi nhật ký'}
                  </span>
                  <span className="block text-[14px] text-[#475569] leading-snug">
                    {isBuyer ? 'Quản lý tin mua của bạn' : 'Lưu tưới, bón phân'}
                  </span>
                </span>
              </Link>
            </div>
          </section>

          {/* 4. TWO CORE FARMING TOOLS (Distinct Semantic Colors — Order 2 Mobile, Order 1 Desktop) */}
          <section
            id="hub-core-tools"
            aria-labelledby="hub-core-tools-heading"
            data-testid="dashboard-core-tools"
            className="order-2 lg:order-1 space-y-3"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2
                id="hub-core-tools-heading"
                className="font-heading font-extrabold text-[20px] sm:text-[22px] text-[#063D2C] tracking-tight"
              >
                Công cụ nông vụ chính
              </h2>
              <span className="text-[14.5px] text-[#475569]">
                Đang áp dụng cho <strong className="text-[#063D2C]">{workspace.cropName}</strong>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Tool 1: Soil & Water Condition Check — Ocean Teal / Cyan Accent */}
              <article
                data-testid="hub-tool-card-condition"
                className="bg-white rounded-2xl border border-[#BAE6FD] border-t-4 border-t-[#0E7490] hover:border-[#0E7490] shadow-[0_2px_6px_rgba(14,116,144,0.08)] p-5 flex flex-col justify-between gap-4 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="w-12 h-12 rounded-xl bg-[#ECFEFF] border border-[#A5F3FC] text-[#0E7490] flex items-center justify-center shrink-0">
                      <Droplets className="w-6 h-6" aria-hidden="true" />
                    </span>
                    <span
                      className={`inline-flex items-center px-3 py-1 rounded-full border text-[13px] font-bold ${getConditionStatusPillClass(
                        workspaceOverview.condition.tone
                      )}`}
                    >
                      {workspaceOverview.condition.tone === 'neutral'
                        ? 'Chưa đo hôm nay'
                        : workspaceOverview.condition.shortLabel}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <h3 className="font-heading font-extrabold text-[19.5px] text-[#0F172A] leading-snug">
                      Kiểm tra đất &amp; nước
                    </h3>
                    <p className="text-[15.5px] text-[#475569] leading-relaxed">
                      Đối chiếu độ mặn nước tưới (‰, g/L, EC) và độ pH đất theo ngưỡng khuyến cáo của{' '}
                      <strong className="text-[#0F172A]">{workspace.cropName}</strong>.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectTool('condition')}
                  className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-[#0E7490] hover:bg-[#155E75] text-white text-[15.5px] font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <span>Mở kiểm tra đất &amp; nước</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
              </article>

              {/* Tool 2: Season Planner — MEKAGREEN Forest Green Accent */}
              <article
                data-testid="hub-tool-card-season"
                className="bg-white rounded-2xl border border-[#BBF7D0] border-t-4 border-t-[#166534] hover:border-[#166534] shadow-[0_2px_6px_rgba(22,101,52,0.08)] p-5 flex flex-col justify-between gap-4 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="w-12 h-12 rounded-xl bg-[#ECF8F0] border border-[#BBF7D0] text-[#166534] flex items-center justify-center shrink-0">
                      <CalendarDays className="w-6 h-6" aria-hidden="true" />
                    </span>
                    <span
                      className={`inline-flex items-center px-3 py-1 rounded-full border text-[13px] font-bold ${getSeasonStatusPillClass(
                        workspaceOverview.season.hasPlan
                      )}`}
                    >
                      {workspaceOverview.season.hasPlan
                        ? workspaceOverview.season.shortLabel
                        : 'Chưa lập lịch'}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <h3 className="font-heading font-extrabold text-[19.5px] text-[#063D2C] leading-snug">
                      Kế hoạch mùa vụ
                    </h3>
                    <p className="text-[15.5px] text-[#475569] leading-relaxed">
                      Lập mốc chăm sóc theo từng giai đoạn, dự kiến ngày thu hoạch và tạo nhắc việc
                      cho vườn <strong className="text-[#063D2C]">{workspace.cropName}</strong>.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectTool('season')}
                  className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-[15.5px] font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <span>Mở kế hoạch mùa vụ</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
              </article>
            </div>
          </section>

          {/* 7. REFERENCE PRICES & OUTPUT (Order 3) */}
          <section
            aria-labelledby="dashboard-prices-heading"
            data-testid="dashboard-reference-prices"
            className="order-3 bg-white rounded-2xl border border-[#E5EFE8] shadow-[0_1px_3px_rgba(15,23,42,0.06)] p-5 space-y-3.5"
          >
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 sm:gap-4">
              <div className="space-y-1 min-w-0 flex-1">
                <h2
                  id="dashboard-prices-heading"
                  className="font-heading font-bold text-[19px] text-[#063D2C]"
                >
                  Giá tham khảo &amp; Đầu ra — {workspace.cropName}
                </h2>
                <p className="text-[14px] text-[#475569]">
                  {isBuyer
                    ? 'Lối tắt xem nguồn cung đã duyệt và quản lý nhu cầu thu mua.'
                    : 'Giá do đơn vị thu mua trên MEKAGREEN đề xuất (chỉ để tham khảo, không phải giá thị trường).'}
                </p>
              </div>
              <Link
                to={outputSupportUrl}
                className="min-h-[40px] px-2 py-1 text-[15px] font-bold text-[#166534] hover:underline inline-flex items-center gap-1 shrink-0 self-start"
              >
                <span>{isBuyer ? 'Mở Cổng Thương nhân' : 'Xem Hỗ trợ đầu ra'}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>

            {isBuyer ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <Link
                  to="/buyer/supplies"
                  className="min-h-[52px] px-4 py-3 rounded-xl border border-[#CFE7D7] bg-[#F4FAF6] hover:border-[#166534] text-[#063D2C] text-[15.5px] font-bold flex items-center justify-between gap-2 transition-colors"
                >
                  <span>Nguồn cung đã duyệt</span>
                  <ArrowRight className="w-4 h-4 text-[#166534]" aria-hidden="true" />
                </Link>
                <Link
                  to="/buyer/demands"
                  className="min-h-[52px] px-4 py-3 rounded-xl border border-[#E2ECE6] bg-[#FAFAF7] hover:border-[#166534] text-[#063D2C] text-[15.5px] font-bold flex items-center justify-between gap-2 transition-colors"
                >
                  <span>Nhu cầu thu mua của tôi</span>
                  <ArrowRight className="w-4 h-4 text-[#166534]" aria-hidden="true" />
                </Link>
              </div>
            ) : !isFarmer ? (
              <div className="rounded-xl bg-[#FAFAF7] border border-[#E5EFE8] p-4 space-y-3">
                <p className="text-[15.5px] text-[#334155] leading-relaxed">
                  Đăng nhập tài khoản Nông dân để xem tối đa 3 nhu cầu thu mua và giá tham khảo cho{' '}
                  <strong className="text-[#063D2C]">{workspace.cropName}</strong>, hoặc xem trang Hỗ
                  trợ đầu ra công khai.
                </p>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                  <Link
                    to={outputSupportUrl}
                    className="min-h-[48px] px-4 py-2.5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-[15px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <span>Xem Hỗ trợ đầu ra</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                  <Link
                    to={`/login?redirect=${encodeURIComponent('/farming-tools')}`}
                    className="min-h-[48px] px-4 py-2.5 rounded-xl border border-[#CBD5E1] bg-white hover:border-[#166534] text-[#1E293B] text-[15px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <span>Đăng nhập Nông dân</span>
                  </Link>
                </div>
              </div>
            ) : farmerDemandsLoading ? (
              <div className="space-y-2.5">
                <Skeleton className="h-16 w-full rounded-xl" />
                <Skeleton className="h-16 w-full rounded-xl" />
              </div>
            ) : farmerDemandsError ? (
              <p className="text-[15px] text-[#92400E] bg-[#FFFBEB] border border-[#FCD34D] rounded-xl px-4 py-3">
                Tạm thời chưa tải được danh sách nhu cầu thu mua. Bạn có thể xem trực tiếp tại mục Hỗ
                trợ đầu ra.
              </p>
            ) : relevantDemands.length === 0 ? (
              <div className="rounded-xl bg-[#FAFAF7] border border-[#E5EFE8] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <p className="text-[15.5px] text-[#334155] leading-relaxed">
                  Chưa có tin thu mua nào khớp với{' '}
                  <strong className="text-[#063D2C]">{workspace.cropName}</strong>.
                </p>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2 shrink-0">
                  <Link
                    to="/farmer/output-support?tab=listings"
                    className="min-h-[48px] px-4 py-2.5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-[15px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <span>Đăng tin nguồn cung</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                  <Link
                    to="/farmer/output-support?tab=matches"
                    className="min-h-[48px] px-4 py-2.5 rounded-xl border border-[#CBD5E1] bg-white hover:border-[#166534] text-[#1E293B] text-[15px] font-semibold inline-flex items-center justify-center transition-colors"
                  >
                    <span>Xem nhu cầu khác</span>
                  </Link>
                </div>
              </div>
            ) : (
              <ul className="divide-y divide-[#EDF4EF] border-t border-[#EDF4EF]">
                {relevantDemands.map((item) => (
                  <li
                    key={item.id}
                    className="py-3.5 first:pt-3.5 last:pb-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="text-[15.5px] font-bold text-[#0F172A] leading-snug">
                        {item.title}
                      </div>
                      <div className="text-[14px] text-[#475569] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>Nguồn: {item.sourceLabel}</span>
                        <span>·</span>
                        <span>Cập nhật: {item.updatedDateVi}</span>
                        {item.provinceName && (
                          <>
                            <span>·</span>
                            <span>{item.provinceName}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0 sm:text-right">
                      <div
                        className={`text-[15.5px] font-extrabold tabular-nums ${
                          item.hasReferencePrice ? 'text-[#166534]' : 'text-[#475569]'
                        }`}
                      >
                        {item.priceLabel}
                      </div>
                      {item.quantityKgLabel && (
                        <div className="text-[14px] text-[#475569] tabular-nums">
                          Cần: {item.quantityKgLabel}
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* RIGHT 4 COLUMNS (Sidebar on Desktop): Upcoming Tasks (5) + My Garden (6) */}
        <aside className="lg:col-span-4 flex flex-col gap-5 min-w-0">
          {/* 5. UPCOMING TASKS (max 3 reminders ordered Overdue -> Today -> Upcoming) */}
          <section
            aria-labelledby="dashboard-tasks-heading"
            data-testid="dashboard-upcoming-tasks"
            className="bg-white rounded-2xl border border-[#E5EFE8] shadow-[0_1px_3px_rgba(15,23,42,0.06)] p-5 space-y-3.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-0.5 min-w-0">
                <h2
                  id="dashboard-tasks-heading"
                  className="font-heading font-bold text-[19px] text-[#063D2C]"
                >
                  Việc sắp tới
                </h2>
                {isFarmer && (
                  <p className="text-[14px] text-[#475569] truncate">
                    {formattedAreaName ? `Đang lọc: ${formattedAreaName}` : 'Toàn bộ trang trại'}
                  </p>
                )}
              </div>
              {isFarmer ? (
                <Link
                  to="/farmer/calendar"
                  className="min-h-[40px] px-1.5 py-1 text-[14.5px] font-bold text-[#166534] hover:underline inline-flex items-center shrink-0"
                >
                  Xem lịch →
                </Link>
              ) : isBuyer ? (
                <Link
                  to="/buyer/calendar"
                  className="min-h-[40px] px-1.5 py-1 text-[14.5px] font-bold text-[#166534] hover:underline inline-flex items-center shrink-0"
                >
                  Lịch thu mua →
                </Link>
              ) : null}
            </div>

            {isBuyer ? (
              <p className="text-[15.5px] text-[#475569] leading-relaxed">
                Theo dõi lịch nhận hàng và thỏa thuận thu mua của bạn tại{' '}
                <Link to="/buyer/calendar" className="font-bold text-[#166534] hover:underline">
                  Lịch thu mua
                </Link>
                .
              </p>
            ) : !isFarmer ? (
              guestDraftTasks.length > 0 ? (
                <div className="space-y-3">
                  <ul className="divide-y divide-[#EDF4EF]">
                    {guestDraftTasks.map((task) => (
                      <li key={task.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                        <div className="text-[15.5px] font-bold text-[#0F172A]">{task.title}</div>
                        <div className="flex items-center justify-between gap-2 text-[14px] text-[#475569]">
                          <span>{task.dateVi}</span>
                          <span className="px-2.5 py-0.5 rounded-full bg-[#FAFAF7] border border-[#E2E8F0] text-[13px] font-semibold">
                            Lịch nháp
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                  <Link
                    to={`/login?redirect=${encodeURIComponent('/farmer/calendar')}`}
                    className="min-h-[48px] w-full px-4 py-2.5 rounded-xl border border-[#166534] bg-[#ECF8F0] hover:bg-[#DCFCE7] text-[#063D2C] text-[15px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <span>Đăng nhập để lưu nhắc việc</span>
                  </Link>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-[15.5px] text-[#475569] leading-relaxed">
                    Đăng nhập tài khoản Nông dân để đồng bộ nhắc việc từng vườn, hoặc lập nhanh lịch
                    mùa vụ nháp ngay bây giờ.
                  </p>
                  <div className="flex flex-col gap-2.5">
                    <button
                      type="button"
                      onClick={() => onSelectTool('season')}
                      className="min-h-[48px] w-full px-4 py-2.5 rounded-xl border border-[#CFE7D7] bg-[#F4FAF6] hover:border-[#166534] text-[#063D2C] text-[15px] font-bold cursor-pointer transition-colors"
                    >
                      Lập lịch mùa vụ
                    </button>
                    <Link
                      to={`/login?redirect=${encodeURIComponent('/farming-tools')}`}
                      className="min-h-[48px] w-full px-4 py-2.5 rounded-xl border border-[#CBD5E1] bg-white hover:border-[#166534] text-[#1E293B] text-[15px] font-semibold inline-flex items-center justify-center transition-colors"
                    >
                      Đăng nhập Nông dân
                    </Link>
                  </div>
                </div>
              )
            ) : farmerRemindersLoading ? (
              <div className="space-y-2.5">
                <Skeleton className="h-14 w-full rounded-xl" />
                <Skeleton className="h-14 w-full rounded-xl" />
              </div>
            ) : farmerRemindersError ? (
              <p className="text-[15px] text-[#92400E] bg-[#FFFBEB] border border-[#FCD34D] rounded-xl px-3.5 py-3">
                Chưa tải được danh sách nhắc việc. Mở{' '}
                <Link to="/farmer/calendar" className="font-bold underline">
                  Lịch canh tác
                </Link>{' '}
                để xem.
              </p>
            ) : topReminders.length === 0 ? (
              <div className="space-y-3">
                <p className="text-[15.5px] text-[#475569] leading-relaxed">
                  {formattedAreaName
                    ? `${formattedAreaName} hiện chưa có nhắc việc nào sắp tới.`
                    : 'Bạn hiện chưa có nhắc việc nào sắp tới.'}
                </p>
                <button
                  type="button"
                  onClick={() => onSelectTool('season')}
                  className="min-h-[48px] w-full px-4 py-2.5 rounded-xl border border-[#CFE7D7] bg-[#F4FAF6] hover:border-[#166534] text-[#063D2C] text-[15px] font-bold cursor-pointer transition-colors"
                >
                  Tạo nhắc việc từ Kế hoạch mùa vụ
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-[#EDF4EF]">
                {topReminders.map((item) => (
                  <li key={item.id} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        to="/farmer/calendar"
                        className="text-[15.5px] font-bold text-[#0F172A] hover:text-[#166534] leading-snug"
                      >
                        {item.title}
                      </Link>
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full border text-[13px] font-bold shrink-0 ${getReminderBadgeClass(
                          item.urgency
                        )}`}
                      >
                        {item.urgencyLabel}
                      </span>
                    </div>
                    <div className="text-[14px] text-[#475569] flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                      <span>{item.dueDateVi}</span>
                      {item.areaLabel && (
                        <>
                          <span>·</span>
                          <span className="truncate max-w-[200px]">{item.areaLabel}</span>
                        </>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* 6. MY GARDEN (Clickable Farmer Stats with explicit farm-wide scope label) */}
          <section
            aria-labelledby="dashboard-garden-heading"
            data-testid="dashboard-my-garden"
            className="bg-white rounded-2xl border border-[#E5EFE8] shadow-[0_1px_3px_rgba(15,23,42,0.06)] p-5 space-y-3.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-0.5 min-w-0">
                <h2
                  id="dashboard-garden-heading"
                  className="font-heading font-bold text-[19px] text-[#063D2C]"
                >
                  {isBuyer ? 'Cổng Thương nhân' : 'Vườn của tôi'}
                </h2>
                {isFarmer && (
                  <p className="text-[14px] text-[#475569]">
                    {isFilteringArea ? 'Tổng toàn bộ trang trại' : 'Thống kê thực tế từ Cổng Nông dân'}
                  </p>
                )}
              </div>
              {isFarmer && (
                <Link
                  to="/farmer/production-areas"
                  className="min-h-[40px] px-1.5 py-1 text-[14.5px] font-bold text-[#166534] hover:underline inline-flex items-center shrink-0"
                >
                  Quản lý →
                </Link>
              )}
            </div>

            {isBuyer ? (
              <div className="space-y-3">
                <p className="text-[15.5px] text-[#475569] leading-relaxed">
                  Tài khoản Thương nhân quản lý nhu cầu thu mua, đề nghị và thỏa thuận tại Cổng Thương
                  nhân.
                </p>
                <Link
                  to="/buyer"
                  className="min-h-[48px] w-full px-4 py-2.5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-[15.5px] font-bold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <span>Vào Cổng Thương nhân</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              </div>
            ) : !isFarmer ? (
              <div className="space-y-3">
                <p className="text-[15.5px] text-[#475569] leading-relaxed">
                  Đăng nhập tài khoản Nông dân để theo dõi số vùng trồng, mùa vụ đang chăm sóc và nhật
                  ký vườn thực tế.
                </p>
                <Link
                  to={`/login?redirect=${encodeURIComponent('/farmer/production-areas')}`}
                  className="min-h-[48px] w-full px-4 py-2.5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-[15.5px] font-bold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <span>Đăng nhập Cổng Nông dân</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              </div>
            ) : farmerDashboardLoading ? (
              <div className="grid grid-cols-3 gap-2.5">
                <Skeleton className="h-24 rounded-xl" />
                <Skeleton className="h-24 rounded-xl" />
                <Skeleton className="h-24 rounded-xl" />
              </div>
            ) : farmerDashboardError || !farmerDashboard ? (
              <p className="text-[15px] text-[#92400E] bg-[#FFFBEB] border border-[#FCD34D] rounded-xl px-3.5 py-3">
                Chưa tải được thống kê vườn. Bạn có thể mở trực tiếp{' '}
                <Link to="/farmer" className="font-bold underline">
                  Cổng Nông dân
                </Link>
                .
              </p>
            ) : (
              <div className="grid grid-cols-3 gap-2.5">
                <Link
                  to="/farmer/production-areas"
                  className="group min-h-[92px] p-3 rounded-xl border border-[#E2ECE6] bg-[#FAFAF7] hover:border-[#166534] hover:bg-[#ECF8F0] flex flex-col justify-between transition-colors"
                >
                  <div className="flex items-center justify-between gap-1 text-[#166534]">
                    <MapPin className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <ChevronRight
                      className="w-4 h-4 text-[#94A3B8] group-hover:text-[#166534] shrink-0"
                      aria-hidden="true"
                    />
                  </div>
                  <div>
                    <div className="font-heading font-extrabold text-[24px] text-[#063D2C] leading-none tabular-nums">
                      {farmerDashboard.kpis.production_areas.total}
                    </div>
                    <div className="text-[13.5px] font-semibold text-[#475569] mt-1 leading-tight">
                      Vùng trồng
                    </div>
                  </div>
                </Link>

                <Link
                  to="/farmer/seasons"
                  className="group min-h-[92px] p-3 rounded-xl border border-[#E2ECE6] bg-[#FAFAF7] hover:border-[#166534] hover:bg-[#ECF8F0] flex flex-col justify-between transition-colors"
                >
                  <div className="flex items-center justify-between gap-1 text-[#B45309]">
                    <Sprout className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <ChevronRight
                      className="w-4 h-4 text-[#94A3B8] group-hover:text-[#166534] shrink-0"
                      aria-hidden="true"
                    />
                  </div>
                  <div>
                    <div className="font-heading font-extrabold text-[24px] text-[#063D2C] leading-none tabular-nums">
                      {farmerDashboard.kpis.seasons.total}
                    </div>
                    <div className="text-[13.5px] font-semibold text-[#475569] mt-1 leading-tight">
                      Mùa vụ
                    </div>
                  </div>
                </Link>

                <Link
                  to="/farmer/logs"
                  className="group min-h-[92px] p-3 rounded-xl border border-[#E2ECE6] bg-[#FAFAF7] hover:border-[#166534] hover:bg-[#ECF8F0] flex flex-col justify-between transition-colors"
                >
                  <div className="flex items-center justify-between gap-1 text-[#0E7490]">
                    <ClipboardEdit className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <ChevronRight
                      className="w-4 h-4 text-[#94A3B8] group-hover:text-[#166534] shrink-0"
                      aria-hidden="true"
                    />
                  </div>
                  <div>
                    <div className="font-heading font-extrabold text-[24px] text-[#063D2C] leading-none tabular-nums">
                      {farmerDashboard.kpis.farming_logs_total}
                    </div>
                    <div className="text-[13.5px] font-semibold text-[#475569] mt-1 leading-tight">
                      Nhật ký
                    </div>
                  </div>
                </Link>
              </div>
            )}
          </section>
        </aside>
      </div>

      {/* ==================================================================== */}
      {/* 8. TECHNICAL DOCS & MAP: Tactile bottom shortcuts (min 48px mobile)  */}
      {/* ==================================================================== */}
      <footer
        aria-label="Tài liệu kỹ thuật và bản đồ"
        data-testid="dashboard-docs-and-map"
        className="bg-white rounded-2xl border border-[#E5EFE8] shadow-[0_1px_3px_rgba(15,23,42,0.06)] px-4 py-4 sm:px-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
      >
        <div className="text-[15px] font-semibold text-[#475569]">
          Tra cứu thêm cho <strong className="text-[#063D2C]">{workspace.cropName}</strong>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <Link
            to={cropLibraryUrl}
            className="min-h-[48px] sm:min-h-[44px] px-4 py-2 rounded-xl border border-[#CFE7D7] bg-[#F4FAF6] hover:border-[#166534] hover:bg-[#ECF8F0] text-[15px] font-bold text-[#063D2C] inline-flex items-center justify-between sm:justify-center gap-2 transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#166534] shrink-0" aria-hidden="true" />
              <span>
                {workspace.hasVerifiedProfile
                  ? `Tài liệu kỹ thuật ${workspace.cropName}`
                  : 'Thư viện cây trồng Nam Bộ'}
              </span>
            </span>
            <ArrowRight className="w-4 h-4 text-[#166534] shrink-0" aria-hidden="true" />
          </Link>

          <Link
            to={mapUrl}
            className="min-h-[48px] sm:min-h-[44px] px-4 py-2 rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] hover:border-[#0E7490] hover:bg-[#ECFEFF] text-[15px] font-bold text-[#075985] inline-flex items-center justify-between sm:justify-center gap-2 transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#0E7490] shrink-0" aria-hidden="true" />
              <span>Bản đồ vùng trồng</span>
            </span>
            <ArrowRight className="w-4 h-4 text-[#0E7490] shrink-0" aria-hidden="true" />
          </Link>
        </div>
      </footer>
    </div>
  )
}

export default FarmingToolsHubOverview
