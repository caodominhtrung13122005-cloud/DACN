import { apiClient, ensureCsrfCookie } from './client'
import type { ApiPaginatedResponse } from '../../features/farming/types/apiContract'
import type {
  AgreementStatus,
  ApiAgreementContactPayload,
  ApiContactAccessLog,
  ApiProcurementAgreement,
  ApiPurchaseProposal,
  ContactChannelType,
  CreateFarmerProposalPayload,
  CreatePurchaseProposalPayload,
  ProposalInitiator,
  ProposalStatus,
} from '../../types/connectionCore'

export const connectionCoreService = {
  // ---- Farmer Proposals (Role: FARMER) ----
  async getFarmerProposals(params?: {
    status?: ProposalStatus | 'ALL'
    listing_id?: number
    initiated_by?: ProposalInitiator | 'ALL'
    page?: number
    per_page?: number
  }): Promise<ApiPaginatedResponse<ApiPurchaseProposal>> {
    const query: Record<string, string | number> = {
      page: params?.page ?? 1,
      per_page: params?.per_page ?? 30,
    }
    if (params?.status && params.status !== 'ALL') {
      query.status = params.status
    }
    if (params?.listing_id) {
      query.listing_id = params.listing_id
    }
    if (params?.initiated_by && params.initiated_by !== 'ALL') {
      query.initiated_by = params.initiated_by
    }

    const res = await apiClient.get<ApiPaginatedResponse<ApiPurchaseProposal>>(
      '/farmer/proposals',
      { params: query },
    )
    return res.data
  },

  async createFarmerProposal(
    payload: CreateFarmerProposalPayload,
  ): Promise<{ message: string; data: ApiPurchaseProposal }> {
    await ensureCsrfCookie()
    const res = await apiClient.post<{ message: string; data: ApiPurchaseProposal }>(
      '/farmer/proposals',
      payload,
    )
    return res.data
  },

  async withdrawFarmerProposal(
    id: number | string,
    reason?: string,
  ): Promise<{ message: string; data: ApiPurchaseProposal }> {
    await ensureCsrfCookie()
    const res = await apiClient.post<{ message: string; data: ApiPurchaseProposal }>(
      `/farmer/proposals/${id}/withdraw`,
      reason && reason.trim() !== '' ? { reason: reason.trim() } : {},
    )
    return res.data
  },

  async getFarmerProposal(id: number | string): Promise<ApiPurchaseProposal> {
    const res = await apiClient.get<{ data: ApiPurchaseProposal }>(`/farmer/proposals/${id}`)
    return res.data.data
  },

  async acceptFarmerProposal(id: number | string): Promise<{
    message: string
    data: ApiPurchaseProposal
    agreement: ApiProcurementAgreement
  }> {
    await ensureCsrfCookie()
    const res = await apiClient.post<{
      message: string
      data: ApiPurchaseProposal
      agreement: ApiProcurementAgreement
    }>(`/farmer/proposals/${id}/accept`, {})
    return res.data
  },

  async rejectFarmerProposal(
    id: number | string,
    reason: string,
  ): Promise<{ message: string; data: ApiPurchaseProposal }> {
    await ensureCsrfCookie()
    const res = await apiClient.post<{ message: string; data: ApiPurchaseProposal }>(
      `/farmer/proposals/${id}/reject`,
      { reason },
    )
    return res.data
  },

  // ---- Farmer Agreements (Role: FARMER) ----
  async getFarmerAgreements(params?: {
    status?: AgreementStatus | 'ALL'
    listing_id?: number
    page?: number
    per_page?: number
  }): Promise<ApiPaginatedResponse<ApiProcurementAgreement>> {
    const query: Record<string, string | number> = {
      page: params?.page ?? 1,
      per_page: params?.per_page ?? 30,
    }
    if (params?.status && params.status !== 'ALL') {
      query.status = params.status
    }
    if (params?.listing_id) {
      query.listing_id = params.listing_id
    }

    const res = await apiClient.get<ApiPaginatedResponse<ApiProcurementAgreement>>(
      '/farmer/agreements',
      { params: query },
    )
    return res.data
  },

  // ---- Buyer Proposals & Agreements (Role: BUYER) ----
  async getBuyerProposals(params?: {
    status?: ProposalStatus | 'ALL'
    listing_id?: number
    initiated_by?: ProposalInitiator | 'ALL'
    page?: number
    per_page?: number
  }): Promise<ApiPaginatedResponse<ApiPurchaseProposal>> {
    const query: Record<string, string | number> = {
      page: params?.page ?? 1,
      per_page: params?.per_page ?? 30,
    }
    if (params?.status && params.status !== 'ALL') {
      query.status = params.status
    }
    if (params?.listing_id) {
      query.listing_id = params.listing_id
    }
    if (params?.initiated_by && params.initiated_by !== 'ALL') {
      query.initiated_by = params.initiated_by
    }

    const res = await apiClient.get<ApiPaginatedResponse<ApiPurchaseProposal>>(
      '/buyer/proposals',
      { params: query },
    )
    return res.data
  },

  async acceptBuyerProposal(id: number | string): Promise<{
    message: string
    data: ApiPurchaseProposal
    agreement: ApiProcurementAgreement
  }> {
    await ensureCsrfCookie()
    const res = await apiClient.post<{
      message: string
      data: ApiPurchaseProposal
      agreement: ApiProcurementAgreement
    }>(`/buyer/proposals/${id}/accept`, {})
    return res.data
  },

  async rejectBuyerProposal(
    id: number | string,
    reason: string,
  ): Promise<{ message: string; data: ApiPurchaseProposal }> {
    await ensureCsrfCookie()
    const res = await apiClient.post<{ message: string; data: ApiPurchaseProposal }>(
      `/buyer/proposals/${id}/reject`,
      { reason },
    )
    return res.data
  },

  async getBuyerProposal(id: number | string): Promise<ApiPurchaseProposal> {
    const res = await apiClient.get<{ data: ApiPurchaseProposal }>(`/buyer/proposals/${id}`)
    return res.data.data
  },

  async createBuyerProposal(
    payload: CreatePurchaseProposalPayload,
  ): Promise<{ message: string; data: ApiPurchaseProposal }> {
    await ensureCsrfCookie()
    const res = await apiClient.post<{ message: string; data: ApiPurchaseProposal }>(
      '/buyer/proposals',
      payload,
    )
    return res.data
  },

  async withdrawBuyerProposal(
    id: number | string,
    reason?: string,
  ): Promise<{ message: string; data: ApiPurchaseProposal }> {
    await ensureCsrfCookie()
    const res = await apiClient.post<{ message: string; data: ApiPurchaseProposal }>(
      `/buyer/proposals/${id}/withdraw`,
      reason && reason.trim() !== '' ? { reason: reason.trim() } : {},
    )
    return res.data
  },

  async getBuyerAgreements(params?: {
    status?: AgreementStatus | 'ALL'
    listing_id?: number
    page?: number
    per_page?: number
  }): Promise<ApiPaginatedResponse<ApiProcurementAgreement>> {
    const query: Record<string, string | number> = {
      page: params?.page ?? 1,
      per_page: params?.per_page ?? 30,
    }
    if (params?.status && params.status !== 'ALL') {
      query.status = params.status
    }
    if (params?.listing_id) {
      query.listing_id = params.listing_id
    }

    const res = await apiClient.get<ApiPaginatedResponse<ApiProcurementAgreement>>(
      '/buyer/agreements',
      { params: query },
    )
    return res.data
  },

  // ---- Shared Agreement Actions & Controlled Contact Access ----
  async getAgreement(id: number | string): Promise<ApiProcurementAgreement> {
    const res = await apiClient.get<{ data: ApiProcurementAgreement }>(`/agreements/${id}`)
    return res.data.data
  },

  async confirmAgreement(id: number | string): Promise<{
    message: string
    fully_confirmed: boolean
    expired_proposals_count: number
    data: ApiProcurementAgreement
  }> {
    await ensureCsrfCookie()
    const res = await apiClient.post<{
      message: string
      fully_confirmed: boolean
      expired_proposals_count: number
      data: ApiProcurementAgreement
    }>(`/agreements/${id}/confirm`, {})
    return res.data
  },

  async cancelAgreement(
    id: number | string,
    payload: { cancellation_reason: string; cancellation_note?: string | null },
  ): Promise<{ message: string; data: ApiProcurementAgreement }> {
    await ensureCsrfCookie()
    const res = await apiClient.post<{ message: string; data: ApiProcurementAgreement }>(
      `/agreements/${id}/cancel`,
      payload,
    )
    return res.data
  },

  async completeAgreement(id: number | string): Promise<{
    message: string
    fully_completed: boolean
    data: ApiProcurementAgreement
  }> {
    await ensureCsrfCookie()
    const res = await apiClient.post<{
      message: string
      fully_completed: boolean
      data: ApiProcurementAgreement
    }>(`/agreements/${id}/complete`, {})
    return res.data
  },

  async accessAgreementContact(
    id: number | string,
    contactType?: ContactChannelType,
  ): Promise<{ message: string; data: ApiAgreementContactPayload }> {
    await ensureCsrfCookie()
    const res = await apiClient.post<{ message: string; data: ApiAgreementContactPayload }>(
      `/agreements/${id}/contact-access`,
      contactType ? { contact_type: contactType } : {},
    )
    return res.data
  },

  async getAgreementContactLogs(
    id: number | string,
    params?: { page?: number; per_page?: number },
  ): Promise<ApiPaginatedResponse<ApiContactAccessLog>> {
    const res = await apiClient.get<ApiPaginatedResponse<ApiContactAccessLog>>(
      `/agreements/${id}/contact-access-logs`,
      {
        params: {
          page: params?.page ?? 1,
          per_page: params?.per_page ?? 20,
        },
      },
    )
    return res.data
  },
}

export default connectionCoreService
