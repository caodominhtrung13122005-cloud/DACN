/* oxlint-disable react/only-export-components */
import axios from 'axios'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { authService } from '../../services/api/authService'
import { AUTH_SUSPENDED_EVENT, AUTH_SUSPENDED_NOTICE_KEY } from '../../services/api/client'
import type { LoginPayload, RegisterPayload, User } from '../../types/auth'

export interface SessionRecoveryError {
  type: 'RATE_LIMITED' | 'TRANSIENT'
  message: string
}

export interface AuthContextType {
  user: User | null
  isAuthenticated: boolean
  isLoading: boolean
  sessionError: SessionRecoveryError | null
  login: (payload: LoginPayload) => Promise<User>
  register: (payload: RegisterPayload) => Promise<User>
  logout: () => Promise<void>
  refreshUser: () => Promise<User | null>
  clearSessionError: () => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

const AUTH_SESSION_HINT_KEY = 'mekagreen_session_active'

function hasAuthSessionHint(): boolean {
  try {
    return typeof window !== 'undefined' && localStorage.getItem(AUTH_SESSION_HINT_KEY) === '1'
  } catch {
    return false
  }
}

function setAuthSessionHint(active: boolean): void {
  try {
    if (typeof window === 'undefined') return
    if (active) {
      localStorage.setItem(AUTH_SESSION_HINT_KEY, '1')
    } else {
      localStorage.removeItem(AUTH_SESSION_HINT_KEY)
    }
  } catch {
    // Ignore storage quota or restrictive browser environment errors
  }
}

// Module-level deduplication prevents React 18 StrictMode double-mount from firing duplicate GET /api/me requests
let inFlightMeRequest: Promise<User> | null = null

function fetchCurrentUserDeduplicated(): Promise<User> {
  if (!inFlightMeRequest) {
    inFlightMeRequest = authService.getCurrentUser().finally(() => {
      inFlightMeRequest = null
    })
  }
  return inFlightMeRequest
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(() => hasAuthSessionHint())
  const [sessionError, setSessionError] = useState<SessionRecoveryError | null>(null)

  const userRef = useRef<User | null>(null)
  const isLoggingOutRef = useRef(false)

  const setUserSynced = useCallback((next: User | null) => {
    userRef.current = next
    setUser(next)
  }, [])

  const clearSessionError = useCallback(() => {
    setSessionError(null)
  }, [])

  const refreshUser = useCallback(async (): Promise<User | null> => {
    setIsLoading(true)
    try {
      const currentUser = await fetchCurrentUserDeduplicated()
      setUserSynced(currentUser)
      setAuthSessionHint(true)
      setSessionError(null)
      return currentUser
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        const status = err.response?.status
        const responseCode = (err.response?.data as { code?: string } | undefined)?.code
        const responseMessage = (err.response?.data as { message?: string } | undefined)?.message

        // 401: Session expired / unauthenticated -> clear auth state safely
        if (status === 401) {
          setUserSynced(null)
          setAuthSessionHint(false)
          setSessionError(null)
          return null
        }

        // 403 on GET /api/me: Only occurs when account is SUSPENDED (EnsureUserIsActive)
        // Regular resource-level 403 errors from other endpoints never call refreshUser/logout
        if (status === 403 && (responseCode === 'ACCOUNT_SUSPENDED' || !responseCode)) {
          try {
            if (typeof window !== 'undefined' && responseMessage) {
              sessionStorage.setItem(AUTH_SUSPENDED_NOTICE_KEY, responseMessage)
            }
          } catch {
            // Ignore storage errors
          }
          setUserSynced(null)
          setAuthSessionHint(false)
          setSessionError(null)
          return null
        }

        // 429: Rate limited -> NEVER destroy session; preserve hint & existing user, expose retryable Vietnamese message
        if (status === 429) {
          setSessionError({
            type: 'RATE_LIMITED',
            message:
              responseMessage && responseMessage !== 'Too Many Attempts.'
                ? responseMessage
                : 'Hệ thống đang xử lý nhiều yêu cầu cùng lúc. Phiên đăng nhập của bạn vẫn được giữ nguyên — vui lòng đợi vài giây rồi thử lại.',
          })
          return userRef.current
        }

        // 5xx or network error (!err.response) -> NEVER destroy session; allow retry
        if (!status || status >= 500) {
          setSessionError({
            type: 'TRANSIENT',
            message:
              'Không thể kết nối tới máy chủ để kiểm tra phiên đăng nhập. Phiên của bạn vẫn được giữ — vui lòng thử lại.',
          })
          return userRef.current
        }
      }

      // Unknown transient client/network failure -> preserve session and offer retry
      setSessionError({
        type: 'TRANSIENT',
        message:
          'Không thể xác minh phiên đăng nhập tạm thời do lỗi kết nối. Vui lòng thử lại.',
      })
      return userRef.current
    } finally {
      setIsLoading(false)
    }
  }, [setUserSynced])

  useEffect(() => {
    if (hasAuthSessionHint()) {
      void Promise.resolve().then(() => refreshUser())
    }
  }, [refreshUser])

  // Sync mid-session account suspension immediately across SPA portals
  useEffect(() => {
    if (typeof window === 'undefined') return
    const handleAccountSuspended = () => {
      setUserSynced(null)
      setAuthSessionHint(false)
      setSessionError(null)
    }
    window.addEventListener(AUTH_SUSPENDED_EVENT, handleAccountSuspended)
    return () => window.removeEventListener(AUTH_SUSPENDED_EVENT, handleAccountSuspended)
  }, [setUserSynced])

  const login = async (payload: LoginPayload): Promise<User> => {
    const res = await authService.login(payload)
    setUserSynced(res.user)
    setAuthSessionHint(true)
    setSessionError(null)
    return res.user
  }

  const register = async (payload: RegisterPayload): Promise<User> => {
    const res = await authService.register(payload)
    setUserSynced(res.user)
    setAuthSessionHint(true)
    setSessionError(null)
    return res.user
  }

  const logout = async (): Promise<void> => {
    if (isLoggingOutRef.current) return
    isLoggingOutRef.current = true
    try {
      await authService.logout()
    } catch {
      // Even if server/network fails during explicit logout, clear local session state cleanly without looping
    } finally {
      setUserSynced(null)
      setAuthSessionHint(false)
      setSessionError(null)
      isLoggingOutRef.current = false
    }
  }

  const value: AuthContextType = {
    user,
    isAuthenticated: !!user,
    isLoading,
    sessionError,
    login,
    register,
    logout,
    refreshUser,
    clearSessionError,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
