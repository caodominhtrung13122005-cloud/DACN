export type UserRole = 'FARMER' | 'BUYER' | 'ADMIN'

export type FarmerAccountType = 'INDIVIDUAL' | 'COOPERATIVE'

export type UserStatus = 'ACTIVE' | 'SUSPENDED' | 'PENDING_REVIEW'

export type BuyerType =
  | 'TRADER'
  | 'PURCHASING_COMPANY'
  | 'WHOLESALER'
  | 'PROCESSOR'
  | 'EXPORTER'
  | 'COOPERATIVE_BUYER'
  | 'OTHER'

export interface AdministrativeUnit {
  code: string
  name: string
  level: 'PROVINCE' | 'COMMUNE'
  parent_code?: string | null
  historical_names?: string | null
  centroid_latitude?: number | null
  centroid_longitude?: number | null
  communes?: AdministrativeUnit[]
}

export interface FarmerProfile {
  id?: number
  user_id?: number
  farm_name: string
  contact_person: string
  phone_contact: string
  zalo_phone?: string | null
  facebook_url?: string | null
  commune_code: string
  address_detail?: string | null
  commune?: AdministrativeUnit
  created_at?: string
  updated_at?: string
}

export interface BuyerProfile {
  id?: number
  user_id?: number
  company_name: string
  buyer_type: BuyerType
  commune_code: string
  address_detail: string
  tax_code?: string | null
  warehouse_info?: string | null
  target_crops?: string | null
  commune?: AdministrativeUnit
  created_at?: string
  updated_at?: string
}

export interface User {
  id: number
  phone: string
  email: string | null
  role: UserRole
  account_type: FarmerAccountType | null
  full_name: string
  status: UserStatus
  is_profile_completed?: boolean
  profile_status?: 'COMPLETED' | 'INCOMPLETE'
  farmer_profile?: FarmerProfile | null
  buyer_profile?: BuyerProfile | null
  created_at?: string
  updated_at?: string
}

export interface RegisterPayload {
  phone: string
  password: string
  full_name: string
  role: 'FARMER' | 'BUYER'
  account_type?: FarmerAccountType | null
  email?: string | null
}

export interface LoginPayload {
  phone: string
  password: string
  remember?: boolean
}

export interface AuthResponse {
  message: string
  user: User
  is_profile_completed?: boolean
}

export interface ProfileResponse {
  user: User
  role: UserRole
  is_profile_completed: boolean
  profile_status: 'COMPLETED' | 'INCOMPLETE'
  profile: FarmerProfile | BuyerProfile | null
}

export const USER_ROLES: Record<UserRole, UserRole> = {
  FARMER: 'FARMER',
  BUYER: 'BUYER',
  ADMIN: 'ADMIN',
} as const

export const FARMER_ACCOUNT_TYPES: Record<FarmerAccountType, FarmerAccountType> = {
  INDIVIDUAL: 'INDIVIDUAL',
  COOPERATIVE: 'COOPERATIVE',
} as const

export const BUYER_TYPES: Record<BuyerType, string> = {
  TRADER: 'Thương lái thu gom',
  PURCHASING_COMPANY: 'Doanh nghiệp thu mua',
  WHOLESALER: 'Đại lý / Nhà bán buôn',
  PROCESSOR: 'Nhà máy chế biến',
  EXPORTER: 'Doanh nghiệp xuất khẩu',
  COOPERATIVE_BUYER: 'Hợp tác xã thu mua',
  OTHER: 'Đơn vị khác',
}
