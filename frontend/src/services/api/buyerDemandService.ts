import { apiClient, ensureCsrfCookie } from './client'
import type {
  ApiApprovedHarvestSupply,
  ApiBuyerDemand,
  ApiOutputMatchResponse,
  ApiPaginatedResponse,
  BuyerDemandModerationStatus,
  BuyerDemandStatus,
  CreateBuyerDemandPayload,
  UpdateBuyerDemandPayload,
} from '../../features/farming/types/apiContract'
import type { ApiBuyerDashboardData } from '../../types/connectionCore'
import type { BuyerDemandSummaryCounts } from '../../types/buyerPortal'

export const buyerDemandService = {
  // ---- Buyer Demands CRUD (Role: BUYER) ----
  async getMyDemands(params?: {
    status?: BuyerDemandStatus | 'ALL'
    moderation_status?: BuyerDemandModerationStatus | 'ALL'
    page?: number
    per_page?: number
  }): Promise<ApiPaginatedResponse<ApiBuyerDemand> & { summary?: BuyerDemandSummaryCounts }> {
    const query: Record<string, string | number> = {
      page: params?.page ?? 1,
      per_page: params?.per_page ?? 50,
    }
    if (params?.status && params?.status !== 'ALL') query.status = params.status
    if (params?.moderation_status && params?.moderation_status !== 'ALL') {
      query.moderation_status = params.moderation_status
    }
    const res = await apiClient.get<
      ApiPaginatedResponse<ApiBuyerDemand> & { summary?: BuyerDemandSummaryCounts }
    >('/buyer/demands', {
      params: query,
    })
    return res.data
  },

  async createDemand(payload: CreateBuyerDemandPayload): Promise<ApiBuyerDemand> {
    await ensureCsrfCookie()
    const res = await apiClient.post<{ data: ApiBuyerDemand }>('/buyer/demands', payload)
    return res.data.data
  },

  async updateDemand(
    id: number | string,
    payload: UpdateBuyerDemandPayload,
  ): Promise<ApiBuyerDemand> {
    await ensureCsrfCookie()
    const res = await apiClient.put<{ data: ApiBuyerDemand }>(`/buyer/demands/${id}`, payload)
    return res.data.data
  },

  async deleteDemand(id: number | string): Promise<{ message: string }> {
    await ensureCsrfCookie()
    const res = await apiClient.delete<{ message: string }>(`/buyer/demands/${id}`)
    return res.data
  },

  async getBuyerDashboard(): Promise<ApiBuyerDashboardData> {
    const res = await apiClient.get<{ data: ApiBuyerDashboardData }>('/buyer/dashboard')
    return res.data.data
  },

  async getApprovedSupplies(params?: {
    category?: string
    crop_id?: string | number
    harvest_month?: string
    province_code?: string
    commune_code?: string
    farming_standard?: string
    harvest_from?: string
    harvest_to?: string
    min_quantity_kg?: string | number
    max_quantity_kg?: string | number
    only_available?: boolean
    q?: string
    page?: number
    per_page?: number
  }): Promise<ApiPaginatedResponse<ApiApprovedHarvestSupply> & { saved_listing_ids?: number[] }> {
    const query: Record<string, string | number | boolean> = {
      page: params?.page ?? 1,
      per_page: params?.per_page ?? 20,
    }
    if (params?.category && params.category !== 'ALL') query.category = params.category
    if (
      params?.crop_id !== undefined &&
      params?.crop_id !== null &&
      String(params.crop_id).trim() !== '' &&
      String(params.crop_id) !== 'ALL'
    ) {
      query.crop_id = Number(params.crop_id)
    }
    if (params?.harvest_month && /^\d{4}-(0[1-9]|1[0-2])$/.test(params.harvest_month.trim())) {
      query.harvest_month = params.harvest_month.trim()
    }
    if (params?.province_code && params.province_code !== 'ALL') {
      query.province_code = params.province_code
    }
    if (params?.commune_code && params.commune_code !== 'ALL') {
      query.commune_code = params.commune_code
    }
    if (params?.farming_standard && params.farming_standard !== 'ALL') {
      query.farming_standard = params.farming_standard
    }
    if (params?.harvest_from) query.harvest_from = params.harvest_from
    if (params?.harvest_to) query.harvest_to = params.harvest_to
    if (
      params?.min_quantity_kg !== undefined &&
      params?.min_quantity_kg !== null &&
      String(params.min_quantity_kg).trim() !== ''
    ) {
      query.min_quantity_kg = Number(params.min_quantity_kg)
    }
    if (
      params?.max_quantity_kg !== undefined &&
      params?.max_quantity_kg !== null &&
      String(params.max_quantity_kg).trim() !== ''
    ) {
      query.max_quantity_kg = Number(params.max_quantity_kg)
    }
    if (params?.only_available) query.only_available = 1
    if (params?.q && params.q.trim() !== '') query.q = params.q.trim()

    const res = await apiClient.get<
      ApiPaginatedResponse<ApiApprovedHarvestSupply> & { saved_listing_ids?: number[] }
    >('/buyer/approved-supplies', { params: query })
    return res.data
  },

  async getSupplyMapSummary(
    params?: {
      province_code?: string
      category?: string
      crop_id?: string | number
      harvest_month?: string
    },
    options?: { signal?: AbortSignal },
  ): Promise<{
    data: {
      provinces: Array<{
        province_code: string
        province_name: string
        contributing_farmers_count: number
        approved_listings_count: number
        available_listings_count: number
        published_expected_quantity_kg: string
        published_available_quantity_kg: string
        crops?: Array<{
          crop_name: string
          category: string
          listings_count: number
          available_quantity_kg: string
        }>
      }>
      summary: {
        provinces_with_supply_count: number
        total_contributing_farmers_count: number
        total_approved_listings_count: number
        total_published_expected_quantity_kg: string
        total_published_available_quantity_kg: string
      }
    }
    meta: {
      scope: string
      aggregation_level: string
      visibility: string
    }
  }> {
    const query: Record<string, string | number> = {}
    if (params?.province_code && params.province_code !== 'ALL') {
      query.province_code = params.province_code
    }
    if (params?.category && params.category !== 'ALL') {
      query.category = params.category
    }
    if (
      params?.crop_id !== undefined &&
      params?.crop_id !== null &&
      String(params.crop_id).trim() !== '' &&
      String(params.crop_id) !== 'ALL'
    ) {
      query.crop_id = Number(params.crop_id)
    }
    if (params?.harvest_month && /^\d{4}-(0[1-9]|1[0-2])$/.test(params.harvest_month.trim())) {
      query.harvest_month = params.harvest_month.trim()
    }

    const res = await apiClient.get('/buyer/supply-map-summary', {
      params: query,
      signal: options?.signal,
    })
    return res.data
  },

  async getApprovedSupplyDetail(id: number | string): Promise<ApiApprovedHarvestSupply> {
    const res = await apiClient.get<{ data: ApiApprovedHarvestSupply }>(
      `/buyer/approved-supplies/${id}`,
    )
    return res.data.data
  },

  // ---- Farmer Approved Buyer Demands & Output Matching (Role: FARMER) ----
  async getApprovedDemandsForFarmer(params?: {
    category?: string
    province_code?: string
    q?: string
    per_page?: number
  }): Promise<ApiPaginatedResponse<ApiBuyerDemand>> {
    const query: Record<string, string | number> = {
      per_page: params?.per_page ?? 20,
    }
    if (params?.category && params.category !== 'ALL') query.category = params.category
    if (params?.province_code && params.province_code !== 'ALL') {
      query.province_code = params.province_code
    }
    if (params?.q && params.q.trim() !== '') query.q = params.q.trim()

    const res = await apiClient.get<ApiPaginatedResponse<ApiBuyerDemand>>('/farmer/buyer-demands', {
      params: query,
    })
    return res.data
  },

  async getFarmerOutputMatches(cropSeasonId?: number | string): Promise<ApiOutputMatchResponse> {
    const params = cropSeasonId ? { crop_season_id: cropSeasonId } : undefined
    const res = await apiClient.get<ApiOutputMatchResponse>('/farmer/output-matches', { params })
    return res.data
  },

  // ---- Admin Moderation Queue (Role: ADMIN) ----
  async adminGetBuyerDemands(
    moderationStatus: BuyerDemandModerationStatus | 'ALL' = 'PENDING',
    page = 1,
    q?: string,
  ): Promise<ApiPaginatedResponse<ApiBuyerDemand>> {
    const params: Record<string, string | number> = {
      moderation_status: moderationStatus,
      page,
    }
    if (q && q.trim() !== '') {
      params.q = q.trim()
    }
    const res = await apiClient.get<ApiPaginatedResponse<ApiBuyerDemand>>('/admin/buyer-demands', {
      params,
    })
    return res.data
  },

  async adminApproveBuyerDemand(
    id: number,
    reason?: string,
  ): Promise<{ message: string; demand: ApiBuyerDemand }> {
    await ensureCsrfCookie()
    const res = await apiClient.post<{ message: string; demand: ApiBuyerDemand }>(
      `/admin/buyer-demands/${id}/approve`,
      reason ? { reason } : {},
    )
    return res.data
  },

  async adminRejectBuyerDemand(
    id: number,
    reason: string,
  ): Promise<{ message: string; demand: ApiBuyerDemand }> {
    await ensureCsrfCookie()
    const res = await apiClient.post<{ message: string; demand: ApiBuyerDemand }>(
      `/admin/buyer-demands/${id}/reject`,
      { reason },
    )
    return res.data
  },
}

export default buyerDemandService
