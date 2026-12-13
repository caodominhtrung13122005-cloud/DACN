import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Calendar,
  ClipboardList,
  Handshake,
  Package,
  Plus,
  Sparkles,
  Trees,
} from 'lucide-react'
import { PortalKpiCard } from '../../components/portal/PortalKpiCard'
import { PortalRefreshButton } from '../../components/portal/PortalRefreshButton'
import { Alert, Button, Input, Modal, Select, Skeleton, Textarea } from '../../components/ui'
import { useAuth } from '../../features/auth'
import { useMekaAiChat } from '../../features/meka-ai/MekaAiChatContext'
import { CropIconBadge } from '../../features/farming/components/CropIconVisual'
import {
  FARMING_ACTIVITY_DISPLAY,
  FARMING_ACTIVITY_OPTIONS,
  SEASON_STATUS_DISPLAY,
  formatViDate,
  getTodayIsoDate,
} from '../../features/farming/constants/farmerLabels'
import type { ApiCropSeason } from '../../features/farming/types/apiContract'
import { cropSeasonService } from '../../services/api/cropSeasonService'
import { farmerPortalService } from '../../services/api/farmerPortalService'
import { farmingLogService } from '../../services/api/farmingLogService'
import type { FarmerDashboardData } from '../../types/farmerPortal'
import type { FarmingActivityType } from '../../types/farmingLog'
import { formatKgValue, parseApiValidationError } from '../../utils/apiError'

