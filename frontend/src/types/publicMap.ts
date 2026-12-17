export interface PublicMapProvinceOption {
  code: string
  name: string
  historical_names: string | null
  centroid_latitude: number | null
  centroid_longitude: number | null
  coordinates_verified: boolean
  boundary_geojson: unknown | null
}

export interface PublicMapCategoryOption {
  key: string
  name: string
  slug: string
}

export interface PublicMapCropOption {
  id: number
  slug: string
  common_name: string
  scientific_name: string | null
  category_key: string | null
  category_name: string | null
}

export interface PublicMapSupplyCropOption {
  crop_key: string
  crop_name: string
  category_key: string | null
  category_name: string | null
  published_crop_id: number | null
  listings_count: number
}

export interface PublicMapOptionsMeta {
  scope: string
  aggregation_level: string
  harvest_granularity: string
  min_farmers_threshold: number
  coordinates_verified: boolean
  geo_status: string
  notice: string
}

export interface PublicMapOptionsResponse {
  provinces: PublicMapProvinceOption[]
  categories: PublicMapCategoryOption[]
  crops: PublicMapCropOption[]
  supply_crops?: PublicMapSupplyCropOption[]
  meta: PublicMapOptionsMeta
}

export interface PublicMapAreaStats {
  disclosed: boolean
  contributing_farmers_count: number | null
  production_areas_count: number | null
  total_planted_area_ha: string | null
}

export interface PublicMapSeasonStats {
  disclosed: boolean
  contributing_farmers_count: number | null
  active_seasons_count: number | null
  seasons_with_expected_yield_count: number | null
  expected_yield_kg: string | null
}

export interface PublicMapSupplyCropItem {
  crop_key: string
  crop_name: string
  category: string
  listings_count: number
  expected_quantity_kg: string
  available_quantity_kg: string
}

export interface PublicMapSupplyHarvestMonthItem {
  harvest_month: string
  listings_count: number
  expected_quantity_kg: string
  available_quantity_kg: string
}

export interface PublicMapSupplyStats {
  disclosed: boolean
  contributing_farmers_count: number | null
  approved_listings_count: number | null
  published_expected_quantity_kg: string | null
  published_available_quantity_kg: string | null
  crops?: PublicMapSupplyCropItem[]
  harvest_months?: PublicMapSupplyHarvestMonthItem[]
}

export interface PublicMapCropBreakdownItem {
  crop_key: string
  crop_name: string
  category: string
  seasons_count: number
  expected_yield_kg: string
  contributing_farmers_count: number
}

export interface PublicMapHarvestMonthBreakdownItem {
  harvest_month: string
  seasons_count: number
  expected_yield_kg: string
  contributing_farmers_count: number
}

export interface PublicMapBreakdownDisclosure {
  crop_breakdown_disclosed: boolean
  harvest_breakdown_disclosed: boolean
  suppression_reason: string | null
}

export interface PublicMapProvinceEntry {
  province_code: string
  province_name: string
  historical_names: string | null
  centroid_latitude: number | null
  centroid_longitude: number | null
  coordinates_verified: boolean
  boundary_geojson: unknown | null
  area_stats: PublicMapAreaStats
  season_stats: PublicMapSeasonStats
  published_supply_stats: PublicMapSupplyStats
  crop_breakdown: PublicMapCropBreakdownItem[]
  harvest_month_breakdown: PublicMapHarvestMonthBreakdownItem[]
  breakdown_disclosure: PublicMapBreakdownDisclosure
}

export interface PublicMapCommuneEntry {
  commune_code: string
  commune_name: string
  province_code: string
  province_name: string
  centroid_latitude: number
  centroid_longitude: number
  coordinates_verified: boolean
  coordinate_source: 'ADMINISTRATIVE_CENTER' | string
  area_stats: PublicMapAreaStats
  season_stats: PublicMapSeasonStats
  published_supply_stats: PublicMapSupplyStats
  crop_breakdown: PublicMapCropBreakdownItem[]
  harvest_month_breakdown: PublicMapHarvestMonthBreakdownItem[]
  breakdown_disclosure: PublicMapBreakdownDisclosure
}

export interface PublicMapSupplyPresenceItem {
  province_code: string
  province_name: string
  disclosure_level: 'PRESENCE_ONLY'
}

export interface PublicMapStatsSummary {
  disclosed_provinces_count: number
  total_production_areas_count: number | null
  total_planted_area_ha: string | null
  total_active_seasons_count: number | null
  total_season_expected_yield_kg: string | null
  total_approved_listings_count: number | null
  total_published_supply_expected_kg: string | null
  total_published_supply_available_kg: string | null
}

export interface PublicMapStatsFilters {
  province_code?: string
  category?: string
  crop_id?: number
  crop_name?: string
  harvest_month?: string
}

export interface PublicMapStatsMeta {
  scope: string
  aggregation_level: string
  min_farmers_threshold: number
  has_sufficient_data: boolean
  has_supply_presence?: boolean
  anti_inference_active: boolean
  anti_inference_mode?: string
  coordinates_verified: boolean
  geo_status: string
  double_counting_prevented: boolean
  accounting_rule: string
  privacy_notice: string
  message: string
  filters: {
    province_code: string | null
    category: string | null
    crop_id: number | null
    crop_name?: string | null
    harvest_month: string | null
    applied_harvest_window: {
      from: string
      to: string
      granularity: string
    } | null
  }
}

export interface PublicMapStatsResponse {
  data: {
    provinces: PublicMapProvinceEntry[]
    communes?: PublicMapCommuneEntry[]
    supply_presence_provinces?: PublicMapSupplyPresenceItem[]
    summary: PublicMapStatsSummary | null
  }
  meta: PublicMapStatsMeta
}
