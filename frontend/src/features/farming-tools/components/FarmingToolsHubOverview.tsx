import { useMemo } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarDays,
  ChevronDown,
  ClipboardEdit,
  CloudOff,
  Droplets,
  Info,
  MapPin,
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

function getStatusPillClass(tone: WorkspaceStatusTone): string {
  if (tone === 'danger') return 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
  if (tone === 'warning' || tone === 'recheck') {
    return 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]'
  }
  if (tone === 'safe') return 'bg-[#ECF8F0] text-[#166534] border-[#BBF7D0]'
  return 'bg-[#F8FAFC] text-[#475569] border-[#E2E8F0]'
}

function getAlertSurfaceClass(tone: WorkspaceStatusTone): string {
  if (tone === 'danger') return 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
  if (tone === 'warning' || tone === 'recheck') {
    return 'bg-[#FFFBEB] border-[#FCD34D] text-[#92400E]'
  }
  if (tone === 'safe') return 'bg-[#ECF8F0] border-[#BBF7D0] text-[#14532D]'
  return 'bg-white border-[#DCEAE1] text-[#334155]'
}

function getReminderBadgeClass(urgency: DashboardReminderUrgency): string {
  if (urgency === 'overdue') return 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
  if (urgency === 'today') return 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]'
  return 'bg-[#ECF8F0] text-[#166534] border-[#CFE7D7]'
}

