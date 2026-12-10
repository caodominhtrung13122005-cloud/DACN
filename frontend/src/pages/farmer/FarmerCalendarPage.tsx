import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  Bell,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  Edit3,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react'
import { Alert, Button, Input, Modal, Select, Skeleton, Textarea } from '../../components/ui'
import { formatViDate, getTodayIsoDate } from '../../features/farming/constants/farmerLabels'
import type { ApiCropSeason } from '../../features/farming/types/apiContract'
import { cropSeasonService } from '../../services/api/cropSeasonService'
import { farmerPortalService } from '../../services/api/farmerPortalService'
import { productionAreaService } from '../../services/api/productionAreaService'
import type {
  FarmerCalendarData,
  FarmerCalendarEvent,
  FarmerReminder,
  FarmerReminderFilterStatus,
  FarmerReminderType,
  FarmerRemindersSummary,
} from '../../types/farmerPortal'
import type { ProductionArea } from '../../types/productionArea'
import { parseApiValidationError } from '../../utils/apiError'

const REMINDER_TYPE_OPTIONS: Array<{ value: FarmerReminderType; label: string }> = [
  { value: 'WATERING', label: 'Tưới nước' },
  { value: 'FERTILIZING', label: 'Bón phân' },
  { value: 'PEST_CONTROL', label: 'Kiểm tra / phòng trừ sâu bệnh' },
  { value: 'HARVEST', label: 'Chuẩn bị thu hoạch' },
  { value: 'AGREEMENT', label: 'Lịch hẹn thỏa thuận' },
  { value: 'OTHER', label: 'Công việc khác' },
]

const REMINDER_TYPE_LABELS: Record<FarmerReminderType, string> = {
  WATERING: 'Tưới nước',
  FERTILIZING: 'Bón phân',
  PEST_CONTROL: 'Kiểm tra sâu bệnh',
  HARVEST: 'Thu hoạch',
  AGREEMENT: 'Thỏa thuận',
  OTHER: 'Khác',
}

const EVENT_TYPE_META: Record<
  FarmerCalendarEvent['type'],
  { label: string; dotClass: string; chipClass: string }
> = {
  FARMING_LOG: {
    label: 'Nhật ký',
    dotClass: 'bg-[#087F5B]',
    chipClass: 'bg-[#E6F3EB] text-[#063D2C]',
  },
  HARVEST_START: {
    label: 'Thu hoạch',
    dotClass: 'bg-amber-600',
    chipClass: 'bg-amber-50 text-amber-800',
  },
  SEASON_START: {
    label: 'Bắt đầu vụ',
    dotClass: 'bg-sky-600',
    chipClass: 'bg-sky-50 text-sky-800',
  },
  SUPPLY_HARVEST: {
    label: 'Nguồn cung',
    dotClass: 'bg-teal-600',
    chipClass: 'bg-teal-50 text-teal-800',
  },
  AGREEMENT_PICKUP: {
    label: 'Nhận hàng',
    dotClass: 'bg-indigo-600',
    chipClass: 'bg-indigo-50 text-indigo-800',
  },
  REMINDER: {
    label: 'Nhắc việc',
    dotClass: 'bg-[#063D2C]',
    chipClass: 'bg-[#F0F4F1] text-[#063D2C]',
  },
}

const WEEKDAY_HEADERS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

interface ReminderFormState {
  title: string
  reminder_type: FarmerReminderType
  due_date: string
  due_time: string
  production_area_id: string
  crop_season_id: string
  note: string
}

