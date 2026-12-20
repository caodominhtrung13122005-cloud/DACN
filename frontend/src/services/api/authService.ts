import axios from 'axios'
import { apiClient, ensureCsrfCookie } from './client'
import type { AuthResponse, LoginPayload, RegisterPayload, User } from '../../types/auth'

export const authService = {
  /**
   * Initialize or refresh Sanctum CSRF cookie for stateful SPA authentication.
   */
  async getCsrfCookie(force = false): Promise<void> {
    await ensureCsrfCookie(force)
  },

  /**
   * Register a new FARMER or BUYER user.
   */
  async register(payload: RegisterPayload): Promise<AuthResponse> {
    await this.getCsrfCookie(true)
    const response = await apiClient.post<AuthResponse>('/register', payload)
    return response.data
  },

  /**
   * Log in user with phone number and password.
   */
  async login(payload: LoginPayload): Promise<AuthResponse> {
    await this.getCsrfCookie(true)
    const response = await apiClient.post<AuthResponse>('/login', payload)
    return response.data
  },

  /**
   * Log out current user and invalidate server session.
   * Ensures a fresh CSRF cookie and retries at most once on HTTP 419 (stale CSRF token).
   */
  async logout(): Promise<{ message: string }> {
    await ensureCsrfCookie()
    try {
      const response = await apiClient.post<{ message: string }>('/logout')
      return response.data
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        const status = err.response?.status
        if (status === 419) {
          await ensureCsrfCookie(true)
          const retryResponse = await apiClient.post<{ message: string }>('/logout')
          return retryResponse.data
        }
        if (status === 401) {
          return { message: 'Phiên đăng nhập đã kết thúc.' }
        }
      }
      throw err
    }
  },

  /**
   * Fetch current authenticated user.
   */
  async getCurrentUser(): Promise<User> {
    const response = await apiClient.get<{ user: User; is_profile_completed?: boolean }>('/me')
    const user = response.data.user
    if (response.data.is_profile_completed !== undefined) {
      user.is_profile_completed = response.data.is_profile_completed
      user.profile_status = user.is_profile_completed ? 'COMPLETED' : 'INCOMPLETE'
    }
    return user
  },

  /**
   * Change password for the currently authenticated user (FARMER, BUYER, ADMIN).
   */
  async changePassword(payload: {
    current_password: string
    password: string
    password_confirmation: string
  }): Promise<{ message: string }> {
    await ensureCsrfCookie()
    const response = await apiClient.post<{ message: string }>('/change-password', payload)
    return response.data
  },

  /**
   * Request a 6-digit password reset OTP sent to the registered email address.
   */
  async requestPasswordResetOtp(email: string): Promise<{
    message: string
    expires_in_minutes?: number
  }> {
    await ensureCsrfCookie(true)
    const response = await apiClient.post<{ message: string; expires_in_minutes?: number }>(
      '/forgot-password',
      { email }
    )
    return response.data
  },

  /**
   * Verify the 6-digit email OTP and set a new password.
   */
  async resetPasswordWithOtp(payload: {
    email: string
    otp: string
    password: string
    password_confirmation: string
  }): Promise<{ message: string }> {
    await ensureCsrfCookie(true)
    const response = await apiClient.post<{ message: string }>('/reset-password', payload)
    return response.data
  },
}

export default authService
