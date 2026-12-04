import { apiClient, ensureCsrfCookie } from './client'
import type { ApiBuyerDemand, ApiPaginatedResponse } from '../../features/farming/types/apiContract'
import type { AdminHarvestListing } from '../../types/farmerHarvestListing'
import type {
  ApiProcurementAgreement,
  ApiPurchaseProposal,
  AgreementStatus,
  ProposalStatus,
} from '../../types/connectionCore'
import type {
  AdminDashboardData,
  AdminManagedUserRole,
  AdminModerationLogItem,
  AdminModerationTargetType,
  AdminReportData,
  AdminUserDetailResponse,
  AdminUserItem,
  AdminUserStatus,
} from '../../types/adminPortal'

export const adminPortalService = {
  async getDashboard(): Promise<AdminDashboardData> {
    const res = await apiClient.get<{ data: AdminDashboardData }>('/admin/dashboard')
    return res.data.data
  },

  async getReports(months: 3 | 6 | 12 = 6): Promise<AdminReportData> {
    const res = await apiClient.get<{ data: AdminReportData }>('/admin/reports', {
      params: { months },
    })
    return res.data.data
  },

  async getUsers(params?: {
    role?: AdminManagedUserRole | 'ALL'
    status?: AdminUserStatus | 'ALL'
    q?: string
    page?: number
    per_page?: number
  }): Promise<ApiPaginatedResponse<AdminUserItem>> {
    const query: Record<string, string | number> = {
      page: params?.page ?? 1,
      per_page: params?.per_page ?? 20,
    }
    if (params?.role && params.role !== 'ALL') query.role = params.role
    if (params?.status && params.status !== 'ALL') query.status = params.status
    if (params?.q && params.q.trim() !== '') query.q = params.q.trim()

    const res = await apiClient.get<ApiPaginatedResponse<AdminUserItem>>('/admin/users', {
      params: query,
    })
    return res.data
  },

  async getUserDetail(id: number): Promise<AdminUserDetailResponse> {
    const res = await apiClient.get<AdminUserDetailResponse>(`/admin/users/${id}`)
    return res.data
  },

  async suspendUser(
    id: number,
    reason: string,
  ): Promise<{ message: string; data: AdminUserItem }> {
    await ensureCsrfCookie()
    const res = await apiClient.post<{ message: string; data: AdminUserItem }>(
      `/admin/users/${id}/suspend`,
      { reason },
    )
    return res.data
  },

  async activateUser(
    id: number,
    reason: string,
  ): Promise<{ message: string; data: AdminUserItem }> {
    await ensureCsrfCookie()
    const res = await apiClient.post<{ message: string; data: AdminUserItem }>(
      `/admin/users/${id}/activate`,
      { reason },
    )
    return res.data
  },

  async hideHarvestListing(
    id: number,
    reason: string,
  ): Promise<{ message: string; listing: AdminHarvestListing }> {
    await ensureCsrfCookie()
    const res = await apiClient.post<{ message: string; listing: AdminHarvestListing }>(
      `/admin/harvest-listings/${id}/hide`,
      { reason },
    )
    return res.data
  },

  async restoreHarvestListing(
    id: number,
    reason?: string,
  ): Promise<{ message: string; listing: AdminHarvestListing }> {
    await ensureCsrfCookie()
    const res = await apiClient.post<{ message: string; listing: AdminHarvestListing }>(
      `/admin/harvest-listings/${id}/restore`,
      reason ? { reason } : {},
    )
    return res.data
  },

  async hideBuyerDemand(
    id: number,
    reason: string,
  ): Promise<{ message: string; demand: ApiBuyerDemand }> {
    await ensureCsrfCookie()
    const res = await apiClient.post<{ message: string; demand: ApiBuyerDemand }>(
      `/admin/buyer-demands/${id}/hide`,
      { reason },
    )
    return res.data
  },

  async restoreBuyerDemand(
    id: number,
    reason?: string,
  ): Promise<{ message: string; demand: ApiBuyerDemand }> {
    await ensureCsrfCookie()
    const res = await apiClient.post<{ message: string; demand: ApiBuyerDemand }>(
      `/admin/buyer-demands/${id}/restore`,
      reason ? { reason } : {},
    )
    return res.data
  },

  async getProposals(params?: {
    status?: ProposalStatus | 'ALL'
    q?: string
    page?: number
    per_page?: number
  }): Promise<ApiPaginatedResponse<ApiPurchaseProposal>> {
    const query: Record<string, string | number> = {
      page: params?.page ?? 1,
      per_page: params?.per_page ?? 20,
    }
    if (params?.status && params.status !== 'ALL') query.status = params.status
    if (params?.q && params.q.trim() !== '') query.q = params.q.trim()

    const res = await apiClient.get<ApiPaginatedResponse<ApiPurchaseProposal>>('/admin/proposals', {
      params: query,
    })
    return res.data
  },

  async getAgreements(params?: {
    status?: AgreementStatus | 'ALL'
    q?: string
    page?: number
    per_page?: number
  }): Promise<ApiPaginatedResponse<ApiProcurementAgreement>> {
    const query: Record<string, string | number> = {
      page: params?.page ?? 1,
      per_page: params?.per_page ?? 20,
    }
    if (params?.status && params.status !== 'ALL') query.status = params.status
    if (params?.q && params.q.trim() !== '') query.q = params.q.trim()

    const res = await apiClient.get<ApiPaginatedResponse<ApiProcurementAgreement>>(
      '/admin/agreements',
      { params: query },
    )
    return res.data
  },

  async getModerationLogs(params?: {
    target_type?: AdminModerationTargetType | 'ALL'
    page?: number
    per_page?: number
  }): Promise<ApiPaginatedResponse<AdminModerationLogItem>> {
    const query: Record<string, string | number> = {
      page: params?.page ?? 1,
      per_page: params?.per_page ?? 20,
    }
    if (params?.target_type && params.target_type !== 'ALL') {
      query.target_type = params.target_type
    }

    const res = await apiClient.get<ApiPaginatedResponse<AdminModerationLogItem>>(
      '/admin/moderation-logs',
      { params: query },
    )
    return res.data
  },
}

export default adminPortalService
