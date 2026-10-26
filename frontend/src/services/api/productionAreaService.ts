import { apiClient } from './client'
import type {
  CreateProductionAreaPayload,
  PaginatedProductionAreaResponse,
  ProductionArea,
  SingleProductionAreaResponse,
} from '../../types/productionArea'

export const productionAreaService = {
  /**
   * Get paginated list of authenticated farmer's production areas.
   * Endpoint: GET /api/farmer/production-areas
   */
  async getProductionAreas(page = 1, perPage = 15): Promise<PaginatedProductionAreaResponse> {
    const res = await apiClient.get<PaginatedProductionAreaResponse>('/farmer/production-areas', {
      params: {
        page,
        per_page: perPage,
      },
    })
    return res.data
  },

  /**
   * Get single production area detail by ID.
   * Endpoint: GET /api/farmer/production-areas/{id}
   */
  async getProductionArea(id: number | string): Promise<ProductionArea> {
    const res = await apiClient.get<SingleProductionAreaResponse>(`/farmer/production-areas/${id}`)
    return res.data.data
  },

  /**
   * Create a new production area for authenticated farmer.
   * Endpoint: POST /api/farmer/production-areas
   */
  async createProductionArea(payload: CreateProductionAreaPayload): Promise<ProductionArea> {
    // Sanitize area_value as string decimal to prevent float truncation or precision errors
    const sanitizedPayload: CreateProductionAreaPayload = {
      ...payload,
      area_value: String(payload.area_value).trim(),
      internal_code: payload.internal_code ? payload.internal_code.trim() : null,
      certified_area_code: payload.certified_area_code ? payload.certified_area_code.trim() : null,
      farming_standard: payload.farming_standard ? payload.farming_standard.trim() : null,
    }

    // Sanitize GPS coordinates: if either is empty/undefined, set both to null
    if (
      sanitizedPayload.exact_latitude === '' ||
      sanitizedPayload.exact_latitude === undefined ||
      sanitizedPayload.exact_longitude === '' ||
      sanitizedPayload.exact_longitude === undefined
    ) {
      delete sanitizedPayload.exact_latitude
      delete sanitizedPayload.exact_longitude
    }

    const res = await apiClient.post<SingleProductionAreaResponse>(
      '/farmer/production-areas',
      sanitizedPayload,
    )
    return res.data.data
  },
}

export default productionAreaService