function getCurrentYearMonth(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

function shiftYearMonth(ym: string, deltaMonths: number): string {
  const [y, m] = ym.split('-').map(Number)
  const d = new Date(y, m - 1 + deltaMonths, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function formatMonthTitle(ym: string): string {
  const [y, m] = ym.split('-').map(Number)
  return `Tháng ${m}/${y}`
}

function buildCalendarCells(ym: string): Array<{ iso: string; day: number; inMonth: boolean }> {
  const [y, m] = ym.split('-').map(Number)
  const firstDay = new Date(y, m - 1, 1)
  const daysInMonth = new Date(y, m, 0).getDate()
  // Monday = 0 ... Sunday = 6
  const startOffset = (firstDay.getDay() + 6) % 7
  const cells: Array<{ iso: string; day: number; inMonth: boolean }> = []

  const prevMonthDays = new Date(y, m - 1, 0).getDate()
  const prevYm = shiftYearMonth(ym, -1)
  for (let i = startOffset - 1; i >= 0; i--) {
    const day = prevMonthDays - i
    cells.push({
      iso: `${prevYm}-${String(day).padStart(2, '0')}`,
      day,
      inMonth: false,
    })
  }

  for (let day = 1; day <= daysInMonth; day++) {
    cells.push({
      iso: `${ym}-${String(day).padStart(2, '0')}`,
      day,
      inMonth: true,
    })
  }

  const nextYm = shiftYearMonth(ym, 1)
  let nextDay = 1
  while (cells.length % 7 !== 0) {
    cells.push({
      iso: `${nextYm}-${String(nextDay).padStart(2, '0')}`,
      day: nextDay,
      inMonth: false,
    })
    nextDay++
  }

  return cells
}

export function FarmerCalendarPage() {
  const todayIso = useMemo(() => getTodayIsoDate(), [])
  const [month, setMonth] = useState<string>(getCurrentYearMonth)
  const [selectedDate, setSelectedDate] = useState<string>(todayIso)
  const [areaFilter, setAreaFilter] = useState<string>('')
  const [reminderFilter, setReminderFilter] = useState<FarmerReminderFilterStatus>('ALL')

  const [areas, setAreas] = useState<ProductionArea[]>([])
  const [seasons, setSeasons] = useState<ApiCropSeason[]>([])
  const [calendarData, setCalendarData] = useState<FarmerCalendarData | null>(null)
  const [reminders, setReminders] = useState<FarmerReminder[]>([])
  const [reminderSummary, setReminderSummary] = useState<FarmerRemindersSummary | null>(null)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [banner, setBanner] = useState<{ variant: 'success' | 'error'; text: string } | null>(null)

  // Reminder create/edit modal
  const [modalOpen, setModalOpen] = useState(false)
  const [editingReminder, setEditingReminder] = useState<FarmerReminder | null>(null)
  const [form, setForm] = useState<ReminderFormState>({
    title: '',
    reminder_type: 'WATERING',
    due_date: todayIso,
    due_time: '07:00',
    production_area_id: '',
    crop_season_id: '',
    note: '',
  })
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})
  const [formSubmitError, setFormSubmitError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [togglingId, setTogglingId] = useState<number | null>(null)

  // Delete modal
  const [deleteTarget, setDeleteTarget] = useState<FarmerReminder | null>(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    let mounted = true
    void Promise.all([
      productionAreaService.getProductionAreas(1, 100),
      cropSeasonService.getSeasons({ per_page: 100 }),
    ])
      .then(([areasRes, seasonsRes]) => {
        if (!mounted) return
        setAreas(areasRes.data || [])
        setSeasons(seasonsRes.data || [])
      })
      .catch(() => {
        // Non-blocking reference data
      })
    return () => {
      mounted = false
    }
  }, [])

  const loadAll = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const [calRes, remRes] = await Promise.all([
        farmerPortalService.getCalendar({
          month,
          production_area_id: areaFilter || undefined,
        }),
        farmerPortalService.getReminders({
          status: reminderFilter,
          production_area_id: areaFilter || undefined,
          per_page: 100,
        }),
      ])
      setCalendarData(calRes)
      setReminders(remRes.data || [])
      setReminderSummary(remRes.summary)
    } catch (err) {
      setError(parseApiValidationError(err, 'Không thể tải dữ liệu lịch và nhắc việc.').message)
    } finally {
      setLoading(false)
    }
  }, [month, areaFilter, reminderFilter])

  useEffect(() => {
    void Promise.resolve().then(() => loadAll())
  }, [loadAll])

  const cells = useMemo(() => buildCalendarCells(month), [month])

  const eventsByDate = useMemo(() => {
    const map: Record<string, FarmerCalendarEvent[]> = {}
    for (const ev of calendarData?.events || []) {
      if (!ev.date) continue
      if (!map[ev.date]) map[ev.date] = []
      map[ev.date].push(ev)
    }
    return map
  }, [calendarData])

  const selectedDayEvents = useMemo(
    () => eventsByDate[selectedDate] || [],
    [eventsByDate, selectedDate],
  )

  const formFilteredSeasons = useMemo(() => {
    if (!form.production_area_id) return seasons.filter((s) => s.status !== 'CANCELLED')
    return seasons.filter(
      (s) => s.status !== 'CANCELLED' && String(s.production_area_id) === form.production_area_id,
    )
  }, [seasons, form.production_area_id])

  const openCreateModal = (prefillDate?: string) => {
    setEditingReminder(null)
    setForm({
      title: '',
      reminder_type: 'WATERING',
      due_date: prefillDate || selectedDate || todayIso,
      due_time: '07:00',
      production_area_id: areaFilter || '',
      crop_season_id: '',
      note: '',
    })
    setFormErrors({})
    setFormSubmitError(null)
    setModalOpen(true)
  }

  const openEditModal = (rem: FarmerReminder) => {
    setEditingReminder(rem)
    setForm({
      title: rem.title,
      reminder_type: rem.reminder_type,
      due_date: rem.due_date,
      due_time: rem.due_time || '',
      production_area_id: rem.production_area_id ? String(rem.production_area_id) : '',
      crop_season_id: rem.crop_season_id ? String(rem.crop_season_id) : '',
      note: rem.note || '',
    })
    setFormErrors({})
    setFormSubmitError(null)
    setModalOpen(true)
  }

  const handleSaveReminder = async (e: FormEvent) => {
    e.preventDefault()
    setFormSubmitError(null)
    const errs: Record<string, string> = {}
    if (form.title.trim().length < 2) {
      errs.title = 'Vui lòng nhập tiêu đề nhắc việc (tối thiểu 2 ký tự).'
    }
    if (!form.due_date) {
      errs.due_date = 'Vui lòng chọn ngày nhắc việc.'
    }
    if (form.due_time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(form.due_time)) {
      errs.due_time = 'Giờ nhắc phải đúng định dạng HH:MM.'
    }
    if (Object.keys(errs).length > 0) {
      setFormErrors(errs)
      return
    }

    try {
      setSubmitting(true)
      setBanner(null)
      const payload = {
        title: form.title.trim(),
        reminder_type: form.reminder_type,
        due_date: form.due_date,
        due_time: form.due_time.trim() || null,
        production_area_id: form.production_area_id ? Number(form.production_area_id) : null,
        crop_season_id: form.crop_season_id ? Number(form.crop_season_id) : null,
        note: form.note.trim() || null,
      }

      if (editingReminder) {
        const res = await farmerPortalService.updateReminder(editingReminder.id, payload)
        setBanner({ variant: 'success', text: res.message })
      } else {
        const res = await farmerPortalService.createReminder(payload)
        setBanner({ variant: 'success', text: res.message })
      }
      setModalOpen(false)
      await loadAll()
    } catch (err) {
      const parsed = parseApiValidationError(err, 'Không thể lưu nhắc việc. Vui lòng thử lại.')
      setFormErrors(parsed.fieldErrors)
      setFormSubmitError(parsed.message)
    } finally {
      setSubmitting(false)
    }
  }

  const handleToggleComplete = async (rem: FarmerReminder) => {
    if (togglingId === rem.id) return
    try {
      setTogglingId(rem.id)
      const nextStatus = rem.status === 'DONE' ? 'PENDING' : 'DONE'
      const res = await farmerPortalService.completeReminder(rem.id, nextStatus)
      setBanner({ variant: 'success', text: res.message })
      await loadAll()
    } catch (err) {
      setBanner({
        variant: 'error',
        text: parseApiValidationError(err, 'Không thể cập nhật trạng thái nhắc việc.').message,
      })
    } finally {
      setTogglingId(null)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    try {
      setDeleting(true)
      const res = await farmerPortalService.deleteReminder(deleteTarget.id)
      setDeleteTarget(null)
      setBanner({ variant: 'success', text: res.message })
      await loadAll()
    } catch (err) {
      setBanner({
        variant: 'error',
        text: parseApiValidationError(err, 'Không thể xóa nhắc việc.').message,
      })
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[28px] sm:text-[30px] font-bold text-[#063D2C] tracking-tight leading-tight">
            Lịch &amp; nhắc việc
          </h1>
          <p className="text-[14px] text-[#52645C] mt-1">
            Theo dõi lịch thu hoạch, nhật ký canh tác, lịch nhận hàng thỏa thuận và nhắc việc cá nhân hàng ngày.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="w-full sm:w-48">
            <Select
              aria-label="Lọc theo vùng trồng"
              value={areaFilter}
              onChange={(e) => setAreaFilter(e.target.value)}
            >
              <option value="">Tất cả vùng trồng</option>
              {areas.map((a) => (
                <option key={a.id} value={String(a.id)}>
                  {a.name}
                </option>
              ))}
            </Select>
          </div>
          <Link
            to="/farming-tools?tool=season"
            className="h-10 px-3.5 rounded-xl border border-[#DFE7E2] bg-white hover:bg-[#F5F7F6] text-[13px] font-semibold text-[#063D2C] inline-flex items-center whitespace-nowrap transition-colors"
          >
            Lập lịch theo cây →
          </Link>
          <Button
            onClick={() => openCreateModal()}
            icon={<Plus className="w-4 h-4" aria-hidden="true" />}
            className="h-10 rounded-xl whitespace-nowrap"
          >
            Tạo nhắc việc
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
        <Alert variant="error" title="Lỗi tải dữ liệu">
          {error}
        </Alert>
      )}

      {/* Reminder Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-[#DFE7E2] rounded-xl p-4">
          <div className="text-[12px] text-[#52645C]">Việc cần làm</div>
          <div className="text-[24px] font-bold text-[#063D2C] mt-0.5">
            {reminderSummary?.pending ?? 0}
          </div>
        </div>
        <div className="bg-white border border-[#DFE7E2] rounded-xl p-4">
          <div className="text-[12px] text-[#52645C]">Đến hạn hôm nay</div>
          <div className="text-[24px] font-bold text-[#087F5B] mt-0.5">
            {reminderSummary?.due_today ?? 0}
          </div>
        </div>
        <div className="bg-white border border-[#DFE7E2] rounded-xl p-4">
          <div className="text-[12px] text-[#52645C]">Quá hạn</div>
          <div
            className={`text-[24px] font-bold mt-0.5 ${
              (reminderSummary?.overdue ?? 0) > 0 ? 'text-red-700' : 'text-[#063D2C]'
            }`}
          >
            {reminderSummary?.overdue ?? 0}
          </div>
        </div>
        <div className="bg-white border border-[#DFE7E2] rounded-xl p-4">
          <div className="text-[12px] text-[#52645C]">Đã hoàn thành</div>
          <div className="text-[24px] font-bold text-[#52645C] mt-0.5">
            {reminderSummary?.done ?? 0}
          </div>
        </div>
      </div>

      {/* Main 2-column layout (Figma 21:1218) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Month Calendar Grid + Selected Day Events */}
        <div className="lg:col-span-7 space-y-5">
          <section className="bg-white border border-[#DFE7E2] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarIcon className="w-5 h-5 text-[#087F5B]" aria-hidden="true" />
                <h2 className="text-[18px] font-semibold text-[#063D2C]">
                  {formatMonthTitle(month)}
                </h2>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  aria-label="Tháng trước"
                  onClick={() => {
                    const nextMonth = shiftYearMonth(month, -1)
                    setMonth(nextMonth)
                    setSelectedDate(
                      nextMonth === getCurrentYearMonth() ? todayIso : `${nextMonth}-01`,
                    )
                  }}
                  className="w-9 h-9 rounded-lg border border-[#DFE7E2] bg-white hover:bg-[#F5F7F6] inline-flex items-center justify-center text-[#063D2C] cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMonth(getCurrentYearMonth())
                    setSelectedDate(todayIso)
                  }}
                  className="px-3 h-9 rounded-lg border border-[#DFE7E2] bg-white hover:bg-[#F5F7F6] text-[13px] font-semibold text-[#063D2C] whitespace-nowrap cursor-pointer"
                >
                  Hôm nay
                </button>
                <button
                  type="button"
                  aria-label="Tháng sau"
                  onClick={() => {
                    const nextMonth = shiftYearMonth(month, 1)
                    setMonth(nextMonth)
                    setSelectedDate(
                      nextMonth === getCurrentYearMonth() ? todayIso : `${nextMonth}-01`,
                    )
                  }}
                  className="w-9 h-9 rounded-lg border border-[#DFE7E2] bg-white hover:bg-[#F5F7F6] inline-flex items-center justify-center text-[#063D2C] cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {loading && !calendarData ? (
              <Skeleton className="h-[340px] rounded-xl" />
            ) : (
              <div>
                <div className="grid grid-cols-7 gap-1 sm:gap-1.5 mb-2">
                  {WEEKDAY_HEADERS.map((wd) => (
                    <div
                      key={wd}
                      className="text-center text-[12px] font-semibold text-[#52645C] py-1"
                    >
                      {wd}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                  {cells.map((cell) => {
                    const dayEvents = eventsByDate[cell.iso] || []
                    const isSelected = cell.iso === selectedDate
                    const isToday = cell.iso === todayIso
                    return (
                      <button
                        key={cell.iso}
                        type="button"
                        onClick={() => {
                          if (!cell.inMonth) {
                            setMonth(cell.iso.slice(0, 7))
                          }
                          setSelectedDate(cell.iso)
                        }}
                        className={`min-h-[54px] sm:min-h-[68px] p-1 sm:p-2 rounded-xl border text-left transition-colors flex flex-col justify-between cursor-pointer ${
                          isSelected
                            ? 'bg-[#E6F3EB] border-[#087F5B]'
                            : cell.inMonth
                              ? 'bg-white border-[#DFE7E2] hover:bg-[#F5F7F6]'
                              : 'bg-[#F5F7F6]/60 border-transparent text-[#52645C]/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-0.5">
                          <span
                            className={`text-[12px] sm:text-[13px] font-semibold leading-none ${
                              isToday
                                ? 'w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[#087F5B] text-white inline-flex items-center justify-center'
                                : cell.inMonth
                                  ? 'text-[#172B24]'
                                  : 'text-[#52645C]/60'
                            }`}
                          >
                            {cell.day}
                          </span>
                          {dayEvents.length > 0 && (
                            <span className="text-[10px] sm:text-[11px] font-semibold text-[#087F5B]">
                              {dayEvents.length}
                            </span>
                          )}
                        </div>
                        {dayEvents.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {dayEvents.slice(0, 4).map((ev) => (
                              <span
                                key={ev.id}
                                className={`w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full ${
                                  EVENT_TYPE_META[ev.type]?.dotClass || 'bg-[#087F5B]'
                                }`}
                                title={ev.title}
                              />
                            ))}
                          </div>
                        )}
                      </button>
                    )
                  })}
                </div>

                {/* Legend */}
                <div className="flex flex-wrap items-center gap-3 pt-4 mt-3 border-t border-[#DFE7E2] text-[12px] text-[#52645C]">
                  {(
                    [
                      'FARMING_LOG',
                      'SEASON_START',
                      'HARVEST_START',
                      'SUPPLY_HARVEST',
                      'AGREEMENT_PICKUP',
                      'REMINDER',
                    ] as const
                  ).map(
                    (type) => (
                      <span key={type} className="inline-flex items-center gap-1.5">
                        <span className={`w-2.5 h-2.5 rounded-full ${EVENT_TYPE_META[type].dotClass}`} />
                        {EVENT_TYPE_META[type].label}
                      </span>
                    ),
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Selected Day Details */}
          <section className="bg-white border border-[#DFE7E2] rounded-xl p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[16px] font-semibold text-[#063D2C]">
                Sự kiện ngày {formatViDate(selectedDate)}
              </h3>
              <button
                type="button"
                onClick={() => openCreateModal(selectedDate)}
                className="text-[13px] font-semibold text-[#087F5B] hover:underline cursor-pointer"
              >
                + Thêm nhắc việc ngày này
              </button>
            </div>

            {selectedDayEvents.length === 0 ? (
              <p className="text-[14px] text-[#52645C]">
                Không có lịch thu hoạch, nhật ký hay nhắc việc nào vào ngày này.
              </p>
            ) : (
              <div className="space-y-2.5">
                {selectedDayEvents.map((ev) => {
                  const meta = EVENT_TYPE_META[ev.type]
                  return (
                    <div
                      key={ev.id}
                      className="rounded-xl bg-[#F5F7F6] border border-[#DFE7E2] px-4 py-3 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${meta.chipClass}`}
                          >
                            {meta.label}
                          </span>
                          {ev.time && (
                            <span className="text-[12px] font-medium text-[#52645C] inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5" />
                              {ev.time}
                            </span>
                          )}
                        </div>
                        <div className="text-[14px] font-semibold text-[#172B24] mt-1">
                          {ev.title}
                        </div>
                        {ev.subtitle && (
                          <div className="text-[13px] text-[#52645C] mt-0.5">{ev.subtitle}</div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right: Upcoming Milestones + Personal Reminders CRUD */}
        <div className="lg:col-span-5 space-y-5">
          {/* Upcoming real milestones */}
          <section className="bg-white border border-[#DFE7E2] rounded-xl p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[17px] font-semibold text-[#063D2C]">Lịch sắp tới</h2>
              <Link
                to="/farmer/seasons"
                className="text-[13px] font-semibold text-[#087F5B] hover:underline"
              >
                Mùa vụ →
              </Link>
            </div>
            {!calendarData || calendarData.upcoming_milestones.length === 0 ? (
              <p className="text-[14px] text-[#52645C]">
                Chưa có mốc thu hoạch hoặc lịch nhận hàng thỏa thuận trong 45 ngày tới.
              </p>
            ) : (
              <div className="space-y-2.5">
                {calendarData.upcoming_milestones.slice(0, 5).map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl bg-[#F5F7F6] border border-[#DFE7E2] px-3.5 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-[14px] font-semibold text-[#172B24] truncate">
                        {item.title}
                      </div>
                      <div className="text-[12px] text-[#52645C] truncate">{item.subtitle}</div>
                    </div>
                    <span className="text-[12px] font-semibold text-[#087F5B] shrink-0">
                      {formatViDate(item.date)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Real Personal Reminders List + Filter */}
          <section className="bg-white border border-[#DFE7E2] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#087F5B]" aria-hidden="true" />
                <h2 className="text-[17px] font-semibold text-[#063D2C]">Nhắc việc cá nhân</h2>
              </div>
              <button
                type="button"
                onClick={() => void loadAll()}
                className="text-[12px] font-semibold text-[#52645C] hover:text-[#063D2C] inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                Tải lại
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { value: 'ALL', label: 'Tất cả' },
                  { value: 'UPCOMING', label: 'Sắp tới' },
                  { value: 'OVERDUE', label: 'Quá hạn' },
                  { value: 'DONE', label: 'Đã xong' },
                ] as Array<{ value: FarmerReminderFilterStatus; label: string }>
              ).map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setReminderFilter(tab.value)}
                  className={`px-3 h-8 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
                    reminderFilter === tab.value
                      ? 'bg-[#E6F3EB] text-[#063D2C] font-semibold'
                      : 'bg-[#F5F7F6] text-[#52645C] hover:text-[#063D2C]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {loading && reminders.length === 0 ? (
              <div className="space-y-2.5">
                <Skeleton className="h-16 rounded-xl" />
                <Skeleton className="h-16 rounded-xl" />
              </div>
            ) : reminders.length === 0 ? (
              <div className="rounded-xl bg-[#F5F7F6] border border-[#DFE7E2] p-5 text-center space-y-2.5">
                <p className="text-[14px] font-medium text-[#063D2C]">
                  Chưa có nhắc việc trong mục này
                </p>
                <p className="text-[13px] text-[#52645C]">
                  Tạo nhắc việc tưới nước, bón phân hoặc kiểm tra sâu bệnh cho từng vùng trồng.
                </p>
                <Button
                  size="sm"
                  onClick={() => openCreateModal()}
                  icon={<Plus className="w-4 h-4" aria-hidden="true" />}
                  className="rounded-xl whitespace-nowrap"
                >
                  Tạo nhắc việc đầu tiên
                </Button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {reminders.map((rem) => {
                  const isDone = rem.status === 'DONE'
                  return (
                    <div
                      key={rem.id}
                      className={`rounded-xl border p-3.5 transition-colors ${
                        rem.is_overdue
                          ? 'bg-red-50/40 border-red-200'
                          : isDone
                            ? 'bg-[#F5F7F6]/70 border-[#DFE7E2]'
                            : 'bg-white border-[#DFE7E2]'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <button
                          type="button"
                          onClick={() => void handleToggleComplete(rem)}
                          disabled={togglingId === rem.id}
                          aria-label={isDone ? 'Bỏ đánh dấu hoàn thành' : 'Đánh dấu hoàn thành'}
                          className="mt-0.5 text-[#087F5B] hover:text-[#063D2C] cursor-pointer shrink-0 disabled:opacity-50"
                        >
                          {isDone ? (
                            <CheckCircle2 className="w-5 h-5 text-[#087F5B]" />
                          ) : (
                            <Circle className="w-5 h-5 text-[#52645C]" />
                          )}
                        </button>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <div
                              className={`text-[14px] font-semibold leading-snug ${
                                isDone ? 'line-through text-[#52645C]' : 'text-[#172B24]'
                              }`}
                            >
                              {rem.title}
                            </div>
                            {rem.due_time && (
                              <span className="text-[12px] font-semibold text-[#063D2C] shrink-0">
                                {rem.due_time}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-[#52645C] mt-1">
                            <span>{REMINDER_TYPE_LABELS[rem.reminder_type]}</span>
                            <span>·</span>
                            <span>{formatViDate(rem.due_date)}</span>
                            {rem.production_area_name && (
                              <>
                                <span>·</span>
                                <span className="truncate max-w-[160px]">
                                  {rem.production_area_name}
                                </span>
                              </>
                            )}
                          </div>

                          {rem.is_overdue && (
                            <div className="inline-flex items-center gap-1 text-[12px] font-medium text-red-700 mt-1">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              Quá hạn
                            </div>
                          )}

                          {rem.note && (
                            <p className="text-[12px] text-[#52645C] mt-1 line-clamp-2">
                              {rem.note}
                            </p>
                          )}

                          <div className="flex items-center gap-3 mt-2 pt-2 border-t border-[#DFE7E2]/70">
                            <button
                              type="button"
                              onClick={() => openEditModal(rem)}
                              className="text-[12px] font-semibold text-[#063D2C] hover:text-[#087F5B] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              Sửa
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(rem)}
                              className="text-[12px] font-semibold text-red-700 hover:text-red-800 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Xóa
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Create / Edit Reminder Modal (Figma 22:1238 — now backed by real API!) */}
      <Modal
        isOpen={modalOpen}
        onClose={() => !submitting && setModalOpen(false)}
        title={editingReminder ? 'Chỉnh sửa nhắc việc' : 'Tạo nhắc việc mới'}
        size="md"
      >
        <form onSubmit={(e) => void handleSaveReminder(e)} noValidate className="space-y-4">
          {formSubmitError && <Alert variant="error">{formSubmitError}</Alert>}

          <Input
            label="Tiêu đề công việc"
            placeholder="Ví dụ: Tưới nước sáng sớm, Bón phân hữu cơ đợt 2"
            value={form.title}
            onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
            error={formErrors.title}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Select
              label="Loại nhắc việc"
              value={form.reminder_type}
              onChange={(e) =>
                setForm((p) => ({ ...p, reminder_type: e.target.value as FarmerReminderType }))
              }
            >
              {REMINDER_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>

            <Input
              label="Ngày thực hiện"
              type="date"
              value={form.due_date}
              onChange={(e) => setForm((p) => ({ ...p, due_date: e.target.value }))}
              error={formErrors.due_date}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Input
              label="Giờ nhắc (không bắt buộc)"
              type="time"
              value={form.due_time}
              onChange={(e) => setForm((p) => ({ ...p, due_time: e.target.value }))}
              error={formErrors.due_time}
            />

            <Select
              label="Vùng trồng (không bắt buộc)"
              value={form.production_area_id}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  production_area_id: e.target.value,
                  crop_season_id: '',
                }))
              }
            >
              <option value="">Không gắn vùng trồng</option>
              {areas.map((a) => (
                <option key={a.id} value={String(a.id)}>
                  {a.name}
                </option>
              ))}
            </Select>
          </div>

          <Select
            label="Mùa vụ (không bắt buộc)"
            value={form.crop_season_id}
            onChange={(e) => {
              const seasonId = e.target.value
              const matched = seasons.find((s) => String(s.id) === seasonId)
              setForm((p) => ({
                ...p,
                crop_season_id: seasonId,
                production_area_id: matched
                  ? String(matched.production_area_id)
                  : p.production_area_id,
              }))
            }}
          >
            <option value="">Không gắn mùa vụ</option>
            {formFilteredSeasons.map((s) => (
              <option key={s.id} value={String(s.id)}>
                {s.season_name}
              </option>
            ))}
          </Select>

          <Textarea
            label="Ghi chú thêm"
            placeholder="Ví dụ: Kiểm tra độ ẩm đất và van nhỏ giọt trước khi tưới..."
            rows={3}
            value={form.note}
            onChange={(e) => setForm((p) => ({ ...p, note: e.target.value }))}
          />

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#DFE7E2]">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setModalOpen(false)}
              disabled={submitting}
            >
              Hủy
            </Button>
            <Button
              type="submit"
              disabled={submitting}
              loading={submitting}
              loadingText="Đang lưu..."
            >
              {editingReminder ? 'Lưu thay đổi' : 'Tạo nhắc việc'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Xác nhận xóa nhắc việc"
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-[14px] text-[#52645C]">
            Bạn có chắc muốn xóa nhắc việc{' '}
            <strong className="text-[#172B24]">{deleteTarget?.title}</strong>? Thao tác này không thể
            hoàn tác.
          </p>
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#DFE7E2]">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
            >
              Hủy
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void handleConfirmDelete()}
              disabled={deleting}
              loading={deleting}
              loadingText="Đang xóa..."
            >
              Xóa nhắc việc
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

export default FarmerCalendarPage
