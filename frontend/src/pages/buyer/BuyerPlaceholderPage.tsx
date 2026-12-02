import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  ChevronRight,
  ClipboardList,
  FileCheck2,
  Handshake,
  MapPin,
  Package,
  RefreshCw,
  Search,
  UserCheck,
  Zap,
} from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Skeleton,
} from '../../components/ui'
import type { BadgeVariant } from '../../components/ui'
import { useAuth } from '../../features/auth'
import {
  AGREEMENT_STATUS_DISPLAY,
  PROPOSAL_STATUS_DISPLAY,
  formatViDateTime,
} from '../../features/farming/constants/farmerLabels'
import { buyerDemandService } from '../../services/api/buyerDemandService'
import type { ApiBuyerDashboardData } from '../../types/connectionCore'
import { formatKgValue, parseApiValidationError } from '../../utils/apiError'

export function BuyerPlaceholderPage() {
  const { user } = useAuth()
  const isProfileIncomplete = user?.is_profile_completed === false

  const [dashboard, setDashboard] = useState<ApiBuyerDashboardData | null>(null)
  const [loading, setLoading] = useState<boolean>(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const reqSeqRef = useRef(0)

  const loadDashboard = useCallback(async () => {
    const reqId = reqSeqRef.current + 1
    reqSeqRef.current = reqId
    setLoading(true)
    setLoadError(null)

    try {
      const data = await buyerDemandService.getBuyerDashboard()
      if (reqSeqRef.current !== reqId) return
      setDashboard(data)
    } catch (err) {
      if (reqSeqRef.current !== reqId) return
      const parsed = parseApiValidationError(
        err,
        'Không thể tải dữ liệu tổng quan thương nhân. Vui lòng thử lại.',
      )
      setLoadError(parsed.message)
    } finally {
      if (reqSeqRef.current === reqId) {
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    void Promise.resolve().then(() => loadDashboard())
  }, [loadDashboard])

  const recentAgreements = dashboard?.recent_agreements ?? []
  const recentProposals = dashboard?.recent_proposals ?? []
  const hasRecentActivity = recentAgreements.length > 0 || recentProposals.length > 0

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[var(--color-border-subtle)] pb-5">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[var(--color-text-primary)] tracking-tight">
            {user?.full_name ? `Xin chào, ${user.full_name}` : 'Tổng quan thương nhân'}
          </h1>
          <p className="text-sm text-[var(--color-text-muted)] mt-1">
            Theo dõi nguồn cung đã duyệt, nhu cầu thu mua, đề nghị đã gửi và thỏa thuận kết nối với
            nhà vườn Nam Bộ.
          </p>
        </div>

        <Link
          to={isProfileIncomplete ? '/buyer/profile' : '/buyer/supply'}
          data-testid="buyer-overview-primary-cta"
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-[var(--radius-md,8px)] bg-[var(--color-brand-primary)] hover:bg-[var(--color-brand-primary-hover)] text-white text-sm font-medium transition-colors shadow-[var(--shadow-subtle)] shrink-0"
        >
          {isProfileIncomplete ? (
            <>
              <UserCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Hoàn thiện hồ sơ</span>
            </>
          ) : (
            <>
              <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Khám phá nguồn cung</span>
            </>
          )}
        </Link>
      </div>

      {/* Incomplete Profile Prompt */}
      {isProfileIncomplete && (
        <Alert variant="warning" title="Hồ sơ thương nhân chưa hoàn thiện">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mt-1">
            <span>
              Cập nhật tên đơn vị thu mua, loại hình kinh doanh và địa chỉ trụ sở để nhà vườn nắm
              rõ thông tin khi bạn gửi đề nghị thu mua.
            </span>
            <Link
              to="/buyer/profile"
              className="inline-flex items-center justify-center px-3.5 py-2 min-h-[40px] rounded-[var(--radius-md,8px)] bg-amber-800 hover:bg-amber-900 text-white text-xs sm:text-sm font-medium transition-colors shrink-0"
            >
              Cập nhật hồ sơ
            </Link>
          </div>
        </Alert>
      )}

      {/* Load Error Banner */}
      {!loading && loadError && (
        <Alert variant="error" title="Không tải được dữ liệu tổng quan">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>{loadError}</span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void loadDashboard()}
              icon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Thử lại
            </Button>
          </div>
        </Alert>
      )}

      {/* 4 Real-Data Summary Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link
          to="/buyer/demands"
          data-testid="buyer-summary-demands"
          className="group flex items-center justify-between gap-3 p-4 rounded-[var(--radius-lg,12px)] bg-white border border-slate-200/90 hover:border-emerald-300 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_2px_6px_rgba(15,23,42,0.025)] hover:shadow-[0_4px_12px_rgba(15,23,42,0.06)] transition-all duration-150"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-[var(--radius-md,8px)] bg-emerald-50 border border-emerald-100 text-[var(--color-brand-primary)] flex items-center justify-center shrink-0">
              <ClipboardList className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-medium text-[var(--color-text-muted)]">
                Nhu cầu thu mua
              </div>
              <div className="mt-0.5 min-h-[26px] flex items-center">
                {loading ? (
                  <Skeleton variant="text" className="h-5 w-20" />
                ) : (
                  <span className="font-heading text-lg font-bold text-[var(--color-text-primary)] leading-tight tabular-nums">
                    {dashboard?.demands.total ?? 0} nhu cầu
                  </span>
                )}
              </div>
              {!loading && dashboard && (
                <div className="text-[11px] text-[var(--color-text-muted)] tabular-nums">
                  {dashboard.demands.approved_open} đang mở · {dashboard.demands.pending_moderation}{' '}
                  chờ duyệt
                </div>
              )}
            </div>
          </div>
          <ChevronRight
            className="w-4 h-4 text-slate-400 group-hover:text-[var(--color-brand-primary)] group-hover:translate-x-0.5 transition-all shrink-0"
            aria-hidden="true"
          />
        </Link>

        <Link
          to="/buyer/proposals"
          data-testid="buyer-summary-proposals"
          className={`group flex items-center justify-between gap-3 p-4 rounded-[var(--radius-lg,12px)] bg-white border shadow-[0_1px_2px_rgba(15,23,42,0.04),0_2px_6px_rgba(15,23,42,0.025)] hover:shadow-[0_4px_12px_rgba(15,23,42,0.06)] transition-all duration-150 ${
            (dashboard?.proposals.pending ?? 0) > 0
              ? 'border-amber-200/90 hover:border-amber-300'
              : 'border-slate-200/90 hover:border-emerald-300'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-[var(--radius-md,8px)] border flex items-center justify-center shrink-0 ${
                (dashboard?.proposals.pending ?? 0) > 0
                  ? 'bg-amber-50 border-amber-200 text-amber-700'
                  : 'bg-emerald-50 border-emerald-100 text-[var(--color-brand-primary)]'
              }`}
            >
              <Handshake className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-medium text-[var(--color-text-muted)]">
                Đề nghị chờ phản hồi
              </div>
              <div className="mt-0.5 min-h-[26px] flex items-center">
                {loading ? (
                  <Skeleton variant="text" className="h-5 w-20" />
                ) : (
                  <span className="font-heading text-lg font-bold text-[var(--color-text-primary)] leading-tight tabular-nums">
                    {dashboard?.proposals.pending ?? 0} đề nghị
                  </span>
                )}
              </div>
              {!loading && dashboard && (
                <div className="text-[11px] text-[var(--color-text-muted)] tabular-nums">
                  Tổng {dashboard.proposals.total} đã gửi · {dashboard.proposals.accepted} được chấp
                  nhận
                </div>
              )}
            </div>
          </div>
          <ChevronRight
            className="w-4 h-4 text-slate-400 group-hover:text-[var(--color-brand-primary)] group-hover:translate-x-0.5 transition-all shrink-0"
            aria-hidden="true"
          />
        </Link>

        <Link
          to="/buyer/agreements"
          data-testid="buyer-summary-agreements"
          className={`group flex items-center justify-between gap-3 p-4 rounded-[var(--radius-lg,12px)] bg-white border shadow-[0_1px_2px_rgba(15,23,42,0.04),0_2px_6px_rgba(15,23,42,0.025)] hover:shadow-[0_4px_12px_rgba(15,23,42,0.06)] transition-all duration-150 ${
            (dashboard?.agreements.pending_confirmation ?? 0) > 0
              ? 'border-amber-200/90 hover:border-amber-300'
              : 'border-slate-200/90 hover:border-emerald-300'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-[var(--radius-md,8px)] border flex items-center justify-center shrink-0 ${
                (dashboard?.agreements.pending_confirmation ?? 0) > 0
                  ? 'bg-amber-50 border-amber-200 text-amber-700'
                  : 'bg-emerald-50 border-emerald-100 text-[var(--color-brand-primary)]'
              }`}
            >
              <FileCheck2 className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-medium text-[var(--color-text-muted)]">
                Thỏa thuận đang hoạt động
              </div>
              <div className="mt-0.5 min-h-[26px] flex items-center">
                {loading ? (
                  <Skeleton variant="text" className="h-5 w-20" />
                ) : (
                  <span className="font-heading text-lg font-bold text-[var(--color-text-primary)] leading-tight tabular-nums">
                    {dashboard?.agreements.active_count ?? 0} thỏa thuận
                  </span>
                )}
              </div>
              {!loading && dashboard && (
                <div className="text-[11px] text-[var(--color-text-muted)] tabular-nums">
                  {dashboard.agreements.pending_confirmation} chờ xác nhận ·{' '}
                  {dashboard.agreements.confirmed} đã cam kết
                </div>
              )}
            </div>
          </div>
          <ChevronRight
            className="w-4 h-4 text-slate-400 group-hover:text-[var(--color-brand-primary)] group-hover:translate-x-0.5 transition-all shrink-0"
            aria-hidden="true"
          />
        </Link>

        <Link
          to="/buyer/agreements"
          data-testid="buyer-summary-committed"
          className="group flex items-center justify-between gap-3 p-4 rounded-[var(--radius-lg,12px)] bg-white border border-slate-200/90 hover:border-emerald-300 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_2px_6px_rgba(15,23,42,0.025)] hover:shadow-[0_4px_12px_rgba(15,23,42,0.06)] transition-all duration-150"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-[var(--radius-md,8px)] bg-emerald-50 border border-emerald-100 text-[var(--color-brand-primary)] flex items-center justify-center shrink-0">
              <Package className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-medium text-[var(--color-text-muted)]">
                Khối lượng đã cam kết
              </div>
              <div className="mt-0.5 min-h-[26px] flex items-center">
                {loading ? (
                  <Skeleton variant="text" className="h-5 w-24" />
                ) : (
                  <span className="font-heading text-lg font-bold text-[var(--color-text-primary)] leading-tight tabular-nums">
                    {formatKgValue(dashboard?.agreements.total_committed_quantity_kg ?? '0')}
                  </span>
                )}
              </div>
              {!loading && dashboard && (
                <div className="text-[11px] text-[var(--color-text-muted)] tabular-nums">
                  Đang giữ chỗ: {formatKgValue(dashboard.agreements.total_reserved_quantity_kg)}
                </div>
              )}
            </div>
          </div>
          <ChevronRight
            className="w-4 h-4 text-slate-400 group-hover:text-[var(--color-brand-primary)] group-hover:translate-x-0.5 transition-all shrink-0"
            aria-hidden="true"
          />
        </Link>
      </div>

      {/* Main 2-column content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Recent Proposals & Agreements */}
        <Card className="lg:col-span-7 overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between gap-3 py-4 px-5">
            <CardTitle className="flex items-center gap-2 text-base">
              <FileCheck2
                className="w-4 h-4 text-[var(--color-brand-primary)] shrink-0"
                aria-hidden="true"
              />
              <span>Hoạt động kết nối gần đây</span>
            </CardTitle>
            <Link
              to="/buyer/agreements"
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-brand-primary)] hover:text-[var(--color-brand-dark)]"
            >
              <span>Xem thỏa thuận</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </CardHeader>

          {loading && (
            <CardContent className="p-5 space-y-3" aria-label="Đang tải hoạt động gần đây">
              <Skeleton variant="rectangular" className="h-14 w-full" />
              <Skeleton variant="rectangular" className="h-14 w-full" />
              <Skeleton variant="rectangular" className="h-14 w-full" />
            </CardContent>
          )}

          {!loading && !hasRecentActivity && (
            <CardContent className="p-5">
              <div className="p-6 rounded-[var(--radius-md,8px)] border border-dashed border-[var(--color-border-default)] bg-slate-50/60 text-center space-y-3">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                    Chưa có đề nghị hoặc thỏa thuận thu mua nào
                  </p>
                  <p className="text-xs sm:text-sm text-[var(--color-text-muted)]">
                    Khám phá các nguồn cung đã được duyệt hoặc đăng nhu cầu thu mua để kết nối trực
                    tiếp với nhà vườn.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Link to="/buyer/supply">
                    <Button variant="primary" size="sm" icon={<Search className="w-3.5 h-3.5" />}>
                      Khám phá nguồn cung
                    </Button>
                  </Link>
                  <Link to="/buyer/demands">
                    <Button variant="secondary" size="sm">
                      Đăng nhu cầu thu mua
                    </Button>
                  </Link>
                </div>
              </div>
            </CardContent>
          )}

          {!loading && hasRecentActivity && (
            <div className="divide-y divide-[var(--color-border-subtle)]">
              {recentAgreements.slice(0, 3).map((agreement) => {
                const statusMeta = AGREEMENT_STATUS_DISPLAY[agreement.status] ?? {
                  label: agreement.status,
                  variant: 'neutral' as BadgeVariant,
                }
                return (
                  <Link
                    key={`ag-${agreement.id}`}
                    to="/buyer/agreements"
                    className="flex items-start justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/80 transition-colors"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-mono font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                          {agreement.code}
                        </span>
                        <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                          {agreement.agreed_crop_name} — {agreement.agreed_variety}
                        </span>
                        <Badge variant={statusMeta.variant} size="sm">
                          {statusMeta.label}
                        </Badge>
                      </div>
                      <div className="text-xs text-[var(--color-text-muted)]">
                        {agreement.farmer_summary.farm_name} ·{' '}
                        {formatKgValue(agreement.agreed_quantity_kg)} · {agreement.agreed_price}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" aria-hidden="true" />
                  </Link>
                )
              })}

              {recentProposals.slice(0, 3).map((proposal) => {
                const statusMeta = PROPOSAL_STATUS_DISPLAY[proposal.status] ?? {
                  label: proposal.status,
                  variant: 'neutral' as BadgeVariant,
                }
                const cropTitle = [
                  proposal.listing_summary?.crop_name,
                  proposal.listing_summary?.variety,
                ]
                  .filter(Boolean)
                  .join(' — ')
                return (
                  <Link
                    key={`pr-${proposal.id}`}
                    to="/buyer/proposals"
                    className="flex items-start justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/80 transition-colors"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                          Đề nghị: {cropTitle || 'Nông sản'}
                        </span>
                        <Badge variant={statusMeta.variant} size="sm">
                          {statusMeta.label}
                        </Badge>
                      </div>
                      <div className="text-xs text-[var(--color-text-muted)]">
                        {proposal.farmer_summary.farm_name} ·{' '}
                        {formatKgValue(proposal.proposed_quantity_kg)} · Gửi lúc{' '}
                        {formatViDateTime(proposal.created_at)}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" aria-hidden="true" />
                  </Link>
                )
              })}
            </div>
          )}
        </Card>

        {/* Right: Quick Actions */}
        <Card className="lg:col-span-5 overflow-hidden">
          <CardHeader className="py-4 px-5">
            <CardTitle className="flex items-center gap-2 text-base">
              <Zap
                className="w-4 h-4 text-[var(--color-brand-primary)] shrink-0"
                aria-hidden="true"
              />
              <span>Thao tác nhanh</span>
            </CardTitle>
          </CardHeader>

          <div className="divide-y divide-[var(--color-border-subtle)]">
            {(dashboard?.agreements.pending_confirmation ?? 0) > 0 && (
              <Link
                to="/buyer/agreements"
                className="group flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/80 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-[var(--radius-md,8px)] bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                    <FileCheck2 className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--color-text-primary)] group-hover:text-[var(--color-brand-dark)]">
                      Xác nhận {dashboard?.agreements.pending_confirmation} thỏa thuận đang chờ
                    </div>
                    <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                      Hoàn tất xác nhận hai chiều để chốt cam kết và mở thông tin liên hệ nhà vườn
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[var(--color-brand-primary)] shrink-0" />
              </Link>
            )}

            <Link
              to="/buyer/supply"
              className="group flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/80 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-[var(--radius-md,8px)] bg-emerald-50 border border-emerald-100 text-[var(--color-brand-primary)] flex items-center justify-center shrink-0">
                  <Search className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[var(--color-text-primary)] group-hover:text-[var(--color-brand-dark)]">
                    Khám phá nguồn cung đã duyệt
                  </div>
                  <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                    Lọc nguồn nông sản theo cây trồng, địa phương, khối lượng và gửi đề nghị
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[var(--color-brand-primary)] shrink-0" />
            </Link>

            <Link
              to="/buyer/demands"
              className="group flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/80 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-[var(--radius-md,8px)] bg-emerald-50 border border-emerald-100 text-[var(--color-brand-primary)] flex items-center justify-center shrink-0">
                  <ClipboardList className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[var(--color-text-primary)] group-hover:text-[var(--color-brand-dark)]">
                    Đăng &amp; quản lý nhu cầu thu mua
                  </div>
                  <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                    Công bố nhu cầu để hệ thống gợi ý đến các nhà vườn có mùa vụ phù hợp
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[var(--color-brand-primary)] shrink-0" />
            </Link>

            <Link
              to="/buyer/proposals"
              className="group flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/80 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-[var(--radius-md,8px)] bg-emerald-50 border border-emerald-100 text-[var(--color-brand-primary)] flex items-center justify-center shrink-0">
                  <Handshake className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[var(--color-text-primary)] group-hover:text-[var(--color-brand-dark)]">
                    Theo dõi đề nghị đã gửi
                  </div>
                  <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                    Kiểm tra phản hồi của nhà vườn hoặc rút đề nghị khi chưa được chấp nhận
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[var(--color-brand-primary)] shrink-0" />
            </Link>

            <Link
              to="/map"
              className="group flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/80 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-[var(--radius-md,8px)] bg-emerald-50 border border-emerald-100 text-[var(--color-brand-primary)] flex items-center justify-center shrink-0">
                  <MapPin className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[var(--color-text-primary)] group-hover:text-[var(--color-brand-dark)]">
                    Tra cứu bản đồ nông nghiệp Nam Bộ
                  </div>
                  <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                    Xem phân bố thống kê vùng trồng và nguồn cung cấp tỉnh/thành
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[var(--color-brand-primary)] shrink-0" />
            </Link>
          </div>
        </Card>
      </div>
    </div>
  )
}

export default BuyerPlaceholderPage
