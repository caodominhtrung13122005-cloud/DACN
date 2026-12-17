import { apiClient, ensureCsrfCookie } from './client'
import type { ApiPaginatedResponse } from '../../features/farming/types/apiContract'
import type { FarmerListingCountsSummary } from '../../types/farmerPortal'
import type {
  AdminHarvestListing,
  CreateHarvestListingPayload,
  FarmerHarvestListing,
  FarmerHarvestListingMutationResponse,
  HarvestListingBusinessStatus,
  HarvestListingModerationStatus,
  UpdateHarvestListingPayload,
} from '../../types/farmerHarvestListing'

export interface FarmerMyListingsResponse extends ApiPaginatedResponse<FarmerHarvestListing> {
  summary?: FarmerListingCountsSummary
}

export const farmerHarvestListingService = {
  // ---- Farmer Harvest Listings CRUD (Role: FARMER) ----
  async getMyListings(params?: {
    moderation_status?: HarvestListingModerationStatus | 'ALL'
    status?: HarvestListingBusinessStatus | 'ALL'
    crop_season_id?: number | string
    include_terminal?: boolean
    page?: number
    per_page?: number
  }): Promise<FarmerMyListingsResponse> {
    const query: Record<string, string | number | boolean> = {
      page: params?.page ?? 1,
      per_page: params?.per_page ?? 30,
    }
    if (params?.moderation_status && params.moderation_status !== 'ALL') {
      query.moderation_status = params.moderation_status
    }
    if (params?.status && params.status !== 'ALL') {
      query.status = params.status
    }
    if (params?.crop_season_id) {
      query.crop_season_id = Number(params.crop_season_id)
    }
    if (params?.include_terminal) {
      query.include_terminal = true
    }

    const res = await apiClient.get<FarmerMyListingsResponse>(
      '/farmer/harvest-listings',
      { params: query },
    )
    return res.data
  },

  async createListing(
    payload: CreateHarvestListingPayload,
  ): Promise<FarmerHarvestListingMutationResponse> {
    await ensureCsrfCookie()
    const res = await apiClient.post<FarmerHarvestListingMutationResponse>(
      '/farmer/harvest-listings',
      payload,
    )
    return res.data
  },

  async updateListing(
    id: number | string,
    payload: UpdateHarvestListingPayload,
  ): Promise<FarmerHarvestListingMutationResponse> {
    await ensureCsrfCookie()
    const res = await apiClient.put<FarmerHarvestListingMutationResponse>(
      `/farmer/harvest-listings/${id}`,
      payload,
    )
    return res.data
  },

  async updateListingStatus(
    id: number | string,
    status: 'CLOSED' | 'CANCELLED',
  ): Promise<{ message: string; data: FarmerHarvestListing }> {
    await ensureCsrfCookie()
    const res = await apiClient.patch<{ message: string; data: FarmerHarvestListing }>(
      `/farmer/harvest-listings/${id}/status`,
      { status },
    )
    return res.data
  },

  // ---- Admin Harvest Listing Moderation (Role: ADMIN) ----
  async adminGetHarvestListings(
    moderationStatus: HarvestListingModerationStatus | 'ALL' = 'PENDING',
    page = 1,
    q?: string,
  ): Promise<ApiPaginatedResponse<AdminHarvestListing>> {
    const params: Record<string, string | number> = {
      moderation_status: moderationStatus,
      page,
    }
    if (q && q.trim() !== '') {
      params.q = q.trim()
    }
    const res = await apiClient.get<ApiPaginatedResponse<AdminHarvestListing>>(
      '/admin/harvest-listings',
      { params },
    )
    return res.data
  },

  async adminApproveHarvestListing(
    id: number,
    reason?: string,
  ): Promise<{ message: string; listing: AdminHarvestListing }> {
    await ensureCsrfCookie()
    const res = await apiClient.post<{ message: string; listing: AdminHarvestListing }>(
      `/admin/harvest-listings/${id}/approve`,
      reason ? { reason } : {},
    )
    return res.data
  },

  async adminRejectHarvestListing(
    id: number,
    reason: string,
  ): Promise<{ message: string; listing: AdminHarvestListing }> {
    await ensureCsrfCookie()
    const res = await apiClient.post<{ message: string; listing: AdminHarvestListing }>(
      `/admin/harvest-listings/${id}/reject`,
      { reason },
    )
    return res.data
  },
}

export default farmerHarvestListingService
