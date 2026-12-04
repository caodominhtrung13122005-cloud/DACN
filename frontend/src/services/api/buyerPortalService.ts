import { apiClient, ensureCsrfCookie } from './client'
import type {
  ApiBuyerCalendarData,
  ApiBuyerOutputMatchData,
  ApiBuyerReportData,
  ApiBuyerSavedListingsResponse,
} from '../../types/buyerPortal'

export const buyerPortalService = {
  async getReports(months: 3 | 6 | 12 = 6): Promise<ApiBuyerReportData> {
    const res = await apiClient.get<{ data: ApiBuyerReportData }>('/buyer/reports', {
      params: { months },
    })
    return res.data.data
  },

  async getCalendar(params?: {
    month?: string
    include_cancelled?: boolean
  }): Promise<ApiBuyerCalendarData> {
    const query: Record<string, string | number> = {}
    if (params?.month) query.month = params.month
    if (params?.include_cancelled) query.include_cancelled = 1
    const res = await apiClient.get<{ data: ApiBuyerCalendarData }>('/buyer/calendar', {
      params: query,
    })
    return res.data.data
  },

  async getOutputMatches(demandId?: number | string): Promise<ApiBuyerOutputMatchData> {
    const params = demandId ? { demand_id: demandId } : undefined
    const res = await apiClient.get<{ data: ApiBuyerOutputMatchData }>('/buyer/output-matches', {
      params,
    })
    return res.data.data
  },

  async getSavedListings(params?: {
    status?: 'all' | 'available' | 'unavailable'
    q?: string
  }): Promise<ApiBuyerSavedListingsResponse> {
    const query: Record<string, string> = {}
    if (params?.status && params.status !== 'all') query.status = params.status
    if (params?.q && params.q.trim() !== '') query.q = params.q.trim()
    const res = await apiClient.get<ApiBuyerSavedListingsResponse>('/buyer/saved-listings', {
      params: query,
    })
    return res.data
  },

  async saveListing(
    harvestListingId: number,
    note?: string | null,
  ): Promise<{ message: string; data: { id: number; harvest_listing_id: number; note: string | null } }> {
    await ensureCsrfCookie()
    const payload: { harvest_listing_id: number; note?: string | null } = {
      harvest_listing_id: harvestListingId,
    }
    if (note !== undefined) {
      payload.note = note
    }
    const res = await apiClient.post('/buyer/saved-listings', payload)
    return res.data
  },

  async unsaveListing(harvestListingId: number): Promise<{ message: string }> {
    await ensureCsrfCookie()
    const res = await apiClient.delete<{ message: string }>(
      `/buyer/saved-listings/${harvestListingId}`,
    )
    return res.data
  },
}
