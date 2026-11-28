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

export const buyerDemandService = {
  // ---- Buyer Demands CRUD (Role: BUYER) ----
  async getMyDemands(params?: {
    status?: BuyerDemandStatus | 'ALL'
    moderation_status?: BuyerDemandModerationStatus | 'ALL'
    page?: number
    per_page?: number
  }): Promise<ApiPaginatedResponse<ApiBuyerDemand>> {
    const query: Record<string, string | number> = {
      page: params?.page ?? 1,
      per_page: params?.per_page ?? 50,
    }
    if (params?.status && params.status !== 'ALL') query.status = params.status
    if (params?.moderation_status && params.moderation_status !== 'ALL') {
      query.moderation_status = params.moderation_status
    }
    const res = await apiClient.get<ApiPaginatedResponse<ApiBuyerDemand>>('/buyer/demands', {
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
  }): Promise<ApiPaginatedResponse<ApiApprovedHarvestSupply>> {
    const query: Record<string, string | number | boolean> = {
      page: params?.page ?? 1,
      per_page: params?.per_page ?? 20,
    }
    if (params?.category && params.category !== 'ALL') query.category = params.category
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

    const res = await apiClient.get<ApiPaginatedResponse<ApiApprovedHarvestSupply>>(
      '/buyer/approved-supplies',
      { params: query },
    )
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
  ): Promise<ApiPaginatedResponse<ApiBuyerDemand>> {
    const res = await apiClient.get<ApiPaginatedResponse<ApiBuyerDemand>>('/admin/buyer-demands', {
      params: { moderation_status: moderationStatus },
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
