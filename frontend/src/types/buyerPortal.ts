import type { ApiApprovedHarvestSupply } from '../features/farming/types/apiContract'
import type { ApiProcurementAgreement } from './connectionCore'

export interface BuyerDemandSummaryCounts {
  total: number
  open: number
  pending_moderation: number
  approved_open: number
  rejected: number
  closed_or_cancelled: number
}

export interface ApiBuyerReportMonthlyRow {
  month: string
  label: string
  proposals_sent: number
  agreements_created: number
  agreements_confirmed_or_completed: number
  committed_quantity_kg: string
  completed_quantity_kg: string
}

export interface ApiBuyerReportCropRow {
  crop_name: string
  category: string
  agreements_count: number
  confirmed_quantity_kg: string
  completed_quantity_kg: string
  total_committed_kg: string
  share_pct: number
}

export interface ApiBuyerReportProvinceRow {
  province_code: string
  province_name: string
  agreements_count: number
  confirmed_quantity_kg: string
  completed_quantity_kg: string
  total_committed_kg: string
  share_pct: number
}

export interface ApiBuyerReportFunnelStep {
  key: string
  label: string
  count: number
}

export interface ApiBuyerReportData {
  months: number
  generated_at: string
  kpi: {
    demands_total: number
    demands_open: number
    demands_approved_open: number
    demands_pending_moderation: number
    demands_closed_or_cancelled: number
    demands_rejected: number
    saved_listings_count: number
    proposals_total: number
    proposals_pending: number
    proposals_accepted: number
    proposals_rejected: number
    proposals_withdrawn: number
    proposals_expired: number
    proposal_acceptance_rate_pct: number | null
    agreements_total: number
    agreements_pending_confirmation: number
    agreements_confirmed: number
    agreements_completed: number
    agreements_cancelled: number
    reserved_quantity_kg: string
    confirmed_committed_kg: string
    completed_quantity_kg: string
    total_committed_and_completed_kg: string
  }
  monthly_trend: ApiBuyerReportMonthlyRow[]
  by_crop: ApiBuyerReportCropRow[]
  by_province: ApiBuyerReportProvinceRow[]
  funnel: ApiBuyerReportFunnelStep[]
  notes: {
    quantity_semantics: string
    no_financial_estimation: string
  }
}

export type BuyerCalendarEventType =
  | 'CONFIRMED_PICKUP'
  | 'COMPLETED_PICKUP'
  | 'TENTATIVE_PICKUP'
  | 'CANCELLED_PICKUP'
  | 'OTHER'

export interface ApiBuyerCalendarEvent {
  agreement_id: number
  agreement_code: string
  listing_id: number
  listing_code: string | null
  status: string
  event_type: BuyerCalendarEventType
  event_label: string
  agreed_pickup_date: string
  agreed_quantity_kg: string
  agreed_reference_price: string | null
  pickup_method: string
  crop_name: string | null
  variety: string | null
  category: string | null
  farm_name: string
  location: {
    province_code: string | null
    province_name: string | null
    commune_code: string | null
    commune_name: string | null
  }
  buyer_confirmed: boolean
  farmer_confirmed: boolean
  can_reveal_contact: boolean
}

export interface ApiBuyerCalendarData {
  month: string
  month_label: string
  range: {
    start: string
    end: string
  }
  include_cancelled: boolean
  summary: {
    confirmed_count: number
    tentative_count: number
    completed_count: number
    cancelled_count: number
    unscheduled_active_count: number
    scheduled_confirmed_or_completed_kg: string
    scheduled_tentative_kg: string
  }
  events: ApiBuyerCalendarEvent[]
  upcoming_14d: ApiBuyerCalendarEvent[]
}

export type SavedSupplyAvailabilityState = 'AVAILABLE' | 'OUT_OF_STOCK' | 'UNAVAILABLE'

export interface ApiBuyerSavedListingItem {
  id: number
  harvest_listing_id: number
  note: string | null
  saved_at: string | null
  updated_at: string | null
  is_publicly_visible: boolean
  can_submit_proposal: boolean
  availability_state: SavedSupplyAvailabilityState
  availability_label: string
  supply: ApiApprovedHarvestSupply & { is_saved?: boolean }
}

export interface ApiBuyerSavedListingsResponse {
  data: ApiBuyerSavedListingItem[]
  summary: {
    total: number
    available: number
    unavailable: number
  }
  disclaimer: string
}

export interface ApiBuyerOutputMatchItem {
  match_score: number
  match_level: 'HIGH' | 'MEDIUM' | 'LOW'
  fulfillment_tier: 'FULL' | 'PARTIAL_MAJOR' | 'PARTIAL'
  fulfillment_label: string
  score_breakdown: {
    crop: number
    location: number
    timeline: number
    quantity: number
  }
  match_reasons: string[]
  is_transaction: boolean
  advisory_disclaimer: string
  buyer_demand: {
    id: number
    code: string
    title: string
    crop_id: number | null
    crop_name: string
    variety: string | null
    category: string
    required_quantity_kg: string
    needed_from_date: string | null
    needed_to_date: string | null
    province_name: string | null
    commune_name: string | null
    status: string
    moderation_status: string
  }
  harvest_supply: ApiApprovedHarvestSupply & { is_saved?: boolean }
}

export interface ApiBuyerOutputMatchData {
  matches: ApiBuyerOutputMatchItem[]
  evaluated_demands_count: number
  evaluated_supplies_count: number
  advisory_disclaimer: string
}

export interface ApiBuyerDashboardEnrichedFields {
  saved_listings_count?: number
  action_required?: {
    pending_proposals: number
    agreements_waiting_my_confirm: number
    upcoming_pickups_7d: number
  }
  has_activity?: boolean
  featured_supplies?: Array<ApiApprovedHarvestSupply & { is_saved?: boolean }>
  upcoming_pickups?: ApiProcurementAgreement[]
}
