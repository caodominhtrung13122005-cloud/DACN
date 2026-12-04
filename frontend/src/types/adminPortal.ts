export type AdminModerationTargetType =
  | 'HARVEST_LISTING'
  | 'BUYER_DEMAND'
  | 'USER'
  | 'PRODUCTION_AREA'

export type AdminModerationAction =
  | 'APPROVE_LISTING'
  | 'REJECT_LISTING'
  | 'APPROVE_DEMAND'
  | 'REJECT_DEMAND'
  | 'HIDE'
  | 'RESTORE'
  | 'FLAG'
  | 'APPROVE_DOC'
  | 'REJECT_DOC'
  | 'SUSPEND_USER'

export interface AdminModerationLogItem {
  id: number
  target_type?: AdminModerationTargetType
  target_id?: number
  action: AdminModerationAction | string
  reason: string
  admin_name: string | null
  created_at: string | null
}

export interface AdminDashboardData {
  accounts: {
    total: number
    farmers_total: number
    farmers_active: number
    farmers_suspended: number
    buyers_total: number
    buyers_active: number
    buyers_suspended: number
    admins_total: number
  }
  moderation: {
    pending_listings: number
    approved_listings: number
    hidden_listings: number
    pending_demands: number
    approved_demands: number
    hidden_demands: number
    total_pending: number
  }
  connections: {
    proposals_total: number
    proposals_pending: number
    proposals_accepted: number
    agreements_total: number
    agreements_pending_confirmation: number
    agreements_confirmed: number
    agreements_completed: number
    agreements_cancelled: number
    agreements_active: number
    total_committed_quantity_kg: string
    total_reserved_quantity_kg: string
  }
  recent_moderation_logs: AdminModerationLogItem[]
}

export interface AdminReportCropStructureItem {
  crop_name: string
  seasons_count: number
  active_areas_count: number
  area_ha: string
}

export interface AdminReportProvinceItem {
  province_code: string
  province_name: string
  areas_count: number
  area_ha: string
  seasons_count: number
}

export interface AdminReportMonthlyTrendItem {
  month: string
  label: string
  new_farmers: number
  new_buyers: number
  new_seasons: number
  new_listings: number
  new_agreements: number
  committed_kg: string
}

export interface AdminReportData {
  period_months: number
  generated_at: string
  accounts: AdminDashboardData['accounts'] & {
    total_managed: number
  }
  moderation: AdminDashboardData['moderation'] & {
    rejected_listings: number
    flagged_listings: number
    terminal_listings: number
    total_listings: number
    rejected_demands: number
    terminal_demands: number
    total_demands: number
  }
  cultivation: {
    total_areas_count: number
    active_areas_count: number
    inactive_areas_count: number
    total_area_ha: string
    total_seasons_non_cancelled: number
    seasons_by_status: {
      PLANNING: number
      ACTIVE: number
      HARVESTING: number
      COMPLETED: number
      CANCELLED: number
    }
    registered_supply_kg: string
    approved_supply_kg: string
    crop_structure: AdminReportCropStructureItem[]
    by_province: AdminReportProvinceItem[]
  }
  connections: AdminDashboardData['connections'] & {
    proposals_rejected: number
    proposals_withdrawn: number
    proposals_expired: number
  }
  monthly_trends: AdminReportMonthlyTrendItem[]
}

export type AdminManagedUserRole = 'FARMER' | 'BUYER'
export type AdminUserStatus = 'ACTIVE' | 'SUSPENDED' | 'PENDING_REVIEW'

export interface AdminUserItem {
  id: number
  full_name: string
  phone: string
  email: string | null
  role: AdminManagedUserRole
  account_type: 'INDIVIDUAL' | 'COOPERATIVE' | 'ENTERPRISE' | string | null
  status: AdminUserStatus
  is_profile_completed: boolean
  created_at: string | null
  updated_at: string | null
  organization_name: string | null
  buyer_type: string | null
  tax_code: string | null
  target_crops: string | null
  warehouse_info: string | null
  location: {
    province_code: string | null
    province_name: string | null
    commune_code: string | null
    commune_name: string | null
  }
}

export interface AdminUserDetailStats {
  production_areas_count?: number
  harvest_listings_count?: number
  buyer_demands_count?: number
  proposals_count: number
  agreements_count: number
}

export interface AdminUserDetailResponse {
  data: AdminUserItem
  stats: AdminUserDetailStats
  moderation_history: AdminModerationLogItem[]
}

export const MODERATION_ACTION_LABELS: Record<string, string> = {
  APPROVE_LISTING: 'Duyệt tin nguồn cung',
  REJECT_LISTING: 'Từ chối tin nguồn cung',
  APPROVE_DEMAND: 'Duyệt nhu cầu thu mua',
  REJECT_DEMAND: 'Từ chối nhu cầu thu mua',
  HIDE: 'Tạm ẩn nội dung',
  RESTORE: 'Khôi phục / Mở khóa',
  FLAG: 'Gắn cờ kiểm tra',
  SUSPEND_USER: 'Khóa tài khoản',
  APPROVE_DOC: 'Duyệt hồ sơ',
  REJECT_DOC: 'Từ chối hồ sơ',
}

export const MODERATION_TARGET_LABELS: Record<string, string> = {
  HARVEST_LISTING: 'Tin nguồn cung',
  BUYER_DEMAND: 'Nhu cầu thu mua',
  USER: 'Tài khoản',
  PRODUCTION_AREA: 'Vùng trồng',
}

export const USER_ROLE_LABELS: Record<string, string> = {
  FARMER: 'Nông dân',
  BUYER: 'Thương nhân',
  ADMIN: 'Quản trị viên',
}

export const USER_STATUS_META: Record<
  AdminUserStatus,
  { label: string; variant: 'success' | 'error' | 'warning' }
> = {
  ACTIVE: { label: 'Đang hoạt động', variant: 'success' },
  SUSPENDED: { label: 'Đang khóa', variant: 'error' },
  PENDING_REVIEW: { label: 'Chờ xét duyệt', variant: 'warning' },
}

export const ACCOUNT_TYPE_LABELS: Record<string, string> = {
  INDIVIDUAL: 'Cá nhân / Hộ gia đình',
  COOPERATIVE: 'Hợp tác xã / Tổ hợp tác',
  BUSINESS: 'Doanh nghiệp',
  ENTERPRISE: 'Doanh nghiệp',
}

export const BUYER_TYPE_LABELS: Record<string, string> = {
  TRADER: 'Thương lái / Vựa thu mua',
  PURCHASING_COMPANY: 'Doanh nghiệp thu mua',
  WHOLESALER: 'Đơn vị bán sỉ / Chợ đầu mối',
  PROCESSOR: 'Cơ sở / Nhà máy chế biến',
  EXPORTER: 'Đơn vị xuất khẩu',
  COOPERATIVE_BUYER: 'Hợp tác xã thu mua',
  COOPERATIVE: 'Hợp tác xã thu mua',
  ENTERPRISE: 'Doanh nghiệp chế biến / phân phối',
  OTHER: 'Đơn vị thu mua khác',
}

export function formatAdminModerationAction(action: string, targetType?: string): string {
  if (action === 'RESTORE' && targetType === 'USER') {
    return 'Mở khóa tài khoản'
  }
  if (action === 'RESTORE' && targetType && targetType !== 'USER') {
    return 'Khôi phục công bố'
  }
  return MODERATION_ACTION_LABELS[action] ?? 'Thao tác quản trị'
}

export function formatAdminDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}
