import type { SeasonStatus } from '../features/farming/types/apiContract'

export type FarmingActivityType =
  | 'WATERING'
  | 'FERTILIZING'
  | 'PEST_CONTROL'
  | 'WEEDING'
  | 'HARVESTING'
  | 'OTHER'

export interface FarmingLogCropSeasonSummary {
  id: number
  production_area_id: number
  season_name: string
  crop_name: string
  variety: string
  category: string
  status: SeasonStatus
  start_date: string | null
  expected_harvest_start: string | null
  expected_harvest_end: string | null
}

export interface FarmingLogProductionAreaSummary {
  id: number
  name: string
  area_value: string | null
  area_unit: string | null
  status: 'ACTIVE' | 'INACTIVE'
  commune_name: string | null
  province_name: string | null
}

export interface FarmingLog {
  id: number
  crop_season_id: number
  log_date: string
  activity_type: FarmingActivityType
  title: string
  description: string
  created_at: string | null
  crop_season: FarmingLogCropSeasonSummary | null
  production_area: FarmingLogProductionAreaSummary | null
}

export interface CreateFarmingLogPayload {
  crop_season_id: number
  log_date: string
  activity_type: FarmingActivityType
  title: string
  description: string
}

export interface UpdateFarmingLogPayload {
  crop_season_id?: number
  log_date?: string
  activity_type?: FarmingActivityType
  title?: string
  description?: string
}

export interface PaginatedFarmingLogsResponse {
  data: FarmingLog[]
  meta?: {
    current_page: number
    last_page: number
    per_page: number
    total: number
  }
}

export interface FarmingLogMutationResponse {
  message: string
  data: FarmingLog
}
