import { apiClient, ensureCsrfCookie } from './client'
import type {
  AdministrativeUnit,
  BuyerProfile,
  FarmerProfile,
  ProfileResponse,
} from '../../types/auth'

export const profileService = {
  /**
   * Get current user's profile and onboarding completion status
   */
  async getProfile(): Promise<ProfileResponse> {
    const res = await apiClient.get<ProfileResponse>('/profile')
    return res.data
  },

  /**
   * Get Farmer Profile
   */
  async getFarmerProfile(): Promise<{
    profile: FarmerProfile | null
    is_profile_completed: boolean
    profile_status: 'COMPLETED' | 'INCOMPLETE'
  }> {
    const res = await apiClient.get('/farmer/profile')
    return res.data
  },

  /**
   * Create or update Farmer Profile
   */
  async updateFarmerProfile(data: Partial<FarmerProfile>): Promise<{
    message: string
    profile: FarmerProfile
    is_profile_completed: boolean
    profile_status: 'COMPLETED'
  }> {
    await ensureCsrfCookie()
    const res = await apiClient.post('/farmer/profile', data)
    return res.data
  },

  /**
   * Get Buyer Profile
   */
  async getBuyerProfile(): Promise<{
    profile: BuyerProfile | null
    is_profile_completed: boolean
    profile_status: 'COMPLETED' | 'INCOMPLETE'
  }> {
    const res = await apiClient.get('/buyer/profile')
    return res.data
  },

  /**
   * Create or update Buyer Profile
   */
  async updateBuyerProfile(data: Partial<BuyerProfile>): Promise<{
    message: string
    profile: BuyerProfile
    is_profile_completed: boolean
    profile_status: 'COMPLETED'
  }> {
    await ensureCsrfCookie()
    const res = await apiClient.post('/buyer/profile', data)
    return res.data
  },

  /**
   * Get list of administrative units (provinces & communes)
   */
  async getAdministrativeUnits(): Promise<{
    data: AdministrativeUnit[]
    total_provinces: number
    notice: string
  }> {
    const res = await apiClient.get('/administrative-units')
    return res.data
  },
}
