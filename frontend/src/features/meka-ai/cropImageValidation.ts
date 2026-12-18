export const MEKA_AI_MAX_IMAGE_BYTES = 4 * 1024 * 1024
export const MEKA_AI_ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
] as const

export const VALID_IMAGE_DATA_URL_REGEX = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i
const IMAGE_DECODE_TIMEOUT_MS = 8000
const INVALID_IMAGE_CONTENT_MESSAGE =
  'Tệp không phải hình ảnh hợp lệ hoặc ảnh bị lỗi. Vui lòng chọn ảnh JPG, PNG hoặc WebP nguyên vẹn.'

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

export function verifyBrowserImageDecodable(file: File): Promise<void> {
  if (
    typeof Image === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function' ||
    typeof URL.revokeObjectURL !== 'function'
  ) {
    return Promise.resolve()
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const img = new Image()
    let settled = false
    let timerId: ReturnType<typeof setTimeout> | null = null

    const cleanup = () => {
      if (timerId !== null) {
        clearTimeout(timerId)
        timerId = null
      }
      img.onload = null
      img.onerror = null
      URL.revokeObjectURL(objectUrl)
    }

    const finishOk = () => {
      if (settled) return
      settled = true
      const validDimensions = img.naturalWidth > 0 && img.naturalHeight > 0
      cleanup()
      if (!validDimensions) {
        reject(new Error(INVALID_IMAGE_CONTENT_MESSAGE))
        return
      }
      resolve()
    }

    const finishError = () => {
      if (settled) return
      settled = true
      cleanup()
      reject(new Error(INVALID_IMAGE_CONTENT_MESSAGE))
    }

    timerId = setTimeout(finishError, IMAGE_DECODE_TIMEOUT_MS)
    img.onload = finishOk
    img.onerror = finishError
    img.src = objectUrl
  })
}

export async function encodeCropImageToDataUrl(file: File): Promise<string> {
  const validationError = validateCropImageFile(file)
  if (validationError) {
    throw new Error(validationError)
  }

  await verifyBrowserImageDecodable(file)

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

export interface ClipboardItemLike {
  kind?: string
  type?: string
  getAsFile?: () => File | null
}

export interface ClipboardDataLike {
  items?: ArrayLike<ClipboardItemLike> | null
  files?: ArrayLike<File> | null
}

const IMAGE_EXTENSION_REGEX = /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif|svg)$/i

function isImageMimeOrExtension(mime?: string, name?: string): boolean {
  const normalizedMime = (mime || '').toLowerCase().trim()
  if (normalizedMime.startsWith('image/')) {
    return true
  }
  return IMAGE_EXTENSION_REGEX.test((name || '').trim())
}

/**
 * Extracts the first image File from a native browser ClipboardEvent (`clipboardData.items` or `files`).
 * Supports Windows Snipping Tool (Win+Shift+S), browser "Copy image", and OS file copy-paste.
 * Returns `null` for plain text / HTML-only pastes so normal Ctrl+V text editing is never intercepted.
 */
export function extractImageFileFromClipboardData(
  clipboardData: ClipboardDataLike | null | undefined
): File | null {
  if (!clipboardData) return null

  const items = clipboardData.items
  if (items && items.length > 0) {
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i]
      if (!item || item.kind !== 'file' || typeof item.getAsFile !== 'function') {
        continue
      }
      const file = item.getAsFile()
      if (file && isImageMimeOrExtension(item.type || file.type, file.name)) {
        return file
      }
    }
  }

  const files = clipboardData.files
  if (files && files.length > 0) {
    for (let i = 0; i < files.length; i += 1) {
      const file = files[i]
      if (file && isImageMimeOrExtension(file.type, file.name)) {
        return file
      }
    }
  }

  return null
}

/**
 * Generates a readable fallback filename for raw clipboard screenshots (e.g. Win+Shift+S)
 * that arrive with an empty filename or generic `image.png`.
 */
export function resolvePastedImageName(file: Pick<File, 'name' | 'type'>): string {
  const trimmed = (file.name || '').trim()
  if (trimmed !== '' && trimmed.toLowerCase() !== 'image.png') {
    return trimmed
  }

  const mime = (file.type || '').toLowerCase()
  const ext =
    mime === 'image/jpeg' || mime === 'image/jpg'
      ? 'jpg'
      : mime === 'image/webp'
        ? 'webp'
        : 'png'

  return `anh-dan-clipboard.${ext}`
}
