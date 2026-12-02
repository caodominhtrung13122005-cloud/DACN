import { apiClient, ensureCsrfCookie } from './client'
import type {
  ApiCropCategory,
  ApiCropGrowthStage,
  ApiKnowledgeSource,
  ApiPaginatedResponse,
  ApiPublicCrop,
} from '../../features/farming/types/apiContract'

export type CropAuthoringStatus = 'draft' | 'source_checked' | 'verified'

export interface AdminCropCategoryItem extends ApiCropCategory {
  crops_count: number
  published_crops_count: number
}

export interface AdminKnowledgeSourceItem extends ApiKnowledgeSource {
  id: number
  accessed_at: string | null
  supported_topics: string[]
  unsupported_topics: string[]
  crops_count?: number
  created_at?: string | null
  updated_at?: string | null
}

export interface AdminCropItem {
  id: number
  code: string
  slug: string
  common_name: string
  scientific_name: string | null
  category_id: number
  category?: ApiCropCategory | null
  short_description: string
  soil_requirements: string | null
  climate_requirements: string | null
  regional_suitability: string
  authoring_status: CropAuthoringStatus
  reviewed_by: string | null
  reviewed_at: string | null
  reviewer_organization: string | null
  is_public: boolean
  is_public_eligible: boolean
  publication_approved_by: number | null
  approved_by_name?: string | null
  publication_approved_at: string | null
  publication_notes: string | null
  growth_stages_count?: number
  sources_count?: number
  crop_seasons_count?: number
  growth_stages?: ApiCropGrowthStage[]
  sources?: AdminKnowledgeSourceItem[]
  created_at?: string | null
  updated_at?: string | null
}

export interface AdminCropListSummary {
  total: number
  published: number
  verified_unpublished: number
  source_checked: number
  draft: number
}

export interface AdminCropListResponse extends ApiPaginatedResponse<AdminCropItem> {
  summary?: AdminCropListSummary
}

export interface AdminCropGrowthStageInput {
  stage_code?: string
  stage_name: string
  order_index: number
  approximate_duration_days?: string | null
  description?: string | null
  key_care_tasks?: string[]
  sensitive_issues?: string[]
}

export interface SaveAdminCropPayload {
  common_name: string
  slug?: string
  code?: string
  scientific_name?: string | null
  category_id: number
  short_description: string
  soil_requirements?: string | null
  climate_requirements?: string | null
  regional_suitability?: string | null
  authoring_status?: CropAuthoringStatus
  reviewed_by?: string | null
  reviewed_at?: string | null
  reviewer_organization?: string | null
  is_public?: boolean
  source_verified_confirmed?: boolean
  publication_notes?: string | null
  source_ids: number[]
  growth_stages: AdminCropGrowthStageInput[]
}

export interface CreateKnowledgeSourcePayload {
  code?: string
  title: string
  author_organization: string
  publisher: string
  legal_decision_no?: string | null
  url?: string | null
  accessed_at?: string | null
  scope?: string | null
  supported_topics?: string[]
  unsupported_topics?: string[]
}

export interface PublicCropDetailApiResponse {
  id: number
  code: string
  slug: string
  common_name: string
  scientific_name: string | null
  category?: ApiCropCategory | null
  short_description: string
  soil_requirements: string | null
  climate_requirements: string | null
  regional_suitability: string
  status: 'verified'
  growth_stages: ApiCropGrowthStage[]
  sources: Array<
    ApiKnowledgeSource & {
      accessed_at?: string | null
      supported_topics?: string[]
    }
  >
}