/**
 * Redesigned 8-Section Farming Tools Dashboard (Bước 2):
 * 1. Compact Header (greeting + synchronized Area/Crop picker — replaces large Hero banner).
 * 2. Today Alert (real session soil/water + Farmer alerts + honest "Chưa kết nối" weather; 1-line when calm).
 * 3. Quick Actions (Ask Meka AI · Reference Prices & Output · Log Activity — role-aware).
 * 4. Two Core Tools (Soil & Water Check · Season Planner — top visual focus).
 * 5. Upcoming Tasks (up to 3 Farmer reminders sorted Overdue -> Today -> Upcoming, filtered by area).
 * 6. My Garden (clickable Farmer KPIs: Production Areas · Seasons · Logs; honest role separation).
 * 7. Reference Prices & Output (up to 3 approved buyer demands for Farmer; Buyer Portal shortcuts; Guest CTA).
 * 8. Technical Docs & Map (compact footer link strip — zero banner or large imagery).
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
      }),
    [workspaceOverview.condition, farmerDashboard, topReminders, workspace.cropName, isFarmer]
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

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* ==================================================================== */}
      {/* 1. COMPACT DASHBOARD HEADER: Greeting + Unified Area/Crop Picker      */}
      {/* ==================================================================== */}
      <header
        data-testid="dashboard-header"
        className="bg-white rounded-2xl border border-[#DCEAE1] px-4 py-4 sm:px-6 sm:py-5 space-y-3.5"
      >
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5">
          <div className="space-y-1 min-w-0">
            <h1 className="font-heading font-extrabold text-[24px] sm:text-[28px] text-[#063D2C] tracking-[-0.015em] leading-tight">
              {greetingName ? `Chào ${greetingName},` : 'Công cụ nông vụ'}
            </h1>
            <p className="text-[15px] text-[#475569] leading-relaxed">
              Ngữ cảnh đang xem:{' '}
              <strong className="text-[#063D2C]">{workspace.cropName}</strong>
              {workspace.activeAreaName ? (
                <>
                  {' '}
                  ·{' '}
                  {/^vườn\b/i.test(workspace.activeAreaName.trim()) ? (
                    <strong className="text-[#063D2C]">{workspace.activeAreaName}</strong>
                  ) : (
                    <>
                      Vườn <strong className="text-[#063D2C]">{workspace.activeAreaName}</strong>
                    </>
                  )}
                </>
              ) : null}
            </p>
          </div>

          {/* Synchronized Area (Farmer) + Crop (52 crops) Picker */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 shrink-0">
            {isFarmer && farmerAreas.length > 0 && (
              <div className="relative min-w-0 sm:min-w-[210px]">
                <label htmlFor="dashboard-area-select" className="sr-only">
                  Chọn vườn đang theo dõi
                </label>
                <MapPin
                  className="w-4 h-4 text-[#166534] pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <select
                  id="dashboard-area-select"
                  value={selectedFarmerAreaId}
                  onChange={(e) => onSelectFarmerArea(e.target.value)}
                  className="w-full min-h-[48px] pl-9 pr-8 py-2 rounded-xl border border-[#CBD5E1] bg-[#FAFAF7] hover:border-[#166534] text-[15px] font-semibold text-[#063D2C] focus:outline-none focus:border-[#166534]"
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
              className="min-h-[48px] px-3.5 py-2 rounded-xl border border-[#166534] bg-[#ECF8F0] hover:bg-[#DCFCE7] text-[#063D2C] text-[15px] font-bold inline-flex items-center justify-between sm:justify-center gap-2.5 transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <CropCatalogIcon slug={workspace.catalogCropSlug} className="w-6 h-6 shrink-0" />
                <span className="truncate">{workspace.cropName}</span>
                <span
                  className={`hidden sm:inline-flex px-2 py-0.5 rounded-full text-[12px] font-semibold ${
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

        {/* 1-Tap Popular Crop Strip */}
        <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-[#EDF4EF]">
          <span className="text-[13.5px] font-semibold text-[#64748B] mr-0.5">Chọn nhanh:</span>
          {quickCrops.map((crop) => {
            const isSelected = crop.catalogSlug === workspace.catalogCropSlug
            return (
              <button
                key={crop.catalogSlug}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectCropOnHub(crop)}
                className={`min-h-[38px] px-3 py-1 rounded-full text-[14px] font-semibold border transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#166534] text-white border-[#166534]'
                    : 'bg-[#FAFAF7] text-[#334155] border-[#DCEAE1] hover:border-[#166534] hover:text-[#063D2C]'
                }`}
              >
                {crop.name}
              </button>
            )
          })}
          <button
            type="button"
            onClick={onOpenCropPicker}
            className="min-h-[38px] px-3 py-1 rounded-full text-[14px] font-bold text-[#166534] hover:bg-[#ECF8F0] transition-colors cursor-pointer"
          >
            Xem 52 cây →
          </button>
        </div>
      </header>

      {/* ==================================================================== */}
      {/* 2. TODAY ALERT: Collapses to 1 line when calm; zero fabricated data   */}
      {/* ==================================================================== */}
      <section
        aria-label="Cảnh báo hôm nay"
        data-testid="dashboard-today-alert"
        data-compact={todayAlert.isCompact ? 'true' : 'false'}
        className={`rounded-xl border px-4 py-3 ${getAlertSurfaceClass(todayAlert.overallTone)}`}
      >
        {todayAlert.isCompact ? (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-[15px]">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#063D2C]">
                <Info className="w-4 h-4 text-[#166534] shrink-0" aria-hidden="true" />
                <span>Hôm nay chưa có cảnh báo mới</span>
              </span>
              <span className="text-[#475569] text-[14px]">
                Độ mặn: <strong>{todayAlert.soilWaterValue}</strong>
              </span>
              <span className="text-[#475569] text-[14px]">
                Thời tiết: <strong>{todayAlert.weatherValue}</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => onSelectTool('condition')}
              className="self-start sm:self-auto text-[14.5px] font-bold text-[#166534] hover:underline inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <span>Kiểm tra đất &amp; nước</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 font-bold text-[15.5px]">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Cảnh báo hôm nay — {workspace.cropName}</span>
              </div>
              {todayAlert.actionTarget === 'calendar' ? (
                <Link
                  to="/farmer/calendar"
                  className="text-[14.5px] font-bold underline inline-flex items-center gap-1"
                >
                  <span>{todayAlert.actionLabel}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => onSelectTool(todayAlert.actionTarget as FarmingToolKey)}
                  className="text-[14.5px] font-bold underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>{todayAlert.actionLabel}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[14.5px]">
              <div className="rounded-lg bg-white/85 border border-current/15 px-3 py-2">
                <div className="text-[12.5px] opacity-80">
                  Đất &amp; nước · {todayAlert.soilWaterSourceTag}
                </div>
                <div className="font-bold text-[#0F172A] mt-0.5">{todayAlert.soilWaterValue}</div>
              </div>

              <div className="rounded-lg bg-white/85 border border-current/15 px-3 py-2">
                <div className="text-[12.5px] opacity-80 inline-flex items-center gap-1">
                  <CloudOff className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Thời tiết · {todayAlert.weatherSourceTag}</span>
                </div>
                <div className="font-semibold text-[#475569] mt-0.5">{todayAlert.weatherValue}</div>
              </div>

              <div className="rounded-lg bg-white/85 border border-current/15 px-3 py-2">
                <div className="text-[12.5px] opacity-80">
                  Việc nên làm · {todayAlert.actionSourceTag}
                </div>
                <div className="font-semibold text-[#0F172A] mt-0.5 leading-snug">
                  {todayAlert.actionText}
                </div>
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
            className="order-1 lg:order-2 space-y-2"
          >
            <h2 className="text-[14px] font-bold uppercase tracking-wider text-[#475569]">
              Thao tác nhanh
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                id="dashboard-quick-ask-ai"
                onClick={handleQuickAskPest}
                className="min-h-[54px] px-4 py-2.5 rounded-xl border border-[#DCEAE1] bg-white hover:border-[#166534] hover:bg-[#F4FAF6] text-left flex items-center gap-3 transition-colors cursor-pointer"
              >
                <img
                  src={MEKA_AI_AVATAR_SRC}
                  alt=""
                  aria-hidden="true"
                  className="w-8 h-8 rounded-full border border-[#CFE7D7] bg-white object-contain shrink-0"
                />
                <span className="min-w-0">
                  <span className="block text-[15px] font-bold text-[#063D2C] leading-tight">
                    Hỏi sâu bệnh
                  </span>
                  <span className="block text-[13px] text-[#475569] truncate">Meka AI</span>
                </span>
              </button>

              <Link
                id="dashboard-quick-output"
                to={outputSupportUrl}
                className="min-h-[54px] px-4 py-2.5 rounded-xl border border-[#DCEAE1] bg-white hover:border-[#166534] hover:bg-[#F4FAF6] flex items-center gap-3 transition-colors"
              >
                <span className="w-8 h-8 rounded-full bg-[#ECF8F0] text-[#166534] flex items-center justify-center shrink-0">
                  <Store className="w-4 h-4" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[15px] font-bold text-[#063D2C] leading-tight">
                    {isBuyer ? 'Xem nguồn cung' : 'Xem giá & đầu ra'}
                  </span>
                  <span className="block text-[13px] text-[#475569] truncate">
                    {isBuyer ? 'Cổng Thương nhân' : 'Hỗ trợ đầu ra'}
                  </span>
                </span>
              </Link>

              <Link
                id="dashboard-quick-log"
                to={logActivityUrl}
                className="min-h-[54px] px-4 py-2.5 rounded-xl border border-[#DCEAE1] bg-white hover:border-[#166534] hover:bg-[#F4FAF6] flex items-center gap-3 transition-colors"
              >
                <span className="w-8 h-8 rounded-full bg-[#ECF8F0] text-[#166534] flex items-center justify-center shrink-0">
                  <ClipboardEdit className="w-4 h-4" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[15px] font-bold text-[#063D2C] leading-tight">
                    {isBuyer ? 'Nhu cầu thu mua' : 'Ghi nhật ký'}
                  </span>
                  <span className="block text-[13px] text-[#475569] truncate">
                    {isBuyer ? 'Cổng Thương nhân' : 'Cổng Nông dân'}
                  </span>
                </span>
              </Link>
            </div>
          </section>

          {/* 4. TWO CORE FARMING TOOLS (Primary visual centerpiece — Order 2 on Mobile, Order 1 on Desktop) */}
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
              <span className="text-[14px] text-[#475569]">
                Áp dụng trực tiếp cho <strong className="text-[#063D2C]">{workspace.cropName}</strong>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Tool 1: Soil & Water Condition Check */}
              <article
                data-testid="hub-tool-card-condition"
                className="bg-white rounded-2xl border-2 border-[#B7DEC4] hover:border-[#166534] p-5 flex flex-col justify-between gap-4 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="w-11 h-11 rounded-xl bg-[#ECF8F0] text-[#166534] flex items-center justify-center shrink-0">
                      <Droplets className="w-5 h-5" aria-hidden="true" />
                    </span>
                    <span
                      className={`inline-flex items-center px-2.5 py-1 rounded-full border text-[12.5px] font-semibold ${getStatusPillClass(
                        workspaceOverview.condition.tone
                      )}`}
                    >
                      {workspaceOverview.condition.tone === 'neutral'
                        ? 'Chưa đo'
                        : workspaceOverview.condition.shortLabel}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <h3 className="font-heading font-extrabold text-[19px] text-[#063D2C] leading-snug">
                      Kiểm tra đất &amp; nước
                    </h3>
                    <p className="text-[15px] text-[#475569] leading-relaxed">
                      Đối chiếu độ mặn nước tưới (‰, g/L, EC) và độ pH đất theo ngưỡng khuyến cáo của{' '}
                      {workspace.cropName}.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectTool('condition')}
                  className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-[15px] font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <span>Mở kiểm tra đất &amp; nước</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
              </article>

              {/* Tool 2: Season Planner */}
              <article
                data-testid="hub-tool-card-season"
                className="bg-white rounded-2xl border-2 border-[#B7DEC4] hover:border-[#166534] p-5 flex flex-col justify-between gap-4 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="w-11 h-11 rounded-xl bg-[#ECF8F0] text-[#166534] flex items-center justify-center shrink-0">
                      <CalendarDays className="w-5 h-5" aria-hidden="true" />
                    </span>
                    <span
                      className={`inline-flex items-center px-2.5 py-1 rounded-full border text-[12.5px] font-semibold ${getStatusPillClass(
                        workspaceOverview.season.hasPlan ? 'safe' : 'neutral'
                      )}`}
                    >
                      {workspaceOverview.season.hasPlan
                        ? workspaceOverview.season.shortLabel
                        : 'Chưa lập lịch'}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <h3 className="font-heading font-extrabold text-[19px] text-[#063D2C] leading-snug">
                      Kế hoạch mùa vụ
                    </h3>
                    <p className="text-[15px] text-[#475569] leading-relaxed">
                      Lập mốc chăm sóc theo giai đoạn sinh trưởng, dự kiến ngày thu hoạch và tạo nhắc
                      việc cho vườn.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectTool('season')}
                  className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-[15px] font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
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
            className="order-3 bg-white rounded-2xl border border-[#DCEAE1] p-5 space-y-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <h2
                  id="dashboard-prices-heading"
                  className="font-heading font-bold text-[18px] text-[#063D2C]"
                >
                  Giá tham khảo &amp; Đầu ra — {workspace.cropName}
                </h2>
                <p className="text-[13.5px] text-[#64748B]">
                  {isBuyer
                    ? 'Lối tắt quản lý nguồn cung và nhu cầu thu mua trên Cổng Thương nhân.'
                    : 'Dữ liệu từ nhu cầu thu mua đã kiểm duyệt trên MEKAGREEN (không phải bảng giá thị trường).'}
                </p>
              </div>
              <Link
                to={outputSupportUrl}
                className="text-[14.5px] font-bold text-[#166534] hover:underline inline-flex items-center gap-1 shrink-0"
              >
                <span>{isBuyer ? 'Mở Cổng Thương nhân' : 'Xem Hỗ trợ đầu ra'}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>

            {isBuyer ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <Link
                  to="/buyer/supplies"
                  className="min-h-[48px] px-4 py-3 rounded-xl border border-[#CFE7D7] bg-[#F4FAF6] hover:border-[#166534] text-[#063D2C] text-[15px] font-bold flex items-center justify-between gap-2 transition-colors"
                >
                  <span>Nguồn cung đã duyệt</span>
                  <ArrowRight className="w-4 h-4 text-[#166534]" aria-hidden="true" />
                </Link>
                <Link
                  to="/buyer/demands"
                  className="min-h-[48px] px-4 py-3 rounded-xl border border-[#DCEAE1] bg-white hover:border-[#166534] text-[#063D2C] text-[15px] font-bold flex items-center justify-between gap-2 transition-colors"
                >
                  <span>Nhu cầu thu mua của tôi</span>
                  <ArrowRight className="w-4 h-4 text-[#166534]" aria-hidden="true" />
                </Link>
              </div>
            ) : !isFarmer ? (
              <div className="rounded-xl bg-[#FAFAF7] border border-[#E2ECE6] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <p className="text-[15px] text-[#334155] leading-relaxed">
                  Chưa có dữ liệu công khai cho tin thu mua. Đăng nhập tài khoản Nông dân để xem tối đa
                  3 nhu cầu thu mua và giá tham khảo đã kiểm duyệt cho{' '}
                  <strong className="text-[#063D2C]">{workspace.cropName}</strong>.
                </p>
                <Link
                  to={`/login?redirect=${encodeURIComponent('/farming-tools')}`}
                  className="min-h-[48px] px-4 py-2 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-[14.5px] font-bold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
                >
                  <span>Đăng nhập Nông dân</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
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
              <div className="rounded-xl bg-[#FAFAF7] border border-[#E2ECE6] px-4 py-3.5 text-[15px] text-[#475569] leading-relaxed">
                Hiện chưa có nhu cầu thu mua nào đã duyệt khớp với{' '}
                <strong className="text-[#063D2C]">{workspace.cropName}</strong>. Bạn có thể đăng tin
                nguồn cung hoặc xem các nhu cầu khác tại{' '}
                <Link to="/farmer/output-support" className="font-bold text-[#166534] hover:underline">
                  Hỗ trợ đầu ra
                </Link>
                .
              </div>
            ) : (
              <ul className="divide-y divide-[#EDF4EF] border-t border-[#EDF4EF]">
                {relevantDemands.map((item) => (
                  <li
                    key={item.id}
                    className="py-3 first:pt-3 last:pb-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-[15.5px] font-bold text-[#0F172A] leading-snug">
                        {item.title}
                      </div>
                      <div className="text-[13.5px] text-[#475569] flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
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
                        className={`text-[15px] font-bold tabular-nums ${
                          item.hasReferencePrice ? 'text-[#166534]' : 'text-[#475569]'
                        }`}
                      >
                        {item.priceLabel}
                      </div>
                      {item.quantityKgLabel && (
                        <div className="text-[13px] text-[#64748B] tabular-nums">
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
            className="bg-white rounded-2xl border border-[#DCEAE1] p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <h2
                id="dashboard-tasks-heading"
                className="font-heading font-bold text-[18px] text-[#063D2C]"
              >
                Việc sắp tới
              </h2>
              {isFarmer ? (
                <Link
                  to="/farmer/calendar"
                  className="text-[14px] font-bold text-[#166534] hover:underline shrink-0"
                >
                  Xem lịch →
                </Link>
              ) : isBuyer ? (
                <Link
                  to="/buyer/calendar"
                  className="text-[14px] font-bold text-[#166534] hover:underline shrink-0"
                >
                  Lịch thu mua →
                </Link>
              ) : null}
            </div>

            {isBuyer ? (
              <p className="text-[15px] text-[#475569] leading-relaxed">
                Theo dõi lịch nhận hàng và thỏa thuận thu mua của bạn tại{' '}
                <Link to="/buyer/calendar" className="font-bold text-[#166534] hover:underline">
                  Lịch thu mua
                </Link>
                .
              </p>
            ) : !isFarmer ? (
              guestDraftTasks.length > 0 ? (
                <div className="space-y-2.5">
                  <ul className="divide-y divide-[#EDF4EF]">
                    {guestDraftTasks.map((task) => (
                      <li key={task.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                        <div className="text-[15px] font-semibold text-[#0F172A]">{task.title}</div>
                        <div className="flex items-center justify-between gap-2 text-[13.5px] text-[#475569]">
                          <span>{task.dateVi}</span>
                          <span className="px-2 py-0.5 rounded-full bg-[#F8FAFC] border border-[#E2E8F0] text-[12px] font-semibold">
                            Nháp trong phiên
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                  <Link
                    to={`/login?redirect=${encodeURIComponent('/farmer/calendar')}`}
                    className="min-h-[44px] w-full px-3.5 py-2 rounded-xl border border-[#166534] bg-[#ECF8F0] hover:bg-[#DCFCE7] text-[#063D2C] text-[14px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <span>Đăng nhập để lưu nhắc việc</span>
                  </Link>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-[15px] text-[#475569] leading-relaxed">
                    Đăng nhập tài khoản Nông dân để đồng bộ nhắc việc theo từng vườn, hoặc lập nhanh lịch
                    mùa vụ nháp ngay bây giờ.
                  </p>
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectTool('season')}
                      className="min-h-[48px] w-full px-4 py-2 rounded-xl border border-[#CFE7D7] bg-[#F4FAF6] hover:border-[#166534] text-[#063D2C] text-[14.5px] font-bold cursor-pointer transition-colors"
                    >
                      Lập lịch mùa vụ
                    </button>
                    <Link
                      to={`/login?redirect=${encodeURIComponent('/farming-tools')}`}
                      className="min-h-[48px] w-full px-4 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:border-[#166534] text-[#334155] text-[14.5px] font-semibold inline-flex items-center justify-center transition-colors"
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
              <p className="text-[14.5px] text-[#92400E] bg-[#FFFBEB] border border-[#FCD34D] rounded-xl px-3.5 py-2.5">
                Chưa tải được danh sách nhắc việc. Mở{' '}
                <Link to="/farmer/calendar" className="font-bold underline">
                  Lịch canh tác
                </Link>{' '}
                để xem.
              </p>
            ) : topReminders.length === 0 ? (
              <div className="space-y-3">
                <p className="text-[15px] text-[#475569] leading-relaxed">
                  {workspace.activeAreaName
                    ? `${/^vườn\b/i.test(workspace.activeAreaName.trim()) ? workspace.activeAreaName : `Vườn ${workspace.activeAreaName}`} hiện chưa có nhắc việc nào sắp tới.`
                    : 'Bạn hiện chưa có nhắc việc nào sắp tới.'}
                </p>
                <button
                  type="button"
                  onClick={() => onSelectTool('season')}
                  className="min-h-[48px] w-full px-4 py-2 rounded-xl border border-[#CFE7D7] bg-[#F4FAF6] hover:border-[#166534] text-[#063D2C] text-[14.5px] font-bold cursor-pointer transition-colors"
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
                        className="text-[15px] font-bold text-[#0F172A] hover:text-[#166534] leading-snug"
                      >
                        {item.title}
                      </Link>
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full border text-[12px] font-semibold shrink-0 ${getReminderBadgeClass(
                          item.urgency
                        )}`}
                      >
                        {item.urgencyLabel}
                      </span>
                    </div>
                    <div className="text-[13.5px] text-[#475569] flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                      <span>{item.dueDateVi}</span>
                      {item.areaLabel && (
                        <>
                          <span>·</span>
                          <span className="truncate max-w-[180px]">{item.areaLabel}</span>
                        </>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* 6. MY GARDEN (Clickable Farmer Stats | Honest Guest/Buyer states) */}
          <section
            aria-labelledby="dashboard-garden-heading"
            data-testid="dashboard-my-garden"
            className="bg-white rounded-2xl border border-[#DCEAE1] p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <h2
                id="dashboard-garden-heading"
                className="font-heading font-bold text-[18px] text-[#063D2C]"
              >
                {isBuyer ? 'Cổng Thương nhân' : 'Vườn của tôi'}
              </h2>
              {isFarmer && (
                <Link
                  to="/farmer/production-areas"
                  className="text-[14px] font-bold text-[#166534] hover:underline shrink-0"
                >
                  Quản lý →
                </Link>
              )}
            </div>

            {isBuyer ? (
              <div className="space-y-3">
                <p className="text-[15px] text-[#475569] leading-relaxed">
                  Tài khoản Thương nhân quản lý nhu cầu thu mua, đề nghị và thỏa thuận tại Cổng Thương
                  nhân.
                </p>
                <Link
                  to="/buyer"
                  className="min-h-[48px] w-full px-4 py-2.5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-[15px] font-bold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <span>Vào Cổng Thương nhân</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              </div>
            ) : !isFarmer ? (
              <div className="space-y-3">
                <p className="text-[15px] text-[#475569] leading-relaxed">
                  Đăng nhập tài khoản Nông dân để theo dõi số vùng trồng, mùa vụ đang chăm sóc và nhật
                  ký vườn thực tế.
                </p>
                <Link
                  to={`/login?redirect=${encodeURIComponent('/farmer/production-areas')}`}
                  className="min-h-[48px] w-full px-4 py-2.5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-[15px] font-bold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <span>Đăng nhập Cổng Nông dân</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              </div>
            ) : farmerDashboardLoading ? (
              <div className="grid grid-cols-3 gap-2.5">
                <Skeleton className="h-20 rounded-xl" />
                <Skeleton className="h-20 rounded-xl" />
                <Skeleton className="h-20 rounded-xl" />
              </div>
            ) : farmerDashboardError || !farmerDashboard ? (
              <p className="text-[14.5px] text-[#92400E] bg-[#FFFBEB] border border-[#FCD34D] rounded-xl px-3.5 py-2.5">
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
                  className="min-h-[76px] p-3 rounded-xl border border-[#DCEAE1] bg-[#FAFAF7] hover:border-[#166534] hover:bg-[#ECF8F0] flex flex-col justify-between transition-colors"
                >
                  <span className="text-[13px] font-semibold text-[#475569]">Vùng trồng</span>
                  <span className="font-heading font-extrabold text-[24px] text-[#063D2C] leading-none tabular-nums">
                    {farmerDashboard.kpis.production_areas.total}
                  </span>
                </Link>

                <Link
                  to="/farmer/seasons"
                  className="min-h-[76px] p-3 rounded-xl border border-[#DCEAE1] bg-[#FAFAF7] hover:border-[#166534] hover:bg-[#ECF8F0] flex flex-col justify-between transition-colors"
                >
                  <span className="text-[13px] font-semibold text-[#475569]">Mùa vụ</span>
                  <span className="font-heading font-extrabold text-[24px] text-[#063D2C] leading-none tabular-nums">
                    {farmerDashboard.kpis.seasons.total}
                  </span>
                </Link>

                <Link
                  to="/farmer/logs"
                  className="min-h-[76px] p-3 rounded-xl border border-[#DCEAE1] bg-[#FAFAF7] hover:border-[#166534] hover:bg-[#ECF8F0] flex flex-col justify-between transition-colors"
                >
                  <span className="text-[13px] font-semibold text-[#475569]">Nhật ký</span>
                  <span className="font-heading font-extrabold text-[24px] text-[#063D2C] leading-none tabular-nums">
                    {farmerDashboard.kpis.farming_logs_total}
                  </span>
                </Link>
              </div>
            )}
          </section>
        </aside>
      </div>

      {/* ==================================================================== */}
      {/* 8. TECHNICAL DOCS & MAP: Compact footer link strip (zero banners)    */}
      {/* ==================================================================== */}
      <footer
        aria-label="Tài liệu kỹ thuật và bản đồ"
        data-testid="dashboard-docs-and-map"
        className="bg-white rounded-2xl border border-[#DCEAE1] px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
      >
        <div className="text-[14.5px] font-semibold text-[#475569]">
          Tra cứu thêm cho <strong className="text-[#063D2C]">{workspace.cropName}</strong>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-5">
          <Link
            to={cropLibraryUrl}
            className="min-h-[44px] sm:min-h-[36px] text-[15px] font-bold text-[#166534] hover:underline inline-flex items-center gap-2"
          >
            <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {workspace.hasVerifiedProfile
                ? `Tài liệu kỹ thuật ${workspace.cropName}`
                : 'Thư viện cây trồng Nam Bộ'}
            </span>
            <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
          </Link>

          <Link
            to={mapUrl}
            className="min-h-[44px] sm:min-h-[36px] text-[15px] font-bold text-[#166534] hover:underline inline-flex items-center gap-2"
          >
            <MapPin className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Bản đồ vùng trồng</span>
            <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
          </Link>
        </div>
      </footer>
    </div>
  )
}

export default FarmingToolsHubOverview
