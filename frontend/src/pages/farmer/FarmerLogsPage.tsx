import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  Bug,
  Calendar,
  ClipboardList,
  Droplets,
  Edit3,
  PackageCheck,
  Plus,
  RotateCw,
  Scissors,
  Sprout,
  Trash2,
  Trees,
  Wrench,
} from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  Input,
  Modal,
  Pagination,
  Select,
  Skeleton,
} from '../../components/ui'
import {
  FARMING_ACTIVITY_DISPLAY,
  FARMING_ACTIVITY_OPTIONS,
  SEASON_STATUS_DISPLAY,
  formatViDate,
  getTodayIsoDate,
} from '../../features/farming/constants/farmerLabels'
import type { ApiCropSeason } from '../../features/farming/types/apiContract'
import { cropSeasonService } from '../../services/api/cropSeasonService'
import { farmingLogService } from '../../services/api/farmingLogService'
import { productionAreaService } from '../../services/api/productionAreaService'
import type { FarmingActivityType, FarmingLog } from '../../types/farmingLog'
import type { ProductionArea } from '../../types/productionArea'
import { parseApiValidationError } from '../../utils/apiError'

type ActivityFilter = FarmingActivityType | 'ALL'

interface LogFormState {
  crop_season_id: string
  log_date: string
  activity_type: FarmingActivityType
  title: string
  description: string
}

const LOGS_PER_PAGE = 20

const VI_WEEKDAYS = [
  'Chủ Nhật',
  'Thứ Hai',
  'Thứ Ba',
  'Thứ Tư',
  'Thứ Năm',
  'Thứ Sáu',
  'Thứ Bảy',
] as const

function parseLogDateParts(iso: string | null | undefined): {
  monthKey: string
  monthHeader: string
  day: string
  shortMonth: string
  weekday: string
} {
  const parts = (iso || '').slice(0, 10).split('-')
  if (parts.length === 3) {
    const year = Number(parts[0])
    const month = Number(parts[1])
    const day = Number(parts[2])
    const dateObj = new Date(year, month - 1, day)
    const weekday = Number.isNaN(dateObj.getTime()) ? '' : VI_WEEKDAYS[dateObj.getDay()]
    return {
      monthKey: `${parts[0]}-${parts[1]}`,
      monthHeader: `Tháng ${month}/${year}`,
      day: parts[2],
      shortMonth: `Thg ${month}`,
      weekday,
    }
  }
  return {
    monthKey: 'other',
    monthHeader: 'Khác',
    day: '—',
    shortMonth: '',
    weekday: '',
  }
}

function isLongLogDescription(text: string | null | undefined): boolean {
  if (!text) return false
  const trimmed = text.trim()
  if (trimmed.length > 180) return true
  return trimmed.split('\n').length > 3
}

function renderActivityIcon(type: FarmingActivityType) {
  switch (type) {
    case 'WATERING':
      return <Droplets className="w-4 h-4 text-sky-600" aria-hidden="true" />
    case 'FERTILIZING':
      return <Sprout className="w-4 h-4 text-emerald-600" aria-hidden="true" />
    case 'PEST_CONTROL':
      return <Bug className="w-4 h-4 text-amber-600" aria-hidden="true" />
    case 'WEEDING':
      return <Scissors className="w-4 h-4 text-teal-600" aria-hidden="true" />
    case 'HARVESTING':
      return <PackageCheck className="w-4 h-4 text-emerald-700" aria-hidden="true" />
    case 'OTHER':
      return <Wrench className="w-4 h-4 text-slate-600" aria-hidden="true" />
  }
}

