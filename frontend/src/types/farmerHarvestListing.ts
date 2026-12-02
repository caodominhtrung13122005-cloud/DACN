export type HarvestListingBusinessStatus =
  | 'AVAILABLE'
  | 'PARTIALLY_COMMITTED'
  | 'FULLY_COMMITTED'
  | 'CLOSED'
  | 'CANCELLED'

export type HarvestListingModerationStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'FLAGGED'
  | 'HIDDEN'

export interface HarvestListingModerationHistoryItem {
  id: number
  action: string
  reason: string
  admin_name?: string | null
  created_at: string | null
}

export interface FarmerHarvestListing {
  id: number
  code: string
  trace_code: string
  crop_season_id: number
  expected_quantity_kg: string
  committed_quantity_kg: string
  reserved_quantity_kg: string
  available_quantity_kg: string
  expected_harvest_date: string | null
  harvest_window_days: number
  packaging_spec: string
  reference_price: string | null
  status: HarvestListingBusinessStatus
  public_stats_consent?: boolean
  is_public_map_consented?: boolean
  moderation_status: HarvestListingModerationStatus
  moderation_note: string | null
  last_rejection_reason: string | null
  moderated_at: string | null
  published_at: string | null
  created_at: string | null
  updated_at: string | null
  crop_season: {
    id: number
    season_name: string
    crop_name: string
    variety: string
    category: string
    status: string
    expected_yield_kg: string | null
    expected_harvest_start: string | null
    expected_harvest_end: string | null
  } | null
  production_area: {
    id: number
    name: string
    status: string
    area_value: string
    area_unit: string
    commune_code: string | null
    commune_name: string | null
    province_code: string | null
    province_name: string | null
  } | null
  moderation_history: HarvestListingModerationHistoryItem[]
}

export interface AdminHarvestListing {
  id: number
  code: string
  trace_code: string
  crop_season_id: number
  farmer_id: number
  expected_quantity_kg: string
  committed_quantity_kg: string
  reserved_quantity_kg: string
  available_quantity_kg: string
  expected_harvest_date: string | null
  harvest_window_days: number
  packaging_spec: string
  reference_price: string | null
  status: HarvestListingBusinessStatus
  public_stats_consent?: boolean
  is_public_map_consented?: boolean
  moderation_status: HarvestListingModerationStatus
  moderated_by: number | null
  moderator_name: string | null
  moderated_at: string | null
  moderation_note: string | null
  published_at: string | null
  created_at: string | null
  updated_at: string | null
  farmer_summary: {
    id: number
    full_name: string
    account_type: string | null
    farm_name: string | null
    status: string
  } | null
  crop_season: {
    id: number
    season_name: string
    crop_name: string
    variety: string
    category: string
    status: string
    expected_yield_kg: string | null
  } | null
  location: {
    production_area_id: number | null
    production_area_name: string | null
    farming_standard: string | null
    commune_code: string | null
    commune_name: string | null
    province_code: string | null
    province_name: string | null
  }
  moderation_history: HarvestListingModerationHistoryItem[]
}

export interface SeasonSupplySummary {
  crop_season_id: number
  season_expected_yield_kg: string | null
  active_listings_count: number
  total_active_listed_quantity_kg: string
  exceeds_season_expected_yield: boolean
  has_overlapping_harvest_window: boolean
  accounting_note: string
}

export interface CreateHarvestListingPayload {
  crop_season_id: number
  expected_quantity_kg: number
  expected_harvest_date: string
  harvest_window_days?: number
  packaging_spec: string
  reference_price?: string | null
  public_stats_consent?: boolean
}

export interface UpdateHarvestListingPayload {
  crop_season_id?: number
  expected_quantity_kg?: number
  expected_harvest_date?: string
  harvest_window_days?: number
  packaging_spec?: string
  reference_price?: string | null
  public_stats_consent?: boolean
}

export interface FarmerHarvestListingMutationResponse {
  message: string
  data: FarmerHarvestListing
  remoderation_triggered?: boolean
  season_supply_summary?: SeasonSupplySummary
  advisory_warnings?: string[]
}