function formatHa(val: number): string {
  return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(val)} ha`
}

export function FarmerPlaceholderPage() {
  const { user } = useAuth()
  const { openChatWithPrompt } = useMekaAiChat()
  const [dashboard, setDashboard] = useState<FarmerDashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [banner, setBanner] = useState<{ variant: 'success' | 'error'; text: string } | null>(null)

  // Quick Farming Log Modal directly from Dashboard
  const [logModalOpen, setLogModalOpen] = useState(false)
  const [logSeasons, setLogSeasons] = useState<ApiCropSeason[]>([])
  const [loadingSeasons, setLoadingSeasons] = useState(false)
  const [logForm, setLogForm] = useState<{
    crop_season_id: string
    log_date: string
    activity_type: FarmingActivityType
    title: string
    description: string
  }>({
    crop_season_id: '',
    log_date: getTodayIsoDate(),
    activity_type: 'WATERING',
    title: '',
    description: '',
  })
  const [logErrors, setLogErrors] = useState<Record<string, string>>({})
  const [logSubmitError, setLogSubmitError] = useState<string | null>(null)
  const [savingLog, setSavingLog] = useState(false)

  const loadDashboard = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const data = await farmerPortalService.getDashboard()
      setDashboard(data)
    } catch (err) {
      setError(parseApiValidationError(err, 'Không thể tải tổng quan Cổng Nông dân.').message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void Promise.resolve().then(() => loadDashboard())
  }, [loadDashboard])

  const openQuickLogModal = async () => {
    setLogErrors({})
    setLogSubmitError(null)
    setLogModalOpen(true)
    setLoadingSeasons(true)
    try {
      const res = await cropSeasonService.getSeasons({ per_page: 100 })
      const eligible = (res.data || []).filter((s) => s.status !== 'CANCELLED')
      setLogSeasons(eligible)
      setLogForm({
        crop_season_id: eligible[0] ? String(eligible[0].id) : '',
        log_date: getTodayIsoDate(),
        activity_type: 'WATERING',
        title: '',
        description: '',
      })
    } catch {
      setLogSeasons([])
      setLogSubmitError('Không tải được danh sách mùa vụ. Vui lòng thử lại.')
    } finally {
      setLoadingSeasons(false)
    }
  }

  const handleSubmitQuickLog = async (e: FormEvent) => {
    e.preventDefault()
    setLogSubmitError(null)
    const errs: Record<string, string> = {}
    if (!logForm.crop_season_id) errs.crop_season_id = 'Vui lòng chọn mùa vụ.'
    if (!logForm.log_date) errs.log_date = 'Vui lòng chọn ngày thực hiện.'
    if (logForm.title.trim().length < 2) errs.title = 'Vui lòng nhập tiêu đề công việc.'
    if (logForm.description.trim().length < 3) errs.description = 'Vui lòng nhập nội dung ghi chép.'
    if (Object.keys(errs).length > 0) {
      setLogErrors(errs)
      return
    }

    try {
      setSavingLog(true)
      await farmingLogService.createLog({
        crop_season_id: Number(logForm.crop_season_id),
        log_date: logForm.log_date,
        activity_type: logForm.activity_type,
        title: logForm.title.trim(),
        description: logForm.description.trim(),
      })
      setLogModalOpen(false)
      setBanner({ variant: 'success', text: 'Đã ghi nhận nhật ký canh tác mới.' })
      await loadDashboard()
    } catch (err) {
      const parsed = parseApiValidationError(err, 'Không thể lưu nhật ký canh tác.')
      setLogErrors(parsed.fieldErrors)
      setLogSubmitError(parsed.message)
    } finally {
      setSavingLog(false)
    }
  }

  const outputProgressPct = useMemo(() => {
    if (!dashboard) return 0
    const expected = Number(dashboard.yield_output.season_expected_yield_total_kg || 0)
    const listed = Number(dashboard.yield_output.listed_harvest_quantity_total_kg || 0)
    if (!Number.isFinite(expected) || expected <= 0) return 0
    return Math.min(100, Math.round((listed / expected) * 100))
  }, [dashboard])

  const greetingName = user?.full_name?.trim() || 'nhà vườn'

  return (
    <div className="space-y-6">
      {/* Header (Figma 21:453) */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[28px] sm:text-[30px] font-bold text-[#063D2C] tracking-tight leading-tight">
            Tổng quan canh tác
          </h1>
          <p className="text-[14px] text-[#52645C] mt-1">
            Xin chào {greetingName} — theo dõi vùng trồng, mùa vụ, nhật ký và đầu ra trên một màn hình.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <PortalRefreshButton onClick={() => void loadDashboard()} loading={loading} />
          <Button
            onClick={() => void openQuickLogModal()}
            disabled={dashboard ? !dashboard.has_loggable_season : false}
            title={
              dashboard && !dashboard.has_loggable_season
                ? 'Cần tạo ít nhất 1 mùa vụ trước khi ghi nhật ký canh tác'
                : undefined
            }
            icon={<Plus className="w-4 h-4" aria-hidden="true" />}
            className="h-10 rounded-xl whitespace-nowrap"
          >
            Ghi nhật ký
          </Button>
        </div>
      </div>

      {banner && (
        <Alert variant={banner.variant}>
          <div className="flex items-center justify-between gap-3 text-sm">
            <span>{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="text-xs font-semibold underline shrink-0 cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </Alert>
      )}
      {error && (
        <Alert variant="error" title="Không thể tải dữ liệu">
          {error}
        </Alert>
      )}

      {/* Incomplete profile prompt */}
      {dashboard && !dashboard.profile_completed && (
        <div className="rounded-xl bg-[#E6F3EB] border border-[#DFE7E2] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="text-[14px] text-[#063D2C]">
            <strong>Hoàn thiện hồ sơ nông hộ:</strong> Cập nhật tên nhà vườn, địa bàn và số điện thoại liên hệ để sẵn sàng kết nối đầu ra.
          </div>
          <Link
            to="/farmer/profile"
            className="inline-flex items-center justify-center h-10 px-4 rounded-xl bg-[#087F5B] hover:bg-[#06694B] text-white text-[13px] font-semibold shrink-0"
          >
            Cập nhật hồ sơ
          </Link>
        </div>
      )}

      {/* 4 Clickable KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <PortalKpiCard
          to="/farmer/production-areas"
          label="Vùng trồng"
          value={dashboard?.kpis.production_areas.total ?? 0}
          sublabel={`Tổng diện tích: ${formatHa(dashboard?.kpis.production_areas.total_area_ha ?? 0)}`}
          icon={<Trees className="w-5 h-5" />}
          loading={loading && !dashboard}
        />
        <PortalKpiCard
          to="/farmer/seasons"
          label="Mùa vụ"
          value={dashboard?.kpis.seasons.total ?? 0}
          sublabel={`${dashboard?.kpis.seasons.active_tracked ?? 0} đang theo dõi · ${dashboard?.kpis.seasons.upcoming_harvest_30d ?? 0} sắp thu hoạch`}
          icon={<Calendar className="w-5 h-5" />}
          loading={loading && !dashboard}
        />
        <PortalKpiCard
          to="/farmer/output-support?tab=listings"
          label="Tin nguồn cung"
          value={dashboard?.kpis.harvest_listings.total ?? 0}
          sublabel={`${dashboard?.kpis.harvest_listings.approved ?? 0} đã duyệt · ${dashboard?.kpis.harvest_listings.pending ?? 0} chờ duyệt`}
          icon={<Package className="w-5 h-5" />}
          loading={loading && !dashboard}
        />
        <PortalKpiCard
          to="/farmer/proposals"
          label="Đề nghị chờ phản hồi"
          value={dashboard?.kpis.proposals.pending ?? 0}
          sublabel={`Thỏa thuận hoạt động: ${(dashboard?.kpis.agreements.pending_confirmation ?? 0) + (dashboard?.kpis.agreements.confirmed ?? 0)}`}
          icon={<Handshake className="w-5 h-5" />}
          tone={(dashboard?.kpis.proposals.pending ?? 0) > 0 ? 'warning' : 'default'}
          loading={loading && !dashboard}
        />
      </div>

      {/* Quick Actions Bar (Figma 21:453) */}
      <div className="bg-white border border-[#DFE7E2] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-[13px] font-semibold text-[#52645C] mr-1">Thao tác nhanh:</span>
          <Link
            to="/farmer/production-areas/new"
            className="inline-flex items-center h-10 px-3.5 rounded-xl border border-[#DFE7E2] bg-white hover:bg-[#F5F7F6] text-[13px] font-semibold text-[#063D2C]"
          >
            + Thêm vùng trồng
          </Link>
          <Link
            to="/farmer/seasons?tab=create"
            className="inline-flex items-center h-10 px-3.5 rounded-xl border border-[#DFE7E2] bg-white hover:bg-[#F5F7F6] text-[13px] font-semibold text-[#063D2C]"
          >
            + Thêm mùa vụ
          </Link>
          <Link
            to="/farmer/output-support?tab=create"
            className="inline-flex items-center h-10 px-3.5 rounded-xl border border-[#DFE7E2] bg-white hover:bg-[#F5F7F6] text-[13px] font-semibold text-[#063D2C]"
          >
            Đăng nguồn cung
          </Link>
          <Link
            to="/farmer/calendar"
            className="inline-flex items-center h-10 px-3.5 rounded-xl border border-[#DFE7E2] bg-white hover:bg-[#F5F7F6] text-[13px] font-semibold text-[#063D2C]"
          >
            Lịch &amp; nhắc việc
          </Link>
        </div>

        <Link
          to="/farmer/reports"
          className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#087F5B] hover:underline"
        >
          <span>Xem thống kê canh tác</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      {/* Middle 2-col: Tracked Seasons + Attention Items */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:items-start">
        <section className="lg:col-span-7 bg-white border border-[#DFE7E2] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[18px] font-semibold text-[#063D2C]">Mùa vụ đang theo dõi</h2>
            <Link
              to="/farmer/seasons"
              className="text-[13px] font-semibold text-[#087F5B] hover:underline"
            >
              Xem tất cả →
            </Link>
          </div>

          {loading && !dashboard ? (
            <div className="space-y-3">
              <Skeleton className="h-20 rounded-xl" />
              <Skeleton className="h-20 rounded-xl" />
            </div>
          ) : !dashboard || dashboard.tracked_seasons.length === 0 ? (
            <div className="rounded-xl bg-[#F5F7F6] border border-[#DFE7E2] p-6 text-center space-y-3">
              <p className="text-[15px] font-semibold text-[#063D2C]">Chưa có mùa vụ nào</p>
              <p className="text-[13.5px] text-[#52645C] max-w-md mx-auto">
                {(dashboard?.kpis.production_areas.total ?? 0) === 0
                  ? 'Hãy thêm khu vườn hoặc vùng trồng trước để bắt đầu lập lịch mùa vụ và ghi nhật ký chăm sóc.'
                  : 'Tạo mùa vụ trên vùng trồng của bạn để theo dõi lịch thu hoạch, ghi nhật ký và đăng nguồn cung.'}
              </p>
              <div className="pt-1 flex flex-wrap items-center justify-center gap-2.5">
                {(dashboard?.kpis.production_areas.total ?? 0) === 0 ? (
                  <Link
                    to="/farmer/production-areas/new"
                    className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl bg-[#087F5B] hover:bg-[#06694B] text-white text-[13.5px] font-semibold transition-colors"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>Thêm vùng trồng đầu tiên</span>
                  </Link>
                ) : (
                  <Link
                    to="/farmer/seasons?tab=create"
                    className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl bg-[#087F5B] hover:bg-[#06694B] text-white text-[13.5px] font-semibold transition-colors"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>Tạo mùa vụ đầu tiên</span>
                  </Link>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {dashboard.tracked_seasons.map((season) => {
                const statusInfo = SEASON_STATUS_DISPLAY[season.status]
                return (
                  <div
                    key={season.id}
                    className="rounded-xl border border-[#DFE7E2] p-4 hover:bg-[#F5F7F6]/60 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <CropIconBadge
                        crop={{
                          slug: season.crop_slug,
                          name: season.crop_name,
                        }}
                        size="md"
                        fallback="sprout"
                      />
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[15px] font-semibold text-[#063D2C]">
                            {season.season_name}
                          </span>
                          <span className="text-[12px] font-medium text-[#087F5B]">
                            {statusInfo?.label || season.status}
                          </span>
                        </div>
                        <div className="text-[13px] text-[#52645C]">
                          {season.crop_name}
                          {season.variety ? ` (${season.variety})` : ''} ·{' '}
                          {season.production_area_name || 'Chưa rõ vùng trồng'}
                        </div>
                        <div className="text-[12px] text-[#52645C]">
                          Thu hoạch dự kiến:{' '}
                          <strong className="text-[#172B24]">
                            {season.expected_harvest_start
                              ? formatViDate(season.expected_harvest_start)
                              : 'Chưa cập nhật'}
                          </strong>
                          {season.expected_yield_kg
                            ? ` · Ước tính ${formatKgValue(season.expected_yield_kg)}`
                            : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          openChatWithPrompt({
                            cropSlug: season.crop_slug || '',
                            cropName: season.crop_name || 'Cây trồng Nam Bộ',
                            productionAreaId: season.production_area_id,
                            cropSeasonId: season.id,
                            prompt: `Nhờ Meka AI gợi ý lưu ý chăm sóc cho mùa vụ "${season.season_name}" (${season.crop_name}) tại ${season.production_area_name || 'vườn trồng của tôi'}.`,
                          })
                        }
                        title="Hỏi Meka AI theo ngữ cảnh mùa vụ này"
                        className="inline-flex items-center gap-1 h-9 px-3 rounded-lg bg-[#E6F3EB] hover:bg-[#D7EEDF] text-[#063D2C] text-[12px] font-semibold cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#087F5B]" />
                        Meka AI
                      </button>
                      <Link
                        to={`/farmer/logs?season_id=${season.id}`}
                        className="inline-flex items-center h-9 px-3 rounded-lg border border-[#DFE7E2] bg-white hover:bg-[#F5F7F6] text-[#063D2C] text-[12px] font-semibold"
                      >
                        Nhật ký
                      </Link>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>

        {/* Attention Items — prioritized first on mobile when there are overdue or due-today tasks */}
        <section
          className={`lg:col-span-5 bg-white border border-[#DFE7E2] rounded-xl p-5 space-y-3.5 ${
            (dashboard?.kpis.reminders.overdue ?? 0) > 0 ||
            (dashboard?.kpis.reminders.due_today ?? 0) > 0
              ? 'order-first lg:order-none'
              : ''
          }`}
        >
          <h2 className="text-[18px] font-semibold text-[#063D2C]">Việc cần quan tâm</h2>

          <div className="space-y-3">
            {/* Overdue / pending reminders */}
            <Link
              to="/farmer/calendar"
              className="block rounded-xl bg-[#F5F7F6] border border-[#DFE7E2] hover:border-[#087F5B] p-3.5 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-[#063D2C] inline-flex items-center gap-1.5">
                  <Bell className="w-4 h-4 text-[#087F5B]" />
                  Nhắc việc canh tác
                </span>
                {(dashboard?.kpis.reminders.overdue ?? 0) > 0 && (
                  <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-red-700">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {dashboard?.kpis.reminders.overdue} quá hạn
                  </span>
                )}
              </div>
              <p className="text-[13px] text-[#52645C] mt-1">
                {dashboard?.kpis.reminders.pending
                  ? `${dashboard.kpis.reminders.pending} việc chưa xong (${dashboard.kpis.reminders.due_today} việc hôm nay).`
                  : 'Chưa có nhắc việc đang chờ — bấm để tạo lịch tưới, bón phân.'}
              </p>
            </Link>

            {/* Nearest harvest */}
            <Link
              to="/farmer/seasons"
              className="block rounded-xl bg-[#F5F7F6] border border-[#DFE7E2] hover:border-[#087F5B] p-3.5 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-[13px] font-semibold text-[#063D2C]">Thu hoạch sắp tới</div>
                {dashboard?.attention_items.upcoming_harvest_season?.crop_name && (
                  <CropIconBadge
                    crop={{ name: dashboard.attention_items.upcoming_harvest_season.crop_name }}
                    size="xs"
                    fallback="none"
                  />
                )}
              </div>
              <p className="text-[13px] text-[#52645C] mt-1">
                {dashboard?.attention_items.upcoming_harvest_season ? (
                  <>
                    <strong className="text-[#172B24]">
                      {dashboard.attention_items.upcoming_harvest_season.season_name}
                    </strong>{' '}
                    dự kiến từ{' '}
                    {formatViDate(
                      dashboard.attention_items.upcoming_harvest_season.expected_harvest_start,
                    )}
                    .
                  </>
                ) : (
                  'Chưa có mùa vụ nào khai báo ngày thu hoạch dự kiến.'
                )}
              </p>
            </Link>

            {/* Proposals / Agreements */}
            <Link
              to="/farmer/proposals"
              className="block rounded-xl bg-[#F5F7F6] border border-[#DFE7E2] hover:border-[#087F5B] p-3.5 transition-colors"
            >
              <div className="text-[13px] font-semibold text-[#063D2C]">
                Đề nghị &amp; thỏa thuận đầu ra
              </div>
              <p className="text-[13px] text-[#52645C] mt-1">
                {dashboard?.attention_items.pending_proposals_count ?? 0} đề nghị chờ phản hồi ·{' '}
                {dashboard?.attention_items.pending_agreements_count ?? 0} thỏa thuận chờ hai bên xác nhận.
              </p>
            </Link>

            {/* Latest log */}
            <Link
              to="/farmer/logs"
              className="block rounded-xl bg-[#F5F7F6] border border-[#DFE7E2] hover:border-[#087F5B] p-3.5 transition-colors"
            >
              <div className="text-[13px] font-semibold text-[#063D2C]">Nhật ký gần nhất</div>
              <p className="text-[13px] text-[#52645C] mt-1">
                {dashboard?.attention_items.latest_log ? (
                  <>
                    <strong className="text-[#172B24]">
                      {dashboard.attention_items.latest_log.title}
                    </strong>{' '}
                    ({formatViDate(dashboard.attention_items.latest_log.log_date)})
                  </>
                ) : (
                  'Chưa có ghi chép nhật ký canh tác nào.'
                )}
              </p>
            </Link>
          </div>
        </section>
      </div>

      {/* Bottom 2-col: Output Yield Progress + Recent Logs (Figma 21:453) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-6 bg-white border border-[#DFE7E2] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[18px] font-semibold text-[#063D2C]">Sản lượng &amp; đầu ra</h2>
            <span className="text-[12px] text-[#52645C]">Không phải sản lượng đã bán</span>
          </div>

          <div className="space-y-2">
            <div className="flex items-baseline justify-between text-[14px]">
              <span className="text-[#52645C]">Đã đăng tin nguồn cung / Ước tính cả vụ</span>
              <span className="font-bold text-[#063D2C]">{outputProgressPct}%</span>
            </div>
            <div className="h-3 w-full rounded-full bg-[#F0F4F1] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#087F5B] transition-all duration-300"
                style={{ width: `${outputProgressPct}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <div className="rounded-xl bg-[#F5F7F6] border border-[#DFE7E2] p-3">
              <div className="text-[12px] text-[#52645C]">Dự kiến cả vụ</div>
              <div className="text-[15px] font-bold text-[#063D2C] mt-0.5">
                {formatKgValue(dashboard?.yield_output.season_expected_yield_total_kg ?? 0)}
              </div>
            </div>
            <div className="rounded-xl bg-[#F5F7F6] border border-[#DFE7E2] p-3">
              <div className="text-[12px] text-[#52645C]">Đã đăng cung</div>
              <div className="text-[15px] font-bold text-[#087F5B] mt-0.5">
                {formatKgValue(dashboard?.yield_output.listed_harvest_quantity_total_kg ?? 0)}
              </div>
            </div>
            <div className="rounded-xl bg-[#F5F7F6] border border-[#DFE7E2] p-3">
              <div className="text-[12px] text-[#52645C]">Đã cam kết</div>
              <div className="text-[15px] font-bold text-[#063D2C] mt-0.5">
                {formatKgValue(dashboard?.yield_output.committed_harvest_quantity_total_kg ?? 0)}
              </div>
            </div>
          </div>
        </section>

        <section className="lg:col-span-6 bg-white border border-[#DFE7E2] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[18px] font-semibold text-[#063D2C] flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-[#087F5B]" aria-hidden="true" />
              <span>Ghi chép gần đây</span>
            </h2>
            <Link
              to="/farmer/logs"
              className="text-[13px] font-semibold text-[#087F5B] hover:underline"
            >
              Xem sổ nhật ký →
            </Link>
          </div>

          {!dashboard || dashboard.recent_logs.length === 0 ? (
            <div className="rounded-xl bg-[#F5F7F6] border border-[#DFE7E2] p-4 space-y-2.5">
              {dashboard && !dashboard.has_loggable_season ? (
                <>
                  <p className="text-[13.5px] text-[#52645C]">
                    Chưa có nhật ký nào vì bạn chưa tạo mùa vụ canh tác.
                  </p>
                  <Link
                    to="/farmer/seasons?tab=create"
                    className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#087F5B] hover:underline"
                  >
                    <span>Tạo mùa vụ để bắt đầu ghi nhật ký</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </>
              ) : (
                <p className="text-[13.5px] text-[#52645C]">
                  Chưa có nhật ký nào. Bấm <strong>+ Ghi nhật ký</strong> ở góc trên để bắt đầu ghi chép công việc vườn.
                </p>
              )}
            </div>
          ) : (
            <div className="divide-y divide-[#DFE7E2]">
              {dashboard.recent_logs.map((log) => (
                <div key={log.id} className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold text-[#172B24] truncate">
                      {log.title}
                    </div>
                    <div className="text-[12px] text-[#52645C] truncate mt-0.5">
                      {FARMING_ACTIVITY_DISPLAY[log.activity_type]?.label || log.activity_type}
                      {log.season_name ? ` · ${log.season_name}` : ''}
                    </div>
                  </div>
                  <span className="text-[12px] font-medium text-[#52645C] shrink-0">
                    {formatViDate(log.log_date)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Quick Log Modal */}
      <Modal
        isOpen={logModalOpen}
        onClose={() => !savingLog && setLogModalOpen(false)}
        title="Ghi nhật ký canh tác"
        size="md"
      >
        <form onSubmit={(e) => void handleSubmitQuickLog(e)} noValidate className="space-y-4">
          {logSubmitError && <Alert variant="error">{logSubmitError}</Alert>}

          <Select
            label="Mùa vụ canh tác"
            value={logForm.crop_season_id}
            onChange={(e) => setLogForm((p) => ({ ...p, crop_season_id: e.target.value }))}
            error={logErrors.crop_season_id}
            disabled={loadingSeasons}
            required
          >
            <option value="">
              {loadingSeasons ? 'Đang tải danh sách mùa vụ...' : 'Chọn mùa vụ'}
            </option>
            {logSeasons.map((s) => (
              <option key={s.id} value={String(s.id)}>
                {s.season_name}
              </option>
            ))}
          </Select>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Input
              label="Ngày thực hiện"
              type="date"
              value={logForm.log_date}
              onChange={(e) => setLogForm((p) => ({ ...p, log_date: e.target.value }))}
              error={logErrors.log_date}
              required
            />
            <Select
              label="Loại công việc"
              value={logForm.activity_type}
              onChange={(e) =>
                setLogForm((p) => ({ ...p, activity_type: e.target.value as FarmingActivityType }))
              }
              required
            >
              {FARMING_ACTIVITY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </div>

          <Input
            label="Tiêu đề công việc"
            placeholder="Ví dụ: Tưới nước buổi sáng, Bón phân hữu cơ đợt 1"
            value={logForm.title}
            onChange={(e) => setLogForm((p) => ({ ...p, title: e.target.value }))}
            error={logErrors.title}
            required
          />

          <Textarea
            label="Nội dung chi tiết"
            placeholder="Ghi chú tình trạng vườn, lượng nước hoặc vật tư đã dùng..."
            rows={3}
            value={logForm.description}
            onChange={(e) => setLogForm((p) => ({ ...p, description: e.target.value }))}
            error={logErrors.description}
            required
          />

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#DFE7E2]">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setLogModalOpen(false)}
              disabled={savingLog}
            >
              Hủy
            </Button>
            <Button type="submit" disabled={savingLog || loadingSeasons} loading={savingLog} loadingText="Đang lưu...">
              Lưu nhật ký
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

export default FarmerPlaceholderPage
