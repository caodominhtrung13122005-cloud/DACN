import { apiClient, ensureCsrfCookie } from './client'

export type AiKnowledgeSourceStatus = 'draft' | 'verified' | 'archived'
export type AiKnowledgeChunkStatus = 'draft' | 'source_checked' | 'verified' | 'archived'
export type AiKnowledgeSourceTier =
  | 'legal_decision'
  | 'research_institute'
  | 'extension_center'
  | 'university_reference'

export interface AiKnowledgeTopicMeta {
  key: string
  label: string
}

export interface AiKnowledgeDashboardData {
  sources: {
    total: number
    verified: number
    draft: number
    archived: number
    by_tier: Record<AiKnowledgeSourceTier, number>
  }
  chunks: {
    total: number
    verified_active: number
    verified_all: number
    source_checked: number
    draft: number
    archived: number
    unverified_total: number
  }
  latest_updated_at: string | null
  by_crop: Array<{
    crop_slug: string
    crop_name: string
    total: number
    verified_active: number
    pending_review: number
    archived: number
  }>
  by_topic: Array<{
    topic_key: string
    topic_label: string
    total: number
    verified_active: number
    pending_review: number
  }>
  recent_chunks: Array<{
    id: number
    chunk_code: string
    crop_slug: string
    topic_key: string
    topic_label: string
    title: string
    version: number
    verification_status: AiKnowledgeChunkStatus
    updated_at: string | null
    reviewer_name: string | null
    creator_name: string | null
  }>
  taxonomy: {
    topics: AiKnowledgeTopicMeta[]
  }
}

export interface AiKnowledgeSourceItem {
  id: number
  code: string
  title: string
  author_organization: string | null
  publisher: string | null
  legal_decision_no: string | null
  url: string | null
  scope: string | null
  source_tier: AiKnowledgeSourceTier
  version_label: string | null
  effective_date: string | null
  accessed_at: string | null
  verification_status: AiKnowledgeSourceStatus
  verification_notes: string | null
  verified_by_name: string | null
  verified_at: string | null
  passes_provenance_audit: boolean
  crops_count: number
  chunks_count: number
  verified_chunks_count: number
  crops: Array<{ id: number; slug: string; common_name: string }>
  created_at: string | null
  updated_at: string | null
}

export interface AiKnowledgeSourceDetail extends AiKnowledgeSourceItem {
  supported_topics: string[]
  unsupported_topics: string[]
  document_hash: string | null
  content_hash: string | null
  superseded_by: { id: number; code: string; title: string } | null
  chunks: Array<{
    id: number
    chunk_code: string
    crop_slug: string
    topic_key: string
    topic_label: string
    title: string
    version: number
    verification_status: AiKnowledgeChunkStatus
    is_active: boolean
    updated_at: string | null
  }>
}

export interface AiKnowledgeChunkItem {
  id: number
  chunk_code: string
  crop_id: number | null
  crop_slug: string
  crop_name: string
  category_key: string
  topic_key: string
  topic_label: string
  stage_code: string | null
  region_scope: string
  variety_scope: string | null
  intent_tags: string[]
  title: string
  content: string
  content_length: number
  structured_metrics: Array<Record<string, unknown>>
  knowledge_source_id: number | null
  source_section_ref: string | null
  source: {
    id: number
    code: string
    title: string
    author_organization: string | null
    legal_decision_no: string | null
    verification_status: AiKnowledgeSourceStatus
    source_tier: AiKnowledgeSourceTier
  } | null
  content_hash: string
  version: number
  parent_chunk_id: number | null
  parent_chunk: {
    id: number
    chunk_code: string
    version: number
    verification_status: AiKnowledgeChunkStatus
  } | null
  verification_status: AiKnowledgeChunkStatus
  is_active: boolean
  is_retrieval_eligible: boolean
  priority_weight: number
  creator_name: string | null
  reviewer_name: string | null
  reviewed_at: string | null
  is_content_verified?: boolean
  content_verified_at?: string | null
  content_verified_by?: number | null
  content_verified_by_name?: string | null
  content_verified_excerpt?: string | null
  archived_at: string | null
  created_at: string | null
  updated_at: string | null
  versions_count?: number
}

export interface AiKnowledgeDuplicateMatch {
  id: number
  chunk_code: string
  title: string
  version: number
  verification_status: AiKnowledgeChunkStatus
  similarity?: number
}

export interface AiKnowledgeVersionItem {
  id: number
  chunk_code: string
  version: number
  parent_chunk_id: number | null
  verification_status: AiKnowledgeChunkStatus
  is_active: boolean
  title: string
  content: string
  previous_title: string | null
  previous_content: string | null
  content_hash: string
  source: {
    id: number
    code: string
    title: string
    verification_status: AiKnowledgeSourceStatus
  } | null
  creator_name: string | null
  reviewer_name: string | null
  reviewed_at: string | null
  is_content_verified?: boolean
  content_verified_at?: string | null
  content_verified_by?: number | null
  content_verified_by_name?: string | null
  content_verified_excerpt?: string | null
  archived_at: string | null
  created_at: string | null
  updated_at: string | null
}

