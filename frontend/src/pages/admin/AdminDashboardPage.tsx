import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, RotateCw } from 'lucide-react'
import { Alert, Button, Skeleton } from '../../components/ui'
import { adminPortalService } from '../../services/api/adminPortalService'
import { formatKgValue, parseApiValidationError } from '../../utils/apiError'
import {
  formatAdminModerationAction,
  MODERATION_TARGET_LABELS,
  type AdminDashboardData,
} from '../../types/adminPortal'

function formatTodayVi(): string {
  const formatted = new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date())
  return formatted.charAt(0).toUpperCase() + formatted.slice(1)
}

function formatCompactDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  const d = new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date)
  const t = new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
  return `${d} · ${t}`
}

function getLogDotClass(action: string): string {
  if (action === 'SUSPEND_USER' || action === 'REJECT_LISTING' || action === 'REJECT_DEMAND') {
    return 'bg-[#A52D30]'
  }
  if (action === 'HIDE' || action === 'FLAG') {
    return 'bg-[#D7A33D]'
  }
  return 'bg-[#087F5B]'
}

function buildLogHeadline(action: string, targetType?: string, targetId?: number): string {
  const base = formatAdminModerationAction(action, targetType)
  if (targetId == null) return base
  if (
    action === 'APPROVE_LISTING' ||
    action === 'REJECT_LISTING' ||
    action === 'APPROVE_DEMAND' ||
    action === 'REJECT_DEMAND' ||
    action === 'SUSPEND_USER' ||
    (action === 'RESTORE' && targetType === 'USER')
  ) {
    return `${base} #${targetId}`
  }
  const targetLabel = targetType ? MODERATION_TARGET_LABELS[targetType] ?? 'Mục' : 'Mục'
  return `${base} · ${targetLabel} #${targetId}`
}

