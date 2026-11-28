import { apiClient } from './client'
import { authService } from './authService'
import type {
  ApiCropCategory,
  ApiCropSeason,
  ApiPaginatedResponse,
  ApiPublicCrop,
  ApiSeasonYieldStatistics,
  CreateCropSeasonPayload,
  SeasonStatus,
  UpdateCropSeasonPayload,
} from '../../features/farming/types/apiContract'

export interface PaginatedCropSeasonsResponse extends ApiPaginatedResponse<ApiCropSeason> {
  yield_statistics?: ApiSeasonYieldStatistics
}

async function ensureCsrfCookie(): Promise<void> {
  if (typeof document !== 'undefined' && !document.cookie.includes('XSRF-TOKEN=')) {
    await authService.getCsrfCookie()
  }
}

function sanitizeExpectedYield(value: string | number | null | undefined): string | null | undefined {
  if (value === undefined) return undefined
  if (value === null) return null
  const trimmed = String(value).trim()
  return trimmed === '' ? null : trimmed
}

export const cropSeasonService = {
  /**
   * List authenticated farmer's crop seasons with separated yield statistics.
   * Endpoint: GET /api/farmer/seasons
   */
  async getSeasons(params?: {
    production_area_id?: number | string
    status?: SeasonStatus | 'ALL'
    page?: number
    per_page?: number
  }): Promise<PaginatedCropSeasonsResponse> {
    const query: Record<string, string | number> = {
      page: params?.page ?? 1,
      per_page: params?.per_page ?? 50,
    }

    if (params?.production_area_id) {
      query.production_area_id = params.production_area_id
    }
    if (params?.status && params.status !== 'ALL') {
      query.status = params.status
    }

    const res = await apiClient.get<PaginatedCropSeasonsResponse>('/farmer/seasons', { params: query })
    return res.data
  },

  /**
   * Fetch non-double-counted season vs listing yield statistics.
   * Endpoint: GET /api/farmer/seasons/statistics
   */
  async getYieldStatistics(params?: {
    production_area_id?: number | string
    status?: SeasonStatus | 'ALL'
  }): Promise<ApiSeasonYieldStatistics> {
    const res = await apiClient.get<{ data: ApiSeasonYieldStatistics }>('/farmer/seasons/statistics', {
      params,
    })
    return res.data.data
  },

  /**
   * Fetch single season detail.
   * Endpoint: GET /api/farmer/seasons/{id}
   */
  async getSeason(id: number | string): Promise<ApiCropSeason> {
    const res = await apiClient.get<{ data: ApiCropSeason }>(`/farmer/seasons/${id}`)
    return res.data.data
  },

  /**
   * Create a crop season for the authenticated farmer's production area.
   * Endpoint: POST /api/farmer/seasons
   */
  async createSeason(payload: CreateCropSeasonPayload): Promise<ApiCropSeason> {
    await ensureCsrfCookie()

    const sanitized: CreateCropSeasonPayload = {
      ...payload,
      production_area_id: Number(payload.production_area_id),
      crop_id: payload.crop_id ? Number(payload.crop_id) : null,
      season_name: payload.season_name.trim(),
      crop_name: payload.crop_name ? payload.crop_name.trim() : undefined,
      variety: payload.variety.trim(),
      category: payload.category ? payload.category.trim() : undefined,
      expected_yield_kg: sanitizeExpectedYield(payload.expected_yield_kg),
    }

    const res = await apiClient.post<{ data: ApiCropSeason }>('/farmer/seasons', sanitized)
    return res.data.data
  },

  /**
   * Update an existing crop season.
   * Endpoint: PUT /api/farmer/seasons/{id}
   */
  async updateSeason(
    id: number | string,
    payload: UpdateCropSeasonPayload,
  ): Promise<ApiCropSeason> {
    await ensureCsrfCookie()

    const sanitized: UpdateCropSeasonPayload = {
      ...payload,
      ...(payload.production_area_id !== undefined
        ? { production_area_id: Number(payload.production_area_id) }
        : {}),
      ...(payload.crop_id !== undefined
        ? { crop_id: payload.crop_id ? Number(payload.crop_id) : null }
        : {}),
      ...(payload.season_name !== undefined ? { season_name: payload.season_name.trim() } : {}),
      ...(payload.crop_name !== undefined ? { crop_name: payload.crop_name.trim() } : {}),
      ...(payload.variety !== undefined ? { variety: payload.variety.trim() } : {}),
      ...(payload.category !== undefined ? { category: payload.category.trim() } : {}),
      ...(payload.expected_yield_kg !== undefined
        ? { expected_yield_kg: sanitizeExpectedYield(payload.expected_yield_kg) }
        : {}),
    }

    const res = await apiClient.put<{ data: ApiCropSeason }>(`/farmer/seasons/${id}`, sanitized)
    return res.data.data
  },

  /**
   * Delete a season that has no linked harvest listings.
   * Endpoint: DELETE /api/farmer/seasons/{id}
   */
  async deleteSeason(id: number | string): Promise<{ message: string }> {
    await ensureCsrfCookie()
    const res = await apiClient.delete<{ message: string }>(`/farmer/seasons/${id}`)
    return res.data
  },

  /**
   * Fetch verified, Owner-approved crops from public library API (gracefully empty if unpublished).
   * Endpoint: GET /api/crops
   */
  async getPublishedLibraryCrops(perPage = 50): Promise<ApiPublicCrop[]> {
    const res = await apiClient.get<{ data: ApiPublicCrop[] }>('/crops', {
      params: { per_page: perPage },
    })
    return res.data.data || []
  },

  /**
   * Fetch official crop categories from backend API.
   * Endpoint: GET /api/crop-categories
   */
  async getLibraryCategories(): Promise<ApiCropCategory[]> {
    const res = await apiClient.get<{ data: ApiCropCategory[] }>('/crop-categories')
    return res.data.data || []
  },
}

export default cropSeasonService
