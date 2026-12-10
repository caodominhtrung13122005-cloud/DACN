import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  FileCheck2,
  History,
  Lock,
  MessageCircle,
  Package,
  Phone,
  RefreshCw,
  Sprout,
  XCircle,
} from 'lucide-react'
import { PortalKpiCard } from '../../components/portal/PortalKpiCard'
import { PortalRefreshButton } from '../../components/portal/PortalRefreshButton'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  Modal,
  Select,
  Skeleton,
  Textarea,
} from '../../components/ui'
import type { BadgeVariant } from '../../components/ui'
import { SOUTHERN_CROP_CATALOG } from '../../data/farming/cropCatalog'
import { CropCatalogIcon } from '../../features/farming/components/CropCatalogIcon'
import {
  ACTOR_ROLE_LABELS,
  AGREEMENT_STATUS_DISPLAY,
  CANCELLED_BY_LABELS,
  CONTACT_CHANNEL_DISPLAY,
  formatViDate,
  formatViDateTime,
  getPickupMethodLabel,
} from '../../features/farming/constants/farmerLabels'
import { normalizeVietnameseSearch } from '../../features/farming/utils/searchUtils'
import { connectionCoreService } from '../../services/api/connectionCoreService'
import { buyerDemandService } from '../../services/api/buyerDemandService'
import type { ApiPaginationMeta } from '../../features/farming/types/apiContract'
import type {
  AgreementStatus,
  ApiAgreementContactPayload,
  ApiContactAccessLog,
  ApiProcurementAgreement,
} from '../../types/connectionCore'
import { formatKgValue, parseApiValidationError } from '../../utils/apiError'

function getHttpStatus(err: unknown): number | null {
  if (typeof err === 'object' && err !== null && 'response' in err) {
    const resp = (err as { response?: { status?: number } }).response
    if (typeof resp?.status === 'number') return resp.status
  }
  return null
}

function getAgreementQuantityNote(status: AgreementStatus): string {
  switch (status) {
    case 'PENDING_CONFIRMATION':
      return 'Đang giữ chỗ tạm thời chờ hai bên xác nhận'
    case 'CONFIRMED':
      return 'Đã chuyển sang khối lượng cam kết chính thức'
    case 'COMPLETED':
      return 'Đã hoàn tất (giữ nguyên khối lượng cam kết)'
    case 'CANCELLED':
      return 'Đã giải phóng khối lượng giữ chỗ về nguồn cung'
  }
}

function resolveAgreementCropSlug(cropName?: string | null): string | null {
  if (!cropName) return null
  const normalized = normalizeVietnameseSearch(cropName)
  if (!normalized) return null
  const matched = SOUTHERN_CROP_CATALOG.find((item) => {
    const candidates = [item.name, ...item.aliases].map(normalizeVietnameseSearch)
    return candidates.some(
      (c) => c === normalized || normalized.includes(c) || c.includes(normalized),
    )
  })
  return matched?.slug ?? null
}

function isPureNumericPriceWithoutUnit(raw?: string | null): boolean {
  if (!raw) return false
  return /^\d+([.,]\d+)?$/.test(raw.trim())
}

function getAgreementTurnCue(agreement: ApiProcurementAgreement): {
  tone: 'amber' | 'emerald' | 'slate'
  text: string
} {
  if (agreement.status === 'PENDING_CONFIRMATION') {
    if (agreement.buyer_confirmed_at === null && agreement.farmer_confirmed_at !== null) {
      return {
        tone: 'amber',
        text: 'Nhà vườn đã xác nhận — Đang chờ bạn bấm Xác nhận thỏa thuận để chốt cam kết và mở liên hệ.',
      }
    }
    if (agreement.buyer_confirmed_at === null) {
      return {
        tone: 'amber',
        text: 'Cần bạn và nhà vườn cùng xác nhận thỏa thuận để chốt cam kết và mở thông tin liên hệ.',
      }
    }
    return {
      tone: 'slate',
      text: 'Bạn đã xác nhận — Đang chờ nhà vườn xác nhận để chốt cam kết và mở thông tin liên hệ.',
    }
  }

  if (agreement.status === 'CONFIRMED') {
    if (agreement.buyer_completed_at === null && agreement.farmer_completed_at !== null) {
      return {
        tone: 'amber',
        text: 'Nhà vườn đã xác nhận hoàn tất — Đang chờ bạn xác nhận hoàn tất giao nhận.',
      }
    }
    if (agreement.buyer_completed_at !== null && agreement.farmer_completed_at === null) {
      return {
        tone: 'emerald',
        text: 'Bạn đã xác nhận hoàn tất — Đang chờ nhà vườn xác nhận để đóng thỏa thuận.',
      }
    }
    return {
      tone: 'emerald',
      text: 'Hai bên đã chốt cam kết — Bạn có thể xem liên hệ nhà vườn và xác nhận hoàn tất sau khi giao nhận.',
    }
  }

  if (agreement.status === 'COMPLETED') {
    return {
      tone: 'emerald',
      text: 'Thỏa thuận đã hoàn tất (cả hai bên đã xác nhận).',
    }
  }

  return {
    tone: 'slate',
    text: 'Thỏa thuận đã hủy — Khối lượng giữ chỗ đã được giải phóng về nguồn cung.',
  }
}

