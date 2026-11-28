import apiClient, { ensureCsrfCookie } from './client'
import type {
  CreateFarmingLogPayload,
  FarmingActivityType,
  FarmingLog,
  FarmingLogMutationResponse,
  PaginatedFarmingLogsResponse,
  UpdateFarmingLogPayload,
} from '../../types/farmingLog'

export interface FarmingLogListFilters {
  crop_season_id?: number | string
  production_area_id?: number | string
  activity_type?: FarmingActivityType | 'ALL'
  from_date?: string
  to_date?: string
  page?: number
  per_page?: number
}

export const farmingLogService = {
  async getLogs(filters: FarmingLogListFilters = {}): Promise<PaginatedFarmingLogsResponse> {
    const params: Record<string, string | number> = {
      per_page: filters.per_page ?? 20,
    }

    if (filters.page) params.page = filters.page
    if (filters.crop_season_id) params.crop_season_id = filters.crop_season_id
    if (filters.production_area_id) params.production_area_id = filters.production_area_id
    if (filters.activity_type && filters.activity_type !== 'ALL') {
      params.activity_type = filters.activity_type
    }
    if (filters.from_date) params.from_date = filters.from_date
    if (filters.to_date) params.to_date = filters.to_date

    const { data } = await apiClient.get<PaginatedFarmingLogsResponse>('/farmer/farming-logs', {
      params,
    })
    return data
  },

  async getLog(id: number): Promise<FarmingLog> {
    const { data } = await apiClient.get<{ data: FarmingLog }>(`/farmer/farming-logs/${id}`)
    return data.data
  },

  async createLog(payload: CreateFarmingLogPayload): Promise<FarmingLogMutationResponse> {
    await ensureCsrfCookie()
    const { data } = await apiClient.post<FarmingLogMutationResponse>(
      '/farmer/farming-logs',
      payload,
    )
    return data
  },

  async updateLog(
    id: number,
    payload: UpdateFarmingLogPayload,
  ): Promise<FarmingLogMutationResponse> {
    await ensureCsrfCookie()
    const { data } = await apiClient.put<FarmingLogMutationResponse>(
      `/farmer/farming-logs/${id}`,
      payload,
    )
    return data
  },

  async deleteLog(id: number): Promise<{ message: string }> {
    await ensureCsrfCookie()
    const { data } = await apiClient.delete<{ message: string }>(`/farmer/farming-logs/${id}`)
    return data
  },
}

export default farmingLogService
