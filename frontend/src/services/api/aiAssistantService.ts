import axios from 'axios'
import { apiClient, ensureCsrfCookie } from './client'
import type {
  AiConversationDetailResponse,
  AiConversationListResponse,
  AiConversationTurnSummary,
  AiCropQuestionRequest,
  AiCropQuestionResponse,
  AiPaginationMeta,
  AiSavedConversationSummary,
  AiSavedMessageItem,
} from '../../types/aiAssistant'

export const MEKA_AI_MAX_IMAGE_BYTES = 4 * 1024 * 1024
export const MEKA_AI_ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
] as const
export const MEKA_AI_MAX_HISTORY_TURNS = 6
export const MEKA_AI_MAX_HISTORY_CHARS = 400
export const MEKA_AI_MAX_QUESTION_CHARS = 1500
export const MEKA_AI_REQUEST_TIMEOUT_MS = 45000

const VALID_IMAGE_DATA_URL_REGEX = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i

export class AiServiceUnavailableError extends Error {
  public readonly statusCode?: number
  public readonly endpoint = '/api/farming/ai-assistant'

  constructor(message: string, statusCode?: number) {
    super(message)
    this.name = 'AiServiceUnavailableError'
    this.statusCode = statusCode
  }
}

export function createClientRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `req_${crypto.randomUUID().replace(/-/g, '')}`
  }
  return `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`
}

function truncateHistoryField(value: string, maxChars: number): string {
  const trimmed = value.trim()
  if (trimmed.length <= maxChars) return trimmed
  return `${trimmed.slice(0, maxChars).trimEnd()}...`
}

function sanitizeConversationHistory(
  history?: AiConversationTurnSummary[]
): AiConversationTurnSummary[] {
  if (!Array.isArray(history) || history.length === 0) return []

  return history
    .slice(-MEKA_AI_MAX_HISTORY_TURNS)
    .map((turn) => ({
      question: truncateHistoryField(String(turn?.question ?? ''), MEKA_AI_MAX_HISTORY_CHARS),
      summary: truncateHistoryField(String(turn?.summary ?? ''), MEKA_AI_MAX_HISTORY_CHARS),
    }))
    .filter((turn) => turn.question !== '' || turn.summary !== '')
}

export function validateCropImageFile(file: File): string | null {
  const mime = (file.type || '').toLowerCase()
  const isAllowedType = (MEKA_AI_ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(mime)

  if (!isAllowedType) {
    return 'Định dạng ảnh chưa được hỗ trợ. Vui lòng chọn ảnh JPG, PNG hoặc WebP.'
  }

  if (file.size <= 0) {
    return 'Tệp ảnh bị rỗng hoặc không hợp lệ. Vui lòng chọn ảnh khác.'
  }

  if (file.size > MEKA_AI_MAX_IMAGE_BYTES) {
    return 'Ảnh vượt quá dung lượng tối đa 4 MB. Vui lòng chọn ảnh nhỏ hơn.'
  }

  return null
}

export function encodeCropImageToDataUrl(file: File): Promise<string> {
  const validationError = validateCropImageFile(file)
  if (validationError) {
    return Promise.reject(new Error(validationError))
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result.trim() : ''
      if (!VALID_IMAGE_DATA_URL_REGEX.test(result)) {
        reject(new Error('Không thể đọc dữ liệu ảnh hợp lệ (chỉ hỗ trợ JPG, PNG, WebP).'))
        return
      }
      resolve(result)
    }
    reader.onerror = () => {
      reject(new Error('Không thể đọc tệp ảnh từ thiết bị. Vui lòng thử chọn lại ảnh.'))
    }
    reader.onabort = () => {
      reject(new Error('Quá trình đọc ảnh đã bị hủy.'))
    }
    reader.readAsDataURL(file)
  })
}

async function runWithCsrfRetry<T>(fn: () => Promise<T>): Promise<T> {
  await ensureCsrfCookie(false)
  try {
    return await fn()
  } catch (firstErr: unknown) {
    if (axios.isAxiosError(firstErr) && firstErr.response?.status === 419) {
      await ensureCsrfCookie(true)
      return await fn()
    }
    throw firstErr
  }
}

