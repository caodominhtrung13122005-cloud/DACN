import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BarChart3,
  Bookmark,
  CalendarClock,
  ChevronRight,
  ClipboardList,
  FileCheck2,
  Handshake,
  MapPin,
  Package,
  RefreshCw,
  Search,
  Target,
  UserCheck,
} from 'lucide-react'
import { PortalRefreshButton } from '../../components/portal/PortalRefreshButton'
import { Alert, Badge, Button, Skeleton } from '../../components/ui'
import type { BadgeVariant } from '../../components/ui'
import { useAuth } from '../../features/auth'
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
  const hasActivity =
    dashboard?.has_activity ??
    ((dashboard?.demands.total ?? 0) > 0 || recentAgreements.length > 0 || recentProposals.length > 0)

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-7 space-y-6">
      {/* Header Row — clean typography-first per Figma 35:453 */}
      <section className="rounded-2xl bg-white border border-[#DFE7E2] px-5 py-5 sm:px-6 sm:py-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#087F5B]">
            Cổng Thương nhân MEKAGREEN
          </div>
          <h1 className="font-heading text-2xl sm:text-[28px] font-extrabold text-[#063D2C] tracking-[-0.02em] leading-tight">
            {user?.full_name ? `Xin chào, ${user.full_name}` : 'Tổng quan thu mua'}
          </h1>
          <p className="text-sm text-[#52645C] leading-relaxed">
            Theo dõi nguồn cung đã kiểm duyệt, nhu cầu thu mua, đề nghị gửi nhà vườn và lịch nhận hàng Nam Bộ.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <PortalRefreshButton onClick={() => void loadDashboard()} loading={loading} />
          <Link
            to={isProfileIncomplete ? '/buyer/profile' : '/buyer/supply'}
            data-testid="buyer-overview-primary-cta"
            className="inline-flex items-center justify-center gap-2 px-4 h-10 rounded-xl bg-[#087F5B] hover:bg-[#06694B] text-white text-sm font-semibold transition-colors whitespace-nowrap"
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

          <Link
            to="/buyer/demands"
            className="inline-flex items-center justify-center gap-2 px-4 h-10 rounded-xl bg-white hover:bg-[#F5F7F6] text-[#063D2C] border border-[#DFE7E2] text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <ClipboardList className="w-4 h-4 text-[#087F5B] shrink-0" aria-hidden="true" />
            <span>Đăng nhu cầu thu mua</span>
          </Link>
        </div>
      </section>

      {/* Incomplete Profile Alert */}
      {isProfileIncomplete && (
        <Alert variant="warning" title="Hồ sơ thương nhân chưa hoàn thiện">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mt-1">
            <span>
              Cập nhật tên đơn vị thu mua, loại hình kinh doanh và địa chỉ trụ sở để nhà vườn nắm rõ thông tin khi nhận đề nghị.
            </span>
            <Link
              to="/buyer/profile"
              className="inline-flex items-center justify-center px-4 py-2 min-h-[38px] rounded-xl bg-amber-800 hover:bg-amber-900 text-white text-xs sm:text-sm font-semibold transition-colors shrink-0"
            >
              Cập nhật hồ sơ
            </Link>
          </div>
        </Alert>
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

      {/* 4 KPI Cards — unified with Admin GĐ4C & Farmer GĐ5 */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Link
          to="/buyer/demands"
          data-testid="buyer-summary-demands"
          className="group rounded-2xl bg-white border border-[#DFE7E2] hover:border-[#087F5B] p-5 transition-colors flex items-start justify-between gap-3"
        >
          <div className="min-w-0 space-y-1.5">
            <div className="text-[13px] font-medium text-[#52645C]">Nhu cầu thu mua</div>
            <div className="min-h-[32px] flex items-center">
              {loading ? (
                <Skeleton variant="text" className="h-7 w-16" />
              ) : (
                <span className="font-heading text-[26px] font-extrabold text-[#063D2C] leading-none tabular-nums">
                  {dashboard?.demands.total ?? 0}
                </span>
              )}
            </div>
            {!loading && dashboard && (
              <div className="text-xs text-[#52645C] tabular-nums">
                {dashboard.demands.approved_open} đang mở · {dashboard.demands.pending_moderation} chờ duyệt
              </div>
            )}
          </div>
          <span className="w-10 h-10 rounded-xl bg-[#E6F3EB] text-[#087F5B] flex items-center justify-center shrink-0">
            <ClipboardList className="w-5 h-5" aria-hidden="true" />
          </span>
        </Link>

        <Link
          to="/buyer/proposals"
          data-testid="buyer-summary-proposals"
          className={`group rounded-2xl bg-white border p-5 transition-colors flex items-start justify-between gap-3 ${
            pendingProposalCount > 0
              ? 'border-amber-300 hover:border-amber-500'
              : 'border-[#DFE7E2] hover:border-[#087F5B]'
          }`}
        >
          <div className="min-w-0 space-y-1.5">
            <div className="text-[13px] font-medium text-[#52645C]">Đề nghị chờ phản hồi</div>
            <div className="min-h-[32px] flex items-center">
              {loading ? (
                <Skeleton variant="text" className="h-7 w-16" />
              ) : (
                <span
                  className={`font-heading text-[26px] font-extrabold leading-none tabular-nums ${
                    pendingProposalCount > 0 ? 'text-amber-700' : 'text-[#063D2C]'
                  }`}
                >
                  {pendingProposalCount}
                </span>
              )}
            </div>
            {!loading && dashboard && (
              <div className="text-xs text-[#52645C] tabular-nums">
                Tổng {dashboard.proposals.total} đã gửi · {dashboard.proposals.accepted} chấp nhận
              </div>
            )}
          </div>
          <span
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              pendingProposalCount > 0
                ? 'bg-amber-50 text-amber-700'
                : 'bg-[#E6F3EB] text-[#087F5B]'
            }`}
          >
            <Handshake className="w-5 h-5" aria-hidden="true" />
          </span>
        </Link>

        <Link
          to="/buyer/agreements"
          data-testid="buyer-summary-agreements"
          className={`group rounded-2xl bg-white border p-5 transition-colors flex items-start justify-between gap-3 ${
            pendingConfirmCount > 0
              ? 'border-amber-300 hover:border-amber-500'
              : 'border-[#DFE7E2] hover:border-[#087F5B]'
          }`}
        >
          <div className="min-w-0 space-y-1.5">
            <div className="text-[13px] font-medium text-[#52645C]">Thỏa thuận hoạt động</div>
            <div className="min-h-[32px] flex items-center">
              {loading ? (
                <Skeleton variant="text" className="h-7 w-16" />
              ) : (
                <span
                  className={`font-heading text-[26px] font-extrabold leading-none tabular-nums ${
                    pendingConfirmCount > 0 ? 'text-amber-700' : 'text-[#063D2C]'
                  }`}
                >
                  {dashboard?.agreements.active_count ?? 0}
                </span>
              )}
            </div>
            {!loading && dashboard && (
              <div className="text-xs text-[#52645C] tabular-nums">
                {pendingConfirmCount} chờ xác nhận · {dashboard.agreements.confirmed} đã cam kết
              </div>
            )}
          </div>
          <span
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              pendingConfirmCount > 0
                ? 'bg-amber-50 text-amber-700'
                : 'bg-[#E6F3EB] text-[#087F5B]'
            }`}
          >
            <FileCheck2 className="w-5 h-5" aria-hidden="true" />
          </span>
        </Link>

        <Link
          to="/buyer/reports"
          data-testid="buyer-summary-committed"
          className="group rounded-2xl bg-white border border-[#DFE7E2] hover:border-[#087F5B] p-5 transition-colors flex items-start justify-between gap-3"
        >
          <div className="min-w-0 space-y-1.5">
            <div className="text-[13px] font-medium text-[#52645C]">Sản lượng đã cam kết</div>
            <div className="min-h-[32px] flex items-center">
              {loading ? (
                <Skeleton variant="text" className="h-7 w-24" />
              ) : (
                <span className="font-heading text-[24px] font-extrabold text-[#087F5B] leading-none tabular-nums">
                  {formatKgValue(dashboard?.agreements.total_committed_quantity_kg ?? '0')}
                </span>
              )}
            </div>
            {!loading && dashboard && (
              <div className="text-xs text-[#52645C] tabular-nums">
                Đang giữ chỗ: {formatKgValue(dashboard.agreements.total_reserved_quantity_kg)}
              </div>
            )}
          </div>
          <span className="w-10 h-10 rounded-xl bg-[#E6F3EB] text-[#087F5B] flex items-center justify-center shrink-0">
            <Package className="w-5 h-5" aria-hidden="true" />
          </span>
        </Link>
      </div>

      {/* Quick Action Strip — 5 core procurement shortcuts without text truncation */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
        {[
          { to: '/buyer/supply', label: 'Tìm nguồn cung', icon: Search, meta: 'Đã kiểm duyệt' },
          { to: '/buyer/matches', label: 'Nguồn cung phù hợp', icon: Target, meta: 'Đối chiếu nhu cầu' },
          { to: '/buyer/saved', label: 'Nguồn cung đã lưu', icon: Bookmark, meta: `${savedCount} tin đã lưu` },
          { to: '/buyer/demands', label: 'Nhu cầu thu mua', icon: ClipboardList, meta: 'Đăng & quản lý' },
          { to: '/buyer/calendar', label: 'Lịch nhận hàng', icon: CalendarClock, meta: `${upcoming7d} mốc 7 ngày` },
        ].map((action) => {
          const Icon = action.icon
          return (
            <Link
              key={action.to}
              to={action.to}
              className="rounded-xl bg-white border border-[#DFE7E2] hover:border-[#087F5B] px-3.5 py-3 flex items-center gap-3 transition-colors group"
            >
              <span className="w-9 h-9 rounded-lg bg-[#E6F3EB] text-[#087F5B] flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="text-[13.5px] font-semibold text-[#063D2C] leading-snug group-hover:text-[#087F5B]">
                  {action.label}
                </div>
                <div className="text-[12px] text-[#52645C] leading-snug">{action.meta}</div>
              </div>
            </Link>
          )
        })}
      </div>

      {/* Conditional 3-Step Onboarding for Brand-New Accounts */}
      {!loading && dashboard && !hasActivity && (
        <section className="rounded-2xl bg-white border border-[#DFE7E2] p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="font-heading text-lg font-bold text-[#063D2C]">
                Bắt đầu kết nối nguồn cung trên MEKAGREEN
              </h2>
              <p className="text-sm text-[#52645C] mt-0.5">
                Hoàn tất 3 bước cơ bản để tìm đúng nhà vườn và lập kế hoạch thu mua minh bạch.
              </p>
            </div>
            <Link
              to="/buyer/reports"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#087F5B] hover:text-[#063D2C]"
            >
              <BarChart3 className="w-4 h-4" aria-hidden="true" />
              <span>Xem thống kê thu mua</span>
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-xl border border-[#DFE7E2] bg-[#F5F7F6]/60 p-4 space-y-2">
              <div className="text-xs font-bold text-[#087F5B]">Bước 1</div>
              <div className="font-semibold text-[#063D2C]">Hoàn thiện hồ sơ &amp; đăng nhu cầu</div>
              <p className="text-xs text-[#52645C] leading-relaxed">
                Khai báo sản phẩm cần mua, khối lượng, khu vực và khung thời gian để đối chiếu nguồn cung tự động.
              </p>
              <Link to="/buyer/demands" className="inline-flex items-center gap-1 text-xs font-semibold text-[#087F5B]">
                <span>Tạo nhu cầu thu mua</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
            <div className="rounded-xl border border-[#DFE7E2] bg-[#F5F7F6]/60 p-4 space-y-2">
              <div className="text-xs font-bold text-[#087F5B]">Bước 2</div>
              <div className="font-semibold text-[#063D2C]">Khám phá &amp; lưu nguồn cung đã duyệt</div>
              <p className="text-xs text-[#52645C] leading-relaxed">
                Lọc tin nguồn cung theo tỉnh, cây trồng, tiêu chuẩn VietGAP/GlobalGAP và gửi đề nghị thu mua.
              </p>
              <Link to="/buyer/supply" className="inline-flex items-center gap-1 text-xs font-semibold text-[#087F5B]">
                <span>Khám phá nguồn cung</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
            <div className="rounded-xl border border-[#DFE7E2] bg-[#F5F7F6]/60 p-4 space-y-2">
              <div className="text-xs font-bold text-[#087F5B]">Bước 3</div>
              <div className="font-semibold text-[#063D2C]">Xác nhận thỏa thuận &amp; lịch nhận hàng</div>
              <p className="text-xs text-[#52645C] leading-relaxed">
                Khi 2 bên cùng xác nhận thỏa thuận, thông tin liên hệ nhà vườn được mở có kiểm soát và đồng bộ lên lịch nhận hàng.
              </p>
              <Link to="/buyer/agreements" className="inline-flex items-center gap-1 text-xs font-semibold text-[#087F5B]">
                <span>Theo dõi thỏa thuận</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* Main 2-Column Workspace Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Column (8 cols): Featured Supplies + Recent Agreements/Proposals */}
        <div className="xl:col-span-8 space-y-6">
          {/* Featured Open Supplies */}
          <section className="rounded-2xl bg-white border border-[#DFE7E2] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#DFE7E2] flex items-center justify-between gap-3">
              <div>
                <h2 className="font-heading text-[16px] font-bold text-[#063D2C]">
                  Nguồn cung đang mở kết nối
                </h2>
                <p className="text-xs text-[#52645C] mt-0.5">
                  Các tin nguồn cung đã kiểm duyệt và còn khối lượng khả dụng tại Nam Bộ.
                </p>
              </div>
              <Link
                to="/buyer/supply"
                className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-[#087F5B] hover:text-[#063D2C] shrink-0"
              >
                <span>Xem tất cả</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="p-5">
              {loading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Skeleton className="h-32 rounded-xl" />
                  <Skeleton className="h-32 rounded-xl" />
                </div>
              ) : featuredSupplies.length === 0 ? (
                <div className="py-8 text-center space-y-2">
                  <p className="text-sm font-medium text-[#172B24]">
                    Chưa có tin nguồn cung đang mở kết nối.
                  </p>
                  <p className="text-xs text-[#52645C]">
                    Bạn có thể đăng nhu cầu thu mua trước để nhà vườn và hệ thống tự động đối chiếu khi có nguồn cung mới.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {featuredSupplies.map((supply) => {
                    const loc = [supply.location.commune_name, supply.location.province_name]
                      .filter(Boolean)
                      .join(', ')
                    return (
                      <Link
                        key={supply.id}
                        to={`/buyer/supply/${supply.id}`}
                        className="rounded-xl border border-[#DFE7E2] hover:border-[#087F5B] p-4 flex flex-col justify-between gap-3 transition-colors group"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="font-semibold text-[15px] text-[#063D2C] group-hover:text-[#087F5B] line-clamp-1">
                              {supply.crop_name || 'Nông sản'}
                              {supply.variety ? ` · ${supply.variety}` : ''}
                            </div>
                            <span className="text-[11px] font-mono text-[#52645C] shrink-0">
                              {supply.code}
                            </span>
                          </div>
                          <div className="text-xs text-[#52645C] flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-[#087F5B] shrink-0" aria-hidden="true" />
                            <span className="truncate">{loc || 'Khu vực Nam Bộ'}</span>
                          </div>
                        </div>

                        <div className="pt-2.5 border-t border-[#DFE7E2]/70 flex items-center justify-between gap-2 text-xs">
                          <div>
                            <span className="text-[#52645C]">Còn khả dụng: </span>
                            <strong className="text-[#087F5B] tabular-nums">
                              {formatKgValue(supply.available_quantity_kg)}
                            </strong>
                          </div>
                          <span className="text-[#52645C] tabular-nums">
                            TH: {formatViDate(supply.expected_harvest_date)}
                          </span>
                        </div>
                      </Link>
                    )
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Recent Agreements & Proposals Tabs */}
          <section className="rounded-2xl bg-white border border-[#DFE7E2] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#DFE7E2] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActivityTab('agreements')}
                  className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                    activityTab === 'agreements'
                      ? 'bg-[#E6F3EB] text-[#063D2C]'
                      : 'text-[#52645C] hover:bg-[#F5F7F6]'
                  }`}
                >
                  Thỏa thuận gần đây ({recentAgreements.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActivityTab('proposals')}
                  className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                    activityTab === 'proposals'
                      ? 'bg-[#E6F3EB] text-[#063D2C]'
                      : 'text-[#52645C] hover:bg-[#F5F7F6]'
                  }`}
                >
                  Đề nghị gần đây ({recentProposals.length})
                </button>
              </div>
              <Link
                to={activityTab === 'agreements' ? '/buyer/agreements' : '/buyer/proposals'}
                className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-[#087F5B] hover:text-[#063D2C]"
              >
                <span>Mở danh sách</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="divide-y divide-[#DFE7E2]/80">
              {loading ? (
                <div className="p-5 space-y-3">
                  <Skeleton className="h-14 rounded-xl" />
                  <Skeleton className="h-14 rounded-xl" />
                </div>
              ) : activityTab === 'agreements' ? (
                recentAgreements.length === 0 ? (
                  <div className="p-8 text-center text-sm text-[#52645C]">
                    Chưa có thỏa thuận cam kết nào. Khi nhà vườn chấp nhận đề nghị, thỏa thuận sẽ xuất hiện tại đây.
                  </div>
                ) : (
                  recentAgreements.map((ag) => {
                    const st = AGREEMENT_STATUS_DISPLAY[ag.status] ?? {
                      label: ag.status,
                      variant: 'default' as BadgeVariant,
                    }
                    return (
                      <Link
                        key={ag.id}
                        to={`/buyer/agreements?agreement_id=${ag.id}`}
                        className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[#F5F7F6]/70 transition-colors"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-sm text-[#063D2C]">
                              {ag.agreed_crop_name}
                              {ag.agreed_variety ? ` · ${ag.agreed_variety}` : ''}
                            </span>
                            <span className="text-xs font-mono text-[#52645C]">{ag.code}</span>
                          </div>
                          <div className="text-xs text-[#52645C] tabular-nums">
                            {formatKgValue(ag.agreed_quantity_kg)} · Nhận hàng:{' '}
                            {formatViDate(ag.agreed_pickup_date)} · {ag.farmer_summary.farm_name}
                          </div>
                        </div>
                        <Badge variant={st.variant} size="sm">
                          {st.label}
                        </Badge>
                      </Link>
                    )
                  })
                )
              ) : recentProposals.length === 0 ? (
                <div className="p-8 text-center text-sm text-[#52645C]">
                  Bạn chưa gửi đề nghị thu mua nào.
                </div>
              ) : (
                recentProposals.map((pr) => {
                  const st = PROPOSAL_STATUS_DISPLAY[pr.status] ?? {
                    label: pr.status,
                    variant: 'default' as BadgeVariant,
                  }
                  return (
                    <Link
                      key={pr.id}
                      to="/buyer/proposals"
                      className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[#F5F7F6]/70 transition-colors"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="font-semibold text-sm text-[#063D2C] truncate">
                          {pr.listing_summary?.crop_name || 'Tin nguồn cung'}
                          {pr.listing_summary?.variety ? ` · ${pr.listing_summary.variety}` : ''}
                        </div>
                        <div className="text-xs text-[#52645C] tabular-nums">
                          Đề nghị: {formatKgValue(pr.proposed_quantity_kg)} · Giá đề xuất: {pr.proposed_price} ·{' '}
                          {formatViDateTime(pr.created_at)}
                        </div>
                      </div>
                      <Badge variant={st.variant} size="sm">
                        {st.label}
                      </Badge>
                    </Link>
                  )
                })
              )}
            </div>
          </section>
        </div>

        {/* Right Column (4 cols): Action Required + Upcoming Pickups */}
        <div className="xl:col-span-4 space-y-6">
          {/* Việc cần xử lý */}
          <section className="rounded-2xl bg-white border border-[#DFE7E2] p-5 space-y-3.5">
            <div>
              <h2 className="font-heading text-[16px] font-bold text-[#063D2C]">
                Việc cần xử lý
              </h2>
              <p className="text-xs text-[#52645C] mt-0.5">
                Các đầu việc ưu tiên trong quy trình thu mua của bạn.
              </p>
            </div>

            <div className="space-y-2.5">
              <Link
                to="/buyer/agreements"
                className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[#DFE7E2] hover:border-[#087F5B] transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#172B24]">
                    Thỏa thuận chờ tôi xác nhận
                  </div>
                  <div className="text-xs text-[#52645C]">
                    Xác nhận để mở liên hệ có kiểm soát
                  </div>
                </div>
                <span
                  className={`min-w-[30px] h-7 px-2 rounded-lg text-xs font-bold inline-flex items-center justify-center tabular-nums ${
                    waitingMyConfirm > 0
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-[#F5F7F6] text-[#52645C]'
                  }`}
                >
                  {waitingMyConfirm}
                </span>
              </Link>

              <Link
                to="/buyer/proposals"
                className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[#DFE7E2] hover:border-[#087F5B] transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#172B24]">
                    Đề nghị chờ nhà vườn phản hồi
                  </div>
                  <div className="text-xs text-[#52645C]">
                    Theo dõi hoặc rút đề nghị nếu thay đổi kế hoạch
                  </div>
                </div>
                <span
                  className={`min-w-[30px] h-7 px-2 rounded-lg text-xs font-bold inline-flex items-center justify-center tabular-nums ${
                    pendingProposalCount > 0
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-[#F5F7F6] text-[#52645C]'
                  }`}
                >
                  {pendingProposalCount}
                </span>
              </Link>

              <Link
                to="/buyer/calendar"
                className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[#DFE7E2] hover:border-[#087F5B] transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#172B24]">
                    Lịch nhận hàng 7 ngày tới
                  </div>
                  <div className="text-xs text-[#52645C]">
                    Chuẩn bị phương tiện và điểm tập kết
                  </div>
                </div>
                <span className="min-w-[30px] h-7 px-2 rounded-lg text-xs font-bold bg-[#E6F3EB] text-[#063D2C] inline-flex items-center justify-center tabular-nums">
                  {upcoming7d}
                </span>
              </Link>
            </div>
          </section>

          {/* Lịch nhận hàng sắp tới */}
          <section className="rounded-2xl bg-white border border-[#DFE7E2] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#DFE7E2] flex items-center justify-between gap-2">
              <h2 className="font-heading text-[16px] font-bold text-[#063D2C]">
                Lịch nhận hàng sắp tới
              </h2>
              <Link
                to="/buyer/calendar"
                className="text-xs font-semibold text-[#087F5B] hover:text-[#063D2C]"
              >
                Xem lịch tháng
              </Link>
            </div>

            <div className="divide-y divide-[#DFE7E2]/80">
              {loading ? (
                <div className="p-4 space-y-2.5">
                  <Skeleton className="h-14 rounded-xl" />
                  <Skeleton className="h-14 rounded-xl" />
                </div>
              ) : upcomingPickups.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#52645C]">
                  Chưa có mốc nhận hàng sắp tới từ thỏa thuận cam kết.
                </div>
              ) : (
                upcomingPickups.map((item) => {
                  const isConfirmed = item.status === 'CONFIRMED'
                  return (
                    <Link
                      key={item.id}
                      to="/buyer/calendar"
                      className="px-5 py-3.5 block hover:bg-[#F5F7F6]/70 transition-colors space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#087F5B] tabular-nums">
                          {formatViDate(item.agreed_pickup_date)}
                        </span>
                        <Badge variant={isConfirmed ? 'success' : 'warning'} size="sm">
                          {isConfirmed ? 'Đã xác nhận' : 'Dự kiến'}
                        </Badge>
                      </div>
                      <div className="text-sm font-semibold text-[#063D2C] truncate">
                        {item.agreed_crop_name} · {formatKgValue(item.agreed_quantity_kg)}
                      </div>
                      <div className="text-xs text-[#52645C] truncate">
                        {item.listing_summary?.location?.province_name || 'Nam Bộ'} · {item.code}
                      </div>
                    </Link>
                  )
                })
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}

export default BuyerPlaceholderPage
