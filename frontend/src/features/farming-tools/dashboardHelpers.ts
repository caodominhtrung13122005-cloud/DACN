import type { ApiBuyerDemand } from '../farming/types/apiContract.ts'
import type { FarmerDashboardData, FarmerReminder } from '../../types/farmerPortal.ts'
import type { ProductionArea } from '../../types/productionArea.ts'
import { formatIsoToViDate } from './calculators.ts'
import type { UnifiedCropDirectoryItem } from './cropDirectoryBridge.ts'
import type { WorkspaceConditionNotice, WorkspaceStatusTone } from './workspaceState.ts'

function normalizeExactText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/**
 * Resolve an exact crop from the 52-crop directory using ONLY verified area fields
 * (`area.crop_name` or `area.current_season?.crop_name`).
 * NEVER guesses a crop from `area.name`.
 */
export function resolveAreaExactCatalogCrop(
  area: Pick<ProductionArea, 'crop_name' | 'current_season'> | null | undefined,
  directory: ReadonlyArray<UnifiedCropDirectoryItem>
): UnifiedCropDirectoryItem | null {
  if (!area) return null
  const candidates = [area.crop_name, area.current_season?.crop_name]
    .map((v) => (typeof v === 'string' ? v.trim() : ''))
    .filter(Boolean)

  for (const raw of candidates) {
    const norm = normalizeExactText(raw)
    if (!norm) continue
    const matched = directory.find((item) => {
      if (normalizeExactText(item.name) === norm) return true
      if (normalizeExactText(item.catalogSlug) === norm) return true
      if (normalizeExactText(item.publishedSlug) === norm) return true
      return item.aliases.some((alias) => normalizeExactText(alias) === norm)
    })
    if (matched) return matched
  }

  return null
}

export type DashboardReminderUrgency = 'overdue' | 'today' | 'upcoming'

export interface DashboardReminderItem {
  id: number
  title: string
  areaLabel: string | null
  dueDateVi: string
  dueDateIso: string
  dueTime: string | null
  urgency: DashboardReminderUrgency
  urgencyLabel: string
}

/**
 * Select up to `limit` pending reminders ordered strictly:
 * 1. Overdue (`is_overdue`)
 * 2. Due today (`is_due_today`)
 * 3. Upcoming (earliest `due_date` first)
 */
export function selectTopUpcomingReminders(
  reminders: ReadonlyArray<FarmerReminder>,
  limit = 3
): DashboardReminderItem[] {
  const pending = reminders.filter((item) => item.status === 'PENDING')

  const priorityRank = (r: FarmerReminder): number => {
    if (r.is_overdue) return 0
    if (r.is_due_today) return 1
    return 2
  }

  const sorted = [...pending].sort((a, b) => {
    const rankDiff = priorityRank(a) - priorityRank(b)
    if (rankDiff !== 0) return rankDiff
    const dateCompare = (a.due_date || '').localeCompare(b.due_date || '')
    if (dateCompare !== 0) return dateCompare
    return (a.due_time || '').localeCompare(b.due_time || '')
  })

  return sorted.slice(0, limit).map((item) => {
    const urgency: DashboardReminderUrgency = item.is_overdue
      ? 'overdue'
      : item.is_due_today
        ? 'today'
        : 'upcoming'
    const urgencyLabel =
      urgency === 'overdue' ? 'Quá hạn' : urgency === 'today' ? 'Hôm nay' : 'Sắp tới'

    return {
      id: item.id,
      title: item.title,
      areaLabel: item.production_area_name || item.crop_season_name || null,
      dueDateVi: formatIsoToViDate(item.due_date) || item.due_date,
      dueDateIso: item.due_date,
      dueTime: item.due_time ?? null,
      urgency,
      urgencyLabel,
    }
  })
}

export interface DashboardReferenceDemandItem {
  id: number
  title: string
  cropName: string
  priceLabel: string
  hasReferencePrice: boolean
  sourceLabel: string
  updatedDateVi: string
  provinceName: string | null
  quantityKgLabel: string | null
}

export function formatReferencePriceDisplay(rawPrice: string | number | null | undefined): {
  label: string
  hasPrice: boolean
} {
  const trimmed =
    typeof rawPrice === 'number'
      ? Number.isFinite(rawPrice)
        ? String(rawPrice)
        : ''
      : typeof rawPrice === 'string'
        ? rawPrice.trim()
        : ''
  if (!trimmed || trimmed === '0' || /^0+(\.0+)?\s*(đ|vnd)?$/i.test(trimmed)) {
    return { label: 'Liên hệ / Thỏa thuận', hasPrice: false }
  }
  if (/^\d+(\.0+)?$/.test(trimmed)) {
    const numeric = Number(trimmed)
    if (Number.isFinite(numeric) && numeric > 0) {
      return {
        label: `${new Intl.NumberFormat('vi-VN').format(numeric)} đ/kg`,
        hasPrice: true,
      }
    }
  }
  return { label: trimmed, hasPrice: true }
}

