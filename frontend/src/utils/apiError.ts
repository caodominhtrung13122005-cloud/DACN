export function parseApiValidationError(
  err: unknown,
  fallbackMessage = 'Không thể thực hiện thao tác. Vui lòng kiểm tra lại dữ liệu.',
): {
  fieldErrors: Record<string, string>
  message: string
} {
  if (err && typeof err === 'object' && 'response' in err) {
    const axiosErr = err as {
      response?: {
        status?: number
        data?: { message?: string; errors?: Record<string, string[]> }
      }
    }
    const fieldErrors: Record<string, string> = {}
    const serverErrors = axiosErr.response?.data?.errors
    if (serverErrors) {
      for (const [key, msgs] of Object.entries(serverErrors)) {
        if (msgs && msgs.length > 0) {
          fieldErrors[key] = msgs[0]
        }
      }
    }
    const status = axiosErr.response?.status
    const rawMessage = axiosErr.response?.data?.message

    if (status === 429) {
      const clean429Message =
        rawMessage && rawMessage !== 'Too Many Attempts.'
          ? rawMessage
          : 'Bạn thao tác quá nhanh, hệ thống tạm giới hạn yêu cầu. Vui lòng thử lại sau ít giây.'
      return {
        fieldErrors,
        message: clean429Message,
      }
    }

    return {
      fieldErrors,
      message: rawMessage || fallbackMessage,
    }
  }

  return {
    fieldErrors: {},
    message: 'Lỗi kết nối máy chủ. Vui lòng kiểm tra lại đường truyền.',
  }
}

export function formatKgValue(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return 'Chưa xác định'
  const num = Number(value)
  if (!Number.isFinite(num)) return String(value)
  return `${num.toLocaleString('vi-VN', { maximumFractionDigits: 2 })} kg`
}

export function formatNumericDraft(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return ''
  const raw = String(value).trim()
  if (!raw) return ''
  const num = Number(raw)
  if (!Number.isFinite(num)) return raw
  return String(num)
}

export interface QuantityValidationOptions {
  required?: boolean
  fieldLabel?: string
  requiredMessage?: string
  min?: number
  minMessage?: string
  max?: number
  maxMessage?: string
}

export interface QuantityValidationResult {
  valid: boolean
  normalized: string | null
  numericValue: number | null
  error: string | null
}

/**
 * Validates positive decimal quantity inputs (kg) without relying on fragile HTML
 * `<input type="number">` quirks (which silently accept `e`/`E`/`+`/`-` and return `""`).
 * Accepts integers and decimals up to 2 fractional digits (dot or single decimal comma).
 */
export function validatePositiveQuantityKg(
  rawValue: string,
  options: QuantityValidationOptions = {},
): QuantityValidationResult {
  const {
    required = true,
    fieldLabel = 'Sản lượng',
    requiredMessage,
    min,
    minMessage,
    max = 9999999999.99,
    maxMessage,
  } = options

  const trimmed = rawValue.trim()
  if (!trimmed) {
    if (required) {
      return {
        valid: false,
        normalized: null,
        numericValue: null,
        error: requiredMessage || `Vui lòng nhập ${fieldLabel.toLowerCase()} (kg).`,
      }
    }
    return { valid: true, normalized: null, numericValue: null, error: null }
  }

  if (trimmed.startsWith('-')) {
    return {
      valid: false,
      normalized: null,
      numericValue: null,
      error: `${fieldLabel} phải lớn hơn 0 kg (không nhập số âm).`,
    }
  }

  // Reject letters, scientific notation (e.g. 1e5), spaces, or symbols
  if (!/^[0-9.,]+$/.test(trimmed)) {
    return {
      valid: false,
      normalized: null,
      numericValue: null,
      error: `${fieldLabel} chỉ được nhập chữ số hợp lệ (ví dụ: 1500 hoặc 1500.5).`,
    }
  }

  // Allow a single Vietnamese decimal comma (e.g. 1250,5 -> 1250.5) when there is no dot
  let normalized = trimmed
  if (trimmed.includes(',') && !trimmed.includes('.')) {
    const parts = trimmed.split(',')
    if (parts.length !== 2) {
      return {
        valid: false,
        normalized: null,
        numericValue: null,
        error: `${fieldLabel} không đúng định dạng số. Không dùng dấu phân cách hàng nghìn (ví dụ: 1500 hoặc 1500.5).`,
      }
    }
    if (parts[1].length > 2) {
      return {
        valid: false,
        normalized: null,
        numericValue: null,
        error: 'Chỉ chấp nhận tối đa 2 chữ số thập phân (không dùng dấu phẩy phân cách hàng nghìn).',
      }
    }
    normalized = `${parts[0]}.${parts[1]}`
  } else if (trimmed.includes(',') && trimmed.includes('.')) {
    return {
      valid: false,
      normalized: null,
      numericValue: null,
      error: `${fieldLabel} không đúng định dạng số. Chỉ nhập chữ số và tối đa một dấu chấm thập phân (ví dụ: 1500.5).`,
    }
  }

  if (/^\d+\.\d{3,}$/.test(normalized)) {
    return {
      valid: false,
      normalized: null,
      numericValue: null,
      error: 'Chỉ chấp nhận tối đa 2 chữ số thập phân (không dùng dấu chấm phân cách hàng nghìn).',
    }
  }

  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    return {
      valid: false,
      normalized: null,
      numericValue: null,
      error: `${fieldLabel} không đúng định dạng số (ví dụ: 1500 hoặc 1500.5).`,
    }
  }

  const num = Number(normalized)
  if (!Number.isFinite(num) || num <= 0) {
    return {
      valid: false,
      normalized: null,
      numericValue: null,
      error: `${fieldLabel} phải lớn hơn 0 kg.`,
    }
  }

  if (min !== undefined && Number.isFinite(min) && num < min) {
    return {
      valid: false,
      normalized: null,
      numericValue: null,
      error: minMessage || `${fieldLabel} không được nhỏ hơn ${formatKgValue(min)}.`,
    }
  }

  if (max !== undefined && Number.isFinite(max) && num > max) {
    return {
      valid: false,
      normalized: null,
      numericValue: null,
      error: maxMessage || `${fieldLabel} vượt quá giới hạn cho phép.`,
    }
  }

  return {
    valid: true,
    normalized,
    numericValue: num,
    error: null,
  }
}