export interface AiKnowledgeDryRunResult {
  notice: string
  elapsed_ms: number
  input: {
    question: string
    normalized_query: string
    crop_slug_filter: string | null
    topic_key_filter: string | null
    max_chunks: number
  }
  routing: {
    is_pure_greeting: boolean
    domain: 'agronomy' | 'general'
    rag_requested: boolean
    rag_retrieved: boolean
    coverage_tier: string
    resolved_crop_name: string
    matched_crop_slug: string | null
    intents: string[]
    inferred_topics: string[]
    lexicon_notes: string[]
  }
  applied_filters: {
    retrieval_gate: string
    crop_context_passed: string
    inspector_topic_filter: string | null
    inspector_max_chunks: number
  }
  budget_report: {
    totalBudgetTokens?: number
    slotATokens?: number
    slotBTokens?: number
    slotCTokens?: number
    notesTokens?: number
    usedTokens?: number
    remainingTokens?: number
    slotBSpilloverTokens?: number
    skippedOversizeChunks?: number
    truncatedChunks?: number
  }
  total_retrieved_before_inspector_filter: number
  chunks: Array<{
    evidence_id: string
    chunk_id: number | null
    chunk_code: string
    crop_slug: string
    topic_key: string
    topic_label: string
    title: string
    content: string
    score: number
    slot: string
    tokens: number
    source_section_ref: string
    source: {
      id: string
      title: string
      organization?: string
      legalDecisionNo?: string
      url?: string
      sectionRef?: string
    } | null
    structured_metrics: Array<Record<string, unknown>>
  }>
  sources: Array<{
    id: string
    title: string
    organization?: string
    legalDecisionNo?: string
    url?: string
    sectionRef?: string
  }>
  empty_reason: string | null
}

export interface PaginationMeta {
  current_page: number
  last_page: number
  per_page: number
  total: number
}