function formatDateFromIsoTimestamp(raw: string | null | undefined): string {
  if (!raw) return 'Chưa rõ ngày'
  const datePart = raw.slice(0, 10)
  return formatIsoToViDate(datePart) || datePart
}

/**
 * Filter approved buyer demands to items matching the active crop (never fabricates price or market data).
 */
export function selectRelevantBuyerDemands(
  demands: ReadonlyArray<ApiBuyerDemand>,
  selectedCrop: Pick<UnifiedCropDirectoryItem, 'name' | 'aliases'> & {
    publishedCropId?: number | null
  },
  limit = 3
): DashboardReferenceDemandItem[] {
  const cropTerms = [selectedCrop.name, ...selectedCrop.aliases]
    .map((t) => normalizeExactText(t))
    .filter((t) => t.length >= 2)

  const matching = demands.filter((d) => {
    if (
      selectedCrop.publishedCropId &&
      d.crop_id !== null &&
      Number(d.crop_id) === Number(selectedCrop.publishedCropId)
    ) {
      return true
    }
    const haystack = normalizeExactText(`${d.crop_name || ''} ${d.title || ''}`)
    if (!haystack) return false
    return cropTerms.some((term) => haystack.includes(term))
  })

  const sorted = [...matching].sort((a, b) => {
    const tsA = a.updated_at || a.published_at || a.created_at || ''
    const tsB = b.updated_at || b.published_at || b.created_at || ''
    return tsB.localeCompare(tsA)
  })

  return sorted.slice(0, limit).map((item) => {
    const price = formatReferencePriceDisplay(item.reference_price)
    const orgName = item.buyer_organization?.display_name?.trim() || 'Đơn vị thu mua'
    const qtyNum = Number(item.required_quantity_kg)
    const quantityKgLabel =
      Number.isFinite(qtyNum) && qtyNum > 0
        ? `${new Intl.NumberFormat('vi-VN').format(qtyNum)} kg`
        : null

    return {
      id: item.id,
      title: item.title || item.crop_name,
      cropName: item.crop_name,
      priceLabel: price.label,
      hasReferencePrice: price.hasPrice,
      sourceLabel: `${orgName} · MEKAGREEN`,
      updatedDateVi: formatDateFromIsoTimestamp(
        item.updated_at || item.published_at || item.created_at
      ),
      provinceName: item.province?.name ?? null,
      quantityKgLabel,
    }
  })
}

export interface TodayAlertModel {
  isCompact: boolean
  overallTone: WorkspaceStatusTone
  headingText: string
  hasSoilWaterReading: boolean
  soilWaterLabel: string
  soilWaterValue: string
  soilWaterSourceTag: string
  weatherValue: string
  weatherSourceTag: string
  actionText: string
  actionSourceTag: string
  actionTarget: 'condition' | 'season' | 'calendar'
  actionLabel: string
}

interface ScopedUpcomingHarvest {
  season_name: string
  crop_name: string
  production_area_name: string | null
  expected_harvest_start: string | null
}

function isWithinUpcomingHarvestWindow(isoDate: string | null | undefined, nowMs: number): boolean {
  if (!isoDate) return false
  const parsed = Date.parse(`${isoDate.slice(0, 10)}T00:00:00Z`)
  if (!Number.isFinite(parsed)) return false
  const diffDays = (parsed - nowMs) / (1000 * 60 * 60 * 24)
  return diffDays >= -7 && diffDays <= 35
}

