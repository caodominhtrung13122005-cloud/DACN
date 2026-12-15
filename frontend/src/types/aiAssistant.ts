import type { CropCategoryKey } from '../features/farming/types'

/**
 * MEKAGREEN — AI Farming Assistant API Contract
 *
 * Endpoints:
 * - POST   /api/farming/ai-assistant
 * - GET    /api/farming/ai-conversations
 * - GET    /api/farming/ai-conversations/{id}
 * - DELETE /api/farming/ai-conversations/{id}
 *
 * Security: No API keys in Frontend; all LLM calls execute server-side in Laravel.
 * Safety Policy: Grounded in verified Southern Vietnam agronomic sources (SOFRI, CLRRI, NAEC).
 * Visual observations are preliminary and never replace direct field inspection.
 */

export interface AiConversationTurnSummary {
  question: string
  summary: string
}

export interface AiCropQuestionRequest {
  cropSlug?: string
  cropName?: string
  categoryKey?: CropCategoryKey | 'other'
  topicKey?: string
  growthStage?: string
  question: string
  imageDataUrl?: string | null
  attachedImageName?: string
  conversationHistory?: AiConversationTurnSummary[]
  conversationId?: number | null
  clientRequestId?: string
  productionAreaId?: number | null
  cropSeasonId?: number | null
  buyerDemandId?: number | null
}

export type SourceContentVerificationStatus =
  | 'verified_original'
  | 'partially_verified'
  | 'unverified_reference'

export interface AiReferenceSource {
  id: string
  title: string
  organization: string
  legalDecisionNo?: string
  url?: string
  sectionRef?: string
  evidenceIds?: string[]
  contentVerificationStatus?: SourceContentVerificationStatus
}

export interface AiCropQuestionResponse {
  requestId: string
  cropName: string
  summary: string
  observedContext?: string[]
  careRecommendations: string[]
  preventionMeasures?: string[]
  safetyDisclaimer: string
  sources: AiReferenceSource[]
  answeredAt: string
  conversationId?: number
  messageId?: number
  conversationTitle?: string
  deduplicated?: boolean
}

export interface AiPaginationMeta {
  currentPage: number
  lastPage: number
  perPage: number
  total: number
  hasMore: boolean
}

export interface AiSavedConversationSummary {
  id: number
  title: string
  cropSlug: string
  cropName: string
  categoryKey: string
  topicKey: string
  messageCount: number
  lastMessageAt: string | null
  createdAt: string | null
  updatedAt: string | null
}

export interface AiSavedMessageItem {
  id: number
  conversationId: number
  clientRequestId: string | null
  question: string
  cropSlug: string
  cropName: string
  categoryKey: string
  topicKey: string
  topicLabel: string
  attachedImageName: string | null
  response: AiCropQuestionResponse
  createdAt: string | null
}

export interface AiConversationListResponse {
  items: AiSavedConversationSummary[]
  meta: AiPaginationMeta
}

export interface AiConversationDetailResponse {
  conversation: AiSavedConversationSummary
  messages: AiSavedMessageItem[]
  meta: AiPaginationMeta
}

export type AiAssistantStatus = 'idle' | 'loading' | 'success' | 'unavailable' | 'error'
