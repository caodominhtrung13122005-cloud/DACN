import { apiClient, ensureCsrfCookie } from './client'
import type {
  CreateFarmerReminderPayload,
  FarmerCalendarData,
  FarmerDashboardData,
  FarmerReminder,
  FarmerReminderFilterStatus,
  FarmerReminderStatus,
  FarmerReminderType,
  FarmerRemindersListResponse,
  FarmerReportsData,
  UpdateFarmerReminderPayload,
} from '../../types/farmerPortal'

export const farmerPortalService = {
  async getDashboard(): Promise<FarmerDashboardData> {
    const res = await apiClient.get<{ data: FarmerDashboardData }>('/farmer/dashboard')
    return res.data.data
  },

  async getReports(params?: {
    months?: 3 | 6 | 12
    production_area_id?: number | string
  }): Promise<FarmerReportsData> {
    const query: Record<string, string | number> = {}
    if (params?.months) query.months = params.months
    if (params?.production_area_id) query.production_area_id = Number(params.production_area_id)
    const res = await apiClient.get<{ data: FarmerReportsData }>('/farmer/reports', {
      params: query,
    })
    return res.data.data
  },

  async getCalendar(params?: {
    month?: string
    production_area_id?: number | string
  }): Promise<FarmerCalendarData> {
    const query: Record<string, string | number> = {}
    if (params?.month) query.month = params.month
    if (params?.production_area_id) query.production_area_id = Number(params.production_area_id)
    const res = await apiClient.get<{ data: FarmerCalendarData }>('/farmer/calendar', {
      params: query,
    })
    return res.data.data
  },

  async getReminders(params?: {
    status?: FarmerReminderFilterStatus
    reminder_type?: FarmerReminderType | 'ALL'
    production_area_id?: number | string
    crop_season_id?: number | string
    from_date?: string
    to_date?: string
    per_page?: number
  }): Promise<FarmerRemindersListResponse> {
    const query: Record<string, string | number> = {}
    if (params?.status && params.status !== 'ALL') query.status = params.status
    if (params?.reminder_type && params.reminder_type !== 'ALL') {
      query.reminder_type = params.reminder_type
    }
    if (params?.production_area_id) query.production_area_id = Number(params.production_area_id)
    if (params?.crop_season_id) query.crop_season_id = Number(params.crop_season_id)
    if (params?.from_date) query.from_date = params.from_date
    if (params?.to_date) query.to_date = params.to_date
    if (params?.per_page) query.per_page = params.per_page

    const res = await apiClient.get<FarmerRemindersListResponse>('/farmer/reminders', {
      params: query,
    })
    return res.data
  },

  async createReminder(
    payload: CreateFarmerReminderPayload,
  ): Promise<{ message: string; deduplicated?: boolean; data: FarmerReminder }> {
    await ensureCsrfCookie()
    const res = await apiClient.post<{
      message: string
      deduplicated?: boolean
      data: FarmerReminder
    }>(
      '/farmer/reminders',
      payload,
    )
    return res.data
  },

  async updateReminder(
    id: number,
    payload: UpdateFarmerReminderPayload,
  ): Promise<{ message: string; data: FarmerReminder }> {
    await ensureCsrfCookie()
    const res = await apiClient.patch<{ message: string; data: FarmerReminder }>(
      `/farmer/reminders/${id}`,
      payload,
    )
    return res.data
  },

  async completeReminder(
    id: number,
    status: FarmerReminderStatus = 'DONE',
  ): Promise<{ message: string; data: FarmerReminder }> {
    await ensureCsrfCookie()
    const res = await apiClient.patch<{ message: string; data: FarmerReminder }>(
      `/farmer/reminders/${id}/complete`,
      { status },
    )
    return res.data
  },

  async deleteReminder(id: number): Promise<{ message: string }> {
    await ensureCsrfCookie()
    const res = await apiClient.delete<{ message: string }>(`/farmer/reminders/${id}`)
    return res.data
  },
}

export default farmerPortalService
