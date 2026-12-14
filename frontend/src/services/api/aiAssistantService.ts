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

export type AiServiceErrorCode =
  | 'DAILY_LIMIT_REACHED'
  | 'RATE_LIMITED'
  | 'OVERLOADED'
  | 'TIMEOUT'
  | 'NETWORK_ERROR'
  | 'UNAVAILABLE'

export class AiRequestAbortedError extends Error {
  constructor() {
    super('Yêu cầu đã được người dùng dừng lại.')
    this.name = 'AiRequestAbortedError'
  }
}

export function isAbortError(err: unknown): boolean {
  if (err instanceof AiRequestAbortedError) return true
  if (axios.isCancel(err)) return true
  if (typeof err === 'object' && err !== null) {
    const candidate = err as { name?: string; code?: string }
    if (
      candidate.name === 'AbortError' ||
      candidate.name === 'CanceledError' ||
      candidate.code === 'ERR_CANCELED'
    ) {
      return true
    }
  }
  return false
}

export class AiServiceUnavailableError extends Error {
  public readonly statusCode?: number
  public readonly errorCode: AiServiceErrorCode
  public readonly retryAllowed: boolean
  public readonly retryAfterSeconds: number | null
  public readonly endpoint = '/api/farming/ai-assistant'

  constructor(
    message: string,
    statusCode?: number,
    options?: {
      errorCode?: AiServiceErrorCode
      retryAllowed?: boolean
      retryAfterSeconds?: number | null
    }
  ) {
    super(message)
    this.name = 'AiServiceUnavailableError'
    this.statusCode = statusCode
    this.errorCode = options?.errorCode ?? 'UNAVAILABLE'
    this.retryAllowed = options?.retryAllowed ?? true
    this.retryAfterSeconds = options?.retryAfterSeconds ?? null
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

async function runWithCsrfRetry<T>(
  fn: () => Promise<T>,
  signal?: AbortSignal
): Promise<T> {
  if (signal?.aborted) {
    throw new AiRequestAbortedError()
  }
  await ensureCsrfCookie(false)
  if (signal?.aborted) {
    throw new AiRequestAbortedError()
  }
  try {
    return await fn()
  } catch (firstErr: unknown) {
    if (signal?.aborted || isAbortError(firstErr)) {
      throw new AiRequestAbortedError()
    }
    if (axios.isAxiosError(firstErr) && firstErr.response?.status === 419) {
      await ensureCsrfCookie(true)
      if (signal?.aborted) {
        throw new AiRequestAbortedError()
      }
      return await fn()
    }
    throw firstErr
  }
}

export interface AskCropQuestionOptions {
  signal?: AbortSignal
}

export const aiAssistantService = {
  /**
   * Send a farmer's crop care / symptom question (with optional image, conversationId & deduplication ID)
   * to the Backend AI endpoint (`POST /api/farming/ai-assistant`).
   * Ensures Sanctum CSRF cookie before stateful POST (retries once on 419, never on Abort).
   * Does NOT fabricate or mock AI responses in production.
   */
  async askCropQuestion(
    payload: AiCropQuestionRequest,
    options?: AskCropQuestionOptions
  ): Promise<AiCropQuestionResponse> {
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
      const response = await runWithCsrfRetry(
        () =>
          apiClient.post<{ data?: AiCropQuestionResponse } & AiCropQuestionResponse>(
            '/farming/ai-assistant',
            requestBody,
            { timeout: MEKA_AI_REQUEST_TIMEOUT_MS, signal: options?.signal }
          ),
        options?.signal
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
      if (options?.signal?.aborted || isAbortError(err)) {
        throw new AiRequestAbortedError()
      }

      if (err instanceof AiServiceUnavailableError) {
        throw err
      }

      if (axios.isAxiosError(err)) {
        const status = err.response?.status
        const body = err.response?.data as
          | {
              message?: string
              error_code?: AiServiceErrorCode
              retry_allowed?: boolean
              retry_after_seconds?: number
            }
          | undefined
        const serverMessage = body?.message
        const serverErrorCode = body?.error_code
        const serverRetryAllowed =
          typeof body?.retry_allowed === 'boolean' ? body.retry_allowed : undefined
        const headerRetryRaw = err.response?.headers?.['retry-after']
        const parsedHeaderRetry =
          typeof headerRetryRaw === 'string' && /^\d+$/.test(headerRetryRaw.trim())
            ? Number.parseInt(headerRetryRaw.trim(), 10)
            : null
        const serverRetryAfter =
          typeof body?.retry_after_seconds === 'number' && body.retry_after_seconds > 0
            ? body.retry_after_seconds
            : parsedHeaderRetry && parsedHeaderRetry > 0
              ? parsedHeaderRetry
              : null

        if (status === 429) {
          const isDailyLimit =
            serverErrorCode === 'DAILY_LIMIT_REACHED' ||
            serverRetryAllowed === false ||
            Boolean(serverMessage && serverMessage.includes('trong ngày'))
          throw new AiServiceUnavailableError(
            serverMessage ||
              (isDailyLimit
                ? 'Meka AI đã dùng hết lượt hỗ trợ miễn phí trong ngày hôm nay. Bạn vẫn có thể sử dụng Giải pháp canh tác và Công cụ nông vụ bình thường; vui lòng quay lại khi lượt hỗ trợ trong ngày được cấp mới.'
                : 'Meka AI đang có nhiều lượt hỏi cùng lúc. Vui lòng chờ một lát rồi thử lại.'),
            429,
            {
              errorCode: isDailyLimit ? 'DAILY_LIMIT_REACHED' : 'RATE_LIMITED',
              retryAllowed: serverRetryAllowed ?? !isDailyLimit,
              retryAfterSeconds: isDailyLimit ? null : serverRetryAfter,
            }
          )
        }

        if (status === 404 || status === 501 || status === 503) {
          throw new AiServiceUnavailableError(
            serverMessage ||
              'Meka AI hiện đang tạm bận do lượng truy cập tăng cao. Vui lòng thử lại sau ít phút.',
            status,
            {
              errorCode: serverErrorCode ?? 'OVERLOADED',
              retryAllowed: serverRetryAllowed ?? true,
              retryAfterSeconds: serverRetryAfter,
            }
          )
        }

        if (status === 504 || err.code === 'ECONNABORTED') {
          throw new AiServiceUnavailableError(
            serverMessage || 'Meka AI phản hồi lâu hơn bình thường. Vui lòng thử lại sau ít phút.',
            status ?? 504,
            {
              errorCode: 'TIMEOUT',
              retryAllowed: serverRetryAllowed ?? true,
              retryAfterSeconds: serverRetryAfter,
            }
          )
        }

        if (status === 419) {
          throw new Error(
            'Phiên bảo mật đã hết hạn. Vui lòng bấm Thử lại để làm mới kết nối.'
          )
        }

        if (status === 422) {
          throw new Error(
            serverMessage || 'Thông tin câu hỏi hoặc ảnh đính kèm chưa hợp lệ. Vui lòng kiểm tra lại.'
          )
        }

        if (!err.response || status === 502) {
          throw new AiServiceUnavailableError(
            serverMessage ||
              'Không thể kết nối tới Meka AI lúc này. Vui lòng kiểm tra đường truyền mạng và thử lại.',
            status ?? 0,
            {
              errorCode: 'NETWORK_ERROR',
              retryAllowed: true,
              retryAfterSeconds: serverRetryAfter,
            }
          )
        }

        throw new Error(
          serverMessage || 'Meka AI hiện đang tạm gián đoạn. Vui lòng thử lại sau ít phút.'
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