export function BuyerAgreementsPage() {
  const [statusFilter, setStatusFilter] = useState<AgreementStatus | 'ALL'>('ALL')
  const [agreements, setAgreements] = useState<ApiProcurementAgreement[]>([])
  const [agreementsPage, setAgreementsPage] = useState<number>(1)
  const [agreementsMeta, setAgreementsMeta] = useState<ApiPaginationMeta | null>(null)
  const [loading, setLoading] = useState<boolean>(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [banner, setBanner] = useState<{
    variant: 'success' | 'error' | 'warning'
    title?: string
    text: string
  } | null>(null)

  // Detail Modal
  const [detailAgreement, setDetailAgreement] = useState<ApiProcurementAgreement | null>(null)
  const [loadingDetail, setLoadingDetail] = useState<boolean>(false)
  const [detailError, setDetailError] = useState<string | null>(null)

  // Confirm Modal
  const [confirmTarget, setConfirmTarget] = useState<ApiProcurementAgreement | null>(null)
  const [confirming, setConfirming] = useState<boolean>(false)

  // Dual-Party Complete Modal
  const [completeTarget, setCompleteTarget] = useState<ApiProcurementAgreement | null>(null)
  const [completing, setCompleting] = useState<boolean>(false)

  // Cancel Modal
  const [cancelTarget, setCancelTarget] = useState<ApiProcurementAgreement | null>(null)
  const [cancelReason, setCancelReason] = useState<string>('')
  const [cancelNote, setCancelNote] = useState<string>('')
  const [cancelError, setCancelError] = useState<string | null>(null)
  const [cancelling, setCancelling] = useState<boolean>(false)

  // Controlled Farmer Contact & Access Logs Modal
  const [contactTarget, setContactTarget] = useState<ApiProcurementAgreement | null>(null)
  const [contactData, setContactData] = useState<ApiAgreementContactPayload | null>(null)
  const [loadingContact, setLoadingContact] = useState<boolean>(false)
  const [contactError, setContactError] = useState<string | null>(null)
  const [contactLogs, setContactLogs] = useState<ApiContactAccessLog[]>([])
  const [loadingLogs, setLoadingLogs] = useState<boolean>(false)
  const [logsError, setLogsError] = useState<string | null>(null)

  // KPI Summary
  const [searchParams, setSearchParams] = useSearchParams()
  const [agreementKpi, setAgreementKpi] = useState({
    pending_confirmation: 0,
    confirmed: 0,
    completed: 0,
    total_committed_quantity_kg: '0.00',
  })
  const [kpiLoaded, setKpiLoaded] = useState(false)

  const reqSeqRef = useRef(0)
  const deepLinkHandledRef = useRef<string | null>(null)

  const loadAgreementKpi = useCallback(async () => {
    try {
      const dash = await buyerDemandService.getBuyerDashboard()
      if (dash?.agreements) {
        setAgreementKpi({
          pending_confirmation: dash.agreements.pending_confirmation,
          confirmed: dash.agreements.confirmed,
          completed: dash.agreements.completed,
          total_committed_quantity_kg: dash.agreements.total_committed_quantity_kg,
        })
      }
    } catch {
      // Keep previous summary on transient error
    } finally {
      setKpiLoaded(true)
    }
  }, [])

  const fetchAgreements = useCallback(async (filter: AgreementStatus | 'ALL', pageNum: number = 1) => {
    const reqId = reqSeqRef.current + 1
    reqSeqRef.current = reqId
    setLoading(true)
    setLoadError(null)

    try {
      const res = await connectionCoreService.getBuyerAgreements({
        status: filter,
        page: pageNum,
        per_page: 20,
      })
      if (reqSeqRef.current !== reqId) return
      setAgreements(res.data ?? [])
      setAgreementsMeta(res.meta ?? null)
    } catch (err) {
      if (reqSeqRef.current !== reqId) return
      const parsed = parseApiValidationError(
        err,
        'Không thể tải danh sách thỏa thuận thu mua. Vui lòng thử lại.',
      )
      setLoadError(parsed.message)
    } finally {
      if (reqSeqRef.current === reqId) {
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    void Promise.resolve().then(() => loadAgreementKpi())
  }, [loadAgreementKpi])

  useEffect(() => {
    void Promise.resolve().then(() => fetchAgreements(statusFilter, agreementsPage))
  }, [fetchAgreements, statusFilter, agreementsPage])

  // Support deep link /buyer/agreements?agreement_id=123
  useEffect(() => {
    const rawId = searchParams.get('agreement_id')
    if (!rawId || deepLinkHandledRef.current === rawId) return
    const idNum = Number(rawId)
    if (!Number.isInteger(idNum) || idNum <= 0) return
    let active = true
    void Promise.resolve().then(async () => {
      if (!active) return
      deepLinkHandledRef.current = rawId
      setLoadingDetail(true)
      setDetailError(null)
      try {
        const fresh = await connectionCoreService.getAgreement(idNum)
        if (!active) return
        setDetailAgreement(fresh)
        const next = new URLSearchParams(searchParams)
        next.delete('agreement_id')
        setSearchParams(next, { replace: true })
      } catch {
        // Ignore invalid/unauthorized deep link silently
      } finally {
        if (active) setLoadingDetail(false)
      }
    })
    return () => {
      active = false
    }
  }, [searchParams, setSearchParams])

  const handleOpenDetail = async (agreement: ApiProcurementAgreement) => {
    setDetailAgreement(agreement)
    setDetailError(null)
    setLoadingDetail(true)
    try {
      const fresh = await connectionCoreService.getAgreement(agreement.id)
      setDetailAgreement(fresh)
    } catch (err) {
      const parsed = parseApiValidationError(err, 'Không thể tải chi tiết thỏa thuận.')
      setDetailError(parsed.message)
    } finally {
      setLoadingDetail(false)
    }
  }

  const handleSubmitConfirm = async () => {
    if (!confirmTarget || confirming) return
    setConfirming(true)
    setBanner(null)

    try {
      const res = await connectionCoreService.confirmAgreement(confirmTarget.id)
      setConfirmTarget(null)
      if (detailAgreement?.id === res.data.id) {
        setDetailAgreement(res.data)
      }
      setBanner({
        variant: 'success',
        title: res.fully_confirmed
          ? 'Thỏa thuận đã được cả hai bên xác nhận'
          : 'Đã ghi nhận xác nhận của thương nhân',
        text: res.message,
      })
      await Promise.all([fetchAgreements(statusFilter, agreementsPage), loadAgreementKpi()])
    } catch (err) {
      const status = getHttpStatus(err)
      const parsed = parseApiValidationError(err, 'Không thể xác nhận thỏa thuận lúc này.')
      setConfirmTarget(null)
      setBanner({
        variant: status === 409 ? 'warning' : 'error',
        title:
          status === 409
            ? 'Trạng thái thỏa thuận vừa thay đổi'
            : 'Không thể xác nhận thỏa thuận',
        text: parsed.message,
      })
      await Promise.all([fetchAgreements(statusFilter, agreementsPage), loadAgreementKpi()])
    } finally {
      setConfirming(false)
    }
  }

  const handleSubmitComplete = async () => {
    if (!completeTarget || completing) return
    setCompleting(true)
    setBanner(null)

    try {
      const res = await connectionCoreService.completeAgreement(completeTarget.id)
      setCompleteTarget(null)
      if (detailAgreement?.id === res.data.id) {
        setDetailAgreement(res.data)
      }
      setBanner({
        variant: 'success',
        title: res.fully_completed
          ? 'Thỏa thuận đã hoàn tất (hai bên xác nhận)'
          : 'Đã ghi nhận xác nhận hoàn tất của thương nhân',
        text: res.message,
      })
      await Promise.all([fetchAgreements(statusFilter, agreementsPage), loadAgreementKpi()])
    } catch (err) {
      const status = getHttpStatus(err)
      const parsed = parseApiValidationError(err, 'Không thể xác nhận hoàn tất thỏa thuận lúc này.')
      setCompleteTarget(null)
      setBanner({
        variant: status === 409 ? 'warning' : 'error',
        title:
          status === 409
            ? 'Trạng thái thỏa thuận vừa thay đổi'
            : 'Không thể xác nhận hoàn tất thỏa thuận',
        text: parsed.message,
      })
      await Promise.all([fetchAgreements(statusFilter, agreementsPage), loadAgreementKpi()])
    } finally {
      setCompleting(false)
    }
  }

  const handleOpenCancel = (agreement: ApiProcurementAgreement) => {
    setCancelTarget(agreement)
    setCancelReason('')
    setCancelNote('')
    setCancelError(null)
  }

  const handleSubmitCancel = async (e: FormEvent) => {
    e.preventDefault()
    if (!cancelTarget || cancelling) return
    const trimmed = cancelReason.trim()
    if (trimmed.length < 3) {
      setCancelError('Vui lòng nhập lý do hủy thỏa thuận tối thiểu 3 ký tự.')
      return
    }

    setCancelling(true)
    setCancelError(null)
    setBanner(null)
    try {
      const res = await connectionCoreService.cancelAgreement(cancelTarget.id, {
        cancellation_reason: trimmed,
        cancellation_note: cancelNote.trim() || null,
      })
      setCancelTarget(null)
      if (detailAgreement?.id === res.data.id) {
        setDetailAgreement(res.data)
      }
      setBanner({
        variant: 'success',
        title: 'Đã hủy thỏa thuận chờ xác nhận',
        text: res.message || 'Đã hủy thỏa thuận và giải phóng khối lượng giữ chỗ về nguồn cung.',
      })
      await Promise.all([fetchAgreements(statusFilter, agreementsPage), loadAgreementKpi()])
    } catch (err) {
      const status = getHttpStatus(err)
      const parsed = parseApiValidationError(err, 'Không thể hủy thỏa thuận lúc này.')
      if (status === 422) {
        setCancelError(parsed.fieldErrors.cancellation_reason || parsed.message)
      } else {
        setCancelTarget(null)
        setBanner({
          variant: status === 409 ? 'warning' : 'error',
          title: status === 409 ? 'Không thể hủy do trạng thái đã thay đổi' : 'Không thể hủy thỏa thuận',
          text: parsed.message,
        })
        await Promise.all([fetchAgreements(statusFilter, agreementsPage), loadAgreementKpi()])
      }
    } finally {
      setCancelling(false)
    }
  }

  const loadContactLogs = useCallback(async (agreementId: number) => {
    setLoadingLogs(true)
    setLogsError(null)
    try {
      const res = await connectionCoreService.getAgreementContactLogs(agreementId, { per_page: 20 })
      setContactLogs(res.data ?? [])
    } catch (err) {
      const parsed = parseApiValidationError(err, 'Không thể tải lịch sử truy cập liên hệ.')
      setLogsError(parsed.message)
    } finally {
      setLoadingLogs(false)
    }
  }, [])

  const handleOpenContactModal = async (
    agreement: ApiProcurementAgreement,
    unlockImmediately: boolean,
  ) => {
    setContactTarget(agreement)
    setContactData(null)
    setContactError(null)
    setContactLogs([])
    setLogsError(null)

    if (unlockImmediately && agreement.can_access_contact) {
      setLoadingContact(true)
      try {
        const res = await connectionCoreService.accessAgreementContact(agreement.id)
        setContactData(res.data)
      } catch (err) {
        const parsed = parseApiValidationError(
          err,
          'Không thể mở thông tin liên hệ nhà vườn lúc này.',
        )
        setContactError(parsed.message)
      } finally {
        setLoadingContact(false)
      }
    }

    await loadContactLogs(agreement.id)
  }

  const handleUnlockContactNow = async () => {
    if (!contactTarget || !contactTarget.can_access_contact) return
    setLoadingContact(true)
    setContactError(null)
    try {
      const res = await connectionCoreService.accessAgreementContact(contactTarget.id)
      setContactData(res.data)
      await loadContactLogs(contactTarget.id)
    } catch (err) {
      const parsed = parseApiValidationError(
        err,
        'Không thể mở thông tin liên hệ nhà vườn lúc này.',
      )
      setContactError(parsed.message)
    } finally {
      setLoadingContact(false)
    }
  }

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-7 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#DFE7E2] pb-5">
        <div>
          <h1 className="font-heading text-[28px] sm:text-[30px] font-bold text-[#063D2C] tracking-tight leading-tight">
            Thỏa thuận &amp; Kết nối nhà vườn
          </h1>
          <p className="text-sm text-[#52645C] mt-1">
            Xác nhận thỏa thuận hai chiều, theo dõi khối lượng giữ chỗ/cam kết và mở thông tin liên
            hệ trực tiếp của nhà vườn sau khi cả hai bên xác nhận.
          </p>
        </div>

        <PortalRefreshButton
          onClick={() => void Promise.all([fetchAgreements(statusFilter, agreementsPage), loadAgreementKpi()])}
          loading={loading}
          className="self-start sm:self-center"
        />
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <PortalKpiCard
          label="Chờ xác nhận 2 phía"
          value={agreementKpi.pending_confirmation}
          icon={<Clock className="w-5 h-5" />}
          tone={agreementKpi.pending_confirmation > 0 ? 'warning' : 'default'}
          loading={!kpiLoaded}
        />
        <PortalKpiCard
          label="Đã xác nhận cam kết"
          value={agreementKpi.confirmed}
          icon={<FileCheck2 className="w-5 h-5" />}
          loading={!kpiLoaded}
        />
        <PortalKpiCard
          label="Đã hoàn tất 2 phía"
          value={agreementKpi.completed}
          icon={<CheckCircle2 className="w-5 h-5" />}
          loading={!kpiLoaded}
        />
        <PortalKpiCard
          label="Tổng khối lượng cam kết"
          value={formatKgValue(agreementKpi.total_committed_quantity_kg)}
          icon={<Package className="w-5 h-5" />}
          loading={!kpiLoaded}
        />
      </div>

      <div className="rounded-2xl bg-white border border-[#DFE7E2] px-4 py-3 grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        {[
          { step: '01', text: 'Nhà vườn chấp nhận đề nghị' },
          { step: '02', text: 'Hai bên cùng xác nhận thỏa thuận' },
          { step: '03', text: 'Mở liên hệ nhà vườn có kiểm soát' },
          { step: '04', text: 'Xác nhận hoàn tất 2 phía' },
        ].map((item) => (
          <div key={item.step} className="flex items-center gap-2 text-[#172B24]">
            <span className="w-6 h-6 rounded-lg bg-[#E6F3EB] text-[#087F5B] font-bold inline-flex items-center justify-center shrink-0">
              {item.step}
            </span>
            <span className="font-medium leading-snug">{item.text}</span>
          </div>
        ))}
      </div>

      {/* Feedback Banner */}
      {banner && (
        <Alert variant={banner.variant} title={banner.title}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span>{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="text-xs font-semibold underline self-start sm:self-center shrink-0 cursor-pointer"
            >
              Ẩn thông báo
            </button>
          </div>
        </Alert>
      )}

      {/* Compact Filter Bar */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
        <div className="w-full sm:w-72">
          <Select
            id="buyer-agreement-status-filter"
            aria-label="Lọc theo trạng thái thỏa thuận"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as AgreementStatus | 'ALL')
              setAgreementsPage(1)
            }}
          >
            <option value="ALL">Tất cả trạng thái thỏa thuận</option>
            <option value="PENDING_CONFIRMATION">Chờ hai bên xác nhận</option>
            <option value="CONFIRMED">Đã xác nhận cam kết</option>
            <option value="COMPLETED">Đã hoàn tất</option>
            <option value="CANCELLED">Đã hủy</option>
          </Select>
        </div>
        <div className="text-xs text-slate-500 tabular-nums shrink-0">
          Hiển thị <strong className="text-[#063D2C]">{agreements.length}</strong> thỏa thuận
        </div>
      </div>

      {/* Loading */}
      {loading && (
        <div className="space-y-3" aria-label="Đang tải danh sách thỏa thuận">
          <Skeleton variant="rectangular" className="h-44 w-full" />
          <Skeleton variant="rectangular" className="h-44 w-full" />
        </div>
      )}

      {/* Error */}
      {!loading && loadError && (
        <Alert variant="error" title="Không tải được danh sách thỏa thuận">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>{loadError}</span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void fetchAgreements(statusFilter)}
              icon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Thử lại
            </Button>
          </div>
        </Alert>
      )}

      {/* Empty */}
      {!loading && !loadError && agreements.length === 0 && (
        <Card className="rounded-2xl border-slate-200/90">
          <CardContent className="p-8 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#E8F5EC] text-[#087F5B] flex items-center justify-center mx-auto">
              <FileCheck2 className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="font-heading text-base font-bold text-[#063D2C]">
                {statusFilter === 'ALL'
                  ? 'Chưa có thỏa thuận thu mua nào'
                  : 'Không có thỏa thuận nào ở trạng thái đã chọn'}
              </h2>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                {statusFilter === 'ALL'
                  ? 'Thỏa thuận sẽ được khởi tạo ngay khi nhà vườn chấp nhận đề nghị thu mua của bạn.'
                  : 'Thử chuyển bộ lọc sang "Tất cả trạng thái thỏa thuận" để xem đầy đủ.'}
              </p>
            </div>
            <div className="pt-1">
              {statusFilter === 'ALL' ? (
                <Link to="/buyer/proposals">
                  <Button variant="primary" size="sm">
                    Xem đề nghị thu mua
                  </Button>
                </Link>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setStatusFilter('ALL')}
                >
                  Xem tất cả thỏa thuận
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Agreements List (1-column, clear dual-party confirmation & contact-reveal guard) */}
      {!loading && !loadError && agreements.length > 0 && (
        <div data-testid="buyer-agreements-list" className="space-y-4">
          {agreements.map((agreement) => {
            const statusMeta = AGREEMENT_STATUS_DISPLAY[agreement.status] ?? {
              label: agreement.status,
              variant: 'neutral' as BadgeVariant,
            }
            const canBuyerConfirm =
              agreement.status === 'PENDING_CONFIRMATION' &&
              agreement.buyer_confirmed_at === null
            const canBuyerComplete =
              agreement.status === 'CONFIRMED' &&
              agreement.buyer_completed_at === null
            const canCancel = agreement.status === 'PENDING_CONFIRMATION'
            const listing = agreement.listing_summary
            const cropSlug = resolveAgreementCropSlug(agreement.agreed_crop_name)
            const turnCue = getAgreementTurnCue(agreement)

            return (
              <Card
                key={agreement.id}
                data-testid={`buyer-agreement-card-${agreement.id}`}
                className={`rounded-2xl shadow-[0_1px_4px_rgba(15,23,42,0.03)] overflow-hidden transition-colors duration-150 ${
                  canBuyerConfirm
                    ? 'border-amber-300/90'
                    : agreement.status === 'CONFIRMED'
                      ? 'border-[#B7DFC4]'
                      : 'border-slate-200/90'
                }`}
              >
                {/* Turn-clarity Status Cue Bar (clearly states WHO needs to act next) */}
                <div
                  className={`px-4 sm:px-5 py-2 border-b text-xs flex flex-wrap items-center justify-between gap-2 ${
                    turnCue.tone === 'amber'
                      ? 'bg-amber-50/80 border-amber-200/70 text-amber-950'
                      : turnCue.tone === 'emerald'
                        ? 'bg-[#E8F5EC]/75 border-[#CBEAD5] text-[#063D2C]'
                        : 'bg-slate-50/90 border-slate-200/70 text-slate-600'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <Badge variant={statusMeta.variant} size="sm">
                      {statusMeta.label}
                    </Badge>
                    <span className="font-medium leading-snug">{turnCue.text}</span>
                  </div>
                  <span className="text-[11px] font-mono font-semibold opacity-85 shrink-0">
                    {agreement.code}
                  </span>
                </div>

                <CardContent className="p-4 sm:p-5 space-y-3.5">
                  {/* Top Row: Identity + Guarded Actions */}
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div className="w-11 h-11 rounded-2xl bg-[#FAFAF7] border border-emerald-900/10 flex items-center justify-center shrink-0">
                        {cropSlug ? (
                          <CropCatalogIcon slug={cropSlug} className="w-8 h-8" />
                        ) : (
                          <Sprout className="w-5 h-5 text-[#087F5B]" aria-hidden="true" />
                        )}
                      </div>

                      <div className="space-y-1 min-w-0 flex-1">
                        <h2 className="font-heading text-base sm:text-[17px] font-bold text-[#063D2C] leading-snug">
                          {[agreement.agreed_crop_name, agreement.agreed_variety]
                            .filter(Boolean)
                            .join(' — ')}
                        </h2>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                          <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                            <span>{agreement.farmer_summary.farm_name}</span>
                            {agreement.farmer_summary.farming_standard && (
                              <span className="text-[#087F5B]">
                                · {agreement.farmer_summary.farming_standard}
                              </span>
                            )}
                          </span>
                          {listing?.code && (
                            <span className="inline-flex items-center gap-1 text-slate-500 font-mono">
                              <Package className="w-3.5 h-3.5 text-[#087F5B] shrink-0" aria-hidden="true" />
                              <span>Tin {listing.code}</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Actions (Dual-party confirm, Contact Reveal Guard, Dual-party completion) */}
                    <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
                      {canBuyerConfirm && (
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          onClick={() => setConfirmTarget(agreement)}
                          icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                          data-testid={`buyer-confirm-agreement-btn-${agreement.id}`}
                          className="min-h-[38px] px-3.5 rounded-xl"
                        >
                          Xác nhận thỏa thuận
                        </Button>
                      )}

                      {agreement.can_access_contact && (
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          onClick={() => void handleOpenContactModal(agreement, true)}
                          icon={<Phone className="w-3.5 h-3.5" />}
                          data-testid={`buyer-open-contact-btn-${agreement.id}`}
                          className="min-h-[38px] px-3.5 rounded-xl"
                        >
                          Xem liên hệ nhà vườn
                        </Button>
                      )}

                      {canBuyerComplete && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => setCompleteTarget(agreement)}
                          icon={<FileCheck2 className="w-3.5 h-3.5 text-[#087F5B]" />}
                          className="min-h-[38px] px-3 rounded-xl text-[#063D2C] border-[#B7DFC4] hover:bg-[#E8F5EC]/60"
                          data-testid={`buyer-complete-agreement-btn-${agreement.id}`}
                        >
                          Xác nhận hoàn tất
                        </Button>
                      )}

                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => void handleOpenDetail(agreement)}
                        icon={<Eye className="w-3.5 h-3.5" />}
                        className="min-h-[38px] px-3 rounded-xl"
                      >
                        Chi tiết
                      </Button>

                      {canCancel && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => handleOpenCancel(agreement)}
                          icon={<XCircle className="w-3.5 h-3.5 text-red-600" />}
                          className="min-h-[38px] px-3 rounded-xl text-red-700 border-red-200 hover:bg-red-50"
                          data-testid={`buyer-cancel-agreement-btn-${agreement.id}`}
                        >
                          Hủy thỏa thuận
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Dual-Party Confirmation & Completion Progress Strip */}
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#FAFAF7] border border-slate-200/80 text-xs">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                      <span className="inline-flex items-center gap-1.5">
                        <CheckCircle2
                          className={`w-3.5 h-3.5 shrink-0 ${
                            agreement.buyer_confirmed_at ? 'text-[#087F5B]' : 'text-amber-500'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="text-slate-700">
                          Thương nhân (bạn):{' '}
                          <strong
                            className={
                              agreement.buyer_confirmed_at
                                ? 'text-[#063D2C]'
                                : 'text-amber-800 font-semibold'
                            }
                          >
                            {agreement.buyer_confirmed_at ? 'Đã xác nhận' : 'Chờ bạn xác nhận'}
                          </strong>
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <CheckCircle2
                          className={`w-3.5 h-3.5 shrink-0 ${
                            agreement.farmer_confirmed_at ? 'text-[#087F5B]' : 'text-slate-300'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="text-slate-700">
                          Nhà vườn:{' '}
                          <strong
                            className={
                              agreement.farmer_confirmed_at
                                ? 'text-[#063D2C]'
                                : 'text-slate-500 font-medium'
                            }
                          >
                            {agreement.farmer_confirmed_at ? 'Đã xác nhận' : 'Chưa xác nhận'}
                          </strong>
                        </span>
                      </span>
                      {(agreement.status === 'CONFIRMED' || agreement.status === 'COMPLETED') && (
                        <span className="inline-flex items-center gap-1.5">
                          <FileCheck2
                            className={`w-3.5 h-3.5 shrink-0 ${
                              agreement.buyer_completed_at && agreement.farmer_completed_at
                                ? 'text-[#087F5B]'
                                : 'text-slate-400'
                            }`}
                            aria-hidden="true"
                          />
                          <span className="text-slate-700">
                            Hoàn tất:{' '}
                            <strong className="text-[#063D2C]">
                              Thương nhân {agreement.buyer_completed_at ? 'đã xác nhận' : 'chưa xác nhận'} · Nhà vườn{' '}
                              {agreement.farmer_completed_at ? 'đã xác nhận' : 'chưa xác nhận'}
                            </strong>
                          </span>
                        </span>
                      )}
                    </div>

                    {agreement.status === 'PENDING_CONFIRMATION' && (
                      <span className="inline-flex items-center gap-1 text-slate-500">
                        <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Liên hệ mở sau khi 2 bên xác nhận</span>
                      </span>
                    )}

                    {(agreement.status === 'CONFIRMED' || agreement.status === 'COMPLETED') && (
                      <button
                        type="button"
                        onClick={() => void handleOpenContactModal(agreement, false)}
                        className="inline-flex items-center gap-1 font-semibold text-[#087F5B] hover:text-[#063D2C] cursor-pointer"
                      >
                        <History className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Lịch sử mở liên hệ</span>
                      </button>
                    )}
                  </div>

                  {/* Terms Band (compact 4-col inline strip instead of 4 separate boxes) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 rounded-xl bg-white border border-slate-200/80 px-4 py-3 text-xs sm:text-sm">
                    <div>
                      <div className="text-[11px] font-medium text-slate-500">Khối lượng thỏa thuận</div>
                      <div className="font-heading text-base font-extrabold text-[#063D2C] tabular-nums mt-0.5">
                        {formatKgValue(agreement.agreed_quantity_kg)}
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] font-medium text-slate-500">Giá &amp; Quy cách</div>
                      <div className="font-heading text-base font-bold text-[#063D2C] mt-0.5">
                        {agreement.agreed_price}
                        {isPureNumericPriceWithoutUnit(agreement.agreed_price) && (
                          <span className="font-sans text-xs font-medium text-amber-700 ml-1">
                            (chưa ghi đơn vị)
                          </span>
                        )}
                      </div>
                      <div
                        className="text-xs text-slate-500 mt-0.5 truncate"
                        title={agreement.agreed_packaging}
                      >
                        {agreement.agreed_packaging}
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] font-medium text-slate-500">Nhận hàng</div>
                      <div className="font-semibold text-[#063D2C] tabular-nums mt-0.5">
                        {formatViDate(agreement.agreed_pickup_date)}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {getPickupMethodLabel(agreement.agreed_pickup_method)}
                      </div>
                    </div>

                    {listing && (
                      <div>
                        <div className="text-[11px] font-medium text-slate-500">
                          Nguồn cung còn khả dụng
                        </div>
                        <div className="font-heading text-base font-bold text-[#087F5B] tabular-nums mt-0.5">
                          {formatKgValue(listing.available_quantity_kg)}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                          Giữ chỗ {formatKgValue(listing.reserved_quantity_kg)} · Cam kết{' '}
                          {formatKgValue(listing.committed_quantity_kg)}
                        </div>
                      </div>
                    )}
                  </div>

                  {agreement.status === 'CANCELLED' && (
                    <div className="text-xs text-red-900 bg-red-50/70 border border-red-200 rounded-xl px-3.5 py-2.5 space-y-1">
                      <div>
                        <strong>
                          Đã hủy bởi{' '}
                          {agreement.cancelled_by
                            ? CANCELLED_BY_LABELS[agreement.cancelled_by] ?? agreement.cancelled_by
                            : 'một bên'}
                        </strong>{' '}
                        {agreement.cancelled_at && (
                          <span>lúc {formatViDateTime(agreement.cancelled_at)}</span>
                        )}
                      </div>
                      {agreement.cancellation_reason && (
                        <div>
                          <span className="font-medium">Lý do: </span>
                          <span>{agreement.cancellation_reason}</span>
                        </div>
                      )}
                      {agreement.cancellation_note && (
                        <div className="text-red-800/90">
                          <span className="font-medium">Ghi chú thêm: </span>
                          <span>{agreement.cancellation_note}</span>
                        </div>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {!loading && !loadError && agreementsMeta && agreementsMeta.last_page > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg,12px)] border border-[var(--color-border-default)] bg-white px-4 py-3 text-xs text-[var(--color-text-muted)] shadow-[var(--shadow-subtle)]">
          <span>
            Trang <strong>{agreementsMeta.current_page}</strong> / {agreementsMeta.last_page} (Tổng{' '}
            {agreementsMeta.total} thỏa thuận)
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={agreementsMeta.current_page <= 1}
              onClick={() => setAgreementsPage((p) => Math.max(1, p - 1))}
            >
              Trang trước
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={agreementsMeta.current_page >= agreementsMeta.last_page}
              onClick={() => setAgreementsPage((p) => p + 1)}
            >
              Trang sau
            </Button>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      <Modal
        isOpen={detailAgreement !== null}
        onClose={() => setDetailAgreement(null)}
        title="Chi tiết thỏa thuận thu mua"
        size="lg"
      >
        {detailAgreement && (
          <div className="space-y-4 text-sm">
            {loadingDetail && (
              <div className="text-xs text-[var(--color-text-muted)]">Đang cập nhật dữ liệu...</div>
            )}
            {detailError && <Alert variant="error">{detailError}</Alert>}

            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--color-border-subtle)]">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                    {detailAgreement.code}
                  </span>
                  <span className="font-heading font-bold text-base text-[var(--color-text-primary)]">
                    {[detailAgreement.agreed_crop_name, detailAgreement.agreed_variety]
                      .filter(Boolean)
                      .join(' — ')}
                  </span>
                </div>
                <div className="text-xs text-[var(--color-text-muted)] mt-1">
                  Nhà vườn:{' '}
                  <strong className="text-[var(--color-text-primary)]">
                    {detailAgreement.farmer_summary.farm_name}
                  </strong>
                </div>
              </div>
              <Badge
                variant={AGREEMENT_STATUS_DISPLAY[detailAgreement.status]?.variant ?? 'neutral'}
              >
                {AGREEMENT_STATUS_DISPLAY[detailAgreement.status]?.label ?? detailAgreement.status}
              </Badge>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 rounded-[var(--radius-md,8px)] bg-slate-50 border border-[var(--color-border-subtle)]">
                <div className="text-xs text-[var(--color-text-muted)]">Khối lượng thỏa thuận</div>
                <div className="font-semibold text-[var(--color-text-primary)] mt-0.5">
                  {formatKgValue(detailAgreement.agreed_quantity_kg)}
                </div>
                <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5">
                  {getAgreementQuantityNote(detailAgreement.status)}
                </div>
              </div>
              <div className="p-3 rounded-[var(--radius-md,8px)] bg-slate-50 border border-[var(--color-border-subtle)]">
                <div className="text-xs text-[var(--color-text-muted)]">Mức giá thống nhất</div>
                <div className="font-semibold text-[var(--color-text-primary)] mt-0.5">
                  {detailAgreement.agreed_price}
                  {isPureNumericPriceWithoutUnit(detailAgreement.agreed_price) && (
                    <span className="text-xs font-medium text-amber-700 ml-1">
                      (chưa ghi đơn vị)
                    </span>
                  )}
                </div>
              </div>
              <div className="p-3 rounded-[var(--radius-md,8px)] bg-slate-50 border border-[var(--color-border-subtle)]">
                <div className="text-xs text-[var(--color-text-muted)]">Ngày &amp; hình thức giao nhận</div>
                <div className="font-medium text-[var(--color-text-primary)] mt-0.5">
                  {formatViDate(detailAgreement.agreed_pickup_date)} ·{' '}
                  {getPickupMethodLabel(detailAgreement.agreed_pickup_method)}
                </div>
              </div>
              <div className="p-3 rounded-[var(--radius-md,8px)] bg-slate-50 border border-[var(--color-border-subtle)]">
                <div className="text-xs text-[var(--color-text-muted)]">Quy cách đóng gói</div>
                <div className="font-medium text-[var(--color-text-primary)] mt-0.5">
                  {detailAgreement.agreed_packaging}
                </div>
              </div>
            </div>

            {detailAgreement.agreed_notes && (
              <div className="p-3 rounded-[var(--radius-md,8px)] bg-white border border-[var(--color-border-subtle)]">
                <div className="text-xs font-semibold text-[var(--color-text-muted)] mb-1">
                  Ghi chú thỏa thuận
                </div>
                <p className="text-sm text-[var(--color-text-primary)] whitespace-pre-line">
                  {detailAgreement.agreed_notes}
                </p>
              </div>
            )}

            <div className="p-3.5 rounded-[var(--radius-md,8px)] bg-slate-50 border border-[var(--color-border-subtle)] space-y-1.5 text-xs">
              <div className="font-semibold text-[var(--color-text-primary)]">
                Trạng thái xác nhận hai chiều
              </div>
              <div>
                Thương nhân xác nhận:{' '}
                <strong>
                  {detailAgreement.buyer_confirmed_at
                    ? formatViDateTime(detailAgreement.buyer_confirmed_at)
                    : 'Chưa xác nhận'}
                </strong>
              </div>
              <div>
                Nhà vườn xác nhận:{' '}
                <strong>
                  {detailAgreement.farmer_confirmed_at
                    ? formatViDateTime(detailAgreement.farmer_confirmed_at)
                    : 'Chưa xác nhận'}
                </strong>
              </div>
              {detailAgreement.confirmed_at && (
                <div className="text-emerald-800">
                  Chính thức cam kết lúc:{' '}
                  <strong>{formatViDateTime(detailAgreement.confirmed_at)}</strong>
                </div>
              )}
              {(detailAgreement.status === 'CONFIRMED' || detailAgreement.status === 'COMPLETED') && (
                <>
                  <div className="pt-1.5 mt-1.5 border-t border-[var(--color-border-subtle)] font-semibold text-[var(--color-text-primary)]">
                    Xác nhận hoàn tất hai chiều
                  </div>
                  <div>
                    Thương nhân báo hoàn tất:{' '}
                    <strong>
                      {detailAgreement.buyer_completed_at
                        ? formatViDateTime(detailAgreement.buyer_completed_at)
                        : 'Chưa xác nhận'}
                    </strong>
                  </div>
                  <div>
                    Nhà vườn báo hoàn tất:{' '}
                    <strong>
                      {detailAgreement.farmer_completed_at
                        ? formatViDateTime(detailAgreement.farmer_completed_at)
                        : 'Chưa xác nhận'}
                    </strong>
                  </div>
                </>
              )}
              {detailAgreement.completed_at && (
                <div className="text-sky-900">
                  Ghi nhận hoàn tất hai chiều lúc:{' '}
                  <strong>{formatViDateTime(detailAgreement.completed_at)}</strong>
                </div>
              )}
            </div>

            <p className="text-xs text-[var(--color-text-muted)] leading-relaxed bg-slate-50/60 border border-[var(--color-border-subtle)] rounded-[var(--radius-md,8px)] px-3.5 py-2.5">
              {detailAgreement.disclaimer}
            </p>

            <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-[var(--color-border-subtle)]">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setDetailAgreement(null)}
              >
                Đóng
              </Button>
              {detailAgreement.can_access_contact && (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  icon={<Phone className="w-3.5 h-3.5" />}
                  onClick={() => {
                    const target = detailAgreement
                    setDetailAgreement(null)
                    void handleOpenContactModal(target, true)
                  }}
                >
                  Xem liên hệ nhà vườn
                </Button>
              )}
              {detailAgreement.status === 'CONFIRMED' &&
                detailAgreement.buyer_completed_at === null && (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    icon={<FileCheck2 className="w-3.5 h-3.5" />}
                    onClick={() => {
                      const target = detailAgreement
                      setDetailAgreement(null)
                      setCompleteTarget(target)
                    }}
                  >
                    Xác nhận hoàn tất
                  </Button>
                )}
              {detailAgreement.status === 'PENDING_CONFIRMATION' &&
                detailAgreement.buyer_confirmed_at === null && (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                    onClick={() => {
                      const target = detailAgreement
                      setDetailAgreement(null)
                      setConfirmTarget(target)
                    }}
                  >
                    Xác nhận thỏa thuận
                  </Button>
                )}
            </div>
          </div>
        )}
      </Modal>

      {/* Confirm Agreement Modal */}
      <Modal
        isOpen={confirmTarget !== null}
        onClose={() => !confirming && setConfirmTarget(null)}
        title="Xác nhận thỏa thuận thu mua"
        size="md"
      >
        {confirmTarget && (
          <div className="space-y-4 text-sm">
            <p className="text-[var(--color-text-secondary)] leading-relaxed">
              Xác nhận thỏa thuận <strong>{confirmTarget.code}</strong> thu mua{' '}
              <strong>{formatKgValue(confirmTarget.agreed_quantity_kg)}</strong>{' '}
              {confirmTarget.agreed_crop_name}
              {confirmTarget.agreed_variety ? ` (${confirmTarget.agreed_variety})` : ''} với mức giá{' '}
              <strong>{confirmTarget.agreed_price}</strong> từ{' '}
              <strong>{confirmTarget.farmer_summary.farm_name}</strong>.
            </p>

            <Alert variant="info">
              {confirmTarget.farmer_confirmed_at
                ? 'Nhà vườn đã xác nhận trước đó. Khi bạn bấm xác nhận, thỏa thuận sẽ chuyển sang cam kết chính thức và mở quyền xem thông tin liên hệ của nhà vườn.'
                : 'Sau khi bạn xác nhận, thỏa thuận sẽ chờ nhà vườn xác nhận nốt. Khối lượng chỉ chuyển sang cam kết chính thức và mở liên hệ khi cả hai bên đã xác nhận.'}
            </Alert>

            <p className="text-xs text-[var(--color-text-muted)]">{confirmTarget.disclaimer}</p>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={confirming}
                onClick={() => setConfirmTarget(null)}
              >
                Quay lại
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={confirming}
                onClick={() => void handleSubmitConfirm()}
                data-testid="buyer-confirm-agreement-modal-btn"
              >
                {confirming ? 'Đang xác nhận...' : 'Xác nhận thỏa thuận'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Dual-Party Complete Agreement Modal */}
      <Modal
        isOpen={completeTarget !== null}
        onClose={() => !completing && setCompleteTarget(null)}
        title="Xác nhận hoàn tất giao nhận"
        size="md"
      >
        {completeTarget && (
          <div className="space-y-4 text-sm">
            <p className="text-[var(--color-text-secondary)] leading-relaxed">
              Xác nhận đã hoàn tất giao nhận cho thỏa thuận <strong>{completeTarget.code}</strong> (
              <strong>{formatKgValue(completeTarget.agreed_quantity_kg)}</strong>{' '}
              {[completeTarget.agreed_crop_name, completeTarget.agreed_variety]
                .filter(Boolean)
                .join(' — ')}
              ) với{' '}
              <strong>{completeTarget.farmer_summary.farm_name}</strong>.
            </p>

            <Alert variant="info">
              {completeTarget.farmer_completed_at
                ? 'Nhà vườn đã xác nhận hoàn tất trước đó. Khi bạn bấm xác nhận, thỏa thuận sẽ chính thức chuyển sang trạng thái Hoàn tất (quyền xem liên hệ SĐT/Zalo vẫn được giữ nguyên).'
                : 'Sau khi bạn xác nhận, hệ thống sẽ chờ nhà vườn xác nhận hoàn tất nốt. Thỏa thuận chỉ chuyển sang Hoàn tất khi cả hai bên cùng xác nhận.'}
            </Alert>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={completing}
                onClick={() => setCompleteTarget(null)}
              >
                Quay lại
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={completing}
                loading={completing}
                onClick={() => void handleSubmitComplete()}
                data-testid="buyer-complete-agreement-modal-btn"
              >
                {completing ? 'Đang xác nhận...' : 'Xác nhận hoàn tất'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Cancel Agreement Modal */}
      <Modal
        isOpen={cancelTarget !== null}
        onClose={() => !cancelling && setCancelTarget(null)}
        title="Hủy thỏa thuận chờ xác nhận"
        size="md"
      >
        {cancelTarget && (
          <form onSubmit={handleSubmitCancel} className="space-y-4 text-sm">
            <p className="text-[var(--color-text-secondary)] leading-relaxed">
              Hủy thỏa thuận <strong>{cancelTarget.code}</strong> (
              {formatKgValue(cancelTarget.agreed_quantity_kg)}). Hệ thống sẽ giải phóng khối lượng
              đang giữ chỗ trở lại phần khả dụng của tin nguồn cung.
            </p>

            <Textarea
              id="buyer-cancel-agreement-reason"
              label="Lý do hủy thỏa thuận"
              required
              rows={2}
              value={cancelReason}
              onChange={(e) => {
                setCancelReason(e.target.value)
                if (cancelError) setCancelError(null)
              }}
              placeholder="Ví dụ: Thay đổi lịch điều xe lạnh hoặc chưa thống nhất thời điểm nhận hàng..."
              error={cancelError ?? undefined}
            />

            <Textarea
              id="buyer-cancel-agreement-note"
              label="Ghi chú thêm (không bắt buộc)"
              rows={2}
              value={cancelNote}
              onChange={(e) => setCancelNote(e.target.value)}
              placeholder="Ghi chú bổ sung gửi nhà vườn..."
            />

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={cancelling}
                onClick={() => setCancelTarget(null)}
              >
                Quay lại
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={cancelling}
                className="bg-red-600 hover:bg-red-700 border-red-600"
                data-testid="buyer-confirm-cancel-modal-btn"
              >
                {cancelling ? 'Đang hủy...' : 'Xác nhận hủy thỏa thuận'}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Controlled Farmer Contact & Audit Logs Modal */}
      <Modal
        isOpen={contactTarget !== null}
        onClose={() => setContactTarget(null)}
        title="Thông tin liên hệ nhà vườn & Lịch sử truy cập"
        size="lg"
      >
        {contactTarget && (
          <div className="space-y-5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--color-border-subtle)]">
              <div>
                <div className="font-heading font-bold text-base text-[var(--color-text-primary)]">
                  {contactTarget.farmer_summary.farm_name}
                </div>
                <div className="text-xs text-[var(--color-text-muted)]">
                  Thỏa thuận {contactTarget.code} · {contactTarget.agreed_crop_name} (
                  {formatKgValue(contactTarget.agreed_quantity_kg)})
                </div>
              </div>
              <Badge
                variant={AGREEMENT_STATUS_DISPLAY[contactTarget.status]?.variant ?? 'neutral'}
              >
                {AGREEMENT_STATUS_DISPLAY[contactTarget.status]?.label ?? contactTarget.status}
              </Badge>
            </div>

            {!contactTarget.can_access_contact ? (
              <Alert variant="warning" title="Chưa đủ điều kiện mở thông tin liên hệ">
                Thông tin liên hệ của nhà vườn chỉ được hiển thị sau khi cả hai bên đều đã xác nhận
                thỏa thuận.
              </Alert>
            ) : loadingContact ? (
              <Skeleton variant="rectangular" className="h-24 w-full" />
            ) : contactError ? (
              <Alert variant="error" title="Không thể mở thông tin liên hệ">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <span>{contactError}</span>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleUnlockContactNow()}
                  >
                    Thử lại
                  </Button>
                </div>
              </Alert>
            ) : contactData ? (
              <div
                data-testid="unlocked-farmer-contact-box"
                className="p-4 rounded-[var(--radius-md,8px)] bg-emerald-50/70 border border-emerald-200 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-emerald-900">
                    Thông tin liên hệ trực tiếp nhà vườn (đã ghi nhận lịch sử truy cập)
                  </div>
                  <span className="text-[11px] text-emerald-800">
                    Mở lúc {formatViDateTime(contactData.accessed_at)}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="bg-white rounded-[var(--radius-md,8px)] border border-emerald-200/80 p-3">
                    <div className="text-xs text-[var(--color-text-muted)]">Người liên hệ tại vườn</div>
                    <div className="font-semibold text-[var(--color-text-primary)] mt-0.5">
                      {contactData.contact_person}
                    </div>
                  </div>

                  <div className="bg-white rounded-[var(--radius-md,8px)] border border-emerald-200/80 p-3">
                    <div className="text-xs text-[var(--color-text-muted)]">Số điện thoại</div>
                    {contactData.contact.phone ? (
                      <a
                        href={`tel:${contactData.contact.phone}`}
                        className="inline-flex items-center gap-1.5 font-semibold text-emerald-800 hover:underline mt-0.5"
                      >
                        <Phone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{contactData.contact.phone}</span>
                      </a>
                    ) : (
                      <div className="text-xs text-[var(--color-text-muted)] mt-0.5">
                        Chưa cung cấp
                      </div>
                    )}
                  </div>

                  {contactData.contact.zalo_phone && (
                    <div className="bg-white rounded-[var(--radius-md,8px)] border border-emerald-200/80 p-3">
                      <div className="text-xs text-[var(--color-text-muted)]">Số Zalo</div>
                      <a
                        href={`https://zalo.me/${contactData.contact.zalo_phone.replace(/\D/g, '')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 font-semibold text-emerald-800 hover:underline mt-0.5"
                      >
                        <MessageCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{contactData.contact.zalo_phone}</span>
                      </a>
                    </div>
                  )}

                  {contactData.contact.facebook_url && (
                    <div className="bg-white rounded-[var(--radius-md,8px)] border border-emerald-200/80 p-3">
                      <div className="text-xs text-[var(--color-text-muted)]">Trang Facebook</div>
                      <a
                        href={contactData.contact.facebook_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 font-medium text-emerald-800 hover:underline mt-0.5 break-all"
                      >
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Mở liên kết Facebook</span>
                      </a>
                    </div>
                  )}
                </div>

                <p className="text-[11px] text-emerald-900/80">
                  Lưu ý: Hệ thống không tự động chia sẻ tọa độ GPS riêng tư của vườn. Hai bên chủ
                  động thống nhất điểm giao nhận qua các kênh liên hệ trên.
                </p>
              </div>
            ) : (
              <div className="p-4 rounded-[var(--radius-md,8px)] bg-slate-50 border border-[var(--color-border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs text-[var(--color-text-secondary)]">
                  Bấm nút bên cạnh để hiển thị SĐT, Zalo hoặc Facebook của nhà vườn. Mỗi lần mở sẽ
                  được ghi nhận vào lịch sử truy cập.
                </div>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => void handleUnlockContactNow()}
                  icon={<Phone className="w-3.5 h-3.5" />}
                  className="shrink-0"
                >
                  Mở thông tin liên hệ
                </Button>
              </div>
            )}

            {/* Audit Logs */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[var(--color-text-primary)] inline-flex items-center gap-1.5">
                  <History className="w-4 h-4 text-[var(--color-brand-primary)]" aria-hidden="true" />
                  <span>Lịch sử truy cập thông tin liên hệ</span>
                </h3>
                <button
                  type="button"
                  onClick={() => void loadContactLogs(contactTarget.id)}
                  className="text-xs font-medium text-[var(--color-brand-primary)] hover:underline cursor-pointer"
                >
                  Tải lại
                </button>
              </div>

              {loadingLogs && (
                <div className="space-y-2">
                  <Skeleton variant="rectangular" className="h-10 w-full" />
                  <Skeleton variant="rectangular" className="h-10 w-full" />
                </div>
              )}

              {!loadingLogs && logsError && <Alert variant="error">{logsError}</Alert>}

              {!loadingLogs && !logsError && contactLogs.length === 0 && (
                <div className="p-4 rounded-[var(--radius-md,8px)] border border-dashed border-[var(--color-border-default)] text-xs text-center text-[var(--color-text-muted)]">
                  Chưa có lượt truy cập thông tin liên hệ nào được ghi nhận.
                </div>
              )}

              {!loadingLogs && !logsError && contactLogs.length > 0 && (
                <div
                  data-testid="buyer-contact-access-logs-list"
                  className="border border-[var(--color-border-subtle)] rounded-[var(--radius-md,8px)] divide-y divide-[var(--color-border-subtle)] max-h-56 overflow-y-auto"
                >
                  {contactLogs.map((log) => (
                    <div
                      key={log.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 px-3.5 py-2.5 text-xs bg-white"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-[var(--color-text-primary)]">
                          {log.actor_name || 'Thành viên thỏa thuận'}
                        </span>
                        {log.actor_role && (
                          <Badge variant="neutral" size="sm">
                            {ACTOR_ROLE_LABELS[log.actor_role] ?? log.actor_role}
                          </Badge>
                        )}
                        <span className="text-[var(--color-text-muted)]">
                          đã xem{' '}
                          <strong className="text-[var(--color-text-secondary)]">
                            {CONTACT_CHANNEL_DISPLAY[log.contact_type] ?? log.contact_type}
                          </strong>
                        </span>
                      </div>
                      <span className="text-[var(--color-text-muted)] shrink-0">
                        {formatViDateTime(log.accessed_at)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2 border-t border-[var(--color-border-subtle)]">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setContactTarget(null)}
              >
                Đóng
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}

export default BuyerAgreementsPage
