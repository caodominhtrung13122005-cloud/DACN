import { apiClient, ensureCsrfCookie } from './client'

export type ContactSubmissionStatus = 'NEW' | 'IN_PROGRESS' | 'RESOLVED'

export interface PublicContactSubmissionPayload {
  full_name: string
  email: string
  phone: string
  message: string
}

export interface PublicContactSubmissionResult {
  message: string
  data: {
    id: number
    reference_code: string
    full_name: string
    status: ContactSubmissionStatus
    created_at: string | null
  }
}

export interface AdminContactSubmissionItem {
  id: number
  reference_code: string
  full_name: string
  email: string
  phone: string
  message: string
  status: ContactSubmissionStatus
  admin_note: string | null
  handled_by: number | null
  handler: {
    id: number
    full_name: string
    email: string
  } | null
  handled_at: string | null
  created_at: string | null
  updated_at: string | null
}

export interface AdminContactSubmissionListResponse {
  data: AdminContactSubmissionItem[]
  meta: {
    current_page: number
    last_page: number
    per_page: number
    total: number
  }
  summary: {
    total: number
    new_count: number
    in_progress_count: number
    resolved_count: number
  }
}

export const contactSubmissionService = {
  async submitPublic(
    payload: PublicContactSubmissionPayload
  ): Promise<PublicContactSubmissionResult> {
    await ensureCsrfCookie()
    const res = await apiClient.post<PublicContactSubmissionResult>('/contact-submissions', payload)
    return res.data
  },

  async listAdmin(params?: {
    status?: ContactSubmissionStatus | 'ALL'
    search?: string
    page?: number
    per_page?: number
  }): Promise<AdminContactSubmissionListResponse> {
    const res = await apiClient.get<AdminContactSubmissionListResponse>(
      '/admin/contact-submissions',
      {
        params: {
          ...(params?.status && params.status !== 'ALL' ? { status: params.status } : {}),
          ...(params?.search && params.search.trim() !== '' ? { search: params.search.trim() } : {}),
          page: params?.page ?? 1,
          per_page: params?.per_page ?? 20,
        },
      }
    )
    return res.data
  },

  async updateAdmin(
    id: number,
    payload: {
      status: ContactSubmissionStatus
      admin_note?: string | null
    }
  ): Promise<{ message: string; data: AdminContactSubmissionItem }> {
    await ensureCsrfCookie()
    const res = await apiClient.patch<{ message: string; data: AdminContactSubmissionItem }>(
      `/admin/contact-submissions/${id}`,
      payload
    )
    return res.data
  },
}