export const cropLibraryService = {
  // ---- Public Crop Library Endpoints (Single Source of Truth = MySQL) ----
  async getPublicCategories(): Promise<ApiCropCategory[]> {
    const res = await apiClient.get<{ data: ApiCropCategory[] }>('/crop-categories')
    return res.data.data || []
  },

  async getPublicCrops(params?: {
    category?: string
    q?: string
    per_page?: number
  }): Promise<ApiPublicCrop[]> {
    const query: Record<string, string | number> = {
      per_page: params?.per_page ?? 50,
    }
    if (params?.category) query.category = params.category
    if (params?.q && params.q.trim() !== '') query.q = params.q.trim()

    const res = await apiClient.get<{ data: ApiPublicCrop[] }>('/crops', { params: query })
    return res.data.data || []
  },

  async getPublicCropDetail(slug: string): Promise<PublicCropDetailApiResponse> {
    const res = await apiClient.get<{ data: PublicCropDetailApiResponse }>(
      `/crops/${encodeURIComponent(slug)}`,
    )
    return res.data.data
  },

  // ---- Admin Crop Library Management Endpoints (Role: ADMIN) ----
  async getAdminCategories(): Promise<AdminCropCategoryItem[]> {
    const res = await apiClient.get<{ data: AdminCropCategoryItem[] }>('/admin/crop-categories')
    return res.data.data || []
  },

  async getAdminKnowledgeSources(q?: string): Promise<AdminKnowledgeSourceItem[]> {
    const res = await apiClient.get<{ data: AdminKnowledgeSourceItem[] }>(
      '/admin/knowledge-sources',
      { params: q && q.trim() ? { q: q.trim() } : undefined },
    )
    return res.data.data || []
  },

  async createKnowledgeSource(
    payload: CreateKnowledgeSourcePayload,
  ): Promise<{ message: string; data: AdminKnowledgeSourceItem }> {
    await ensureCsrfCookie()
    const res = await apiClient.post<{ message: string; data: AdminKnowledgeSourceItem }>(
      '/admin/knowledge-sources',
      payload,
    )
    return res.data
  },

  async updateKnowledgeSource(
    id: number,
    payload: CreateKnowledgeSourcePayload,
  ): Promise<{ message: string; data: AdminKnowledgeSourceItem }> {
    await ensureCsrfCookie()
    const res = await apiClient.put<{ message: string; data: AdminKnowledgeSourceItem }>(
      `/admin/knowledge-sources/${id}`,
      payload,
    )
    return res.data
  },

  async getAdminCrops(params?: {
    category_id?: number | 'ALL'
    authoring_status?: CropAuthoringStatus | 'ALL'
    is_public?: 'ALL' | 'true' | 'false'
    q?: string
    page?: number
    per_page?: number
  }): Promise<AdminCropListResponse> {
    const query: Record<string, string | number> = {
      page: params?.page ?? 1,
      per_page: params?.per_page ?? 20,
    }
    if (params?.category_id && params.category_id !== 'ALL') {
      query.category_id = params.category_id
    }
    if (params?.authoring_status && params.authoring_status !== 'ALL') {
      query.authoring_status = params.authoring_status
    }
    if (params?.is_public && params.is_public !== 'ALL') {
      query.is_public = params.is_public
    }
    if (params?.q && params.q.trim() !== '') {
      query.q = params.q.trim()
    }

    const res = await apiClient.get<AdminCropListResponse>('/admin/crops', { params: query })
    return res.data
  },

  async getAdminCropDetail(id: number): Promise<AdminCropItem> {
    const res = await apiClient.get<{ data: AdminCropItem }>(`/admin/crops/${id}`)
    return res.data.data
  },

  async createAdminCrop(
    payload: SaveAdminCropPayload,
  ): Promise<{ message: string; data: AdminCropItem }> {
    await ensureCsrfCookie()
    const res = await apiClient.post<{ message: string; data: AdminCropItem }>(
      '/admin/crops',
      payload,
    )
    return res.data
  },

  async updateAdminCrop(
    id: number,
    payload: SaveAdminCropPayload,
  ): Promise<{ message: string; data: AdminCropItem }> {
    await ensureCsrfCookie()
    const res = await apiClient.put<{ message: string; data: AdminCropItem }>(
      `/admin/crops/${id}`,
      payload,
    )
    return res.data
  },

  async publishAdminCrop(
    id: number,
    payload: { source_verified_confirmed: boolean; publication_notes?: string },
  ): Promise<{ message: string; data: AdminCropItem }> {
    await ensureCsrfCookie()
    const body: Record<string, string | boolean> = {
      source_verified_confirmed: payload.source_verified_confirmed,
    }
    if (payload.publication_notes && payload.publication_notes.trim() !== '') {
      body.publication_notes = payload.publication_notes.trim()
    }
    const res = await apiClient.post<{ message: string; data: AdminCropItem }>(
      `/admin/crops/${id}/publish`,
      body,
    )
    return res.data
  },

  async unpublishAdminCrop(
    id: number,
    publicationNotes?: string,
  ): Promise<{ message: string; data: AdminCropItem }> {
    await ensureCsrfCookie()
    const res = await apiClient.post<{ message: string; data: AdminCropItem }>(
      `/admin/crops/${id}/unpublish`,
      publicationNotes && publicationNotes.trim() !== ''
        ? { publication_notes: publicationNotes.trim() }
        : {},
    )
    return res.data
  },
}

export default cropLibraryService
