import axios from 'axios'

export const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:8000'
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || `${BACKEND_URL}/api`

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  withCredentials: true,
  xsrfCookieName: 'XSRF-TOKEN',
  xsrfHeaderName: 'X-XSRF-TOKEN',
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
})

/**
 * Helper to extract cookie value from document.cookie by name.
 */
function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null
  const value = `; ${document.cookie}`
  const parts = value.split(`; ${name}=`)
  if (parts.length === 2) {
    const raw = parts.pop()?.split(';').shift()
    return raw ? decodeURIComponent(raw) : null
  }
  return null
}

export const AUTH_SUSPENDED_EVENT = 'mekagreen:account-suspended'
export const AUTH_SUSPENDED_NOTICE_KEY = 'mekagreen_suspended_notice'

// Ensure X-XSRF-TOKEN is explicitly set for cross-port requests (localhost:5173 -> localhost:8000)
apiClient.interceptors.request.use((config) => {
  const token = getCookie('XSRF-TOKEN')
  if (token && config.headers) {
    config.headers['X-XSRF-TOKEN'] = token
  }
  return config
})

// Handle mid-session account suspension cleanly (ONLY when backend explicitly returns 403 ACCOUNT_SUSPENDED).
// Never forces logout on normal resource/role 403 or guest 401 responses.
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (
      axios.isAxiosError(error) &&
      error.response?.status === 403 &&
      (error.response.data as { code?: string } | undefined)?.code === 'ACCOUNT_SUSPENDED'
    ) {
      const msg =
        (error.response.data as { message?: string } | undefined)?.message ||
        'Tài khoản của bạn đã bị tạm khóa. Vui lòng liên hệ quản trị viên.'
      try {
        if (typeof window !== 'undefined') {
          sessionStorage.setItem(AUTH_SUSPENDED_NOTICE_KEY, msg)
          window.dispatchEvent(new CustomEvent(AUTH_SUSPENDED_EVENT, { detail: { message: msg } }))
        }
      } catch {
        // Ignore storage errors in restricted browser contexts
      }
    }
    return Promise.reject(error)
  },
)

let inFlightCsrfPromise: Promise<void> | null = null
let csrfBootstrapped = false

export async function ensureCsrfCookie(force = false): Promise<void> {
  if (typeof document === 'undefined') return
  if (!force && csrfBootstrapped && document.cookie.includes('XSRF-TOKEN=')) return

  if (!inFlightCsrfPromise) {
    inFlightCsrfPromise = axios
      .get(`${BACKEND_URL}/sanctum/csrf-cookie`, {
        withCredentials: true,
        headers: {
          Accept: 'application/json',
        },
      })
      .then(() => {
        csrfBootstrapped = true
      })
      .finally(() => {
        inFlightCsrfPromise = null
      })
  }

  await inFlightCsrfPromise
}

export default apiClient

