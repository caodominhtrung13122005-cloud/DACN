/**
 * MEKAGREEN — Public Traceability TypeScript Contract (D4.4)
 *
 * Aligned with locked Database ERD V1 tables:
 * - harvest_listings (code, trace_code, expected_harvest_date, harvest_window_days, packaging_spec, status)
 * - crop_seasons (season_name, crop_name, variety, category, start_date, expected_harvest_start, expected_harvest_end, status)
 * - production_areas (name, area_value, area_unit, farming_standard — exact_latitude/exact_longitude strictly excluded per ADR-009)
 * - administrative_units (province_name, commune_name)
 * - farmer_profiles (farm_name, cooperative_name, account_type — phone/zalo strictly excluded from public trace per BR-037)
 * - farming_logs & farming_log_photos (log_date, activity_type, title, description, photos)
 * - production_area_documents (document_name, file_url, review_status — self-declared by farmer per UI_LOCK §2.11)
 *
 * NOTE: Backend public traceability API is developed independently and pending confirmation.
 * Do NOT treat proposed endpoints as active until confirmed by Backend team.
 */

export type TraceLookupStatus = 'idle' | 'loading' | 'empty' | 'error' | 'success'

export type TraceFarmingActivityType =
  | 'WATERING'
  | 'FERTILIZING'
  | 'PEST_CONTROL'
  | 'WEEDING'
  | 'HARVESTING'
  | 'OTHER'

export type TraceHarvestListingStatus =
  | 'AVAILABLE'
  | 'PARTIALLY_COMMITTED'
  | 'FULLY_COMMITTED'
  | 'CLOSED'

export type TraceCropSeasonStatus =
  | 'PLANNING'
  | 'ACTIVE'
  | 'HARVESTING'
  | 'COMPLETED'

export type TraceAreaUnit = 'ha' | 'm2'

export type TraceFarmerOrganizationType = 'INDIVIDUAL' | 'COOPERATIVE'

export type TraceErrorKind =
  | 'SERVICE_NOT_READY'
  | 'VALIDATION_ERROR'
  | 'RATE_LIMITED'
  | 'NETWORK_ERROR'
  | 'SERVER_ERROR'

export interface TraceCodeValidationResult {
  isValid: boolean
  normalizedCode: string
  errorMessage: string | null
}

export interface TraceFarmingLogPhoto {
  id: number
  photo_url: string
  caption: string | null
  sort_order: number
}

export interface TraceFarmingLogItem {
  id: number
  log_date: string
  activity_type: TraceFarmingActivityType
  title: string
  description: string
  photos: TraceFarmingLogPhoto[]
}

export interface TraceSelfDeclaredDocument {
  id: number
  document_name: string
  file_url: string
  uploaded_at: string
  /** Always self-declared by farmer/cooperative; MEKAGREEN does not issue legal certifications */
  disclaimer_type: 'FARMER_SELF_DECLARED'
}

export interface TraceApproximateLocation {
  province_code: string
  province_name: string
  commune_code: string | null
  commune_name: string | null
  /** Exact farm GPS coordinates are never exposed publicly (ADR-009 / BR-033b) */
  privacy_level: 'COMMUNE_APPROXIMATE'
}

export interface TraceProductionAreaSummary {
  name: string
  certified_area_code: string | null
  area_value: string
  area_unit: TraceAreaUnit
  farming_standard: string | null
  location: TraceApproximateLocation
  documents: TraceSelfDeclaredDocument[]
}

export interface TraceCropSeasonSummary {
  season_name: string
  crop_name: string
  variety: string
  category: string
  start_date: string
  expected_harvest_start: string
  expected_harvest_end: string
  status: TraceCropSeasonStatus
}

export interface TraceFarmerSummary {
  display_name: string
  organization_type: TraceFarmerOrganizationType
  cooperative_name: string | null
}

export interface PublicTraceRecord {
  trace_code: string
  listing_code: string
  status: TraceHarvestListingStatus
  expected_harvest_date: string
  harvest_window_days: number
  packaging_spec: string
  published_at: string | null
  farmer: TraceFarmerSummary
  production_area: TraceProductionAreaSummary
  crop_season: TraceCropSeasonSummary
  farming_logs: TraceFarmingLogItem[]
}

export interface TraceApiSuccessResponse {
  data: PublicTraceRecord
}

export interface TraceApiErrorResponse {
  message: string
  error_code?: string
  errors?: Record<string, string[]>
}

export type TraceServiceLookupResult =
  | {
      status: 'success'
      code: string
      record: PublicTraceRecord
    }
  | {
      status: 'empty'
      code: string
      message: string
    }
  | {
      status: 'error'
      code: string
      errorKind: TraceErrorKind
      message: string
    }