export const aiAssistantService = {
  /**
   * Send a farmer's crop care / symptom question (with optional image, conversationId & deduplication ID)
   * to the Backend AI endpoint (`POST /api/farming/ai-assistant`).
   * Ensures Sanctum CSRF cookie before stateful POST (retries once on 419).
   * Does NOT fabricate or mock AI responses in production.
   */
  async askCropQuestion(payload: AiCropQuestionRequest): Promise<AiCropQuestionResponse> {
    const trimmedCropName = payload.cropName?.trim() || 'Cây trồng Nam Bộ'
    const trimmedQuestion = payload.question.trim()
    const trimmedImage =
      typeof payload.imageDataUrl === 'string' && VALID_IMAGE_DATA_URL_REGEX.test(payload.imageDataUrl.trim())
        ? payload.imageDataUrl.trim()
        : null
    const boundedHistory = sanitizeConversationHistory(payload.conversationHistory)

    const requestBody: Record<string, unknown> = {
      crop_name: trimmedCropName,
      category_key: payload.categoryKey || 'other',
      growth_stage: payload.growthStage?.trim() || null,
      question: trimmedQuestion,
    }

    if (payload.cropSlug?.trim()) {
      requestBody.crop_slug = payload.cropSlug.trim()
    }
    if (payload.topicKey?.trim()) {
      requestBody.topic_key = payload.topicKey.trim()
    }
    if (payload.attachedImageName?.trim()) {
      requestBody.attached_image_name = payload.attachedImageName.trim()
    }
    if (typeof payload.conversationId === 'number' && payload.conversationId > 0) {
      requestBody.conversation_id = payload.conversationId
    }
    if (payload.clientRequestId?.trim()) {
      requestBody.client_request_id = payload.clientRequestId.trim()
    }
    if (typeof payload.productionAreaId === 'number' && payload.productionAreaId > 0) {
      requestBody.production_area_id = payload.productionAreaId
    }
    if (typeof payload.cropSeasonId === 'number' && payload.cropSeasonId > 0) {
      requestBody.crop_season_id = payload.cropSeasonId
    }
    if (typeof payload.buyerDemandId === 'number' && payload.buyerDemandId > 0) {
      requestBody.buyer_demand_id = payload.buyerDemandId
    }
    if (trimmedImage) {
      requestBody.image_data_url = trimmedImage
    }
    // Only send client conversation_history for Guest / unsaved conversations;
    // Backend ignores client history for authenticated saved conversations.
    if (!requestBody.conversation_id && boundedHistory.length > 0) {
      requestBody.conversation_history = boundedHistory
    }

    try {
      const response = await runWithCsrfRetry(() =>
        apiClient.post<{ data?: AiCropQuestionResponse } & AiCropQuestionResponse>(
          '/farming/ai-assistant',
          requestBody,
          { timeout: MEKA_AI_REQUEST_TIMEOUT_MS }
        )
      )

      const data = response.data?.data ?? response.data
      if (!data || typeof data.summary !== 'string') {
        throw new AiServiceUnavailableError(
          'Phản hồi từ dịch vụ Trợ lý AI chưa đúng định dạng chuẩn.',
          response.status
        )
      }

      return data
    } catch (err: unknown) {
      if (err instanceof AiServiceUnavailableError) {
        throw err
      }

      if (axios.isAxiosError(err)) {
        const status = err.response?.status
        const serverMessage = (err.response?.data as { message?: string } | undefined)?.message

        if (status === 404 || status === 501 || status === 503) {
          throw new AiServiceUnavailableError(
            serverMessage ||
              'Dịch vụ Trợ lý AI canh tác hiện đang chờ kết nối API từ máy chủ (POST /api/farming/ai-assistant).',
            status
          )
        }

        if (status === 419) {
          throw new Error(
            'Phiên bảo mật (CSRF) đã hết hạn. Vui lòng bấm Thử lại để làm mới kết nối.'
          )
        }

        if (status === 422) {
          throw new Error(
            serverMessage || 'Thông tin câu hỏi hoặc ảnh đính kèm chưa hợp lệ. Vui lòng kiểm tra lại.'
          )
        }

        if (status === 429) {
          throw new Error(
            serverMessage || 'Bạn đã gửi quá nhiều câu hỏi trong thời gian ngắn. Vui lòng thử lại sau ít phút.'
          )
        }

        if (err.code === 'ECONNABORTED') {
          throw new Error(
            'Meka AI đang xử lý lâu hơn dự kiến (quá thời gian chờ). Vui lòng bấm Thử lại sau giây lát.'
          )
        }

        if (!err.response) {
          throw new AiServiceUnavailableError(
            'Không thể kết nối tới dịch vụ Trợ lý AI trên máy chủ. Vui lòng thử lại khi dịch vụ sẵn sàng.'
          )
        }

        throw new Error(
          serverMessage || 'Máy chủ đang gặp sự cố khi xử lý câu hỏi. Vui lòng thử lại sau.'
        )
      }

      throw new Error('Không thể xử lý yêu cầu lúc này. Vui lòng thử lại.')
    }
  },

  /**
   * List paginated saved conversations for the active authenticated user.
   */
  async listConversations(page = 1, perPage = 20): Promise<AiConversationListResponse> {
    const response = await apiClient.get<{
      data?: AiSavedConversationSummary[]
      meta?: AiPaginationMeta
    }>('/farming/ai-conversations', {
      params: { page, per_page: perPage },
    })

    const items = Array.isArray(response.data?.data) ? response.data.data : []
    const meta: AiPaginationMeta = response.data?.meta ?? {
      currentPage: page,
      lastPage: 1,
      perPage,
      total: items.length,
      hasMore: false,
    }

    return { items, meta }
  },

  /**
   * Fetch a single saved conversation with paginated messages for the active authenticated user.
   */
  async getConversation(
    conversationId: number,
    page = 1,
    perPage = 50
  ): Promise<AiConversationDetailResponse> {
    const response = await apiClient.get<{
      data?: {
        conversation: AiSavedConversationSummary
        messages: AiSavedMessageItem[]
      }
      meta?: AiPaginationMeta
    }>(`/farming/ai-conversations/${conversationId}`, {
      params: { page, per_page: perPage },
    })

    const payload = response.data?.data
    if (!payload || !payload.conversation) {
      throw new Error('Không thể tải chi tiết hội thoại đã lưu.')
    }

    const messages = Array.isArray(payload.messages) ? payload.messages : []
    const meta: AiPaginationMeta = response.data?.meta ?? {
      currentPage: page,
      lastPage: 1,
      perPage,
      total: messages.length,
      hasMore: false,
    }

    return {
      conversation: payload.conversation,
      messages,
      meta,
    }
  },

  /**
   * Delete a saved conversation owned by the active authenticated user.
   */
  async deleteConversation(conversationId: number): Promise<void> {
    await runWithCsrfRetry(() =>
      apiClient.delete(`/farming/ai-conversations/${conversationId}`)
    )
  },
}

export default aiAssistantService