function resolveScopedUpcomingHarvest(
  farmerDashboard: FarmerDashboardData | null,
  selectedAreaId: string | null | undefined,
  selectedAreaName: string | null | undefined,
  nowMs: number
): ScopedUpcomingHarvest | null {
  if (!farmerDashboard) return null
  const isFilteringArea = Boolean(selectedAreaId && String(selectedAreaId).trim() !== '')
  const farmWideHarvest = farmerDashboard.attention_items?.upcoming_harvest_season ?? null

  if (!isFilteringArea) {
    return farmWideHarvest
  }

  const areaIdNum = Number(selectedAreaId)
  const trackedSeasons = Array.isArray(farmerDashboard.tracked_seasons)
    ? farmerDashboard.tracked_seasons
    : []

  const areaUpcomingSeasons = trackedSeasons
    .filter((season) => {
      if (Number(season.production_area_id) !== areaIdNum) return false
      if (season.status === 'COMPLETED' || season.status === 'CANCELLED') return false
      return (
        season.status === 'HARVESTING' ||
        isWithinUpcomingHarvestWindow(season.expected_harvest_start, nowMs)
      )
    })
    .sort((a, b) =>
      (a.expected_harvest_start || '9999-12-31').localeCompare(
        b.expected_harvest_start || '9999-12-31'
      )
    )

  if (areaUpcomingSeasons.length > 0) {
    const first = areaUpcomingSeasons[0]
    return {
      season_name: first.season_name,
      crop_name: first.crop_name,
      production_area_name: first.production_area_name || selectedAreaName || null,
      expected_harvest_start: first.expected_harvest_start,
    }
  }

  // Fallback ONLY if farmWideHarvest explicitly matches the selected area name
  if (
    farmWideHarvest &&
    selectedAreaName &&
    farmWideHarvest.production_area_name &&
    normalizeExactText(farmWideHarvest.production_area_name) === normalizeExactText(selectedAreaName)
  ) {
    return farmWideHarvest
  }

  return null
}

/**
 * Build the single "Cảnh báo hôm nay" banner strictly from real session readings + real Farmer Portal data.
 * When filtering a specific production area (`selectedAreaId`), operational reminders and upcoming harvests
 * are strictly scoped to that area (never leaking another area's harvest/reminders).
 * Collapses to 1 compact line whenever there are NO condition readings and NO urgent operational alerts.
 */