export function AdminDashboardPage() {
  const [data, setData] = useState<AdminDashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const reqSeqRef = useRef(0)
  const todayLabel = useMemo(() => formatTodayVi(), [])

  const fetchDashboard = useCallback(async () => {
    const seq = ++reqSeqRef.current
    try {
      setLoading(true)
      setError(null)
      const res = await adminPortalService.getDashboard()
      if (seq !== reqSeqRef.current) return
      setData(res)
    } catch (err) {
      if (seq !== reqSeqRef.current) return
      setError(parseApiValidationError(err, 'Không thể tải số liệu tổng quan hệ thống.').message)
    } finally {
      if (seq === reqSeqRef.current) {
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    void Promise.resolve().then(() => fetchDashboard())
  }, [fetchDashboard])

  const totalManagedAccounts = data
    ? data.accounts.farmers_total + data.accounts.buyers_total
    : 0
  const totalActiveAccounts = data
    ? data.accounts.farmers_active + data.accounts.buyers_active
    : 0
  const totalSuspended = data
    ? data.accounts.farmers_suspended + data.accounts.buyers_suspended
    : 0

  const farmerPct =
    totalManagedAccounts > 0 && data
      ? Math.round((data.accounts.farmers_total / totalManagedAccounts) * 100)
      : 0
  const buyerPct = totalManagedAccounts > 0 ? 100 - farmerPct : 0

  // Pure SVG Donut geometry (168x168 viewBox, r=66, strokeWidth=24)
  const donutRadius = 66
  const donutCircumference = 2 * Math.PI * donutRadius
  const farmerArcLength =
    totalManagedAccounts > 0 && data
      ? (data.accounts.farmers_total / totalManagedAccounts) * donutCircumference
      : 0
  const buyerArcLength =
    totalManagedAccounts > 0 ? Math.max(0, donutCircumference - farmerArcLength) : 0

  const maxPendingBar = data
    ? Math.max(data.moderation.pending_listings, data.moderation.pending_demands, 1)
    : 1
  const listingPendingPct =
    data && data.moderation.pending_listings > 0
      ? Math.max(6, Math.round((data.moderation.pending_listings / maxPendingBar) * 100))
      : 0
  const demandPendingPct =
    data && data.moderation.pending_demands > 0
      ? Math.max(6, Math.round((data.moderation.pending_demands / maxPendingBar) * 100))
      : 0

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-7 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <h1 className="text-[28px] sm:text-[30px] font-bold font-heading text-[#063D2C] tracking-tight leading-tight">
            Tổng quan quản trị
          </h1>
          <p className="text-[14px] text-[#52645C] mt-1.5">{todayLabel}</p>
        </div>

        <button
          type="button"
          onClick={fetchDashboard}
          disabled={loading}
          className="self-start sm:self-auto h-[42px] inline-flex items-center justify-center gap-2 px-4 rounded-[12px] bg-white border border-[#DFE7E2] text-[14px] font-semibold text-[#063D2C] hover:bg-[#F5F7F6] hover:border-[#087F5B]/40 transition-colors cursor-pointer disabled:opacity-60"
        >
          <RotateCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Làm mới</span>
        </button>
      </div>

      {error && (
        <Alert variant="error">
          <div className="flex flex-wrap items-center justify-between gap-3 text-[14px]">
            <span>{error}</span>
            <Button size="sm" variant="secondary" onClick={fetchDashboard}>
              Thử lại
            </Button>
          </div>
        </Alert>
      )}

      {loading && !data ? (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <Skeleton variant="rectangular" height={142} />
            <Skeleton variant="rectangular" height={142} />
            <Skeleton variant="rectangular" height={142} />
            <Skeleton variant="rectangular" height={142} />
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Skeleton variant="rectangular" height={266} />
            <Skeleton variant="rectangular" height={266} />
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Skeleton variant="rectangular" height={340} />
            <Skeleton variant="rectangular" height={340} />
          </div>
        </div>
      ) : data ? (
        <>
          {/* Row 1: 4 Interactive KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <Link
              to="/admin/users"
              data-testid="admin-summary-users"
              className="group flex flex-col justify-between rounded-[12px] bg-white border border-[#E1E7E3] hover:border-[#087F5B]/60 p-5 min-h-[142px] transition-colors duration-150"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[15px] font-medium text-[#52645C]">Tài khoản hoạt động</span>
                <ArrowRight
                  className="w-4 h-4 text-[#52645C]/40 group-hover:text-[#087F5B] group-hover:translate-x-0.5 transition-all shrink-0"
                  aria-hidden="true"
                />
              </div>
              <div className="font-heading text-[38px] sm:text-[40px] font-bold text-[#063D2C] tabular-nums leading-none my-2.5 tracking-tight">
                {totalActiveAccounts}
              </div>
              <div className="text-[13px] text-[#52645C] tabular-nums truncate">
                {data.accounts.farmers_active} Nông dân · {data.accounts.buyers_active} Thương nhân
                {totalSuspended > 0 ? ` · ${totalSuspended} khóa` : ''}
              </div>
            </Link>

            <Link
              to="/admin/moderation?tab=listings"
              data-testid="admin-summary-moderation"
              className={`group flex flex-col justify-between rounded-[12px] border p-5 min-h-[142px] transition-colors duration-150 ${
                data.moderation.total_pending > 0
                  ? 'bg-[#FFF9EC] border-[#E9C77B] hover:border-[#D7A33D]'
                  : 'bg-white border-[#E1E7E3] hover:border-[#087F5B]/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[15px] font-medium text-[#52645C]">Nội dung chờ duyệt</span>
                <ArrowRight
                  className="w-4 h-4 text-[#52645C]/40 group-hover:text-[#087F5B] group-hover:translate-x-0.5 transition-all shrink-0"
                  aria-hidden="true"
                />
              </div>
              <div className="font-heading text-[38px] sm:text-[40px] font-bold text-[#063D2C] tabular-nums leading-none my-2.5 tracking-tight">
                {data.moderation.total_pending}
              </div>
              <div className="text-[13px] text-[#52645C] tabular-nums truncate">
                {data.moderation.pending_listings} nguồn cung · {data.moderation.pending_demands}{' '}
                nhu cầu
              </div>
            </Link>

            <Link
              to="/admin/connections?status=PENDING"
              data-testid="admin-summary-proposals"
              className="group flex flex-col justify-between rounded-[12px] bg-white border border-[#E1E7E3] hover:border-[#087F5B]/60 p-5 min-h-[142px] transition-colors duration-150"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[15px] font-medium text-[#52645C]">
                  Đề nghị chờ phản hồi
                </span>
                <ArrowRight
                  className="w-4 h-4 text-[#52645C]/40 group-hover:text-[#087F5B] group-hover:translate-x-0.5 transition-all shrink-0"
                  aria-hidden="true"
                />
              </div>
              <div className="font-heading text-[38px] sm:text-[40px] font-bold text-[#063D2C] tabular-nums leading-none my-2.5 tracking-tight">
                {data.connections.proposals_pending}
              </div>
              <div className="text-[13px] text-[#52645C] tabular-nums truncate">
                {data.connections.proposals_accepted} đề nghị đã chấp nhận
              </div>
            </Link>

            <Link
              to="/admin/connections?tab=agreements"
              data-testid="admin-summary-agreements"
              className="group flex flex-col justify-between rounded-[12px] bg-white border border-[#E1E7E3] hover:border-[#087F5B]/60 p-5 min-h-[142px] transition-colors duration-150"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[15px] font-medium text-[#52645C]">
                  Thỏa thuận hoạt động
                </span>
                <ArrowRight
                  className="w-4 h-4 text-[#52645C]/40 group-hover:text-[#087F5B] group-hover:translate-x-0.5 transition-all shrink-0"
                  aria-hidden="true"
                />
              </div>
              <div className="font-heading text-[38px] sm:text-[40px] font-bold text-[#063D2C] tabular-nums leading-none my-2.5 tracking-tight">
                {data.connections.agreements_active}
              </div>
              <div className="text-[13px] text-[#52645C] tabular-nums truncate">
                Cam kết {formatKgValue(data.connections.total_committed_quantity_kg)}
              </div>
            </Link>
          </div>

          {/* Row 2: Account Donut + Moderation Pending Bar */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Donut Chart Card */}
            <section className="rounded-[12px] bg-white border border-[#DFE7E2] p-5 sm:p-6">
              <div>
                <h2 className="text-[20px] font-semibold font-heading text-[#172B24] leading-snug">
                  Cơ cấu tài khoản
                </h2>
                <p className="text-[13px] text-[#52645C] mt-0.5">Theo vai trò</p>
              </div>

              <div className="mt-5 flex flex-col sm:flex-row items-center gap-6 sm:gap-10">
                <div className="relative w-[168px] h-[168px] shrink-0">
                  <svg
                    viewBox="0 0 168 168"
                    className="w-full h-full -rotate-90"
                    role="img"
                    aria-label={`Biểu đồ cơ cấu tài khoản: ${data.accounts.farmers_total} Nông dân và ${data.accounts.buyers_total} Thương nhân`}
                  >
                    <circle
                      cx="84"
                      cy="84"
                      r={donutRadius}
                      fill="none"
                      stroke="#E6F3EB"
                      strokeWidth="24"
                    />
                    {totalManagedAccounts > 0 && buyerArcLength > 0 && (
                      <circle
                        cx="84"
                        cy="84"
                        r={donutRadius}
                        fill="none"
                        stroke="#A7D5B9"
                        strokeWidth="24"
                        strokeDasharray={`${buyerArcLength} ${donutCircumference}`}
                        strokeDashoffset={-farmerArcLength}
                      />
                    )}
                    {totalManagedAccounts > 0 && farmerArcLength > 0 && (
                      <circle
                        cx="84"
                        cy="84"
                        r={donutRadius}
                        fill="none"
                        stroke="#087F5B"
                        strokeWidth="24"
                        strokeDasharray={`${farmerArcLength} ${donutCircumference}`}
                        strokeDashoffset="0"
                      />
                    )}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                    <span className="font-heading text-[32px] font-bold text-[#063D2C] tabular-nums leading-none">
                      {totalManagedAccounts}
                    </span>
                    <span className="text-[13px] text-[#52645C] mt-1">Tài khoản</span>
                  </div>
                </div>

                <div className="flex-1 w-full space-y-5">
                  <div className="flex items-start gap-3">
                    <span
                      className="w-3 h-3 rounded-[3px] bg-[#087F5B] mt-1.5 shrink-0"
                      aria-hidden="true"
                    />
                    <div>
                      <div className="text-[15px] font-medium text-[#172B24]">Nông dân</div>
                      <div className="text-[18px] font-semibold text-[#063D2C] tabular-nums mt-0.5">
                        {data.accounts.farmers_total} · {farmerPct}%
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <span
                      className="w-3 h-3 rounded-[3px] bg-[#A7D5B9] mt-1.5 shrink-0"
                      aria-hidden="true"
                    />
                    <div>
                      <div className="text-[15px] font-medium text-[#172B24]">Thương nhân</div>
                      <div className="text-[18px] font-semibold text-[#063D2C] tabular-nums mt-0.5">
                        {data.accounts.buyers_total} · {buyerPct}%
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Pending Moderation Horizontal Bar Card */}
            <section className="rounded-[12px] bg-white border border-[#DFE7E2] p-5 sm:p-6 flex flex-col justify-between">
              <div>
                <h2 className="text-[20px] font-semibold font-heading text-[#172B24] leading-snug">
                  Nội dung cần duyệt
                </h2>
                <p className="text-[13px] text-[#52645C] mt-0.5">Theo loại nội dung</p>

                <div className="mt-6 space-y-5">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-[15px] font-medium text-[#172B24]">Tin nguồn cung</span>
                      <span
                        className={`text-[16px] font-semibold tabular-nums ${
                          data.moderation.pending_listings > 0
                            ? 'text-[#A36509]'
                            : 'text-[#52645C]'
                        }`}
                      >
                        {data.moderation.pending_listings}
                      </span>
                    </div>
                    <div className="w-full h-4 rounded-[8px] bg-[#E6F3EB] overflow-hidden">
                      <div
                        className="h-full rounded-[8px] bg-[#D7A33D] transition-all duration-300"
                        style={{ width: `${listingPendingPct}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-[15px] font-medium text-[#172B24]">
                        Nhu cầu thu mua
                      </span>
                      <span
                        className={`text-[16px] font-semibold tabular-nums ${
                          data.moderation.pending_demands > 0
                            ? 'text-[#A36509]'
                            : 'text-[#52645C]'
                        }`}
                      >
                        {data.moderation.pending_demands}
                      </span>
                    </div>
                    <div className="w-full h-4 rounded-[8px] bg-[#E6F3EB] overflow-hidden">
                      <div
                        className="h-full rounded-[8px] bg-[#D7A33D] transition-all duration-300"
                        style={{ width: `${demandPendingPct}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <p className="text-[13px] text-[#52645C] mt-5">
                Số lượng hiện đang chờ kiểm duyệt
              </p>
            </section>
          </div>

          {/* Row 3: Action Queue & Recent Activity */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
            {/* Work Queue */}
            <section className="rounded-[12px] bg-white border border-[#E1E7E3] p-5 sm:p-6">
              <h2 className="text-[20px] font-semibold font-heading text-[#142C25] mb-2">
                Công việc cần xử lý
              </h2>

              <div className="divide-y divide-[#DFE7E2]">
                <Link
                  to="/admin/moderation?tab=listings"
                  className="group flex items-center justify-between gap-4 py-4 hover:text-[#063D2C] transition-colors"
                >
                  <span className="text-[15px] font-medium text-[#172B24] group-hover:text-[#063D2C]">
                    Tin nguồn cung chờ duyệt
                  </span>
                  <span className="inline-flex items-center gap-3 shrink-0">
                    <span
                      className={`min-w-[40px] px-2.5 py-1 rounded-[8px] text-[14px] font-semibold text-center tabular-nums ${
                        data.moderation.pending_listings > 0
                          ? 'bg-[#E6F3EB] text-[#063D2C]'
                          : 'bg-[#E6F3EB]/70 text-[#52645C]'
                      }`}
                    >
                      {data.moderation.pending_listings}
                    </span>
                    <ArrowRight
                      className="w-4 h-4 text-[#52645C] group-hover:text-[#087F5B] group-hover:translate-x-0.5 transition-all"
                      aria-hidden="true"
                    />
                  </span>
                </Link>

                <Link
                  to="/admin/moderation?tab=demands"
                  className="group flex items-center justify-between gap-4 py-4 hover:text-[#063D2C] transition-colors"
                >
                  <span className="text-[15px] font-medium text-[#172B24] group-hover:text-[#063D2C]">
                    Nhu cầu thu mua chờ duyệt
                  </span>
                  <span className="inline-flex items-center gap-3 shrink-0">
                    <span
                      className={`min-w-[40px] px-2.5 py-1 rounded-[8px] text-[14px] font-semibold text-center tabular-nums ${
                        data.moderation.pending_demands > 0
                          ? 'bg-[#E6F3EB] text-[#063D2C]'
                          : 'bg-[#E6F3EB]/70 text-[#52645C]'
                      }`}
                    >
                      {data.moderation.pending_demands}
                    </span>
                    <ArrowRight
                      className="w-4 h-4 text-[#52645C] group-hover:text-[#087F5B] group-hover:translate-x-0.5 transition-all"
                      aria-hidden="true"
                    />
                  </span>
                </Link>

                <Link
                  to={totalSuspended > 0 ? '/admin/users?status=SUSPENDED' : '/admin/users'}
                  className="group flex items-center justify-between gap-4 py-4 hover:text-[#063D2C] transition-colors"
                >
                  <span className="text-[15px] font-medium text-[#172B24] group-hover:text-[#063D2C]">
                    Tài khoản đang khóa
                  </span>
                  <span className="inline-flex items-center gap-3 shrink-0">
                    <span
                      className={`min-w-[40px] px-2.5 py-1 rounded-[8px] text-[14px] font-semibold text-center tabular-nums ${
                        totalSuspended > 0
                          ? 'bg-red-50 text-[#A52D30]'
                          : 'bg-[#E6F3EB]/70 text-[#52645C]'
                      }`}
                    >
                      {totalSuspended}
                    </span>
                    <ArrowRight
                      className="w-4 h-4 text-[#52645C] group-hover:text-[#087F5B] group-hover:translate-x-0.5 transition-all"
                      aria-hidden="true"
                    />
                  </span>
                </Link>

                <Link
                  to="/admin/connections?tab=agreements&status=PENDING_CONFIRMATION"
                  className="group flex items-center justify-between gap-4 py-4 hover:text-[#063D2C] transition-colors"
                >
                  <span className="text-[15px] font-medium text-[#172B24] group-hover:text-[#063D2C]">
                    Thỏa thuận chờ xác nhận
                  </span>
                  <span className="inline-flex items-center gap-3 shrink-0">
                    <span
                      className={`min-w-[40px] px-2.5 py-1 rounded-[8px] text-[14px] font-semibold text-center tabular-nums ${
                        data.connections.agreements_pending_confirmation > 0
                          ? 'bg-[#E6F3EB] text-[#063D2C]'
                          : 'bg-[#E6F3EB]/70 text-[#52645C]'
                      }`}
                    >
                      {data.connections.agreements_pending_confirmation}
                    </span>
                    <ArrowRight
                      className="w-4 h-4 text-[#52645C] group-hover:text-[#087F5B] group-hover:translate-x-0.5 transition-all"
                      aria-hidden="true"
                    />
                  </span>
                </Link>
              </div>
            </section>

            {/* Recent Activity */}
            <section className="rounded-[12px] bg-white border border-[#E1E7E3] p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3 mb-2">
                <h2 className="text-[20px] font-semibold font-heading text-[#142C25]">
                  Hoạt động gần đây
                </h2>
                <Link
                  to="/admin/logs"
                  className="inline-flex items-center gap-1 text-[13.5px] font-semibold text-[#087F5B] hover:text-[#063D2C] transition-colors shrink-0"
                >
                  <span>Xem tất cả</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>

              {data.recent_moderation_logs.length === 0 ? (
                <div className="py-10 text-center text-[14px] text-[#52645C]">
                  Chưa có thao tác kiểm duyệt hoặc khóa tài khoản nào được ghi nhận.
                </div>
              ) : (
                <div className="divide-y divide-[#DFE7E2]">
                  {data.recent_moderation_logs.slice(0, 5).map((log) => (
                    <div key={log.id} className="flex items-start gap-3 py-3.5">
                      <span
                        className={`w-2.5 h-2.5 rounded-full mt-1.5 shrink-0 ${getLogDotClass(
                          log.action,
                        )}`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-[15px] font-medium text-[#172B24] leading-snug truncate">
                          {buildLogHeadline(log.action, log.target_type, log.target_id)}
                        </div>
                        <div className="text-[13px] text-[#52645C] tabular-nums mt-0.5">
                          {formatCompactDateTime(log.created_at)}
                          {log.admin_name ? ` · ${log.admin_name}` : ''}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Footer link to Reports */}
          <div className="flex justify-end pt-1">
            <Link
              to="/admin/reports"
              className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#087F5B] hover:text-[#063D2C] transition-colors"
            >
              <span>Xem thống kê &amp; báo cáo</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        </>
      ) : null}
    </div>
  )
}

export default AdminDashboardPage
