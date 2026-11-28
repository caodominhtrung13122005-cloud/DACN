import type { BadgeVariant } from '../../../components/ui'
import type { SeasonStatus } from '../types/apiContract'
import type { FarmingActivityType } from '../../../types/farmingLog'
import type {
  AgreementStatus,
  ContactChannelType,
  ProposalStatus,
} from '../../../types/connectionCore'

export const FARMER_ACCOUNT_TYPE_LABELS: Record<string, string> = {
  INDIVIDUAL: 'Hộ nông dân cá thể',
  COOPERATIVE: 'Hợp tác xã',
  FARM_ENTERPRISE: 'Doanh nghiệp nông nghiệp',
  FARM_HOUSEHOLD: 'Hộ gia đình sản xuất',
}

export function getFarmerAccountTypeLabel(accountType: string | null | undefined): string {
  if (!accountType) return 'Hộ nông dân cá thể'
  return FARMER_ACCOUNT_TYPE_LABELS[accountType] ?? 'Hộ nông dân'
}

export const SEASON_STATUS_DISPLAY: Record<
  SeasonStatus,
  { label: string; variant: BadgeVariant }
> = {
  PLANNING: { label: 'Lên kế hoạch', variant: 'info' },
  ACTIVE: { label: 'Đang canh tác', variant: 'success' },
  HARVESTING: { label: 'Đang thu hoạch', variant: 'warning' },
  COMPLETED: { label: 'Đã hoàn thành', variant: 'neutral' },
  CANCELLED: { label: 'Đã hủy', variant: 'error' },
}

export const FARMING_ACTIVITY_DISPLAY: Record<
  FarmingActivityType,
  { label: string; shortLabel: string; variant: BadgeVariant }
> = {
  WATERING: { label: 'Tưới tiêu & nước', shortLabel: 'Tưới tiêu', variant: 'info' },
  FERTILIZING: { label: 'Bón phân & dinh dưỡng', shortLabel: 'Bón phân', variant: 'success' },
  PEST_CONTROL: { label: 'Phòng trừ sâu bệnh', shortLabel: 'Sâu bệnh', variant: 'warning' },
  WEEDING: { label: 'Làm cỏ & tỉa cành', shortLabel: 'Làm cỏ', variant: 'neutral' },
  HARVESTING: { label: 'Thu hoạch & phân loại', shortLabel: 'Thu hoạch', variant: 'success' },
  OTHER: { label: 'Công việc khác', shortLabel: 'Khác', variant: 'neutral' },
}

export const FARMING_ACTIVITY_OPTIONS: Array<{ value: FarmingActivityType; label: string }> = [
  { value: 'WATERING', label: FARMING_ACTIVITY_DISPLAY.WATERING.label },
  { value: 'FERTILIZING', label: FARMING_ACTIVITY_DISPLAY.FERTILIZING.label },
  { value: 'PEST_CONTROL', label: FARMING_ACTIVITY_DISPLAY.PEST_CONTROL.label },
  { value: 'WEEDING', label: FARMING_ACTIVITY_DISPLAY.WEEDING.label },
  { value: 'HARVESTING', label: FARMING_ACTIVITY_DISPLAY.HARVESTING.label },
  { value: 'OTHER', label: FARMING_ACTIVITY_DISPLAY.OTHER.label },
]

export function formatViDate(value: string | null | undefined): string {
  if (!value) return 'Chưa cập nhật'
  const parts = value.slice(0, 10).split('-')
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`
  }
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return parsed.toLocaleDateString('vi-VN')
}

export function getTodayIsoDate(): string {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function formatViDateTime(iso: string | null | undefined): string {
  if (!iso) return 'Chưa ghi nhận'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export const PROPOSAL_STATUS_DISPLAY: Record<
  ProposalStatus,
  { label: string; variant: BadgeVariant }
> = {
  PENDING: { label: 'Chờ phản hồi', variant: 'warning' },
  ACCEPTED: { label: 'Đã chấp nhận', variant: 'success' },
  REJECTED: { label: 'Đã từ chối', variant: 'error' },
  WITHDRAWN: { label: 'Thương nhân đã rút', variant: 'neutral' },
  EXPIRED: { label: 'Đã hết hiệu lực', variant: 'neutral' },
}

export const AGREEMENT_STATUS_DISPLAY: Record<
  AgreementStatus,
  { label: string; variant: BadgeVariant }
> = {
  PENDING_CONFIRMATION: { label: 'Chờ hai bên xác nhận', variant: 'warning' },
  CONFIRMED: { label: 'Đã xác nhận cam kết', variant: 'success' },
  COMPLETED: { label: 'Đã hoàn tất', variant: 'info' },
  CANCELLED: { label: 'Đã hủy', variant: 'error' },
}

export const PICKUP_METHOD_DISPLAY: Record<string, string> = {
  AT_FARM: 'Nhận tại vườn',
  AT_COLLECTION_POINT: 'Nhận tại điểm tập kết',
  NEGOTIABLE: 'Thỏa thuận địa điểm',
}

export function getPickupMethodLabel(method: string | null | undefined): string {
  if (!method) return 'Thỏa thuận địa điểm'
  return PICKUP_METHOD_DISPLAY[method] ?? method
}

export const CONTACT_CHANNEL_DISPLAY: Record<ContactChannelType, string> = {
  PHONE: 'Số điện thoại',
  ZALO: 'Zalo',
  FACEBOOK: 'Facebook',
}

export const BUYER_TYPE_SHORT_LABELS: Record<string, string> = {
  TRADER: 'Thương lái',
  INTERMEDIARY: 'Đơn vị kết nối',
  PURCHASING_COMPANY: 'Doanh nghiệp thu mua',
  WHOLESALER: 'Đầu mối bán sỉ',
  PROCESSOR: 'Đơn vị chế biến',
  EXPORTER: 'Đơn vị xuất khẩu',
  COOPERATIVE: 'Hợp tác xã thu mua',
  COOPERATIVE_BUYER: 'Hợp tác xã thu mua',
}

export function getBuyerTypeLabel(buyerType: string | null | undefined): string | null {
  if (!buyerType) return null
  return BUYER_TYPE_SHORT_LABELS[buyerType] ?? 'Đơn vị thu mua'
}

export const LISTING_STATUS_DISPLAY: Record<string, string> = {
  AVAILABLE: 'Đang mở kết nối',
  PARTIALLY_COMMITTED: 'Cam kết một phần',
  FULLY_COMMITTED: 'Đã cam kết đủ',
  CLOSED: 'Đã đóng',
  CANCELLED: 'Đã hủy',
}

export function getListingStatusLabel(status: string | null | undefined): string {
  if (!status) return 'Đang cập nhật'
  return LISTING_STATUS_DISPLAY[status] ?? status
}

export const CANCELLED_BY_LABELS: Record<string, string> = {
  FARMER: 'Nhà vườn',
  BUYER: 'Thương nhân',
  SYSTEM: 'Hệ thống',
}

export const ACTOR_ROLE_LABELS: Record<string, string> = {
  FARMER: 'Nhà vườn',
  BUYER: 'Thương nhân',
  ADMIN: 'Quản trị viên',
}
