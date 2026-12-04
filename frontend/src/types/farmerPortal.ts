import type { ApiSeasonYieldStatistics, SeasonStatus } from '../features/farming/types/apiContract'
import type { FarmingActivityType } from './farmingLog'

export interface FarmerListingCountsSummary {
  total: number
  pending: number
  approved: number
  approved_total: number
  rejected: number
  hidden: number
  flagged: number
  cancelled: number
  closed: number
  terminal: number
}

export interface FarmerDashboardTrackedSeason {
  id: number
  season_name: string
  crop_name: string
  crop_slug: string | null
  variety: string | null
  status: SeasonStatus
  production_area_id: number
  production_area_name: string | null
  area_value: string | null
  area_unit: string | null
  start_date: string | null
  expected_harvest_start: string | null
  expected_harvest_end: string | null
  expected_yield_kg: string | null
  listed_quantity_kg: string
  active_listings_count: number
}

export interface FarmerDashboardRecentLog {
  id: number
  crop_season_id: number
  season_name: string | null
  production_area_name: string | null
  log_date: string | null
  activity_type: FarmingActivityType
  title: string
  description: string
}

export interface FarmerDashboardData {
  profile_completed: boolean
  has_eligible_supply_season: boolean
  has_loggable_season: boolean
  kpis: {
    production_areas: {
      total: number
      active: number
      total_area_ha: number
      active_area_ha: number
    }
    seasons: {
      total: number
      active_tracked: number
      upcoming_harvest_30d: number
    }
    harvest_listings: FarmerListingCountsSummary
    proposals: {
      total: number
      pending: number
      accepted: number
    }
    agreements: {
      total: number
      pending_confirmation: number
      confirmed: number
      completed: number
      committed_quantity_kg: string
    }
    demands_approved_open_count: number
    farming_logs_total: number
    reminders: {
      supported: boolean
      pending: number
      overdue: number
      due_today: number
    }
  }
  yield_output: ApiSeasonYieldStatistics
  tracked_seasons: FarmerDashboardTrackedSeason[]
  attention_items: {
    upcoming_harvest_season: {
      id: number
      season_name: string
      crop_name: string
      production_area_name: string | null
      expected_harvest_start: string | null
      expected_harvest_end: string | null
    } | null
    pending_proposals_count: number
    pending_agreements_count: number
    overdue_reminders_count: number
    latest_log: {
      id: number
      title: string
      activity_type: FarmingActivityType
      log_date: string | null
      season_name: string | null
    } | null
  }
  recent_logs: FarmerDashboardRecentLog[]
}

export interface FarmerReportAreaRow {
  id: number
  name: string
  status: 'ACTIVE' | 'INACTIVE'
  commune_name: string | null
  province_name: string | null
  area_value: string
  area_unit: string
  area_ha: number
  seasons_count: number
  expected_yield_kg: string
  listed_quantity_kg: string
  logs_count: number
}

export interface FarmerReportCropRow {
  crop_name: string
  seasons_count: number
  expected_yield_kg: string
  listed_quantity_kg: string
  committed_quantity_kg: string
}

export interface FarmerReportMonthlyPoint {
  month: string
  label: string
  logs_count: number
  seasons_started_count: number
  listings_created_count: number
  listed_quantity_kg: string
  committed_quantity_kg: string
}

export interface FarmerReportsData {
  months: 3 | 6 | 12
  production_area_id: number | null
  generated_at: string
  summary: {
    total_areas: number
    active_areas: number
    total_area_ha: number
    active_area_ha: number
    seasons_count: number
    active_seasons_count: number
    season_expected_yield_total_kg: string
    listed_harvest_quantity_total_kg: string
    committed_harvest_quantity_total_kg: string
    reserved_harvest_quantity_total_kg: string
    supply_registration_rate_pct: number | null
    farming_logs_count: number
    listings_total: number
    listings_approved: number
    listings_pending: number
    listings_terminal: number
    double_counting_prevented: boolean
  }
  areas_breakdown: FarmerReportAreaRow[]
  crops_breakdown: FarmerReportCropRow[]
  activity_breakdown: Record<string, number>
  monthly_series: FarmerReportMonthlyPoint[]
  has_monthly_activity: boolean
}

export type FarmerCalendarEventType =
  | 'FARMING_LOG'
  | 'SEASON_START'
  | 'HARVEST_START'
  | 'SUPPLY_HARVEST'
  | 'AGREEMENT_PICKUP'
  | 'REMINDER'

export interface FarmerCalendarEvent {
  id: string
  source_id: number
  date: string
  time?: string | null
  type: FarmerCalendarEventType
  title: string
  subtitle: string
  status: string
  reminder_type?: FarmerReminderType
  crop_season_id: number | null
  production_area_id: number | null
}

export interface FarmerCalendarMilestone {
  id: string
  date: string
  type: 'HARVEST_START' | 'AGREEMENT_PICKUP'
  title: string
  subtitle: string
  crop_season_id: number | null
  production_area_id: number | null
}

export interface FarmerCalendarData {
  month: string
  start_date: string
  end_date: string
  reminders_supported: boolean
  counts_by_type: Record<string, number>
  events: FarmerCalendarEvent[]
  upcoming_milestones: FarmerCalendarMilestone[]
}

export type FarmerReminderType =
  | 'WATERING'
  | 'FERTILIZING'
  | 'PEST_CONTROL'
  | 'HARVEST'
  | 'AGREEMENT'
  | 'OTHER'

export type FarmerReminderStatus = 'PENDING' | 'DONE' | 'DISMISSED'
export type FarmerReminderFilterStatus =
  | 'ALL'
  | 'PENDING'
  | 'OVERDUE'
  | 'UPCOMING'
  | 'DONE'
  | 'DISMISSED'

export interface FarmerReminder {
  id: number
  title: string
  reminder_type: FarmerReminderType
  due_date: string
  due_time: string | null
  note: string | null
  status: FarmerReminderStatus
  is_overdue: boolean
  is_due_today: boolean
  completed_at: string | null
  production_area_id: number | null
  production_area_name: string | null
  crop_season_id: number | null
  crop_season_name: string | null
  created_at: string | null
  updated_at: string | null
}

export interface FarmerRemindersSummary {
  total: number
  pending: number
  overdue: number
  due_today: number
  upcoming: number
  done: number
}

export interface FarmerRemindersListResponse {
  data: FarmerReminder[]
  meta: {
    current_page: number
    last_page: number
    per_page: number
    total: number
  }
  summary: FarmerRemindersSummary
}

export interface CreateFarmerReminderPayload {
  title: string
  reminder_type: FarmerReminderType
  due_date: string
  due_time?: string | null
  note?: string | null
  production_area_id?: number | null
  crop_season_id?: number | null
}

export interface UpdateFarmerReminderPayload {
  title?: string
  reminder_type?: FarmerReminderType
  due_date?: string
  due_time?: string | null
  note?: string | null
  production_area_id?: number | null
  crop_season_id?: number | null
  status?: FarmerReminderStatus
}
