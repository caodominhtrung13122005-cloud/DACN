import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileCheck2,
  MapPin,
  Package,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react'
import { Alert, Badge, Button, Skeleton } from '../../components/ui'
import type { BadgeVariant } from '../../components/ui'
import { formatViDate } from '../../features/farming/constants/farmerLabels'
import { buyerPortalService } from '../../services/api/buyerPortalService'
import type { ApiBuyerCalendarData, ApiBuyerCalendarEvent } from '../../types/buyerPortal'
import { formatKgValue, parseApiValidationError } from '../../utils/apiError'

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

const PICKUP_METHOD_VI: Record<string, string> = {
  AT_FARM: 'Nhận tại vườn',
  AT_COLLECTION_POINT: 'Nhận tại điểm tập kết',
  NEGOTIABLE: 'Thỏa thuận địa điểm',
}

function formatYearMonth(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  return `${y}-${m}`
}

function shiftYearMonth(ym: string, deltaMonths: number): string {
  const [yStr, mStr] = ym.split('-')
  const d = new Date(Number(yStr), Number(mStr) - 1 + deltaMonths, 1)
  return formatYearMonth(d)
}

function buildMonthGridDays(ym: string): Array<{ dateStr: string; dayNum: number; inMonth: boolean }> {
  const [yStr, mStr] = ym.split('-')
  const year = Number(yStr)
  const monthIdx = Number(mStr) - 1
  const firstDay = new Date(year, monthIdx, 1)
  const lastDay = new Date(year, monthIdx + 1, 0)
  const startOffset = (firstDay.getDay() + 6) % 7 // Monday = 0
  const cells: Array<{ dateStr: string; dayNum: number; inMonth: boolean }> = []

  for (let i = startOffset - 1; i >= 0; i--) {
    const d = new Date(year, monthIdx, -i)
    cells.push({
      dateStr: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
      dayNum: d.getDate(),
      inMonth: false,
    })
  }

  for (let day = 1; day <= lastDay.getDate(); day++) {
    cells.push({
      dateStr: `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      dayNum: day,
      inMonth: true,
    })
  }

  while (cells.length % 7 !== 0) {
    const nextIdx = cells.length - startOffset - lastDay.getDate() + 1
    const d = new Date(year, monthIdx + 1, nextIdx)
    cells.push({
      dateStr: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
      dayNum: d.getDate(),
      inMonth: false,
    })
  }

  return cells
}

function getEventBadge(event: ApiBuyerCalendarEvent): { variant: BadgeVariant; shortLabel: string } {
  switch (event.event_type) {
    case 'CONFIRMED_PICKUP':
      return { variant: 'success', shortLabel: 'Đã xác nhận' }
    case 'COMPLETED_PICKUP':
      return { variant: 'info', shortLabel: 'Hoàn tất' }
    case 'TENTATIVE_PICKUP':
      return { variant: 'warning', shortLabel: 'Dự kiến' }
    case 'CANCELLED_PICKUP':
      return { variant: 'error', shortLabel: 'Đã hủy' }
    default:
      return { variant: 'neutral', shortLabel: event.status }
  }
}

export function BuyerCalendarPage() {
  const [month, setMonth] = useState<string>(() => formatYearMonth(new Date()))
  const [includeCancelled, setIncludeCancelled] = useState<boolean>(false)
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const [calendar, setCalendar] = useState<ApiBuyerCalendarData | null>(null)
  const [loading, setLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)

  const loadCalendar = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await buyerPortalService.getCalendar({
        month,
        include_cancelled: includeCancelled,
      })
      setCalendar(data)
    } catch (err) {
      const parsed = parseApiValidationError(
        err,
        'Không thể tải lịch nhận hàng. Vui lòng thử lại.',
      )
      setError(parsed.message)
    } finally {
      setLoading(false)
    }
  }, [month, includeCancelled])

  useEffect(() => {
    void Promise.resolve().then(() => loadCalendar())
  }, [loadCalendar])

  const eventsByDate = useMemo(() => {
    const map = new Map<string, ApiBuyerCalendarEvent[]>()
    for (const ev of calendar?.events ?? []) {
      const list = map.get(ev.agreed_pickup_date) ?? []
      list.push(ev)
      map.set(ev.agreed_pickup_date, list)
    }
    return map
  }, [calendar])

  const gridCells = useMemo(() => buildMonthGridDays(month), [month])
  const [todayStr] = useState(() => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  })

  const visibleEvents = useMemo(() => {
    const all = calendar?.events ?? []
    if (!selectedDate) return all
    return all.filter((e) => e.agreed_pickup_date === selectedDate)
  }, [calendar, selectedDate])

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-7 space-y-6">
      {/* Header + Month Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-[26px] font-extrabold text-[#063D2C] tracking-[-0.02em]">
            Lịch nhận hàng
          </h1>
          <p className="text-sm text-[#52645C] mt-1">
            Theo dõi ngày nhận hàng từ thỏa thuận cam kết, phân biệt rõ lịch đã xác nhận 2 phía và lịch dự kiến.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <div className="inline-flex items-center rounded-xl bg-white border border-[#DFE7E2] p-1">
            <button
              type="button"
              onClick={() => {
                setSelectedDate(null)
                setMonth((m) => shiftYearMonth(m, -1))
              }}
              aria-label="Tháng trước"
              className="w-8 h-8 rounded-lg hover:bg-[#F5F7F6] text-[#063D2C] inline-flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <span className="px-3 text-sm font-bold text-[#063D2C] min-w-[116px] text-center tabular-nums">
              {calendar?.month_label || `Tháng ${month}`}
            </span>
            <button
              type="button"
              onClick={() => {
                setSelectedDate(null)
                setMonth((m) => shiftYearMonth(m, 1))
              }}
              aria-label="Tháng sau"
              className="w-8 h-8 rounded-lg hover:bg-[#F5F7F6] text-[#063D2C] inline-flex items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setSelectedDate(null)
              setMonth(formatYearMonth(new Date()))
            }}
            className="whitespace-nowrap"
          >
            Tháng này
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void loadCalendar()}
            disabled={loading}
            icon={<RefreshCw className={`w-4 h-4 text-[#087F5B] ${loading ? 'animate-spin' : ''}`} />}
            className="whitespace-nowrap"
          >
            Làm mới
          </Button>
        </div>
      </div>

      {/* 3 Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white border border-[#DFE7E2] p-4 sm:p-5 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-[#52645C]">Lịch đã xác nhận 2 phía</div>
            <div className="font-heading text-2xl font-extrabold text-[#087F5B] mt-1 tabular-nums">
              {loading && !calendar ? (
                <Skeleton className="h-7 w-16 rounded" />
              ) : (
                `${calendar?.summary.confirmed_count ?? 0} mốc`
              )}
            </div>
            <div className="text-xs text-[#52645C] mt-0.5 tabular-nums">
              {formatKgValue(calendar?.summary.scheduled_confirmed_or_completed_kg ?? '0')} (gồm hoàn tất)
            </div>
          </div>
          <span className="w-10 h-10 rounded-xl bg-[#E6F3EB] text-[#087F5B] flex items-center justify-center shrink-0">
            <FileCheck2 className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>

        <div className="rounded-2xl bg-white border border-[#DFE7E2] p-4 sm:p-5 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-[#52645C]">Dự kiến (chờ xác nhận 2 phía)</div>
            <div className="font-heading text-2xl font-extrabold text-amber-700 mt-1 tabular-nums">
              {loading && !calendar ? (
                <Skeleton className="h-7 w-16 rounded" />
              ) : (
                `${calendar?.summary.tentative_count ?? 0} mốc`
              )}
            </div>
            <div className="text-xs text-[#52645C] mt-0.5 tabular-nums">
              Đang giữ chỗ: {formatKgValue(calendar?.summary.scheduled_tentative_kg ?? '0')}
            </div>
          </div>
          <span className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>

        <div className="rounded-2xl bg-white border border-[#DFE7E2] p-4 sm:p-5 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-[#52645C]">Đã xác nhận hoàn tất trong tháng</div>
            <div className="font-heading text-2xl font-extrabold text-[#063D2C] mt-1 tabular-nums">
              {loading && !calendar ? (
                <Skeleton className="h-7 w-16 rounded" />
              ) : (
                `${calendar?.summary.completed_count ?? 0} mốc`
              )}
            </div>
            <div className="text-xs text-[#52645C] mt-0.5 tabular-nums">
              Đã hủy: {calendar?.summary.cancelled_count ?? 0}
              {(calendar?.summary.unscheduled_active_count ?? 0) > 0
                ? ` · Chưa xếp ngày: ${calendar?.summary.unscheduled_active_count}`
                : ''}
            </div>
          </div>
          <span className="w-10 h-10 rounded-xl bg-[#E6F3EB] text-[#063D2C] flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>
      </div>

      {error && (
        <Alert variant="error" title="Không tải được lịch nhận hàng">
          <div className="flex items-center justify-between gap-3">
            <span>{error}</span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void loadCalendar()}
              icon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Thử lại
            </Button>
          </div>
        </Alert>
      )}

      {/* Main Calendar Grid + Selected Day / Month List */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-7 rounded-2xl bg-white border border-[#DFE7E2] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3 text-xs text-[#52645C]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#087F5B]" />
                Đã xác nhận
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                Dự kiến
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#063D2C]" />
                Hoàn tất
              </span>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-[#52645C] cursor-pointer">
              <input
                type="checkbox"
                checked={includeCancelled}
                onChange={(e) => setIncludeCancelled(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-[#087F5B]"
              />
              <span>Hiện thỏa thuận đã hủy</span>
            </label>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-[#52645C] pb-1">
            {WEEKDAYS.map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          {loading ? (
            <Skeleton className="h-72 rounded-xl" />
          ) : (
            <div className="grid grid-cols-7 gap-1.5">
              {gridCells.map((cell) => {
                const dayEvents = eventsByDate.get(cell.dateStr) ?? []
                const isToday = cell.dateStr === todayStr
                const isSelected = selectedDate === cell.dateStr

                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    onClick={() => {
                      if (!cell.inMonth) {
                        setMonth(cell.dateStr.slice(0, 7))
                        setSelectedDate(cell.dateStr)
                        return
                      }
                      setSelectedDate((prev) => (prev === cell.dateStr ? null : cell.dateStr))
                    }}
                    className={`min-h-[68px] sm:min-h-[78px] p-1.5 rounded-xl border text-left flex flex-col justify-between transition-colors cursor-pointer ${
                      !cell.inMonth
                        ? 'bg-[#F5F7F6]/40 border-transparent text-[#52645C]/40'
                        : isSelected
                          ? 'bg-[#E6F3EB] border-[#087F5B] text-[#063D2C]'
                          : isToday
                            ? 'bg-white border-[#087F5B]/60 text-[#063D2C]'
                            : 'bg-white border-[#DFE7E2]/80 hover:border-[#087F5B]/50 text-[#172B24]'
                    }`}
                  >
                    <span className="text-xs font-bold tabular-nums">{cell.dayNum}</span>
                    {dayEvents.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {dayEvents.slice(0, 3).map((ev) => (
                          <span
                            key={ev.agreement_id}
                            className={`w-2 h-2 rounded-full ${
                              ev.event_type === 'CONFIRMED_PICKUP'
                                ? 'bg-[#087F5B]'
                                : ev.event_type === 'TENTATIVE_PICKUP'
                                  ? 'bg-amber-500'
                                  : ev.event_type === 'COMPLETED_PICKUP'
                                    ? 'bg-[#063D2C]'
                                    : 'bg-red-400'
                            }`}
                            title={`${ev.crop_name || 'Nông sản'} · ${ev.event_label}`}
                          />
                        ))}
                        {dayEvents.length > 3 && (
                          <span className="text-[10px] font-bold text-[#087F5B]">
                            +{dayEvents.length - 3}
                          </span>
                        )}
                      </div>
                    )}
                  </button>
                )
              })}
            </div>
          )}
        </section>

        {/* Right: Event Detail List */}
        <section className="xl:col-span-5 rounded-2xl bg-white border border-[#DFE7E2] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#DFE7E2] flex items-center justify-between gap-2">
            <div>
              <h2 className="font-heading text-[16px] font-bold text-[#063D2C]">
                {selectedDate
                  ? `Lịch ngày ${formatViDate(selectedDate)}`
                  : `Toàn bộ mốc trong ${calendar?.month_label || month}`}
              </h2>
              <p className="text-xs text-[#52645C] mt-0.5">
                {visibleEvents.length} mốc nhận hàng
              </p>
            </div>
            {selectedDate && (
              <button
                type="button"
                onClick={() => setSelectedDate(null)}
                className="text-xs font-semibold text-[#087F5B] hover:text-[#063D2C] cursor-pointer"
              >
                Xem cả tháng
              </button>
            )}
          </div>

          <div className="divide-y divide-[#DFE7E2]/80 max-h-[520px] overflow-y-auto">
            {loading ? (
              <div className="p-4 space-y-3">
                <Skeleton className="h-24 rounded-xl" />
                <Skeleton className="h-24 rounded-xl" />
              </div>
            ) : visibleEvents.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <CalendarClock className="w-8 h-8 text-[#087F5B]/40 mx-auto" aria-hidden="true" />
                <p className="text-sm font-medium text-[#172B24]">
                  Chưa có lịch nhận hàng trong khoảng thời gian này.
                </p>
                <p className="text-xs text-[#52645C]">
                  Lịch được đồng bộ tự động từ ngày nhận hàng trên các thỏa thuận cam kết.
                </p>
              </div>
            ) : (
              visibleEvents.map((ev) => {
                const badge = getEventBadge(ev)
                const loc = [ev.location.commune_name, ev.location.province_name]
                  .filter(Boolean)
                  .join(', ')
                return (
                  <div key={ev.agreement_id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-[#087F5B] tabular-nums">
                          {formatViDate(ev.agreed_pickup_date)} · {ev.agreement_code}
                        </div>
                        <div className="font-semibold text-sm text-[#063D2C] mt-0.5">
                          {[ev.crop_name, ev.variety].filter(Boolean).join(' · ') || 'Thỏa thuận thu mua'}
                        </div>
                      </div>
                      <Badge variant={badge.variant} size="sm">
                        {badge.shortLabel}
                      </Badge>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs text-[#52645C]">
                      <div className="inline-flex items-center gap-1">
                        <Package className="w-3.5 h-3.5 text-[#087F5B] shrink-0" aria-hidden="true" />
                        <strong className="text-[#172B24] tabular-nums">
                          {formatKgValue(ev.agreed_quantity_kg)}
                        </strong>
                      </div>
                      <div className="inline-flex items-center gap-1 truncate">
                        <MapPin className="w-3.5 h-3.5 text-[#087F5B] shrink-0" aria-hidden="true" />
                        <span className="truncate">{loc || 'Nam Bộ'}</span>
                      </div>
                    </div>

                    <div className="text-xs text-[#52645C]">
                      Nhà vườn: <strong className="text-[#172B24]">{ev.farm_name}</strong> ·{' '}
                      {PICKUP_METHOD_VI[ev.pickup_method] || ev.pickup_method}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-[#52645C] inline-flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#087F5B]" aria-hidden="true" />
                        {ev.can_reveal_contact
                          ? 'Đã đủ điều kiện mở liên hệ'
                          : 'Liên hệ chỉ mở sau xác nhận 2 phía'}
                      </span>
                      <Link
                        to={`/buyer/agreements?agreement_id=${ev.agreement_id}`}
                        className="text-xs font-semibold text-[#087F5B] hover:text-[#063D2C]"
                      >
                        Mở thỏa thuận →
                      </Link>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </section>
      </div>
    </div>
  )
}

export default BuyerCalendarPage