export const adminAiKnowledgeService = {
  async getDashboard(): Promise<AiKnowledgeDashboardData> {
    const res = await apiClient.get<{ data: AiKnowledgeDashboardData }>('/admin/ai-knowledge/dashboard')
    return res.data.data
  },

  async listSources(params?: {
    q?: string
    verification_status?: AiKnowledgeSourceStatus | ''
    source_tier?: AiKnowledgeSourceTier | ''
    page?: number
    per_page?: number
  }): Promise<{ data: AiKnowledgeSourceItem[]; meta: PaginationMeta }> {
    const query: Record<string, string | number> = {
      page: params?.page ?? 1,
      per_page: params?.per_page ?? 15,
    }
    if (params?.q?.trim()) query.q = params.q.trim()
    if (params?.verification_status) query.verification_status = params.verification_status
    if (params?.source_tier) query.source_tier = params.source_tier

    const res = await apiClient.get<{ data: AiKnowledgeSourceItem[]; meta: PaginationMeta }>(
      '/admin/ai-knowledge/sources',
      { params: query }
    )
    return { data: res.data.data, meta: res.data.meta }
  },

  async getSourceDetail(id: number): Promise<AiKnowledgeSourceDetail> {
    const res = await apiClient.get<{ data: AiKnowledgeSourceDetail }>(`/admin/ai-knowledge/sources/${id}`)
    return res.data.data
  },

  async reviewSource(
    id: number,
    payload: { action: 'verify' | 'archive' | 'return_to_draft'; reason?: string }
  ): Promise<AiKnowledgeSourceDetail> {
    await ensureCsrfCookie()
    const res = await apiClient.post<{ data: AiKnowledgeSourceDetail }>(
      `/admin/ai-knowledge/sources/${id}/review`,
      payload
    )
    return res.data.data
  },

  async listChunks(params?: {
    q?: string
    crop_slug?: string
    topic_key?: string
    knowledge_source_id?: number | ''
    verification_status?: AiKnowledgeChunkStatus | ''
    page?: number
    per_page?: number
  }): Promise<{ data: AiKnowledgeChunkItem[]; meta: PaginationMeta }> {
    const query: Record<string, string | number> = {
      page: params?.page ?? 1,
      per_page: params?.per_page ?? 15,
    }
    if (params?.q?.trim()) query.q = params.q.trim()
    if (params?.crop_slug) query.crop_slug = params.crop_slug
    if (params?.topic_key) query.topic_key = params.topic_key
    if (params?.knowledge_source_id) query.knowledge_source_id = params.knowledge_source_id
    if (params?.verification_status) query.verification_status = params.verification_status

    const res = await apiClient.get<{ data: AiKnowledgeChunkItem[]; meta: PaginationMeta }>(
      '/admin/ai-knowledge/chunks',
      { params: query }
    )
    return { data: res.data.data, meta: res.data.meta }
  },

  async getChunkDetail(id: number): Promise<AiKnowledgeChunkItem> {
    const res = await apiClient.get<{ data: AiKnowledgeChunkItem }>(`/admin/ai-knowledge/chunks/${id}`)
    return res.data.data
  },

  async checkDuplicates(payload: {
    crop_slug: string
    topic_key: string
    content: string
    exclude_chunk_id?: number
  }): Promise<{
    exact_duplicate: AiKnowledgeDuplicateMatch | null
    near_duplicates: AiKnowledgeDuplicateMatch[]
  }> {
    await ensureCsrfCookie()
    const res = await apiClient.post<{
      data: {
        exact_duplicate: AiKnowledgeDuplicateMatch | null
        near_duplicates: AiKnowledgeDuplicateMatch[]
      }
    }>('/admin/ai-knowledge/chunks/check-duplicates', payload)
    return res.data.data
  },

  async createChunk(payload: {
    crop_slug: string
    topic_key: string
    title: string
    content: string
    region_scope?: string
    variety_scope?: string
    knowledge_source_id?: number | null
    source_section_ref?: string
    priority_weight?: number
  }): Promise<{ data: AiKnowledgeChunkItem; near_duplicates: AiKnowledgeDuplicateMatch[]; message: string }> {
    await ensureCsrfCookie()
    const res = await apiClient.post<{
      data: AiKnowledgeChunkItem
      near_duplicates: AiKnowledgeDuplicateMatch[]
      message: string
    }>('/admin/ai-knowledge/chunks', payload)
    return res.data
  },

  async updateChunk(
    id: number,
    payload: {
      topic_key?: string
      title?: string
      content?: string
      region_scope?: string
      variety_scope?: string
      knowledge_source_id?: number | null
      source_section_ref?: string
      priority_weight?: number
    }
  ): Promise<{
    data: AiKnowledgeChunkItem
    created_new_version: boolean
    near_duplicates: AiKnowledgeDuplicateMatch[]
    message: string
  }> {
    await ensureCsrfCookie()
    const res = await apiClient.put<{
      data: AiKnowledgeChunkItem
      created_new_version: boolean
      near_duplicates: AiKnowledgeDuplicateMatch[]
      message: string
    }>(`/admin/ai-knowledge/chunks/${id}`, payload)
    return res.data
  },

  async reviewChunk(
    id: number,
    payload: {
      action: 'mark_source_checked' | 'verify' | 'request_revision' | 'archive'
      reason?: string
    }
  ): Promise<AiKnowledgeChunkItem> {
    await ensureCsrfCookie()
    const res = await apiClient.post<{ data: AiKnowledgeChunkItem }>(
      `/admin/ai-knowledge/chunks/${id}/review`,
      payload
    )
    return res.data.data
  },

  async verifyChunkContent(
    id: number,
    payload: {
      action: 'verify' | 'unverify'
      source_section_ref?: string
      content_verified_excerpt?: string
      content_verified_by_name?: string
      reason?: string
    }
  ): Promise<{ data: AiKnowledgeChunkItem; message: string }> {
    await ensureCsrfCookie()
    const res = await apiClient.post<{ data: AiKnowledgeChunkItem; message: string }>(
      `/admin/ai-knowledge/chunks/${id}/verify-content`,
      payload
    )
    return res.data
  },

  async getChunkVersions(id: number): Promise<{
    chunk_id: number
    total_versions: number
    versions: AiKnowledgeVersionItem[]
  }> {
    const res = await apiClient.get<{
      data: {
        chunk_id: number
        total_versions: number
        versions: AiKnowledgeVersionItem[]
      }
    }>(`/admin/ai-knowledge/chunks/${id}/versions`)
    return res.data.data
  },

  async restoreChunkVersion(id: number, reason: string): Promise<AiKnowledgeChunkItem> {
    await ensureCsrfCookie()
    const res = await apiClient.post<{ data: AiKnowledgeChunkItem }>(
      `/admin/ai-knowledge/chunks/${id}/restore`,
      { reason }
    )
    return res.data.data
  },

  async dryRun(payload: {
    question: string
    crop_slug?: string
    topic_key?: string
    max_chunks?: number
  }): Promise<AiKnowledgeDryRunResult> {
    await ensureCsrfCookie()
    const res = await apiClient.post<{ data: AiKnowledgeDryRunResult }>(
      '/admin/ai-knowledge/dry-run',
      payload,
      { timeout: 15000 }
    )
    return res.data.data
  },
}
