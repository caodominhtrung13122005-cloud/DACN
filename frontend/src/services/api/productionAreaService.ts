import { apiClient, ensureCsrfCookie } from './client'
import type {
  CreateProductionAreaPayload,
  PaginatedProductionAreaResponse,
  ProductionArea,
  SingleProductionAreaResponse,
  UpdateProductionAreaPayload,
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

    await ensureCsrfCookie()
    const res = await apiClient.post<SingleProductionAreaResponse>(
      '/farmer/production-areas',
      sanitizedPayload,
    )
    return res.data.data
  },

  /**
   * Update an existing production area for authenticated farmer.
   * Endpoint: PUT /api/farmer/production-areas/{id}
   */
  async updateProductionArea(
    id: number | string,
    payload: UpdateProductionAreaPayload,
  ): Promise<ProductionArea> {
    const sanitizedPayload: UpdateProductionAreaPayload = { ...payload }

    if (sanitizedPayload.area_value !== undefined) {
      sanitizedPayload.area_value = String(sanitizedPayload.area_value).trim()
    }
    if (sanitizedPayload.internal_code !== undefined) {
      sanitizedPayload.internal_code = sanitizedPayload.internal_code
        ? sanitizedPayload.internal_code.trim()
        : null
    }
    if (sanitizedPayload.certified_area_code !== undefined) {
      sanitizedPayload.certified_area_code = sanitizedPayload.certified_area_code
        ? sanitizedPayload.certified_area_code.trim()
        : null
    }
    if (sanitizedPayload.farming_standard !== undefined) {
      sanitizedPayload.farming_standard = sanitizedPayload.farming_standard
        ? sanitizedPayload.farming_standard.trim()
        : null
    }

    // GPS coordinate pair: if both are empty strings, nullify
    if (
      (sanitizedPayload.exact_latitude === '' || sanitizedPayload.exact_latitude === null) &&
      (sanitizedPayload.exact_longitude === '' || sanitizedPayload.exact_longitude === null)
    ) {
      sanitizedPayload.exact_latitude = null
      sanitizedPayload.exact_longitude = null
    }

    await ensureCsrfCookie()
    const res = await apiClient.put<SingleProductionAreaResponse>(
      `/farmer/production-areas/${id}`,
      sanitizedPayload,
    )
    return res.data.data
  },

  /**
   * Delete a production area owned by authenticated farmer.
   * Endpoint: DELETE /api/farmer/production-areas/{id}
   */
  async deleteProductionArea(id: number | string): Promise<{ message: string }> {
    await ensureCsrfCookie()
    const res = await apiClient.delete<{ message: string }>(`/farmer/production-areas/${id}`)
    return res.data
  },
}

export default productionAreaService
