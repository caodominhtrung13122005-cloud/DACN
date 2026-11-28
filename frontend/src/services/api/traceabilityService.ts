import axios from 'axios'
import { apiClient } from './client'
import type {
  TraceApiErrorResponse,
  TraceApiSuccessResponse,
  TraceCodeValidationResult,
  TraceServiceLookupResult,
} from '../../types/traceability'

/**
 * Backend Public Traceability API Integration Gate.
 *
 * IMPORTANT (D4.4 Scope Rule):
 * Backend traceability API is developed independently and has NOT yet been confirmed/deployed
 * in `backend/routes/api.php`. Per requirement #3 & #6, Frontend must NOT treat an assumed
 * endpoint as an active official API or simulate fake successful trace records.
 *
 * Once Backend confirms and deploys the public traceability endpoint (e.g. `/trace/{trace_code}`
 * or `/v1/public/trace/{trace_code}`), set `VITE_PUBLIC_TRACE_API_PATH` in `frontend/.env`
 * (for example: `VITE_PUBLIC_TRACE_API_PATH=/trace`) to enable live HTTP lookups without
 * modifying any UI components.
 */
const CONFIRMED_TRACE_API_BASE_PATH: string | null =
  import.meta.env.VITE_PUBLIC_TRACE_API_PATH?.trim() || null

const TRACE_CODE_PATTERN = /^[A-Za-z0-9#_-]+$/
const MIN_TRACE_CODE_LENGTH = 4
const MAX_TRACE_CODE_LENGTH = 32

/**
 * Normalizes raw user input from the lookup box or URL parameter.
 * Strips surrounding whitespace and leading `#` prefix while preserving alphanumeric code characters.
 */
export function normalizeTraceCode(rawInput: string): string {
  const trimmed = rawInput.trim()
  if (!trimmed) return ''
  const withoutLeadingHash = trimmed.replace(/^#+/, '').trim()
  return withoutLeadingHash.toUpperCase()
}

/**
 * Validates a traceability code against format & ERD length constraints (`VARCHAR(32)`).
 */
export function validateTraceCode(rawInput: string): TraceCodeValidationResult {
  const trimmed = rawInput.trim()
  if (!trimmed) {
    return {
      isValid: false,
      normalizedCode: '',
      errorMessage: 'Vui lòng nhập mã truy xuất lô nông sản trước khi tra cứu.',
    }
  }

  if (!TRACE_CODE_PATTERN.test(trimmed)) {
    return {
      isValid: false,
      normalizedCode: trimmed,
      errorMessage:
        'Mã truy xuất chỉ bao gồm chữ cái không dấu, chữ số và ký tự nối (-, _, #), không chứa khoảng trắng ở giữa.',
    }
  }

  const normalizedCode = normalizeTraceCode(trimmed)
  if (normalizedCode.length < MIN_TRACE_CODE_LENGTH) {
    return {
      isValid: false,
      normalizedCode,
      errorMessage: `Mã truy xuất phải có ít nhất ${MIN_TRACE_CODE_LENGTH} ký tự định danh.`,
    }
  }

  if (normalizedCode.length > MAX_TRACE_CODE_LENGTH) {
    return {
      isValid: false,
      normalizedCode,
      errorMessage: `Mã truy xuất tối đa ${MAX_TRACE_CODE_LENGTH} ký tự theo quy chuẩn định danh hệ thống.`,
    }
  }

  return {
    isValid: true,
    normalizedCode,
    errorMessage: null,
  }
}

export const traceabilityService = {
  /**
   * Returns true only when Backend has confirmed & configured the public traceability endpoint.
   */
  isBackendApiConfigured(): boolean {
    return Boolean(CONFIRMED_TRACE_API_BASE_PATH)
  },

  /**
   * Looks up a public agricultural traceability dossier by `trace_code`.
   * Never returns mock/fabricated records.
   */
  async lookupByCode(
    rawInput: string,
    signal?: AbortSignal,
  ): Promise<TraceServiceLookupResult> {
    const validation = validateTraceCode(rawInput)
    if (!validation.isValid) {
      return {
        status: 'error',
        code: validation.normalizedCode,
        errorKind: 'VALIDATION_ERROR',
        message: validation.errorMessage || 'Mã truy xuất không hợp lệ.',
      }
    }

    const { normalizedCode } = validation

    if (!CONFIRMED_TRACE_API_BASE_PATH) {
      return {
        status: 'error',
        code: normalizedCode,
        errorKind: 'SERVICE_NOT_READY',
        message:
          'Tính năng tra cứu trực tuyến hiện chưa sẵn sàng do hệ thống đang chờ kết nối API truy xuất công khai từ phía Backend. Không có dữ liệu mô phỏng nào được hiển thị.',
      }
    }

    try {
      const basePath = CONFIRMED_TRACE_API_BASE_PATH.replace(/\/+$/, '')
      const res = await apiClient.get<TraceApiSuccessResponse>(
        `${basePath}/${encodeURIComponent(normalizedCode)}`,
        { signal },
      )

      if (!res.data?.data) {
        return {
          status: 'empty',
          code: normalizedCode,
          message: `Không tìm thấy hồ sơ truy xuất công khai tương ứng với mã "${normalizedCode}".`,
        }
      }

      return {
        status: 'success',
        code: normalizedCode,
        record: res.data.data,
      }
    } catch (error) {
      if (axios.isAxiosError<TraceApiErrorResponse>(error)) {
        const status = error.response?.status
        const serverMessage = error.response?.data?.message

        if (status === 404 || status === 410) {
          return {
            status: 'empty',
            code: normalizedCode,
            message:
              serverMessage ||
              `Không tìm thấy hồ sơ truy xuất công khai tương ứng với mã "${normalizedCode}".`,
          }
        }

        if (status === 422) {
          return {
            status: 'error',
            code: normalizedCode,
            errorKind: 'VALIDATION_ERROR',
            message: serverMessage || 'Định dạng mã truy xuất chưa đúng quy chuẩn hệ thống.',
          }
        }

        if (status === 429) {
          return {
            status: 'error',
            code: normalizedCode,
            errorKind: 'RATE_LIMITED',
            message:
              serverMessage ||
              'Bạn đã gửi quá nhiều yêu cầu tra cứu liên tiếp. Vui lòng thử lại sau ít phút.',
          }
        }

        if (!error.response) {
          return {
            status: 'error',
            code: normalizedCode,
            errorKind: 'NETWORK_ERROR',
            message:
              'Không thể kết nối đến máy chủ truy xuất MEKAGREEN. Vui lòng kiểm tra kết nối mạng và thử lại.',
          }
        }

        return {
          status: 'error',
          code: normalizedCode,
          errorKind: 'SERVER_ERROR',
          message:
            serverMessage ||
            'Hệ thống truy xuất đang tạm gián đoạn xử lý. Vui lòng thử lại sau.',
        }
      }

      return {
        status: 'error',
        code: normalizedCode,
        errorKind: 'SERVER_ERROR',
        message: 'Đã xảy ra lỗi không xác định trong quá trình tra cứu mã truy xuất.',
      }
    }
  },
}

export default traceabilityService

