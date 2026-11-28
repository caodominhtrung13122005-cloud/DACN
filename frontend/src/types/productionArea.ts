export type AreaUnit = 'ha' | 'm2'
export type ProductionAreaStatus = 'ACTIVE' | 'INACTIVE'

export interface ProductionAreaCommuneParent {
  code: string
  name: string
  level: 'PROVINCE'
}

export interface ProductionAreaCommune {
  code: string
  name: string
  level: 'COMMUNE'
  parent_code?: string | null
  historical_names?: string | null
  centroid_latitude?: number | null
  centroid_longitude?: number | null
  parent?: ProductionAreaCommuneParent | null
}

export interface ProductionAreaSeasonSummary {
  id: number
  name: string
  crop_name?: string | null
  variety?: string | null
  status: 'PLANNING' | 'ACTIVE' | 'HARVESTING' | 'COMPLETED' | 'CANCELLED'
  start_date?: string | null
  expected_harvest_start?: string | null
  expected_harvest_end?: string | null
}

export interface ProductionArea {
  id: number
  farmer_id: number
  name: string
  commune_code: string
  commune?: ProductionAreaCommune | null
  internal_code?: string | null
  certified_area_code?: string | null
  area_value: string
  area_unit: AreaUnit
  exact_latitude?: string | number | null
  exact_longitude?: string | number | null
  gps_distance_from_commune_km?: number | null
  gps_mismatch_warning?: string | null
  is_gps_public: boolean
  is_stats_public?: boolean
  farming_standard?: string | null
  status: ProductionAreaStatus
  crop_name?: string | null
  current_season?: ProductionAreaSeasonSummary | null
  seasons?: ProductionAreaSeasonSummary[] | null
  created_at?: string
  updated_at?: string
}

export interface CreateProductionAreaPayload {
  name: string
  commune_code: string
  area_value: string
  area_unit?: AreaUnit
  internal_code?: string | null
  certified_area_code?: string | null
  farming_standard?: string | null
  exact_latitude?: number | string | null
  exact_longitude?: number | string | null
  confirm_gps_override?: boolean
  is_gps_public?: boolean
  is_stats_public?: boolean
  status?: ProductionAreaStatus
}

export interface UpdateProductionAreaPayload {
  name?: string
  commune_code?: string
  area_value?: string
  area_unit?: AreaUnit
  internal_code?: string | null
  certified_area_code?: string | null
  farming_standard?: string | null
  exact_latitude?: number | string | null
  exact_longitude?: number | string | null
  confirm_gps_override?: boolean
  is_gps_public?: boolean
  is_stats_public?: boolean
  status?: ProductionAreaStatus
}

export interface PaginationLink {
  url: string | null
  label: string
  active: boolean
}

export interface LaravelPaginationMeta {
  current_page: number
  from: number | null
  last_page: number
  links: PaginationLink[]
  path: string
  per_page: number
  to: number | null
  total: number
}

export interface LaravelPaginationLinks {
  first?: string | null
  last?: string | null
  prev?: string | null
  next?: string | null
}

export interface PaginatedProductionAreaResponse {
  data: ProductionArea[]
  links?: LaravelPaginationLinks
  meta?: LaravelPaginationMeta
}

export interface SingleProductionAreaResponse {
  data: ProductionArea
}
