import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  ClipboardCheck,
  FileCheck2,
  Handshake,
  History,
  RotateCw,
  ShieldAlert,
  Users,
} from 'lucide-react'
import { Alert, Badge, Button, Card, CardContent, Skeleton } from '../../components/ui'
import { adminPortalService } from '../../services/api/adminPortalService'
import { formatKgValue, parseApiValidationError } from '../../utils/apiError'
import {
  formatAdminDateTime,
  formatAdminModerationAction,
  MODERATION_TARGET_LABELS,
  type AdminDashboardData,
} from '../../types/adminPortal'

export function AdminDashboardPage() {
  const [data, setData] = useState<AdminDashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const reqSeqRef = useRef(0)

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
  const totalSuspended = data
    ? data.accounts.farmers_suspended + data.accounts.buyers_suspended
    : 0

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/80">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold font-heading text-[var(--color-text-primary)] tracking-tight">
            Tổng quan quản trị
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)] mt-1">
            Theo dõi tài khoản, hàng đợi kiểm duyệt và tình hình kết nối đầu ra trên toàn hệ thống.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={fetchDashboard}
          disabled={loading}
          icon={<RotateCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
          className="self-start sm:self-auto"
        >
          Làm mới
        </Button>
      </div>

      {error && (
        <Alert variant="error">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span>{error}</span>
            <Button size="sm" variant="secondary" onClick={fetchDashboard}>
              Thử lại
            </Button>
          </div>
        </Alert>
      )}

      {loading && !data ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Skeleton variant="rectangular" height={132} />
            <Skeleton variant="rectangular" height={132} />
            <Skeleton variant="rectangular" height={132} />
            <Skeleton variant="rectangular" height={132} />
          </div>
          <Skeleton variant="rectangular" height={220} />
        </div>
      ) : data ? (
        <>
          {/* 4 Interactive KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Link
              to="/admin/users"
              data-testid="admin-summary-users"
              className="group block rounded-[var(--radius-lg,12px)] bg-white border border-slate-200/90 hover:border-emerald-300 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_2px_6px_rgba(15,23,42,0.025)] hover:shadow-[0_4px_12px_rgba(15,23,42,0.06)] transition-all duration-150 p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--color-text-muted)]">
                  Tài khoản vận hành
                </span>
                <span className="w-8 h-8 rounded-[var(--radius-md,8px)] bg-emerald-50 border border-emerald-100 text-[var(--color-brand-primary)] flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" aria-hidden="true" />
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-heading text-2xl sm:text-[28px] font-extrabold text-[var(--color-text-primary)] tabular-nums leading-none tracking-tight">
                  {totalManagedAccounts}
                </span>
                <ArrowRight
                  className="w-4 h-4 text-slate-300 group-hover:text-[var(--color-brand-primary)] group-hover:translate-x-0.5 transition-all shrink-0"
                  aria-hidden="true"
                />
              </div>
              <div className="text-xs text-slate-600 space-y-0.5 pt-1 border-t border-slate-100">
                <div>
                  Nông dân: <strong className="tabular-nums">{data.accounts.farmers_total}</strong>{' '}
                  • Thương nhân:{' '}
                  <strong className="tabular-nums">{data.accounts.buyers_total}</strong>
                </div>
                <div
                  className={
                    totalSuspended > 0 ? 'text-red-700 font-semibold tabular-nums' : 'text-slate-500 tabular-nums'
                  }
                >
                  Đang khóa: {totalSuspended}
                </div>
              </div>
            </Link>

            <Link
              to="/admin/moderation"
              data-testid="admin-summary-moderation"
              className={`group block rounded-[var(--radius-lg,12px)] bg-white border shadow-[0_1px_2px_rgba(15,23,42,0.04),0_2px_6px_rgba(15,23,42,0.025)] hover:shadow-[0_4px_12px_rgba(15,23,42,0.06)] transition-all duration-150 p-4 space-y-2.5 ${
                data.moderation.total_pending > 0
                  ? 'border-amber-200/90 hover:border-amber-300'
                  : 'border-slate-200/90 hover:border-emerald-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--color-text-muted)]">
                  Nội dung chờ kiểm duyệt
                </span>
                <span
                  className={`w-8 h-8 rounded-[var(--radius-md,8px)] border flex items-center justify-center shrink-0 ${
                    data.moderation.total_pending > 0
                      ? 'bg-amber-50 border-amber-200 text-amber-700'
                      : 'bg-emerald-50 border-emerald-100 text-[var(--color-brand-primary)]'
                  }`}
                >
                  <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-heading text-2xl sm:text-[28px] font-extrabold text-[var(--color-text-primary)] tabular-nums leading-none tracking-tight">
                  {data.moderation.total_pending}
                </span>
                <ArrowRight
                  className="w-4 h-4 text-slate-300 group-hover:text-[var(--color-brand-primary)] group-hover:translate-x-0.5 transition-all shrink-0"
                  aria-hidden="true"
                />
              </div>
              <div className="text-xs text-slate-600 space-y-0.5 pt-1 border-t border-slate-100">
                <div>
                  Tin nguồn cung:{' '}
                  <strong className="tabular-nums">{data.moderation.pending_listings}</strong>
                </div>
                <div>
                  Nhu cầu thu mua:{' '}
                  <strong className="tabular-nums">{data.moderation.pending_demands}</strong>
                </div>
              </div>
            </Link>

            <Link
              to="/admin/connections"
              data-testid="admin-summary-proposals"
              className="group block rounded-[var(--radius-lg,12px)] bg-white border border-slate-200/90 hover:border-emerald-300 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_2px_6px_rgba(15,23,42,0.025)] hover:shadow-[0_4px_12px_rgba(15,23,42,0.06)] transition-all duration-150 p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--color-text-muted)]">
                  Đề nghị thu mua
                </span>
                <span className="w-8 h-8 rounded-[var(--radius-md,8px)] bg-sky-50 border border-sky-100 text-sky-700 flex items-center justify-center shrink-0">
                  <Handshake className="w-4 h-4" aria-hidden="true" />
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-heading text-2xl sm:text-[28px] font-extrabold text-[var(--color-text-primary)] tabular-nums leading-none tracking-tight">
                  {data.connections.proposals_pending}
                </span>
                <ArrowRight
                  className="w-4 h-4 text-slate-300 group-hover:text-[var(--color-brand-primary)] group-hover:translate-x-0.5 transition-all shrink-0"
                  aria-hidden="true"
                />
              </div>
              <div className="text-xs text-slate-600 space-y-0.5 pt-1 border-t border-slate-100">
                <div>Đang chờ nông dân phản hồi</div>
                <div>
                  Đã chấp nhận:{' '}
                  <strong className="tabular-nums">{data.connections.proposals_accepted}</strong> ·
                  Tổng <span className="tabular-nums">{data.connections.proposals_total}</span>
                </div>
              </div>
            </Link>

            <Link
              to="/admin/connections?tab=agreements"
              data-testid="admin-summary-agreements"
              className="group block rounded-[var(--radius-lg,12px)] bg-white border border-slate-200/90 hover:border-emerald-300 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_2px_6px_rgba(15,23,42,0.025)] hover:shadow-[0_4px_12px_rgba(15,23,42,0.06)] transition-all duration-150 p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--color-text-muted)]">
                  Thỏa thuận đang hoạt động
                </span>
                <span className="w-8 h-8 rounded-[var(--radius-md,8px)] bg-emerald-50 border border-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <FileCheck2 className="w-4 h-4" aria-hidden="true" />
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-heading text-2xl sm:text-[28px] font-extrabold text-[var(--color-text-primary)] tabular-nums leading-none tracking-tight">
                  {data.connections.agreements_active}
                </span>
                <ArrowRight
                  className="w-4 h-4 text-slate-300 group-hover:text-[var(--color-brand-primary)] group-hover:translate-x-0.5 transition-all shrink-0"
                  aria-hidden="true"
                />
              </div>
              <div className="text-xs text-slate-600 space-y-0.5 pt-1 border-t border-slate-100">
                <div>
                  Cam kết:{' '}
                  <strong className="tabular-nums">
                    {formatKgValue(data.connections.total_committed_quantity_kg)}
                  </strong>
                </div>
                <div>
                  Giữ chỗ:{' '}
                  <strong className="tabular-nums">
                    {formatKgValue(data.connections.total_reserved_quantity_kg)}
                  </strong>
                </div>
              </div>
            </Link>
          </div>

          {/* Pending Action Queue & Quick Links */}
          <Card>
            <CardContent className="p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold font-heading text-slate-900">
                  Công việc cần xử lý
                </h2>
                <span className="text-xs text-slate-500">Cập nhật trực tiếp từ hệ thống</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <Link
                  to="/admin/moderation?tab=listings"
                  className="group flex items-center justify-between gap-3 p-3.5 rounded-[var(--radius-md,8px)] border border-slate-200/90 hover:border-emerald-300 hover:bg-emerald-50/30 transition-all duration-150"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900">
                      Tin nguồn cung chờ duyệt
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5 tabular-nums">
                      Đang công bố: {data.moderation.approved_listings} • Tạm ẩn:{' '}
                      {data.moderation.hidden_listings}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge
                      variant={data.moderation.pending_listings > 0 ? 'warning' : 'success'}
                      size="sm"
                    >
                      {data.moderation.pending_listings} chờ duyệt
                    </Badge>
                    <ArrowRight
                      className="w-4 h-4 text-slate-400 group-hover:text-[var(--color-brand-primary)] group-hover:translate-x-0.5 transition-all"
                      aria-hidden="true"
                    />
                  </div>
                </Link>

                <Link
                  to="/admin/moderation?tab=demands"
                  className="group flex items-center justify-between gap-3 p-3.5 rounded-[var(--radius-md,8px)] border border-slate-200/90 hover:border-emerald-300 hover:bg-emerald-50/30 transition-all duration-150"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900">
                      Nhu cầu thu mua chờ duyệt
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5 tabular-nums">
                      Đang công bố: {data.moderation.approved_demands} • Tạm ẩn:{' '}
                      {data.moderation.hidden_demands}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge
                      variant={data.moderation.pending_demands > 0 ? 'warning' : 'success'}
                      size="sm"
                    >
                      {data.moderation.pending_demands} chờ duyệt
                    </Badge>
                    <ArrowRight
                      className="w-4 h-4 text-slate-400 group-hover:text-[var(--color-brand-primary)] group-hover:translate-x-0.5 transition-all"
                      aria-hidden="true"
                    />
                  </div>
                </Link>

                <Link
                  to={totalSuspended > 0 ? '/admin/users?status=SUSPENDED' : '/admin/users'}
                  className="group flex items-center justify-between gap-3 p-3.5 rounded-[var(--radius-md,8px)] border border-slate-200/90 hover:border-emerald-300 hover:bg-emerald-50/30 transition-all duration-150"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900">
                      Quản lý tài khoản Nông dân &amp; Thương nhân
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5 tabular-nums">
                      Đang hoạt động: {data.accounts.farmers_active + data.accounts.buyers_active} tài
                      khoản
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge variant={totalSuspended > 0 ? 'error' : 'neutral'} size="sm">
                      {totalSuspended} đang khóa
                    </Badge>
                    <ArrowRight
                      className="w-4 h-4 text-slate-400 group-hover:text-[var(--color-brand-primary)] group-hover:translate-x-0.5 transition-all"
                      aria-hidden="true"
                    />
                  </div>
                </Link>

                <Link
                  to="/admin/connections"
                  className="group flex items-center justify-between gap-3 p-3.5 rounded-[var(--radius-md,8px)] border border-slate-200/90 hover:border-emerald-300 hover:bg-emerald-50/30 transition-all duration-150"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900">
                      Giám sát đề nghị &amp; thỏa thuận
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5 tabular-nums">
                      Chờ xác nhận: {data.connections.agreements_pending_confirmation} • Đã xác
                      nhận: {data.connections.agreements_confirmed}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge variant="info" size="sm">
                      {data.connections.agreements_total} thỏa thuận
                    </Badge>
                    <ArrowRight
                      className="w-4 h-4 text-slate-400 group-hover:text-[var(--color-brand-primary)] group-hover:translate-x-0.5 transition-all"
                      aria-hidden="true"
                    />
                  </div>
                </Link>
              </div>
            </CardContent>
          </Card>

          {/* Recent Moderation Logs */}
          <Card>
            <CardContent className="p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-slate-500" aria-hidden="true" />
                  <h2 className="text-base font-bold font-heading text-slate-900">
                    Nhật ký thao tác quản trị gần đây
                  </h2>
                </div>
                <span className="text-xs text-slate-500">10 thao tác mới nhất</span>
              </div>

              {data.recent_moderation_logs.length === 0 ? (
                <div className="rounded-[var(--radius-md,8px)] border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                  Chưa có thao tác kiểm duyệt hoặc khóa tài khoản nào được ghi nhận.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {data.recent_moderation_logs.map((log) => (
                    <div
                      key={log.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge
                            variant={
                              log.action === 'SUSPEND_USER' ||
                              log.action === 'REJECT_LISTING' ||
                              log.action === 'REJECT_DEMAND'
                                ? 'error'
                                : log.action === 'HIDE'
                                  ? 'warning'
                                  : 'success'
                            }
                            size="sm"
                          >
                            {formatAdminModerationAction(log.action, log.target_type)}
                          </Badge>
                          <span className="font-medium text-slate-800">
                            {log.target_type
                              ? `${MODERATION_TARGET_LABELS[log.target_type] ?? 'Mục'} #${log.target_id}`
                              : `#${log.target_id ?? log.id}`}
                          </span>
                          {log.admin_name && (
                            <span className="text-slate-500">• bởi {log.admin_name}</span>
                          )}
                        </div>
                        <p className="text-slate-600 break-words">{log.reason}</p>
                      </div>
                      <div className="text-[11px] text-slate-500 shrink-0">
                        {formatAdminDateTime(log.created_at)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <div className="flex items-start gap-2.5 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-[var(--radius-md,8px)] p-3.5">
            <ShieldAlert className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Mọi thao tác khóa/mở khóa tài khoản và kiểm duyệt nội dung đều được lưu vết tự động.
              Quản trị viên không thể chỉnh sửa thỏa thuận hoặc mở thông tin liên hệ riêng tư của
              nông dân và thương nhân.
            </span>
          </div>
        </>
      ) : null}
    </div>
  )
}

export default AdminDashboardPage