export function FarmerLogsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const initialSeasonId = searchParams.get('season_id') || ''
  const initialAreaId = searchParams.get('areaId') || ''

  // Reference data
  const [areas, setAreas] = useState<ProductionArea[]>([])
  const [seasons, setSeasons] = useState<ApiCropSeason[]>([])
  const [loadingMeta, setLoadingMeta] = useState<boolean>(true)
  const [metaError, setMetaError] = useState<string | null>(null)

  // Filters & pagination
  const [selectedAreaId, setSelectedAreaId] = useState<string>(initialAreaId)
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>(initialSeasonId)
  const [selectedActivity, setSelectedActivity] = useState<ActivityFilter>('ALL')
  const [page, setPage] = useState<number>(1)

  // Logs data
  const [logs, setLogs] = useState<FarmingLog[]>([])
  const [totalLogs, setTotalLogs] = useState<number>(0)
  const [lastPage, setLastPage] = useState<number>(1)
  const [loadingLogs, setLoadingLogs] = useState<boolean>(true)
  const [logsError, setLogsError] = useState<string | null>(null)

  // Feedback banner
  const [banner, setBanner] = useState<{ variant: 'success' | 'error'; text: string } | null>(null)
  const [expandedLogIds, setExpandedLogIds] = useState<Record<number, boolean>>({})

  // Create / Edit Modal
  const [formOpen, setFormOpen] = useState<boolean>(false)
  const [editingLog, setEditingLog] = useState<FarmingLog | null>(null)
  const [formState, setFormState] = useState<LogFormState>({
    crop_season_id: '',
    log_date: getTodayIsoDate(),
    activity_type: 'WATERING',
    title: '',
    description: '',
  })
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})
  const [formSubmitError, setFormSubmitError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState<boolean>(false)

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<FarmingLog | null>(null)
  const [deleting, setDeleting] = useState<boolean>(false)

  const todayIso = useMemo(() => getTodayIsoDate(), [])

  const loggableSeasons = useMemo(
    () => seasons.filter((s) => s.status !== 'CANCELLED'),
    [seasons],
  )

  const seasonsForFilter = useMemo(() => {
    if (!selectedAreaId) return seasons
    return seasons.filter((s) => String(s.production_area_id) === selectedAreaId)
  }, [seasons, selectedAreaId])

  const selectedFormSeason = useMemo(
    () => seasons.find((s) => String(s.id) === formState.crop_season_id) ?? null,
    [seasons, formState.crop_season_id],
  )

  const isCompletedSeasonSelected = selectedFormSeason?.status === 'COMPLETED'

  const fetchMeta = useCallback(async () => {
    try {
      setLoadingMeta(true)
      setMetaError(null)
      const [areasRes, seasonsRes] = await Promise.all([
        productionAreaService.getProductionAreas(1, 100),
        cropSeasonService.getSeasons({ per_page: 100 }),
      ])
      setAreas(areasRes.data || [])
      setSeasons(seasonsRes.data || [])
    } catch {
      setMetaError('Không thể tải danh sách vùng trồng và mùa vụ. Vui lòng thử lại.')
    } finally {
      setLoadingMeta(false)
    }
  }, [])

  const fetchLogs = useCallback(async () => {
    try {
      setLoadingLogs(true)
      setLogsError(null)
      const res = await farmingLogService.getLogs({
        crop_season_id: selectedSeasonId || undefined,
        production_area_id: selectedAreaId || undefined,
        activity_type: selectedActivity,
        page,
        per_page: LOGS_PER_PAGE,
      })
      setLogs(res.data || [])
      setTotalLogs(res.meta?.total ?? res.data.length)
      setLastPage(Math.max(1, res.meta?.last_page ?? 1))
    } catch (err) {
      setLogsError(parseApiValidationError(err, 'Không thể tải sổ nhật ký canh tác.').message)
    } finally {
      setLoadingLogs(false)
    }
  }, [selectedSeasonId, selectedAreaId, selectedActivity, page])

  useEffect(() => {
    void Promise.resolve().then(() => fetchMeta())
  }, [fetchMeta])

  useEffect(() => {
    void Promise.resolve().then(() => fetchLogs())
  }, [fetchLogs])

  // Sync URL query params when season_id filter changes
  const handleSeasonFilterChange = (nextSeasonId: string) => {
    setSelectedSeasonId(nextSeasonId)
    setPage(1)
    const next = new URLSearchParams(searchParams)
    if (nextSeasonId) next.set('season_id', nextSeasonId)
    else next.delete('season_id')
    setSearchParams(next, { replace: true })
  }

  const handleAreaFilterChange = (nextAreaId: string) => {
    setSelectedAreaId(nextAreaId)
    setPage(1)
    if (
      nextAreaId &&
      selectedSeasonId &&
      !seasons.some(
        (s) => String(s.id) === selectedSeasonId && String(s.production_area_id) === nextAreaId,
      )
    ) {
      handleSeasonFilterChange('')
    }
  }

  const handleResetFilters = () => {
    setSelectedAreaId('')
    setSelectedActivity('ALL')
    handleSeasonFilterChange('')
    setPage(1)
  }

  const openCreateModal = () => {
    const preferredSeason =
      loggableSeasons.find((s) => String(s.id) === selectedSeasonId) ??
      loggableSeasons.find((s) => s.status === 'ACTIVE' || s.status === 'HARVESTING') ??
      loggableSeasons[0]

    setEditingLog(null)
    setFormState({
      crop_season_id: preferredSeason ? String(preferredSeason.id) : '',
      log_date: todayIso,
      activity_type: selectedActivity !== 'ALL' ? selectedActivity : 'WATERING',
      title: '',
      description: '',
    })
    setFormErrors({})
    setFormSubmitError(null)
    setFormOpen(true)
  }

  const openEditModal = (log: FarmingLog) => {
    setEditingLog(log)
    setFormState({
      crop_season_id: String(log.crop_season_id),
      log_date: log.log_date || todayIso,
      activity_type: log.activity_type,
      title: log.title,
      description: log.description,
    })
    setFormErrors({})
    setFormSubmitError(null)
    setFormOpen(true)
  }

  const handleFormSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting) return

    const nextErrors: Record<string, string> = {}
    const cleanTitle = formState.title.trim()
    const cleanDesc = formState.description.trim()

    if (!formState.crop_season_id) {
      nextErrors.crop_season_id = 'Vui lòng chọn mùa vụ canh tác.'
    }
    if (!formState.log_date) {
      nextErrors.log_date = 'Vui lòng chọn ngày thực hiện.'
    } else if (isCompletedSeasonSelected && formState.log_date > todayIso) {
      nextErrors.log_date =
        'Mùa vụ đã hoàn thành chỉ cho phép ghi bổ sung đến ngày hôm nay.'
    }
    if (!cleanTitle) {
      nextErrors.title = 'Vui lòng nhập tiêu đề công việc.'
    } else if (cleanTitle.length > 150) {
      nextErrors.title = 'Tiêu đề công việc tối đa 150 ký tự.'
    }
    if (!cleanDesc) {
      nextErrors.description = 'Vui lòng nhập nội dung ghi chú công việc.'
    }

    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors)
      setFormSubmitError('Vui lòng kiểm tra lại các thông tin còn thiếu hoặc chưa hợp lệ.')
      return
    }

    const payload = {
      crop_season_id: Number(formState.crop_season_id),
      log_date: formState.log_date,
      activity_type: formState.activity_type,
      title: cleanTitle,
      description: cleanDesc,
    }

    try {
      setSubmitting(true)
      setFormErrors({})
      setFormSubmitError(null)

      if (editingLog) {
        const res = await farmingLogService.updateLog(editingLog.id, payload)
        setBanner({ variant: 'success', text: res.message || 'Đã cập nhật nhật ký canh tác.' })
      } else {
        const res = await farmingLogService.createLog(payload)
        setBanner({ variant: 'success', text: res.message || 'Đã lưu nhật ký canh tác mới.' })
      }

      setFormOpen(false)
      setEditingLog(null)
      await fetchLogs()
    } catch (err) {
      const parsed = parseApiValidationError(
        err,
        'Không thể lưu nhật ký canh tác. Vui lòng kiểm tra lại thông tin.',
      )
      setFormErrors(parsed.fieldErrors)
      setFormSubmitError(parsed.message)
    } finally {
      setSubmitting(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return
    try {
      setDeleting(true)
      const res = await farmingLogService.deleteLog(deleteTarget.id)
      setBanner({ variant: 'success', text: res.message || 'Đã xóa nhật ký canh tác.' })
      setDeleteTarget(null)
      await fetchLogs()
    } catch (err) {
      setBanner({
        variant: 'error',
        text: parseApiValidationError(err, 'Không thể xóa nhật ký canh tác.').message,
      })
      setDeleteTarget(null)
    } finally {
      setDeleting(false)
    }
  }

  const hasActiveFilters = Boolean(
    selectedSeasonId || selectedAreaId || selectedActivity !== 'ALL',
  )
  const hasAnyLoggableSeason = loggableSeasons.length > 0
  const showFilters = !loadingMeta && (seasons.length > 0 || totalLogs > 0 || hasActiveFilters)

  // Group current page logs cleanly by Month/Year for Activity Timeline display
  const groupedLogs = useMemo(() => {
    const groups: Array<{ monthKey: string; monthHeader: string; items: FarmingLog[] }> = []
    const byKey = new Map<string, { monthKey: string; monthHeader: string; items: FarmingLog[] }>()

    for (const log of logs) {
      const { monthKey, monthHeader } = parseLogDateParts(log.log_date)
      let bucket = byKey.get(monthKey)
      if (!bucket) {
        bucket = { monthKey, monthHeader, items: [] }
        byKey.set(monthKey, bucket)
        groups.push(bucket)
      }
      bucket.items.push(log)
    }

    return groups
  }, [logs])

  const latestLogDateLabel = logs[0]?.log_date ? formatViDate(logs[0].log_date) : null

  return (
    <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-7 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200/80 pb-5">
        <div>
          <h1 className="font-heading text-2xl sm:text-[30px] font-extrabold text-[#063D2C] tracking-[-0.02em]">
            Nhật ký canh tác
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Theo dõi lịch sử chăm sóc vườn theo dòng thời gian, dễ ghi chép và dễ tra cứu lại.
          </p>
        </div>

        {!loadingMeta && hasAnyLoggableSeason && (
          <Button
            variant="primary"
            size="md"
            icon={<Plus className="w-4 h-4" />}
            onClick={openCreateModal}
            className="min-h-[44px] rounded-xl shrink-0"
          >
            Ghi nhật ký
          </Button>
        )}
      </div>

      {/* 2 Summary KPI Cards (when logs exist) */}
      {!loadingLogs && !logsError && (totalLogs > 0 || hasActiveFilters) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 flex items-center justify-between gap-4 shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
            <div>
              <div className="text-xs sm:text-[13px] font-medium text-slate-500">
                {hasActiveFilters ? 'Ghi chép khớp bộ lọc' : 'Tổng ghi chép'}
              </div>
              <div className="font-heading text-2xl sm:text-[28px] font-extrabold text-[#063D2C] mt-1 tabular-nums leading-none">
                {totalLogs}
              </div>
            </div>
            <span className="w-11 h-11 rounded-2xl bg-[#E8F5EC] text-[#087F5B] flex items-center justify-center shrink-0">
              <ClipboardList className="w-5 h-5" aria-hidden="true" />
            </span>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 flex items-center justify-between gap-4 shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
            <div className="min-w-0">
              <div className="text-xs sm:text-[13px] font-medium text-slate-500">
                Ghi chép gần nhất
              </div>
              <div className="font-heading text-xl sm:text-2xl font-extrabold text-[#063D2C] mt-1 tabular-nums leading-tight">
                {latestLogDateLabel ?? 'Chưa có'}
              </div>
              {logs[0]?.title && (
                <div className="text-xs text-slate-500 mt-0.5 truncate">{logs[0].title}</div>
              )}
            </div>
            <span className="w-11 h-11 rounded-2xl bg-[#E8F5EC] text-[#087F5B] flex items-center justify-center shrink-0">
              <Calendar className="w-5 h-5" aria-hidden="true" />
            </span>
          </div>
        </div>
      )}

      {/* Feedback Banner */}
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

      {metaError && (
        <Alert variant="error" title="Không tải được danh sách mùa vụ">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
            <span>{metaError}</span>
            <Button variant="secondary" size="sm" onClick={fetchMeta}>
              Thử lại
            </Button>
          </div>
        </Alert>
      )}

      {/* Compact Filter Bar (hidden when farmer has no seasons/data yet) */}
      {showFilters && (
        <div className="rounded-[var(--radius-lg,12px)] border border-[var(--color-border-default)] bg-white p-4 flex flex-col lg:flex-row lg:items-end gap-3 shadow-[var(--shadow-subtle)]">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
            <Select
              label="Mùa vụ"
              value={selectedSeasonId}
              onChange={(e) => handleSeasonFilterChange(e.target.value)}
              disabled={loadingMeta}
            >
              <option value="">Tất cả mùa vụ</option>
              {seasonsForFilter.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.season_name} — {s.crop_name}
                </option>
              ))}
            </Select>

            <Select
              label="Vùng trồng"
              value={selectedAreaId}
              onChange={(e) => handleAreaFilterChange(e.target.value)}
              disabled={loadingMeta}
            >
              <option value="">Tất cả vùng trồng</option>
              {areas.map((area) => (
                <option key={area.id} value={String(area.id)}>
                  {area.name}
                </option>
              ))}
            </Select>

            <Select
              label="Loại công việc"
              value={selectedActivity}
              onChange={(e) => {
                setSelectedActivity(e.target.value as ActivityFilter)
                setPage(1)
              }}
            >
              <option value="ALL">Tất cả công việc</option>
              {FARMING_ACTIVITY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {hasActiveFilters && (
              <Button variant="ghost" size="sm" onClick={handleResetFilters}>
                Xóa bộ lọc
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={fetchLogs}
              disabled={loadingLogs}
              icon={<RotateCw className={`w-3.5 h-3.5 ${loadingLogs ? 'animate-spin' : ''}`} />}
            >
              Tải lại
            </Button>
          </div>
        </div>
      )}

      {/* Error State */}
      {logsError && (
        <Alert variant="error" title="Không tải được nhật ký canh tác">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
            <span>{logsError}</span>
            <Button variant="secondary" size="sm" onClick={fetchLogs}>
              Thử lại
            </Button>
          </div>
        </Alert>
      )}

      {/* Loading / Smart Empty States / Timeline List */}
      {loadingLogs || loadingMeta ? (
        <div className="space-y-3" aria-label="Đang tải nhật ký canh tác">
          <Skeleton variant="rectangular" height={108} />
          <Skeleton variant="rectangular" height={108} />
          <Skeleton variant="rectangular" height={108} />
        </div>
      ) : !logsError && areas.length === 0 ? (
        <EmptyState
          icon={<Trees className="w-7 h-7 text-[var(--color-brand-primary)]" aria-hidden="true" />}
          title="Chưa có vùng trồng để ghi nhật ký"
          description="Hãy thêm vùng trồng và tạo mùa vụ đầu tiên để bắt đầu lưu lại lịch sử chăm sóc vườn."
          action={
            <Link to="/farmer/production-areas/new">
              <Button variant="primary" size="md" icon={<Plus className="w-4 h-4" />}>
                Thêm vùng trồng đầu tiên
              </Button>
            </Link>
          }
        />
      ) : !logsError && !hasAnyLoggableSeason ? (
        <EmptyState
          icon={<Calendar className="w-7 h-7 text-[var(--color-brand-primary)]" aria-hidden="true" />}
          title="Chưa có mùa vụ để ghi nhật ký"
          description="Mỗi nhật ký gắn với một mùa vụ cụ thể. Hãy tạo mùa vụ mới trên vùng trồng của bạn."
          action={
            <Link to="/farmer/seasons?tab=create">
              <Button variant="primary" size="md" icon={<Plus className="w-4 h-4" />}>
                Tạo mùa vụ
              </Button>
            </Link>
          }
        />
      ) : !logsError && logs.length === 0 ? (
        <EmptyState
          icon={
            <ClipboardList
              className="w-7 h-7 text-[var(--color-brand-primary)]"
              aria-hidden="true"
            />
          }
          title={
            hasActiveFilters
              ? 'Không có nhật ký phù hợp bộ lọc'
              : 'Chưa có nhật ký canh tác nào'
          }
          description={
            hasActiveFilters
              ? 'Thử chọn mùa vụ, vùng trồng hoặc loại công việc khác.'
              : 'Bắt đầu ghi lại lần tưới nước, bón phân, tỉa cành hay phòng trừ sâu bệnh gần nhất.'
          }
          action={
            hasActiveFilters ? (
              <Button variant="secondary" size="sm" onClick={handleResetFilters}>
                Xóa bộ lọc
              </Button>
            ) : (
              <Button
                variant="primary"
                size="md"
                icon={<Plus className="w-4 h-4" />}
                onClick={openCreateModal}
              >
                Ghi nhật ký đầu tiên
              </Button>
            )
          }
        />
      ) : !logsError ? (
        <div className="space-y-6">
          {groupedLogs.map((group) => (
            <section key={group.monthKey} className="space-y-3.5">
              {/* Month Divider Pill */}
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#E8F5EC] border border-[#CBEAD5] text-xs sm:text-sm font-bold text-[#063D2C]">
                  <Calendar className="w-3.5 h-3.5 text-[#087F5B]" aria-hidden="true" />
                  <span>{group.monthHeader}</span>
                </span>
                <div className="h-px flex-1 bg-slate-200/80" aria-hidden="true" />
              </div>

              {/* Timeline Entries */}
              <div className="relative pl-0 sm:pl-3 space-y-3">
                <div
                  className="hidden sm:block absolute left-[46px] top-6 bottom-6 w-px bg-emerald-200"
                  aria-hidden="true"
                />

                {group.items.map((log) => {
                  const dateParts = parseLogDateParts(log.log_date)
                  const activityMeta = FARMING_ACTIVITY_DISPLAY[log.activity_type] ?? {
                    label: 'Công việc khác',
                    shortLabel: 'Khác',
                    variant: 'neutral' as const,
                  }
                  const seasonStatusMeta = log.crop_season
                    ? SEASON_STATUS_DISPLAY[log.crop_season.status]
                    : null
                  const isSeasonCancelled = log.crop_season?.status === 'CANCELLED'
                  const isLongDesc = isLongLogDescription(log.description)
                  const isDescExpanded = Boolean(expandedLogIds[log.id])

                  return (
                    <article
                      key={log.id}
                      className="relative flex flex-col sm:flex-row sm:items-stretch gap-2.5 sm:gap-4"
                    >
                      {/* Left Date Badge on Timeline (Day + Weekday) */}
                      <div className="relative z-10 flex sm:flex-col items-center justify-start sm:justify-center gap-2 sm:gap-0 sm:w-[68px] shrink-0">
                        <div className="sm:w-16 px-3 py-1.5 sm:px-1.5 sm:py-2 rounded-xl sm:rounded-2xl bg-white border-2 border-[#CBEAD5] shadow-2xs flex sm:flex-col items-center justify-center gap-1.5 sm:gap-0.5 shrink-0">
                          <span className="font-heading text-base sm:text-xl font-extrabold text-[#063D2C] leading-none tabular-nums">
                            {dateParts.day}
                          </span>
                          <span className="text-[11px] font-semibold text-[#087F5B] leading-tight text-center">
                            {dateParts.weekday || dateParts.shortMonth}
                          </span>
                        </div>
                        <span className="sm:hidden text-xs font-medium text-slate-500">
                          {dateParts.shortMonth}
                        </span>
                      </div>

                      {/* Right Diary Entry Card (Compact, content-first) */}
                      <div className="flex-1 rounded-2xl border border-slate-200/90 bg-white hover:border-[#087F5B]/50 px-4 py-3.5 sm:px-5 sm:py-4 shadow-[0_1px_4px_rgba(15,23,42,0.03)] transition-colors duration-150">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1 space-y-1.5">
                            {/* Top Meta: Activity Chip + Prominent Title */}
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-[#E8F5EC]/75 border border-[#CBEAD5] text-xs font-semibold text-[#063D2C]">
                                {renderActivityIcon(log.activity_type)}
                                <span>{activityMeta.label}</span>
                              </span>
                              <h2 className="font-heading text-base font-bold text-[#063D2C] leading-snug">
                                {log.title}
                              </h2>
                              {seasonStatusMeta && log.crop_season?.status === 'COMPLETED' && (
                                <Badge variant={seasonStatusMeta.variant} size="sm">
                                  {seasonStatusMeta.label}
                                </Badge>
                              )}
                            </div>

                            {/* Description (clamped to 3 lines when long, with Xem thêm / Thu gọn) */}
                            {log.description && (
                              <div className="space-y-1">
                                <p
                                  className={`text-sm text-slate-600 whitespace-pre-line leading-relaxed ${
                                    isLongDesc && !isDescExpanded ? 'line-clamp-3' : ''
                                  }`}
                                >
                                  {log.description}
                                </p>
                                {isLongDesc && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedLogIds((prev) => ({
                                        ...prev,
                                        [log.id]: !prev[log.id],
                                      }))
                                    }
                                    className="text-xs font-semibold text-[#087F5B] hover:text-[#063D2C] cursor-pointer"
                                  >
                                    {isDescExpanded ? 'Thu gọn' : 'Xem thêm'}
                                  </button>
                                )}
                              </div>
                            )}

                            {/* Secondary Footer Line: Production Area & Season */}
                            {(log.production_area || log.crop_season) && (
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 pt-1">
                                {log.production_area && (
                                  <span className="inline-flex items-center gap-1 font-medium text-slate-600">
                                    <Trees className="w-3.5 h-3.5 text-[#087F5B] shrink-0" aria-hidden="true" />
                                    <span>{log.production_area.name}</span>
                                  </span>
                                )}
                                {log.production_area && log.crop_season && (
                                  <span className="text-slate-300" aria-hidden="true">·</span>
                                )}
                                {log.crop_season && (
                                  <span className="font-medium text-[#087F5B]">
                                    {log.crop_season.season_name} ({log.crop_season.crop_name})
                                  </span>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Compact Corner Actions (Sửa / Xóa) */}
                          <div className="flex items-center gap-1 shrink-0">
                            {!isSeasonCancelled && (
                              <Button
                                variant="secondary"
                                size="sm"
                                icon={<Edit3 className="w-3.5 h-3.5" />}
                                onClick={() => openEditModal(log)}
                                className="min-h-[34px] px-2.5 rounded-lg text-xs"
                              >
                                <span className="hidden sm:inline">Sửa</span>
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="sm"
                              icon={<Trash2 className="w-3.5 h-3.5 text-red-600" />}
                              onClick={() => setDeleteTarget(log)}
                              aria-label={`Xóa nhật ký ${log.title}`}
                              className="min-h-[34px] px-2.5 rounded-lg text-xs text-red-700 hover:bg-red-50"
                            >
                              <span className="hidden sm:inline">Xóa</span>
                            </Button>
                          </div>
                        </div>
                      </div>
                    </article>
                  )
                })}
              </div>
            </section>
          ))}

          {lastPage > 1 && (
            <div className="pt-2 flex justify-center sm:justify-end">
              <Pagination
                currentPage={page}
                totalPages={lastPage}
                onPageChange={(nextPage) => setPage(nextPage)}
              />
            </div>
          )}
        </div>
      ) : null}

      {/* Create / Edit Modal */}
      <Modal
        isOpen={formOpen}
        onClose={() => !submitting && setFormOpen(false)}
        title={editingLog ? 'Cập nhật nhật ký canh tác' : 'Ghi nhật ký canh tác'}
        size="lg"
      >
        <form onSubmit={handleFormSubmit} noValidate className="space-y-4">
          {formSubmitError && (
            <Alert variant="error">
              <span className="text-xs">{formSubmitError}</span>
            </Alert>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Mùa vụ canh tác"
              required
              value={formState.crop_season_id}
              onChange={(e) => {
                setFormState((prev) => ({ ...prev, crop_season_id: e.target.value }))
                setFormErrors((prev) => ({ ...prev, crop_season_id: '' }))
              }}
              error={formErrors.crop_season_id}
              disabled={submitting}
            >
              <option value="">Chọn mùa vụ</option>
              {loggableSeasons.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.season_name} — {s.crop_name} ({SEASON_STATUS_DISPLAY[s.status].label})
                </option>
              ))}
            </Select>

            <Input
              label="Ngày thực hiện"
              type="date"
              required
              max={isCompletedSeasonSelected ? todayIso : undefined}
              value={formState.log_date}
              onChange={(e) => {
                setFormState((prev) => ({ ...prev, log_date: e.target.value }))
                setFormErrors((prev) => ({ ...prev, log_date: '' }))
              }}
              error={formErrors.log_date}
              disabled={submitting}
            />
          </div>

          {isCompletedSeasonSelected && (
            <Alert variant="info">
              <span className="text-xs">
                Mùa vụ này đã hoàn thành. Bạn chỉ có thể ghi bổ sung nhật ký với ngày thực hiện từ
                hôm nay trở về trước.
              </span>
            </Alert>
          )}

          {/* Visual 6-tile Activity Type Picker backed 1-to-1 by Backend FARMING_ACTIVITY_OPTIONS */}
          <div className="space-y-2">
            <div className="text-sm font-medium text-[#063D2C]">
              Loại công việc <span className="text-red-600">*</span>
            </div>
            <div
              role="group"
              aria-label="Chọn loại công việc canh tác"
              className="grid grid-cols-2 sm:grid-cols-3 gap-2.5"
            >
              {FARMING_ACTIVITY_OPTIONS.map((opt) => {
                const isSelected = formState.activity_type === opt.value
                const meta = FARMING_ACTIVITY_DISPLAY[opt.value]
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={submitting}
                    aria-pressed={isSelected}
                    onClick={() => {
                      setFormState((prev) => ({
                        ...prev,
                        activity_type: opt.value,
                      }))
                      setFormErrors((prev) => ({ ...prev, activity_type: '' }))
                    }}
                    className={`min-h-[48px] flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-left transition-all duration-150 cursor-pointer ${
                      isSelected
                        ? 'bg-[#E8F5EC] border-[#087F5B] ring-1 ring-[#087F5B] text-[#063D2C] font-semibold'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-[#087F5B]/50 font-medium'
                    }`}
                  >
                    <span className="w-8 h-8 rounded-lg bg-white border border-slate-200/80 flex items-center justify-center shrink-0">
                      {renderActivityIcon(opt.value)}
                    </span>
                    <span className="text-xs sm:text-[13px] leading-tight">
                      {meta?.shortLabel ?? opt.label}
                    </span>
                  </button>
                )
              })}
            </div>
            {formErrors.activity_type && (
              <p className="text-xs text-red-600">{formErrors.activity_type}</p>
            )}
          </div>

          <Input
            label="Tiêu đề công việc"
            required
            maxLength={150}
            placeholder="Ví dụ: Bón phân hữu cơ đợt 2, tưới gốc buổi sáng..."
            value={formState.title}
            onChange={(e) => {
              setFormState((prev) => ({ ...prev, title: e.target.value }))
              setFormErrors((prev) => ({ ...prev, title: '' }))
            }}
            error={formErrors.title}
            disabled={submitting}
          />

          <div className="space-y-1.5">
            <label
              htmlFor="farming-log-description"
              className="block text-sm font-medium text-[var(--color-text-primary)]"
            >
              Nội dung ghi chú <span className="text-red-600">*</span>
            </label>
            <textarea
              id="farming-log-description"
              rows={4}
              maxLength={5000}
              value={formState.description}
              onChange={(e) => {
                setFormState((prev) => ({ ...prev, description: e.target.value }))
                setFormErrors((prev) => ({ ...prev, description: '' }))
              }}
              placeholder="Ghi rõ loại phân bón hoặc thuốc đã dùng, liều lượng, tình trạng cây trồng và lưu ý cho lần chăm sóc sau..."
              disabled={submitting}
              className={`w-full rounded-[var(--radius-md,8px)] border px-3 py-2 text-sm text-[var(--color-text-primary)] bg-white focus:outline-none focus:ring-2 focus:ring-[var(--color-brand-primary)]/20 focus:border-[var(--color-brand-primary)] ${
                formErrors.description ? 'border-red-400' : 'border-[var(--color-border-default)]'
              }`}
            />
            {formErrors.description && (
              <p className="text-xs text-red-600">{formErrors.description}</p>
            )}
          </div>

          <div className="pt-3 border-t border-[var(--color-border-subtle)] flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={submitting}
              onClick={() => setFormOpen(false)}
            >
              Hủy
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={submitting}
              disabled={submitting}
            >
              {editingLog ? 'Lưu thay đổi' : 'Lưu nhật ký'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Xóa nhật ký canh tác"
        size="sm"
      >
        {deleteTarget && (
          <div className="space-y-4">
            <div className="flex items-start gap-2.5 text-sm text-[var(--color-text-secondary)]">
              <AlertTriangle
                className="w-5 h-5 text-amber-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <p className="leading-relaxed">
                Bạn có chắc muốn xóa nhật ký <strong>“{deleteTarget.title}”</strong> ngày{' '}
                {formatViDate(deleteTarget.log_date)}? Thao tác này không thể hoàn tác.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
              >
                Quay lại
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                loading={deleting}
                disabled={deleting}
                onClick={handleConfirmDelete}
              >
                Xác nhận xóa
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}

export default FarmerLogsPage
