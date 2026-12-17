import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  CalendarClock,
  ClipboardList,
  FileCheck2,
  Handshake,
  MapPin,
  Package,
  RefreshCw,
  Search,
  UserCheck,
} from 'lucide-react'
import { PortalKpiCard } from '../../components/portal/PortalKpiCard'
import { PortalRefreshButton } from '../../components/portal/PortalRefreshButton'
import { Alert, Badge, Button, Skeleton } from '../../components/ui'
import type { BadgeVariant } from '../../components/ui'
import { useAuth } from '../../features/auth'
import { CropIconBadge } from '../../features/farming/components/CropIconVisual'
import {
  AGREEMENT_STATUS_DISPLAY,
  PROPOSAL_STATUS_DISPLAY,
  formatViDate,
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
  const [activityTab, setActivityTab] = useState<'agreements' | 'proposals'>('agreements')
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
  const featuredSupplies = dashboard?.featured_supplies ?? []
  const upcomingPickups = dashboard?.upcoming_pickups ?? []
  const savedCount = dashboard?.saved_listings_count ?? 0
  const pendingConfirmCount = dashboard?.agreements.pending_confirmation ?? 0
  const pendingProposalCount = dashboard?.proposals.pending ?? 0
  const waitingMyConfirm = dashboard?.action_required?.agreements_waiting_my_confirm ?? pendingConfirmCount
  const upcoming7d = dashboard?.action_required?.upcoming_pickups_7d ?? 0
  const greetingName = user?.full_name?.trim() || 'thương nhân'

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-7 space-y-6">
      {/* Header — unified with Farmer & Admin portals */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[28px] sm:text-[30px] font-bold font-heading text-[#063D2C] tracking-tight leading-tight">
            Tổng quan thu mua
          </h1>
          <p className="text-[14px] text-[#52645C] mt-1">
            Xin chào {greetingName} — theo dõi nguồn cung, nhu cầu thu mua, đề nghị và lịch nhận hàng.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <PortalRefreshButton onClick={() => void loadDashboard()} loading={loading} />
          <Link
            to={isProfileIncomplete ? '/buyer/profile' : '/buyer/supply'}
            data-testid="buyer-overview-primary-cta"
            className="inline-flex items-center justify-center gap-2 px-4 h-10 rounded-xl bg-[#087F5B] hover:bg-[#06694B] text-white text-[13.5px] font-semibold transition-colors whitespace-nowrap"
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
      </div>

      {/* Incomplete Profile Prompt — unified with Farmer style */}
      {isProfileIncomplete && (
        <div className="rounded-xl bg-[#E6F3EB] border border-[#DFE7E2] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="text-[14px] text-[#063D2C]">
            <strong>Hoàn thiện hồ sơ thương nhân:</strong> Cập nhật tên đơn vị, loại hình và địa chỉ để nhà vườn yên tâm khi nhận đề nghị.
          </div>
          <Link
            to="/buyer/profile"
            className="inline-flex items-center justify-center h-10 px-4 rounded-xl bg-[#087F5B] hover:bg-[#06694B] text-white text-[13px] font-semibold shrink-0"
          >
            Cập nhật hồ sơ
          </Link>
        </div>
      )}

      {/* Load Error */}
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

      {/* 4 Unified Clickable KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div data-testid="buyer-summary-demands">
          <PortalKpiCard
            to="/buyer/demands"
            label="Nhu cầu thu mua"
            value={dashboard?.demands.total ?? 0}
            sublabel={`${dashboard?.demands.approved_open ?? 0} đang mở · ${dashboard?.demands.pending_moderation ?? 0} chờ duyệt`}
            icon={<ClipboardList className="w-5 h-5" />}
            loading={loading && !dashboard}
          />
        </div>
        <div data-testid="buyer-summary-proposals">
          <PortalKpiCard
            to="/buyer/proposals"
            label="Đề nghị chờ phản hồi"
            value={pendingProposalCount}
            sublabel={`Tổng ${dashboard?.proposals.total ?? 0} · ${dashboard?.proposals.accepted ?? 0} đã chấp nhận`}
            icon={<Handshake className="w-5 h-5" />}
            tone={pendingProposalCount > 0 ? 'warning' : 'default'}
            loading={loading && !dashboard}
          />
        </div>
        <div data-testid="buyer-summary-agreements">
          <PortalKpiCard
            to="/buyer/agreements"
            label="Thỏa thuận hoạt động"
            value={dashboard?.agreements.active_count ?? 0}
            sublabel={`${pendingConfirmCount} chờ xác nhận · ${dashboard?.agreements.confirmed ?? 0} đã cam kết`}
            icon={<FileCheck2 className="w-5 h-5" />}
            tone={pendingConfirmCount > 0 ? 'warning' : 'default'}
            loading={loading && !dashboard}
          />
        </div>
        <div data-testid="buyer-summary-committed">
          <PortalKpiCard
            to="/buyer/reports"
            label="Sản lượng đã cam kết"
            value={formatKgValue(dashboard?.agreements.total_committed_quantity_kg ?? '0')}
            sublabel={`Đang giữ chỗ: ${formatKgValue(dashboard?.agreements.total_reserved_quantity_kg ?? '0')}`}
            icon={<Package className="w-5 h-5" />}
            loading={loading && !dashboard}
          />
        </div>
      </div>

      {/* Compact Quick Actions Bar — exact match with Farmer portal */}
      <div className="bg-white border border-[#DFE7E2] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-[13px] font-semibold text-[#52645C] mr-1">Thao tác nhanh:</span>
          <Link
            to="/buyer/demands"
            className="inline-flex items-center h-10 px-3.5 rounded-xl border border-[#DFE7E2] bg-white hover:bg-[#F5F7F6] text-[13px] font-semibold text-[#063D2C] transition-colors"
          >
            + Đăng nhu cầu thu mua
          </Link>
          <Link
            to="/buyer/matches"
            className="inline-flex items-center h-10 px-3.5 rounded-xl border border-[#DFE7E2] bg-white hover:bg-[#F5F7F6] text-[13px] font-semibold text-[#063D2C] transition-colors"
          >
            Nguồn cung phù hợp
          </Link>
          <Link
            to="/buyer/saved"
            className="inline-flex items-center h-10 px-3.5 rounded-xl border border-[#DFE7E2] bg-white hover:bg-[#F5F7F6] text-[13px] font-semibold text-[#063D2C] transition-colors"
          >
            Đã lưu ({savedCount})
          </Link>
          <Link
            to="/buyer/calendar"
            className="inline-flex items-center h-10 px-3.5 rounded-xl border border-[#DFE7E2] bg-white hover:bg-[#F5F7F6] text-[13px] font-semibold text-[#063D2C] transition-colors"
          >
            Lịch nhận hàng
          </Link>
        </div>

        <Link
          to="/buyer/reports"
          className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#087F5B] hover:underline"
        >
          <span>Xem thống kê thu mua</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </Link>
      </div>

      {/* Main 2-Column Grid (7 / 5 — aligned with Farmer portal) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:items-start">
        {/* Left Column (7 cols): Featured Open Supplies + Recent Activity */}
        <div className="lg:col-span-7 space-y-5">
          {/* Featured Open Supplies */}
          <section className="bg-white border border-[#DFE7E2] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[18px] font-semibold text-[#063D2C]">
                Nguồn cung đang mở kết nối
              </h2>
              <Link
                to="/buyer/supply"
                className="text-[13px] font-semibold text-[#087F5B] hover:underline shrink-0"
              >
                Xem tất cả →
              </Link>
            </div>

            {loading && !dashboard ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Skeleton className="h-28 rounded-xl" />
                <Skeleton className="h-28 rounded-xl" />
              </div>
            ) : featuredSupplies.length === 0 ? (
              <div className="rounded-xl bg-[#F5F7F6] border border-[#DFE7E2] p-6 text-center space-y-2.5">
                <p className="text-[15px] font-semibold text-[#063D2C]">
                  Chưa có nguồn cung đang mở
                </p>
                <p className="text-[13.5px] text-[#52645C] max-w-md mx-auto">
                  Đăng nhu cầu thu mua để hệ thống tự động đối chiếu khi nhà vườn công bố sản lượng mới.
                </p>
                <div className="pt-1">
                  <Link
                    to="/buyer/demands"
                    className="inline-flex items-center justify-center h-10 px-4 rounded-xl bg-[#087F5B] hover:bg-[#06694B] text-white text-[13.5px] font-semibold transition-colors"
                  >
                    Đăng nhu cầu thu mua
                  </Link>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {featuredSupplies.map((supply) => {
                  const loc = [supply.location.commune_name, supply.location.province_name]
                    .filter(Boolean)
                    .join(', ')
                  return (
                    <Link
                      key={supply.id}
                      to={`/buyer/supply/${supply.id}`}
                      className="rounded-xl border border-[#DFE7E2] hover:border-[#087F5B] hover:bg-[#F5F7F6]/40 p-4 flex flex-col justify-between gap-3 transition-colors group"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <CropIconBadge
                          crop={{ name: supply.crop_name || 'Nông sản' }}
                          size="sm"
                          fallback="sprout"
                        />
                        <div className="min-w-0 space-y-1">
                          <div className="font-semibold text-[15px] text-[#063D2C] group-hover:text-[#087F5B] truncate">
                            {supply.crop_name || 'Nông sản'}
                            {supply.variety ? ` · ${supply.variety}` : ''}
                          </div>
                          <div className="text-[12.5px] text-[#52645C] flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-[#087F5B] shrink-0" aria-hidden="true" />
                            <span className="truncate">{loc || 'Nam Bộ'}</span>
                          </div>
                        </div>
                      </div>

                      <div className="pt-2.5 border-t border-[#DFE7E2]/70 flex items-center justify-between gap-2 text-[12.5px]">
                        <strong className="text-[#087F5B] tabular-nums">
                          {formatKgValue(supply.available_quantity_kg)}
                        </strong>
                        <span className="text-[#52645C] tabular-nums">
                          TH: {formatViDate(supply.expected_harvest_date)}
                        </span>
                      </div>
                    </Link>
                  )
                })}
              </div>
            )}
          </section>

          {/* Recent Agreements & Proposals */}
          <section className="bg-white border border-[#DFE7E2] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActivityTab('agreements')}
                  className={`px-3 py-1.5 rounded-lg text-[13.5px] font-semibold transition-colors cursor-pointer ${
                    activityTab === 'agreements'
                      ? 'bg-[#E6F3EB] text-[#063D2C]'
                      : 'text-[#52645C] hover:bg-[#F5F7F6]'
                  }`}
                >
                  Thỏa thuận ({recentAgreements.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActivityTab('proposals')}
                  className={`px-3 py-1.5 rounded-lg text-[13.5px] font-semibold transition-colors cursor-pointer ${
                    activityTab === 'proposals'
                      ? 'bg-[#E6F3EB] text-[#063D2C]'
                      : 'text-[#52645C] hover:bg-[#F5F7F6]'
                  }`}
                >
                  Đề nghị ({recentProposals.length})
                </button>
              </div>
              <Link
                to={activityTab === 'agreements' ? '/buyer/agreements' : '/buyer/proposals'}
                className="text-[13px] font-semibold text-[#087F5B] hover:underline"
              >
                Xem tất cả →
              </Link>
            </div>

            {loading && !dashboard ? (
              <div className="space-y-2.5">
                <Skeleton className="h-14 rounded-xl" />
                <Skeleton className="h-14 rounded-xl" />
              </div>
            ) : activityTab === 'agreements' ? (
              recentAgreements.length === 0 ? (
                <div className="rounded-xl bg-[#F5F7F6] border border-[#DFE7E2] p-5 text-center text-[13.5px] text-[#52645C]">
                  Chưa có thỏa thuận cam kết nào.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {recentAgreements.map((ag) => {
                    const st = AGREEMENT_STATUS_DISPLAY[ag.status] ?? {
                      label: ag.status,
                      variant: 'default' as BadgeVariant,
                    }
                    return (
                      <Link
                        key={ag.id}
                        to={`/buyer/agreements?agreement_id=${ag.id}`}
                        className="rounded-xl border border-[#DFE7E2] hover:border-[#087F5B] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="font-semibold text-[14px] text-[#063D2C] truncate">
                            {ag.agreed_crop_name}
                            {ag.agreed_variety ? ` · ${ag.agreed_variety}` : ''}
                          </div>
                          <div className="text-[12.5px] text-[#52645C] tabular-nums">
                            {formatKgValue(ag.agreed_quantity_kg)} · Nhận {formatViDate(ag.agreed_pickup_date)} ·{' '}
                            {ag.farmer_summary.farm_name}
                          </div>
                        </div>
                        <Badge variant={st.variant} size="sm">
                          {st.label}
                        </Badge>
                      </Link>
                    )
                  })}
                </div>
              )
            ) : recentProposals.length === 0 ? (
              <div className="rounded-xl bg-[#F5F7F6] border border-[#DFE7E2] p-5 text-center text-[13.5px] text-[#52645C]">
                Chưa có đề nghị hoặc báo giá nào.
              </div>
            ) : (
              <div className="space-y-2.5">
                {recentProposals.map((pr) => {
                  const st = PROPOSAL_STATUS_DISPLAY[pr.status] ?? {
                    label: pr.status,
                    variant: 'default' as BadgeVariant,
                  }
                  return (
                    <Link
                      key={pr.id}
                      to="/buyer/proposals"
                      className="rounded-xl border border-[#DFE7E2] hover:border-[#087F5B] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="font-semibold text-[14px] text-[#063D2C] truncate">
                          {pr.listing_summary?.crop_name || 'Tin nguồn cung'}
                          {pr.listing_summary?.variety ? ` · ${pr.listing_summary.variety}` : ''}
                        </div>
                        <div className="text-[12.5px] text-[#52645C] tabular-nums">
                          {formatKgValue(pr.proposed_quantity_kg)} · {pr.proposed_price} ·{' '}
                          {formatViDateTime(pr.created_at)}
                        </div>
                      </div>
                      <Badge variant={st.variant} size="sm">
                        {st.label}
                      </Badge>
                    </Link>
                  )
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right Column (5 cols): Việc cần quan tâm + Lịch nhận hàng sắp tới */}
        <div className="lg:col-span-5 space-y-5">
          {/* Việc cần xử lý — matches Farmer's "Việc cần quan tâm" */}
          <section className="bg-white border border-[#DFE7E2] rounded-xl p-5 space-y-3.5">
            <h2 className="text-[18px] font-semibold text-[#063D2C]">Việc cần xử lý</h2>

            <div className="space-y-2.5">
              <Link
                to="/buyer/agreements"
                className="flex items-center justify-between gap-3 rounded-xl bg-[#F5F7F6] border border-[#DFE7E2] hover:border-[#087F5B] p-3.5 transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-[13.5px] font-semibold text-[#063D2C]">
                    Thỏa thuận chờ xác nhận
                  </div>
                  <div className="text-[12.5px] text-[#52645C] mt-0.5">
                    Xác nhận 2 phía để mở liên hệ
                  </div>
                </div>
                <span
                  className={`min-w-[30px] h-7 px-2 rounded-lg text-xs font-bold inline-flex items-center justify-center tabular-nums shrink-0 ${
                    waitingMyConfirm > 0
                      ? 'bg-[#FEF3C7] text-[#B45309]'
                      : 'bg-white border border-[#DFE7E2] text-[#52645C]'
                  }`}
                >
                  {waitingMyConfirm}
                </span>
              </Link>

              <Link
                to="/buyer/proposals"
                className="flex items-center justify-between gap-3 rounded-xl bg-[#F5F7F6] border border-[#DFE7E2] hover:border-[#087F5B] p-3.5 transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-[13.5px] font-semibold text-[#063D2C]">
                    Đề nghị chờ phản hồi
                  </div>
                  <div className="text-[12.5px] text-[#52645C] mt-0.5">
                    Theo dõi đề nghị &amp; báo giá mới
                  </div>
                </div>
                <span
                  className={`min-w-[30px] h-7 px-2 rounded-lg text-xs font-bold inline-flex items-center justify-center tabular-nums shrink-0 ${
                    pendingProposalCount > 0
                      ? 'bg-[#FEF3C7] text-[#B45309]'
                      : 'bg-white border border-[#DFE7E2] text-[#52645C]'
                  }`}
                >
                  {pendingProposalCount}
                </span>
              </Link>

              <Link
                to="/buyer/calendar"
                className="flex items-center justify-between gap-3 rounded-xl bg-[#F5F7F6] border border-[#DFE7E2] hover:border-[#087F5B] p-3.5 transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-[13.5px] font-semibold text-[#063D2C] inline-flex items-center gap-1.5">
                    <CalendarClock className="w-4 h-4 text-[#087F5B]" aria-hidden="true" />
                    <span>Lịch nhận hàng 7 ngày tới</span>
                  </div>
                  <div className="text-[12.5px] text-[#52645C] mt-0.5">
                    Mốc nhận hàng đã lên lịch
                  </div>
                </div>
                <span className="min-w-[30px] h-7 px-2 rounded-lg text-xs font-bold bg-[#E6F3EB] text-[#063D2C] inline-flex items-center justify-center tabular-nums shrink-0">
                  {upcoming7d}
                </span>
              </Link>
            </div>
          </section>

          {/* Lịch nhận hàng sắp tới */}
          <section className="bg-white border border-[#DFE7E2] rounded-xl p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[18px] font-semibold text-[#063D2C]">Lịch nhận hàng sắp tới</h2>
              <Link
                to="/buyer/calendar"
                className="text-[13px] font-semibold text-[#087F5B] hover:underline shrink-0"
              >
                Xem lịch →
              </Link>
            </div>

            {loading && !dashboard ? (
              <div className="space-y-2.5">
                <Skeleton className="h-14 rounded-xl" />
                <Skeleton className="h-14 rounded-xl" />
              </div>
            ) : upcomingPickups.length === 0 ? (
              <div className="rounded-xl bg-[#F5F7F6] border border-[#DFE7E2] p-5 text-center text-[13px] text-[#52645C]">
                Chưa có mốc nhận hàng sắp tới.
              </div>
            ) : (
              <div className="space-y-2.5">
                {upcomingPickups.map((item) => {
                  const isConfirmed = item.status === 'CONFIRMED'
                  return (
                    <Link
                      key={item.id}
                      to="/buyer/calendar"
                      className="block rounded-xl bg-[#F5F7F6] border border-[#DFE7E2] hover:border-[#087F5B] p-3.5 transition-colors space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#087F5B] tabular-nums">
                          {formatViDate(item.agreed_pickup_date)}
                        </span>
                        <Badge variant={isConfirmed ? 'success' : 'warning'} size="sm">
                          {isConfirmed ? 'Đã xác nhận' : 'Dự kiến'}
                        </Badge>
                      </div>
                      <div className="text-[14px] font-semibold text-[#063D2C] truncate">
                        {item.agreed_crop_name} · {formatKgValue(item.agreed_quantity_kg)}
                      </div>
                      <div className="text-[12.5px] text-[#52645C] truncate">
                        {item.listing_summary?.location?.province_name || 'Nam Bộ'}
                      </div>
                    </Link>
                  )
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}

export default BuyerPlaceholderPage