export function buildTodayAlertModel(params: {
  conditionOverview: WorkspaceConditionNotice
  farmerDashboard: FarmerDashboardData | null
  topReminders: ReadonlyArray<DashboardReminderItem>
  cropName: string
  isFarmer: boolean
  selectedAreaId?: string | null
  selectedAreaName?: string | null
  nowMs?: number
}): TodayAlertModel {
  const {
    conditionOverview,
    farmerDashboard,
    topReminders,
    cropName,
    isFarmer,
    selectedAreaId,
    selectedAreaName,
    nowMs = Date.now(),
  } = params

  const isFilteringArea = Boolean(selectedAreaId && String(selectedAreaId).trim() !== '')
  const hasConditionActivity = conditionOverview.tone !== 'neutral'
  const overdueReminder = topReminders.find((r) => r.urgency === 'overdue') ?? null
  const todayReminder = topReminders.find((r) => r.urgency === 'today') ?? null

  const areaOverdueCount = topReminders.filter((r) => r.urgency === 'overdue').length
  const areaDueTodayCount = topReminders.filter((r) => r.urgency === 'today').length

  const overdueCount = !isFarmer
    ? 0
    : isFilteringArea
      ? areaOverdueCount
      : Math.max(areaOverdueCount, farmerDashboard?.attention_items?.overdue_reminders_count ?? 0)

  const dueTodayCount = !isFarmer
    ? 0
    : isFilteringArea
      ? areaDueTodayCount
      : Math.max(areaDueTodayCount, farmerDashboard?.kpis?.reminders?.due_today ?? 0)

  const upcomingHarvest = isFarmer
    ? resolveScopedUpcomingHarvest(farmerDashboard, selectedAreaId, selectedAreaName, nowMs)
    : null

  const hasUrgentOperation = overdueCount > 0 || dueTodayCount > 0 || upcomingHarvest !== null

  const soilWaterLabel = hasConditionActivity ? `Đất & nước · ${cropName}` : 'Đất & nước'
  const soilWaterValue = hasConditionActivity ? conditionOverview.shortLabel : 'Chưa đo hôm nay'
  const soilWaterSourceTag = hasConditionActivity ? 'Theo số đo bạn vừa nhập' : 'Chưa đo'

  if (!hasConditionActivity && !hasUrgentOperation) {
    return {
      isCompact: true,
      overallTone: 'neutral',
      headingText: isFilteringArea
        ? 'Hôm nay vườn ổn định, chưa có cảnh báo mới'
        : 'Hôm nay chưa có cảnh báo mới',
      hasSoilWaterReading: false,
      soilWaterLabel,
      soilWaterValue,
      soilWaterSourceTag,
      weatherValue: 'Chưa kết nối dữ liệu dự báo',
      weatherSourceTag: 'Thời tiết',
      actionText: `Hôm nay chưa có cảnh báo mới cho ${cropName}.`,
      actionSourceTag: 'Trạng thái hôm nay',
      actionTarget: 'condition',
      actionLabel: 'Đo đất & nước',
    }
  }

  const areaHeadingSuffix =
    isFilteringArea && selectedAreaName?.trim() ? selectedAreaName.trim() : null

  let overallTone: WorkspaceStatusTone = conditionOverview.tone
  let headingText = areaHeadingSuffix
    ? `Chú ý hôm nay — ${areaHeadingSuffix}`
    : `Chú ý hôm nay — ${cropName}`
  let actionText = ''
  let actionSourceTag = 'Gợi ý theo dữ liệu'
  let actionTarget: 'condition' | 'season' | 'calendar' = 'condition'
  let actionLabel = 'Đo đất & nước'

  if (conditionOverview.tone === 'danger') {
    overallTone = 'danger'
    actionText =
      conditionOverview.bannerMessage ||
      `Độ mặn/pH đang ở mức nguy hiểm cho ${cropName} — cần xử lý nguồn nước và kiểm tra lại.`
    actionSourceTag = 'Theo số đo bạn vừa nhập'
    actionTarget = 'condition'
    actionLabel = 'Xem hướng xử lý'
  } else if (overdueCount > 0) {
    overallTone = 'danger'
    headingText = areaHeadingSuffix
      ? `Chú ý hôm nay — ${areaHeadingSuffix}`
      : 'Chú ý hôm nay — Toàn bộ trang trại'
    actionText = overdueReminder
      ? `Có việc quá hạn: "${overdueReminder.title}" (${overdueReminder.dueDateVi}${
          !isFilteringArea && overdueReminder.areaLabel ? ` · ${overdueReminder.areaLabel}` : ''
        }).`
      : `Bạn đang có ${overdueCount} nhắc việc quá hạn trong lịch canh tác.`
    actionSourceTag = 'Từ lịch vườn của bạn'
    actionTarget = 'calendar'
    actionLabel = 'Mở lịch việc'
  } else if (conditionOverview.tone === 'warning' || conditionOverview.tone === 'recheck') {
    overallTone = conditionOverview.tone
    actionText =
      conditionOverview.bannerMessage || `Cần rà soát lại số đo đất & nước cho ${cropName}.`
    actionSourceTag = 'Theo số đo bạn vừa nhập'
    actionTarget = 'condition'
    actionLabel = 'Kiểm tra lại'
  } else if (dueTodayCount > 0) {
    overallTone = 'warning'
    headingText = areaHeadingSuffix
      ? `Chú ý hôm nay — ${areaHeadingSuffix}`
      : 'Chú ý hôm nay — Toàn bộ trang trại'
    actionText = todayReminder
      ? `Việc cần làm hôm nay: "${todayReminder.title}"${
          !isFilteringArea && todayReminder.areaLabel ? ` (${todayReminder.areaLabel})` : ''
        }.`
      : `Bạn có ${dueTodayCount} việc đến hạn hôm nay.`
    actionSourceTag = 'Từ lịch vườn của bạn'
    actionTarget = 'calendar'
    actionLabel = 'Xem việc hôm nay'
  } else if (upcomingHarvest) {
    overallTone = 'warning'
    headingText = areaHeadingSuffix
      ? `Chú ý hôm nay — ${areaHeadingSuffix}`
      : 'Chú ý hôm nay — Toàn bộ trang trại'
    const harvestVi = formatIsoToViDate(upcomingHarvest.expected_harvest_start || '')
    const areaNote =
      !isFilteringArea && upcomingHarvest.production_area_name
        ? ` · ${upcomingHarvest.production_area_name}`
        : ''
    actionText = `Vụ "${upcomingHarvest.season_name}" (${upcomingHarvest.crop_name}${areaNote}) dự kiến thu hoạch${
      harvestVi ? ` từ ${harvestVi}` : ' trong 30 ngày tới'
    }.`
    actionSourceTag = 'Từ lịch vườn của bạn'
    actionTarget = 'season'
    actionLabel = 'Xem lịch mùa vụ'
  } else {
    overallTone = conditionOverview.tone
    actionText =
      conditionOverview.bannerMessage ||
      `Số đo đất & nước cho ${cropName} đang ổn định; bạn có thể theo dõi lịch mùa vụ.`
    actionSourceTag = 'Theo số đo bạn vừa nhập'
    actionTarget = 'season'
    actionLabel = 'Mở kế hoạch mùa vụ'
  }

  return {
    isCompact: false,
    overallTone,
    headingText,
    hasSoilWaterReading: hasConditionActivity,
    soilWaterLabel,
    soilWaterValue,
    soilWaterSourceTag,
    weatherValue: 'Chưa kết nối dữ liệu dự báo',
    weatherSourceTag: 'Thời tiết',
    actionText,
    actionSourceTag,
    actionTarget,
    actionLabel,
  }
}
