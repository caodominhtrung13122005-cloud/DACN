import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  FileCheck2,
  Handshake,
  History,
  Lock,
  Mail,
  MapPin,
  Package,
  Phone,
  RefreshCw,
  Undo2,
  XCircle,
} from 'lucide-react'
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
import {
  ACTOR_ROLE_LABELS,
  AGREEMENT_STATUS_DISPLAY,
  CANCELLED_BY_LABELS,
  CONTACT_CHANNEL_DISPLAY,
  PROPOSAL_STATUS_DISPLAY,
  formatViDate,
  formatViDateTime,
  getBuyerTypeLabel,
  getListingStatusLabel,
  getPickupMethodLabel,
} from '../../features/farming/constants/farmerLabels'
import { connectionCoreService } from '../../services/api/connectionCoreService'
import type { ApiPaginationMeta } from '../../features/farming/types/apiContract'
import type {
  AgreementStatus,
  ApiAgreementContactPayload,
  ApiContactAccessLog,
  ApiProcurementAgreement,
  ApiPurchaseProposal,
  ProposalInitiator,
  ProposalStatus,
} from '../../types/connectionCore'
import { formatKgValue, parseApiValidationError } from '../../utils/apiError'

type PageTab = 'proposals' | 'agreements'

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

export function FarmerProposalsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const initialTab: PageTab = searchParams.get('tab') === 'agreements' ? 'agreements' : 'proposals'

  const [activeTab, setActiveTab] = useState<PageTab>(initialTab)
  const [proposalStatusFilter, setProposalStatusFilter] = useState<ProposalStatus | 'ALL'>('ALL')
  const [proposalDirectionFilter, setProposalDirectionFilter] = useState<ProposalInitiator | 'ALL'>('ALL')
  const [agreementStatusFilter, setAgreementStatusFilter] = useState<AgreementStatus | 'ALL'>('ALL')

  // Lists state
  const [proposals, setProposals] = useState<ApiPurchaseProposal[]>([])
  const [proposalsPage, setProposalsPage] = useState<number>(1)
  const [proposalsMeta, setProposalsMeta] = useState<ApiPaginationMeta | null>(null)
  const [pendingProposalCount, setPendingProposalCount] = useState<number>(0)
  const [loadingProposals, setLoadingProposals] = useState<boolean>(true)
  const [proposalsError, setProposalsError] = useState<string | null>(null)

  const [agreements, setAgreements] = useState<ApiProcurementAgreement[]>([])
  const [agreementsPage, setAgreementsPage] = useState<number>(1)
  const [agreementsMeta, setAgreementsMeta] = useState<ApiPaginationMeta | null>(null)
  const [pendingAgreementCount, setPendingAgreementCount] = useState<number>(0)
  const [confirmedAgreementCount, setConfirmedAgreementCount] = useState<number | null>(null)
  const [completedAgreementCount, setCompletedAgreementCount] = useState<number | null>(null)
  const [loadingAgreements, setLoadingAgreements] = useState<boolean>(true)
  const [agreementsError, setAgreementsError] = useState<string | null>(null)
  const [copiedContactField, setCopiedContactField] = useState<string | null>(null)

  const [banner, setBanner] = useState<{
    variant: 'success' | 'error' | 'warning'
    title?: string
    text: string
  } | null>(null)

  // Proposal Detail Modal
  const [detailProposal, setDetailProposal] = useState<ApiPurchaseProposal | null>(null)
  const [loadingDetailProposal, setLoadingDetailProposal] = useState<boolean>(false)
  const [detailProposalError, setDetailProposalError] = useState<string | null>(null)

  // Accept Proposal Modal
  const [acceptTarget, setAcceptTarget] = useState<ApiPurchaseProposal | null>(null)
  const [accepting, setAccepting] = useState<boolean>(false)

  // Reject Proposal Modal
  const [rejectTarget, setRejectTarget] = useState<ApiPurchaseProposal | null>(null)
  const [rejectReason, setRejectReason] = useState<string>('')
  const [rejectError, setRejectError] = useState<string | null>(null)
  const [rejecting, setRejecting] = useState<boolean>(false)

  // Withdraw Farmer Quote Modal (for FARMER-initiated PENDING quotes)
  const [withdrawQuoteTarget, setWithdrawQuoteTarget] = useState<ApiPurchaseProposal | null>(null)
  const [withdrawQuoteReason, setWithdrawQuoteReason] = useState<string>('')
  const [withdrawingQuote, setWithdrawingQuote] = useState<boolean>(false)

  // Agreement Detail Modal
  const [detailAgreement, setDetailAgreement] = useState<ApiProcurementAgreement | null>(null)
  const [loadingDetailAgreement, setLoadingDetailAgreement] = useState<boolean>(false)
  const [detailAgreementError, setDetailAgreementError] = useState<string | null>(null)

  // Confirm Agreement Modal
  const [confirmTarget, setConfirmTarget] = useState<ApiProcurementAgreement | null>(null)
  const [confirming, setConfirming] = useState<boolean>(false)

  // Dual-Party Complete Agreement Modal
  const [completeTarget, setCompleteTarget] = useState<ApiProcurementAgreement | null>(null)
  const [completing, setCompleting] = useState<boolean>(false)

  // Cancel Agreement Modal
  const [cancelTarget, setCancelTarget] = useState<ApiProcurementAgreement | null>(null)
  const [cancelReason, setCancelReason] = useState<string>('')
  const [cancelNote, setCancelNote] = useState<string>('')
  const [cancelError, setCancelError] = useState<string | null>(null)
  const [cancelling, setCancelling] = useState<boolean>(false)

  // Controlled Contact & Access Logs Modal
  const [contactTarget, setContactTarget] = useState<ApiProcurementAgreement | null>(null)
  const [contactData, setContactData] = useState<ApiAgreementContactPayload | null>(null)
  const [loadingContact, setLoadingContact] = useState<boolean>(false)
  const [contactError, setContactError] = useState<string | null>(null)
  const [contactLogs, setContactLogs] = useState<ApiContactAccessLog[]>([])
  const [loadingLogs, setLoadingLogs] = useState<boolean>(false)
  const [logsError, setLogsError] = useState<string | null>(null)

  const proposalsReqRef = useRef(0)
  const agreementsReqRef = useRef(0)

  const fetchProposals = useCallback(
    async (
      statusFilter: ProposalStatus | 'ALL',
      pageNum: number = 1,
      directionFilter: ProposalInitiator | 'ALL' = 'ALL',
    ) => {
      const reqId = proposalsReqRef.current + 1
      proposalsReqRef.current = reqId
      setLoadingProposals(true)
      setProposalsError(null)

      try {
        const [listRes, pendingRes] = await Promise.all([
          connectionCoreService.getFarmerProposals({
            status: statusFilter,
            initiated_by: directionFilter,
            page: pageNum,
            per_page: 20,
          }),
          connectionCoreService.getFarmerProposals({
            status: 'PENDING',
            initiated_by: 'BUYER',
            per_page: 1,
          }),
        ])

        if (proposalsReqRef.current !== reqId) return
        setProposals(listRes.data)
        setProposalsMeta(listRes.meta ?? null)
        setPendingProposalCount(pendingRes.meta?.total ?? pendingRes.data.length)
      } catch (err) {
        if (proposalsReqRef.current !== reqId) return
        const parsed = parseApiValidationError(
          err,
          'Không thể tải danh sách đề nghị thu mua. Vui lòng thử lại.',
        )
        setProposalsError(parsed.message)
      } finally {
        if (proposalsReqRef.current === reqId) {
          setLoadingProposals(false)
        }
      }
    },
    [],
  )

  const fetchAgreements = useCallback(
    async (statusFilter: AgreementStatus | 'ALL', pageNum: number = 1) => {
      const reqId = agreementsReqRef.current + 1
      agreementsReqRef.current = reqId
      setLoadingAgreements(true)
      setAgreementsError(null)

      try {
        const [listRes, pendingRes, confirmedRes, completedRes] = await Promise.all([
          connectionCoreService.getFarmerAgreements({
            status: statusFilter,
            page: pageNum,
            per_page: 20,
          }),
          connectionCoreService.getFarmerAgreements({
            status: 'PENDING_CONFIRMATION',
            per_page: 1,
          }),
          connectionCoreService
            .getFarmerAgreements({ status: 'CONFIRMED', per_page: 1 })
            .catch(() => null),
          connectionCoreService
            .getFarmerAgreements({ status: 'COMPLETED', per_page: 1 })
            .catch(() => null),
        ])

        if (agreementsReqRef.current !== reqId) return
        setAgreements(listRes.data)
        setAgreementsMeta(listRes.meta ?? null)
        setPendingAgreementCount(pendingRes.meta?.total ?? pendingRes.data.length)
        setConfirmedAgreementCount(
          confirmedRes ? (confirmedRes.meta?.total ?? confirmedRes.data.length) : null,
        )
        setCompletedAgreementCount(
          completedRes ? (completedRes.meta?.total ?? completedRes.data.length) : null,
        )
      } catch (err) {
        if (agreementsReqRef.current !== reqId) return
        const parsed = parseApiValidationError(
          err,
          'Không thể tải danh sách thỏa thuận cam kết. Vui lòng thử lại.',
        )
        setAgreementsError(parsed.message)
      } finally {
        if (agreementsReqRef.current === reqId) {
          setLoadingAgreements(false)
        }
      }
    },
    [],
  )

  useEffect(() => {
    const nextTab: PageTab = searchParams.get('tab') === 'agreements' ? 'agreements' : 'proposals'
    void Promise.resolve().then(() => setActiveTab(nextTab))
  }, [searchParams])

  useEffect(() => {
    void Promise.resolve().then(() =>
      fetchProposals(proposalStatusFilter, proposalsPage, proposalDirectionFilter),
    )
  }, [fetchProposals, proposalStatusFilter, proposalsPage, proposalDirectionFilter])

  const handleWithdrawFarmerQuote = async (e: FormEvent) => {
    e.preventDefault()
    if (!withdrawQuoteTarget || withdrawingQuote) return
    setWithdrawingQuote(true)
    setBanner(null)
    try {
      const res = await connectionCoreService.withdrawFarmerProposal(
        withdrawQuoteTarget.id,
        withdrawQuoteReason.trim() || undefined,
      )
      setWithdrawQuoteTarget(null)
      setWithdrawQuoteReason('')
      setBanner({ variant: 'success', text: res.message || 'Đã rút báo giá thành công.' })
      await fetchProposals(proposalStatusFilter, proposalsPage, proposalDirectionFilter)
    } catch (err) {
      const parsed = parseApiValidationError(err, 'Không thể rút báo giá lúc này.')
      setWithdrawQuoteTarget(null)
      setBanner({ variant: 'error', text: parsed.message })
    } finally {
      setWithdrawingQuote(false)
    }
  }

  useEffect(() => {
    void Promise.resolve().then(() => fetchAgreements(agreementStatusFilter, agreementsPage))
  }, [fetchAgreements, agreementStatusFilter, agreementsPage])

  const handleSwitchTab = (tab: PageTab) => {
    setActiveTab(tab)
    const nextParams = new URLSearchParams(searchParams)
    if (tab === 'agreements') {
      nextParams.set('tab', 'agreements')
    } else {
      nextParams.delete('tab')
    }
    setSearchParams(nextParams, { replace: true })
  }

  const refreshAll = useCallback(async () => {
    await Promise.all([
      fetchProposals(proposalStatusFilter, proposalsPage),
      fetchAgreements(agreementStatusFilter, agreementsPage),
    ])
  }, [fetchProposals, fetchAgreements, proposalStatusFilter, proposalsPage, agreementStatusFilter, agreementsPage])

  // ---- Proposal Detail ----
  const handleOpenProposalDetail = async (proposal: ApiPurchaseProposal) => {
    setDetailProposal(proposal)
    setDetailProposalError(null)
    setLoadingDetailProposal(true)
    try {
      const fresh = await connectionCoreService.getFarmerProposal(proposal.id)
      setDetailProposal(fresh)
    } catch (err) {
      const parsed = parseApiValidationError(
        err,
        'Không thể tải chi tiết đề nghị thu mua.',
      )
      setDetailProposalError(parsed.message)
    } finally {
      setLoadingDetailProposal(false)
    }
  }

  // ---- Accept Proposal ----
  const handleConfirmAccept = async () => {
    if (!acceptTarget) return
    setAccepting(true)
    setBanner(null)
    try {
      const res = await connectionCoreService.acceptFarmerProposal(acceptTarget.id)
      setAcceptTarget(null)
      setDetailProposal(null)
      setBanner({
        variant: 'success',
        title: 'Đã chấp nhận đề nghị và tạo thỏa thuận chờ xác nhận',
        text: `${res.message} Bạn cần bấm "Xác nhận thỏa thuận" ở mục Thỏa thuận cam kết cùng với thương nhân để chính thức cam kết khối lượng và mở liên hệ.`,
      })
      await refreshAll()
      handleSwitchTab('agreements')
    } catch (err) {
      const status = getHttpStatus(err)
      const parsed = parseApiValidationError(
        err,
        'Không thể chấp nhận đề nghị lúc này. Vui lòng tải lại dữ liệu.',
      )
      setAcceptTarget(null)
      setBanner({
        variant: status === 409 ? 'warning' : 'error',
        title:
          status === 409
            ? 'Trạng thái hoặc khối lượng vừa thay đổi'
            : 'Không thể chấp nhận đề nghị',
        text: parsed.message,
      })
      await refreshAll()
    } finally {
      setAccepting(false)
    }
  }

  // ---- Reject Proposal ----
  const handleOpenRejectModal = (proposal: ApiPurchaseProposal) => {
    setRejectTarget(proposal)
    setRejectReason('')
    setRejectError(null)
  }

  const handleSubmitReject = async (e: FormEvent) => {
    e.preventDefault()
    if (!rejectTarget) return
    const trimmed = rejectReason.trim()
    if (trimmed.length < 3) {
      setRejectError('Vui lòng nhập lý do từ chối tối thiểu 3 ký tự.')
      return
    }
    setRejecting(true)
    setRejectError(null)
    setBanner(null)

    try {
      const res = await connectionCoreService.rejectFarmerProposal(rejectTarget.id, trimmed)
      setRejectTarget(null)
      setDetailProposal(null)
      setBanner({
        variant: 'success',
        text: res.message || 'Đã từ chối đề nghị thu mua.',
      })
      await refreshAll()
    } catch (err) {
      const status = getHttpStatus(err)
      const parsed = parseApiValidationError(err, 'Không thể từ chối đề nghị lúc này.')
      if (status === 422) {
        setRejectError(parsed.fieldErrors.reason || parsed.message)
      } else {
        setRejectTarget(null)
        setBanner({
          variant: status === 409 ? 'warning' : 'error',
          title: status === 409 ? 'Đề nghị không còn ở trạng thái chờ phản hồi' : undefined,
          text: parsed.message,
        })
        await refreshAll()
      }
    } finally {
      setRejecting(false)
    }
  }

  // ---- Agreement Detail ----
  const handleOpenAgreementDetailById = async (
    agreementId: number,
    fallback?: ApiProcurementAgreement | null,
  ) => {
    if (fallback) {
      setDetailAgreement(fallback)
    } else {
      const existing = agreements.find((a) => a.id === agreementId) ?? null
      setDetailAgreement(existing)
    }
    setDetailAgreementError(null)
    setLoadingDetailAgreement(true)
    try {
      const fresh = await connectionCoreService.getAgreement(agreementId)
      setDetailAgreement(fresh)
    } catch (err) {
      const parsed = parseApiValidationError(
        err,
        'Không thể tải chi tiết thỏa thuận thu mua.',
      )
      setDetailAgreementError(parsed.message)
    } finally {
      setLoadingDetailAgreement(false)
    }
  }

  // ---- Confirm Agreement ----
  const handleSubmitConfirmAgreement = async () => {
    if (!confirmTarget) return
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
          : 'Đã ghi nhận xác nhận của nhà vườn',
        text: res.message,
      })
      await refreshAll()
    } catch (err) {
      const status = getHttpStatus(err)
      const parsed = parseApiValidationError(
        err,
        'Không thể xác nhận thỏa thuận lúc này.',
      )
      setConfirmTarget(null)
      setBanner({
        variant: status === 409 ? 'warning' : 'error',
        title:
          status === 409
            ? 'Thỏa thuận đã có thay đổi trạng thái'
            : 'Không thể xác nhận thỏa thuận',
        text: parsed.message,
      })
      await refreshAll()
    } finally {
      setConfirming(false)
    }
  }

  // ---- Dual-Party Complete Agreement ----
  const handleSubmitCompleteAgreement = async () => {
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
          : 'Đã ghi nhận xác nhận hoàn tất của nhà vườn',
        text: res.message,
      })
      await refreshAll()
    } catch (err) {
      const status = getHttpStatus(err)
      const parsed = parseApiValidationError(
        err,
        'Không thể xác nhận hoàn tất thỏa thuận lúc này.',
      )
      setCompleteTarget(null)
      setBanner({
        variant: status === 409 ? 'warning' : 'error',
        title:
          status === 409
            ? 'Thỏa thuận đã có thay đổi trạng thái'
            : 'Không thể xác nhận hoàn tất thỏa thuận',
        text: parsed.message,
      })
      await refreshAll()
    } finally {
      setCompleting(false)
    }
  }

  // ---- Cancel Agreement ----
  const handleOpenCancelModal = (agreement: ApiProcurementAgreement) => {
    setCancelTarget(agreement)
    setCancelReason('')
    setCancelNote('')
    setCancelError(null)
  }

  const handleSubmitCancelAgreement = async (e: FormEvent) => {
    e.preventDefault()
    if (!cancelTarget) return
    const trimmedReason = cancelReason.trim()
    if (trimmedReason.length < 3) {
      setCancelError('Vui lòng nhập lý do hủy thỏa thuận tối thiểu 3 ký tự.')
      return
    }

    setCancelling(true)
    setCancelError(null)
    setBanner(null)

    try {
      const res = await connectionCoreService.cancelAgreement(cancelTarget.id, {
        cancellation_reason: trimmedReason,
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
      await refreshAll()
    } catch (err) {
      const status = getHttpStatus(err)
      const parsed = parseApiValidationError(err, 'Không thể hủy thỏa thuận lúc này.')
      if (status === 422) {
        setCancelError(parsed.fieldErrors.cancellation_reason || parsed.message)
      } else {
        setCancelTarget(null)
        setBanner({
          variant: status === 409 ? 'warning' : 'error',
          title:
            status === 409
              ? 'Không thể hủy do trạng thái thỏa thuận đã thay đổi'
              : 'Không thể hủy thỏa thuận',
          text: parsed.message,
        })
        await refreshAll()
      }
    } finally {
      setCancelling(false)
    }
  }

  // ---- Controlled Contact Access & Audit History ----
  const loadContactLogs = useCallback(async (agreementId: number) => {
    setLoadingLogs(true)
    setLogsError(null)
    try {
      const logsRes = await connectionCoreService.getAgreementContactLogs(agreementId, {
        per_page: 20,
      })
      setContactLogs(logsRes.data)
    } catch (err) {
      const parsed = parseApiValidationError(
        err,
        'Không thể tải lịch sử truy cập liên hệ.',
      )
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
          'Không thể mở thông tin liên hệ của thương nhân lúc này.',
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
        'Không thể mở thông tin liên hệ của thương nhân lúc này.',
      )
      setContactError(parsed.message)
    } finally {
      setLoadingContact(false)
    }
  }

  const renderLocationText = (
    location:
      | {
          commune_name: string | null
          province_name: string | null
        }
      | null
      | undefined,
  ) => {
    if (!location) return null
    const parts = [location.commune_name, location.province_name].filter(Boolean)
    return parts.length > 0 ? parts.join(', ') : null
  }

  const handleCopyContact = async (field: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopiedContactField(field)
      window.setTimeout(() => {
        setCopiedContactField((prev) => (prev === field ? null : prev))
      }, 2000)
    } catch {
      // Ignore clipboard permission errors cleanly
    }
  }

  const activeAgreementTotal =
    confirmedAgreementCount !== null ? pendingAgreementCount + confirmedAgreementCount : null

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#DFE7E2] pb-5">
        <div>
          <h1 className="font-heading text-2xl sm:text-[30px] font-bold text-[#063D2C] tracking-[-0.02em]">
            {activeTab === 'agreements' ? 'Thỏa thuận cam kết' : 'Đề nghị thu mua'}
          </h1>
          <p className="text-sm text-[#52645C] mt-1">
            {activeTab === 'agreements'
              ? 'Theo dõi xác nhận hai bên, khối lượng cam kết và mở thông tin liên hệ khi đủ điều kiện.'
              : 'Tiếp nhận và phản hồi đề nghị thu mua từ thương nhân cho các tin nguồn cung đã duyệt.'}
          </p>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => void refreshAll()}
          disabled={loadingProposals && loadingAgreements}
          icon={
            <RefreshCw
              className={`w-4 h-4 text-[#087F5B] ${
                loadingProposals || loadingAgreements ? 'animate-spin' : ''
              }`}
            />
          }
          className="h-10 rounded-xl self-start sm:self-center shrink-0 whitespace-nowrap"
        >
          Làm mới
        </Button>
      </div>

      {/* 3 Live Summary KPI Cards (only real verified counts; '—' if unavailable) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div
          className={`rounded-2xl border bg-white p-4 sm:p-5 flex items-center justify-between gap-3 shadow-[0_1px_4px_rgba(15,23,42,0.03)] ${
            pendingProposalCount > 0 ? 'border-amber-300 bg-amber-50/30' : 'border-slate-200/90'
          }`}
        >
          <div>
            <div className="text-xs sm:text-[13px] font-medium text-slate-500">Chờ phản hồi</div>
            <div
              className={`font-heading text-2xl sm:text-[28px] font-extrabold mt-1 tabular-nums leading-none ${
                pendingProposalCount > 0 ? 'text-amber-700' : 'text-[#063D2C]'
              }`}
            >
              {loadingProposals && proposals.length === 0 ? '…' : pendingProposalCount}
            </div>
          </div>
          <span
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
              pendingProposalCount > 0
                ? 'bg-amber-100 text-amber-700'
                : 'bg-[#E8F5EC] text-[#087F5B]'
            }`}
          >
            <Handshake className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 flex items-center justify-between gap-3 shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
          <div>
            <div className="text-xs sm:text-[13px] font-medium text-slate-500">
              Đang thỏa thuận
            </div>
            <div className="font-heading text-2xl sm:text-[28px] font-extrabold text-[#063D2C] mt-1 tabular-nums leading-none">
              {loadingAgreements && activeAgreementTotal === null
                ? '…'
                : (activeAgreementTotal ?? '—')}
            </div>
          </div>
          <span className="w-11 h-11 rounded-2xl bg-[#E8F5EC] text-[#087F5B] flex items-center justify-center shrink-0">
            <FileCheck2 className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 flex items-center justify-between gap-3 shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
          <div>
            <div className="text-xs sm:text-[13px] font-medium text-slate-500">Đã hoàn tất</div>
            <div className="font-heading text-2xl sm:text-[28px] font-extrabold text-[#087F5B] mt-1 tabular-nums leading-none">
              {loadingAgreements && completedAgreementCount === null
                ? '…'
                : (completedAgreementCount ?? '—')}
            </div>
          </div>
          <span className="w-11 h-11 rounded-2xl bg-[#E8F5EC] text-[#087F5B] flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>
      </div>

      {/* Connection Process Strip (4 steps explaining contact security gate) */}
      <div className="rounded-2xl border border-slate-200/90 bg-white px-5 py-3.5 shadow-[0_1px_4px_rgba(15,23,42,0.03)] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <span className="text-xs font-bold uppercase tracking-[0.08em] text-[#087F5B] shrink-0">
          Tiến trình kết nối
        </span>
        <ol className="grid grid-cols-2 sm:grid-cols-4 gap-2 flex-1 lg:max-w-3xl">
          {[
            '1. Nhận đề nghị',
            '2. Phản hồi',
            '3. Hai bên xác nhận',
            '4. Mở liên hệ',
          ].map((step) => (
            <li
              key={step}
              className="px-3 py-1.5 rounded-xl bg-[#FAFAF7] border border-slate-200/80 text-xs font-semibold text-[#063D2C] text-center"
            >
              {step}
            </li>
          ))}
        </ol>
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

      {/* 2 Clean Tabs */}
      <div
        role="tablist"
        aria-label="Phân mục Đề nghị và Cam kết"
        className="flex flex-wrap items-center gap-2 border-b border-[var(--color-border-subtle)] pb-3"
      >
        <button
          type="button"
          role="tab"
          id="tab-farmer-proposals"
          aria-selected={activeTab === 'proposals'}
          onClick={() => handleSwitchTab('proposals')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-[var(--radius-md,8px)] text-sm font-medium transition-colors cursor-pointer ${
            activeTab === 'proposals'
              ? 'bg-[var(--color-brand-primary)] text-white shadow-[var(--shadow-subtle)]'
              : 'bg-white border border-[var(--color-border-default)] text-[var(--color-text-secondary)] hover:bg-slate-50'
          }`}
        >
          <Handshake className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Đề nghị từ thương nhân</span>
          {pendingProposalCount > 0 && (
            <span
              className={`px-1.5 py-0.5 text-xs font-semibold rounded-full ${
                activeTab === 'proposals'
                  ? 'bg-white/20 text-white'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {pendingProposalCount}
            </span>
          )}
        </button>

        <button
          type="button"
          role="tab"
          id="tab-farmer-agreements"
          aria-selected={activeTab === 'agreements'}
          onClick={() => handleSwitchTab('agreements')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-[var(--radius-md,8px)] text-sm font-medium transition-colors cursor-pointer ${
            activeTab === 'agreements'
              ? 'bg-[var(--color-brand-primary)] text-white shadow-[var(--shadow-subtle)]'
              : 'bg-white border border-[var(--color-border-default)] text-[var(--color-text-secondary)] hover:bg-slate-50'
          }`}
        >
          <FileCheck2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Thỏa thuận cam kết</span>
          {pendingAgreementCount > 0 && (
            <span
              className={`px-1.5 py-0.5 text-xs font-semibold rounded-full ${
                activeTab === 'agreements'
                  ? 'bg-white/20 text-white'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {pendingAgreementCount}
            </span>
          )}
        </button>
      </div>

      {/* =================================================================== */}
      {/* TAB 1: PROPOSALS FROM BUYERS                                         */}
      {/* =================================================================== */}
      {activeTab === 'proposals' && (
        <section aria-labelledby="tab-farmer-proposals" className="space-y-4">
          {/* Filter Row */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="w-full sm:w-56">
                <Select
                  id="proposal-direction-filter"
                  aria-label="Lọc theo chiều đề nghị"
                  value={proposalDirectionFilter}
                  onChange={(e) => {
                    setProposalDirectionFilter(e.target.value as ProposalInitiator | 'ALL')
                    setProposalsPage(1)
                  }}
                >
                  <option value="ALL">Tất cả chiều kết nối</option>
                  <option value="BUYER">Đề nghị từ thương nhân</option>
                  <option value="FARMER">Báo giá tôi đã gửi</option>
                </Select>
              </div>
              <div className="w-full sm:w-56">
                <Select
                  id="proposal-status-filter"
                  aria-label="Lọc theo trạng thái đề nghị"
                  value={proposalStatusFilter}
                  onChange={(e) => {
                    setProposalStatusFilter(e.target.value as ProposalStatus | 'ALL')
                    setProposalsPage(1)
                  }}
                >
                  <option value="ALL">Tất cả trạng thái đề nghị</option>
                  <option value="PENDING">Chờ phản hồi</option>
                  <option value="ACCEPTED">Đã chấp nhận</option>
                  <option value="REJECTED">Đã từ chối</option>
                  <option value="WITHDRAWN">Đã rút</option>
                  <option value="EXPIRED">Đã hết hiệu lực</option>
                </Select>
              </div>
            </div>
            <div className="text-xs text-[var(--color-text-muted)]">
              Hiển thị {proposals.length} đề nghị / báo giá
            </div>
          </div>

          {loadingProposals && (
            <div className="space-y-3" aria-label="Đang tải danh sách đề nghị thu mua">
              <Skeleton variant="rectangular" className="h-36 w-full" />
              <Skeleton variant="rectangular" className="h-36 w-full" />
            </div>
          )}

          {!loadingProposals && proposalsError && (
            <Alert variant="error" title="Không tải được danh sách đề nghị">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <span>{proposalsError}</span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void fetchProposals(proposalStatusFilter)}
                  icon={<RefreshCw className="w-3.5 h-3.5" />}
                >
                  Thử lại
                </Button>
              </div>
            </Alert>
          )}

          {!loadingProposals && !proposalsError && proposals.length === 0 && (
            <Card>
              <CardContent className="p-8 text-center space-y-3">
                <div className="w-11 h-11 rounded-full bg-emerald-50 text-[var(--color-brand-primary)] flex items-center justify-center mx-auto">
                  <Handshake className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
                    {proposalStatusFilter === 'ALL'
                      ? 'Chưa có đề nghị thu mua nào'
                      : 'Không có đề nghị nào ở trạng thái đã chọn'}
                  </h2>
                  <p className="text-sm text-[var(--color-text-muted)] max-w-md mx-auto">
                    {proposalStatusFilter === 'ALL'
                      ? 'Khi thương nhân gửi đề nghị thu mua cho các tin nguồn cung đã được duyệt của bạn, đề nghị sẽ xuất hiện tại đây.'
                      : 'Thử chuyển bộ lọc sang "Tất cả trạng thái đề nghị" để xem toàn bộ lịch sử đề nghị.'}
                  </p>
                </div>
                <div className="pt-1">
                  {proposalStatusFilter === 'ALL' ? (
                    <Link to="/farmer/output-support">
                      <Button variant="primary" size="sm">
                        Quản lý tin nguồn cung
                      </Button>
                    </Link>
                  ) : (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setProposalStatusFilter('ALL')
                        setProposalsPage(1)
                      }}
                    >
                      Xem tất cả đề nghị
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {!loadingProposals && !proposalsError && proposals.length > 0 && (
            <div data-testid="farmer-proposals-list" className="space-y-4">
              {proposals.map((proposal) => {
                const isFarmerQuote = proposal.initiated_by === 'FARMER'
                const statusMeta = PROPOSAL_STATUS_DISPLAY[proposal.status] ?? {
                  label: proposal.status,
                  variant: 'neutral' as BadgeVariant,
                }
                const listing = proposal.listing_summary
                const buyerType = getBuyerTypeLabel(proposal.buyer_summary.buyer_type)
                const cropTitle = [listing?.crop_name, listing?.variety]
                  .filter(Boolean)
                  .join(' — ')

                return (
                  <Card
                    key={proposal.id}
                    data-testid={`farmer-proposal-card-${proposal.id}`}
                    className={`overflow-hidden rounded-2xl transition-colors duration-150 ${
                      proposal.status === 'PENDING'
                        ? 'border-amber-300 bg-amber-50/20 shadow-[0_4px_14px_rgba(217,119,6,0.08)]'
                        : 'border-slate-200/90'
                    }`}
                  >
                    <CardContent className="p-5 space-y-4">
                      {/* Top row */}
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="font-heading text-base font-bold text-[var(--color-text-primary)]">
                              {cropTitle || 'Đề nghị thu mua nông sản'}
                            </h2>
                            <Badge variant={isFarmerQuote ? 'info' : 'neutral'} size="sm">
                              {isFarmerQuote ? 'Báo giá bạn đã gửi' : 'Đề nghị từ thương nhân'}
                            </Badge>
                            <Badge variant={statusMeta.variant} size="sm">
                              {statusMeta.label}
                            </Badge>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--color-text-muted)]">
                            <span className="inline-flex items-center gap-1 font-medium text-[var(--color-text-secondary)]">
                              <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                              <span>{proposal.buyer_summary.company_name}</span>
                              {buyerType && <span className="text-[var(--color-text-muted)]">· {buyerType}</span>}
                            </span>
                            {listing?.code && (
                              <span className="inline-flex items-center gap-1">
                                <Package className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                                <span>Tin {listing.code}</span>
                              </span>
                            )}
                            {proposal.buyer_demand_summary && (
                              <span className="inline-flex items-center gap-1 text-[#087F5B] font-medium">
                                <span>Nhu cầu {proposal.buyer_demand_summary.code}</span>
                              </span>
                            )}
                            {proposal.created_at && (
                              <span className="inline-flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                                <span>Gửi lúc {formatViDateTime(proposal.created_at)}</span>
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => void handleOpenProposalDetail(proposal)}
                            icon={<Eye className="w-3.5 h-3.5" />}
                          >
                            Chi tiết
                          </Button>

                          {proposal.status === 'PENDING' && !isFarmerQuote && (
                            <>
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                disabled={!proposal.can_accept_now}
                                onClick={() => setAcceptTarget(proposal)}
                                icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                                data-testid={`accept-proposal-btn-${proposal.id}`}
                              >
                                Chấp nhận
                              </Button>
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => handleOpenRejectModal(proposal)}
                                icon={<XCircle className="w-3.5 h-3.5 text-red-600" />}
                                className="text-red-700 border-red-200 hover:bg-red-50"
                                data-testid={`reject-proposal-btn-${proposal.id}`}
                              >
                                Từ chối
                              </Button>
                            </>
                          )}

                          {proposal.status === 'PENDING' && isFarmerQuote && (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                setWithdrawQuoteTarget(proposal)
                                setWithdrawQuoteReason('')
                              }}
                              icon={<Undo2 className="w-3.5 h-3.5 text-red-600" />}
                              className="text-red-700 border-red-200 hover:bg-red-50"
                              data-testid={`withdraw-farmer-quote-btn-${proposal.id}`}
                            >
                              Rút báo giá
                            </Button>
                          )}

                          {proposal.agreement_summary && (
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              onClick={() => {
                                handleSwitchTab('agreements')
                                void handleOpenAgreementDetailById(proposal.agreement_summary!.id)
                              }}
                              icon={<FileCheck2 className="w-3.5 h-3.5" />}
                            >
                              Xem thỏa thuận
                            </Button>
                          )}
                        </div>
                      </div>

                      {/* Key Proposal Facts */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-[var(--color-border-subtle)] text-sm">
                        <div className="p-3 rounded-[var(--radius-md,8px)] bg-slate-50/80 border border-[var(--color-border-subtle)]">
                          <div className="text-xs text-[var(--color-text-muted)]">Khối lượng đề nghị</div>
                          <div className="font-heading text-base font-bold text-[var(--color-text-primary)] tabular-nums mt-0.5">
                            {formatKgValue(proposal.proposed_quantity_kg)}
                          </div>
                        </div>

                        <div className="p-3 rounded-[var(--radius-md,8px)] bg-slate-50/80 border border-[var(--color-border-subtle)]">
                          <div className="text-xs text-[var(--color-text-muted)]">Giá đề xuất</div>
                          <div className="font-heading text-base font-bold text-[var(--color-text-primary)] mt-0.5">
                            {proposal.proposed_price}
                          </div>
                        </div>

                        <div className="p-3 rounded-[var(--radius-md,8px)] bg-slate-50/80 border border-[var(--color-border-subtle)]">
                          <div className="text-xs text-[var(--color-text-muted)]">Ngày nhận hàng</div>
                          <div className="font-semibold text-[var(--color-text-primary)] tabular-nums mt-0.5">
                            {formatViDate(proposal.pickup_date)}
                          </div>
                          <div className="text-xs text-[var(--color-text-muted)] mt-0.5">
                            {getPickupMethodLabel(proposal.pickup_method)}
                          </div>
                        </div>

                        {listing && (
                          <div className="p-3 rounded-[var(--radius-md,8px)] bg-slate-50/80 border border-[var(--color-border-subtle)]">
                            <div className="text-xs text-[var(--color-text-muted)]">Còn khả dụng</div>
                            <div className="font-heading text-base font-bold text-emerald-800 tabular-nums mt-0.5">
                              {formatKgValue(listing.available_quantity_kg)}
                            </div>
                            {(Number(listing.reserved_quantity_kg || 0) > 0 ||
                              Number(listing.committed_quantity_kg || 0) > 0) && (
                              <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5 tabular-nums">
                                Giữ chỗ: {formatKgValue(listing.reserved_quantity_kg)} · Cam kết:{' '}
                                {formatKgValue(listing.committed_quantity_kg)}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {proposal.temporarily_blocked_by_reserve && (
                        <Alert variant="warning">
                          Tạm thời chưa đủ khối lượng khả dụng do đang giữ chỗ cho thỏa thuận khác.
                          Nút chấp nhận sẽ tự mở lại nếu thỏa thuận giữ chỗ đó bị hủy.
                        </Alert>
                      )}

                      {proposal.status === 'PENDING' &&
                        !isFarmerQuote &&
                        !proposal.can_accept_now &&
                        !proposal.temporarily_blocked_by_reserve && (
                          <Alert variant="info">
                            Hiện chưa thể chấp nhận đề nghị này do tin nguồn cung không còn đủ sản lượng khả dụng hoặc đã đóng.
                          </Alert>
                        )}

                      {proposal.decision_reason && (
                        <div className="text-xs text-[var(--color-text-secondary)] bg-slate-50 border border-[var(--color-border-subtle)] rounded-[var(--radius-md,8px)] px-3.5 py-2.5">
                          <span className="font-semibold text-[var(--color-text-primary)]">
                            {proposal.status === 'REJECTED'
                              ? 'Lý do từ chối: '
                              : proposal.status === 'WITHDRAWN'
                                ? 'Lý do thương nhân rút: '
                                : 'Ghi chú hết hiệu lực: '}
                          </span>
                          <span>{proposal.decision_reason}</span>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          )}

          {!loadingProposals && !proposalsError && proposalsMeta && proposalsMeta.last_page > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg,12px)] border border-[var(--color-border-default)] bg-white px-4 py-3 text-xs text-[var(--color-text-muted)] shadow-[var(--shadow-subtle)]">
              <span>
                Trang <strong>{proposalsMeta.current_page}</strong> / {proposalsMeta.last_page} (Tổng{' '}
                {proposalsMeta.total} đề nghị)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={proposalsMeta.current_page <= 1}
                  onClick={() => setProposalsPage((p) => Math.max(1, p - 1))}
                >
                  Trang trước
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={proposalsMeta.current_page >= proposalsMeta.last_page}
                  onClick={() => setProposalsPage((p) => p + 1)}
                >
                  Trang sau
                </Button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* =================================================================== */}
      {/* TAB 2: PROCUREMENT AGREEMENTS                                        */}
      {/* =================================================================== */}
      {activeTab === 'agreements' && (
        <section aria-labelledby="tab-farmer-agreements" className="space-y-4">
          {/* Filter Row */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="w-full sm:w-64">
              <Select
                id="agreement-status-filter"
                aria-label="Lọc theo trạng thái thỏa thuận"
                value={agreementStatusFilter}
                onChange={(e) => {
                  setAgreementStatusFilter(e.target.value as AgreementStatus | 'ALL')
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
            <div className="text-xs text-[var(--color-text-muted)]">
              Hiển thị {agreements.length} thỏa thuận
            </div>
          </div>

          {loadingAgreements && (
            <div className="space-y-3" aria-label="Đang tải danh sách thỏa thuận cam kết">
              <Skeleton variant="rectangular" className="h-44 w-full" />
              <Skeleton variant="rectangular" className="h-44 w-full" />
            </div>
          )}

          {!loadingAgreements && agreementsError && (
            <Alert variant="error" title="Không tải được danh sách thỏa thuận">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <span>{agreementsError}</span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void fetchAgreements(agreementStatusFilter)}
                  icon={<RefreshCw className="w-3.5 h-3.5" />}
                >
                  Thử lại
                </Button>
              </div>
            </Alert>
          )}

          {!loadingAgreements && !agreementsError && agreements.length === 0 && (
            <Card>
              <CardContent className="p-8 text-center space-y-3">
                <div className="w-11 h-11 rounded-full bg-emerald-50 text-[var(--color-brand-primary)] flex items-center justify-center mx-auto">
                  <FileCheck2 className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
                    {agreementStatusFilter === 'ALL'
                      ? 'Chưa có thỏa thuận thu mua nào'
                      : 'Không có thỏa thuận nào ở trạng thái đã chọn'}
                  </h2>
                  <p className="text-sm text-[var(--color-text-muted)] max-w-md mx-auto">
                    {agreementStatusFilter === 'ALL'
                      ? 'Thỏa thuận thu mua sẽ được tạo tự động khi bạn chấp nhận một đề nghị từ thương nhân.'
                      : 'Thử chuyển bộ lọc sang "Tất cả trạng thái thỏa thuận" để xem đầy đủ.'}
                  </p>
                </div>
                <div className="pt-1">
                  {agreementStatusFilter === 'ALL' ? (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() => handleSwitchTab('proposals')}
                    >
                      Xem đề nghị từ thương nhân
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setAgreementStatusFilter('ALL')
                        setAgreementsPage(1)
                      }}
                    >
                      Xem tất cả thỏa thuận
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {!loadingAgreements && !agreementsError && agreements.length > 0 && (
            <div data-testid="farmer-agreements-list" className="space-y-4">
              {agreements.map((agreement) => {
                const statusMeta = AGREEMENT_STATUS_DISPLAY[agreement.status] ?? {
                  label: agreement.status,
                  variant: 'neutral' as BadgeVariant,
                }
                const buyerType = getBuyerTypeLabel(agreement.buyer_summary.buyer_type)
                const canFarmerConfirm =
                  agreement.status === 'PENDING_CONFIRMATION' &&
                  agreement.farmer_confirmed_at === null
                const canFarmerComplete =
                  agreement.status === 'CONFIRMED' &&
                  agreement.farmer_completed_at === null
                const canCancel = agreement.status === 'PENDING_CONFIRMATION'
                const listing = agreement.listing_summary

                return (
                  <Card
                    key={agreement.id}
                    data-testid={`farmer-agreement-card-${agreement.id}`}
                    className="overflow-hidden"
                  >
                    <CardContent className="p-5 space-y-4">
                      {/* Header Row */}
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-mono font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                              {agreement.code}
                            </span>
                            <h2 className="font-heading text-base font-bold text-[var(--color-text-primary)]">
                              {agreement.agreed_crop_name} — {agreement.agreed_variety}
                            </h2>
                            <Badge variant={statusMeta.variant} size="sm">
                              {statusMeta.label}
                            </Badge>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--color-text-muted)]">
                            <span className="inline-flex items-center gap-1 font-medium text-[var(--color-text-secondary)]">
                              <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                              <span>{agreement.buyer_summary.company_name}</span>
                              {buyerType && <span className="text-[var(--color-text-muted)]">· {buyerType}</span>}
                            </span>
                            {listing?.code && (
                              <span className="inline-flex items-center gap-1">
                                <Package className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                                <span>Tin {listing.code}</span>
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Action Buttons */}
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() =>
                              void handleOpenAgreementDetailById(agreement.id, agreement)
                            }
                            icon={<Eye className="w-3.5 h-3.5" />}
                          >
                            Chi tiết
                          </Button>

                          {canFarmerConfirm && (
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              onClick={() => setConfirmTarget(agreement)}
                              icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                              data-testid={`confirm-agreement-btn-${agreement.id}`}
                            >
                              Xác nhận thỏa thuận
                            </Button>
                          )}

                          {canCancel && (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => handleOpenCancelModal(agreement)}
                              icon={<XCircle className="w-3.5 h-3.5 text-red-600" />}
                              className="text-red-700 border-red-200 hover:bg-red-50"
                              data-testid={`cancel-agreement-btn-${agreement.id}`}
                            >
                              Hủy thỏa thuận
                            </Button>
                          )}

                          {agreement.can_access_contact && (
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              onClick={() => void handleOpenContactModal(agreement, true)}
                              icon={<Phone className="w-3.5 h-3.5" />}
                              data-testid={`open-contact-btn-${agreement.id}`}
                            >
                              Xem liên hệ thương nhân
                            </Button>
                          )}

                          {canFarmerComplete && (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => setCompleteTarget(agreement)}
                              icon={<FileCheck2 className="w-3.5 h-3.5 text-emerald-700" />}
                              className="text-emerald-800 border-emerald-300 hover:bg-emerald-50"
                              data-testid={`farmer-complete-agreement-btn-${agreement.id}`}
                            >
                              Xác nhận hoàn tất
                            </Button>
                          )}
                        </div>
                      </div>

                      {/* Compact Dual-Party Progress Strip */}
                      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-md,8px)] bg-slate-50/90 border border-slate-200/70 text-xs">
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                          <span className="inline-flex items-center gap-1.5">
                            <CheckCircle2
                              className={`w-3.5 h-3.5 shrink-0 ${
                                agreement.farmer_confirmed_at ? 'text-emerald-600' : 'text-slate-300'
                              }`}
                              aria-hidden="true"
                            />
                            <span className="text-slate-700">
                              Nhà vườn:{' '}
                              <strong className={agreement.farmer_confirmed_at ? 'text-emerald-800' : 'text-slate-500 font-medium'}>
                                {agreement.farmer_confirmed_at ? 'Đã xác nhận' : 'Chưa xác nhận'}
                              </strong>
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <CheckCircle2
                              className={`w-3.5 h-3.5 shrink-0 ${
                                agreement.buyer_confirmed_at ? 'text-emerald-600' : 'text-slate-300'
                              }`}
                              aria-hidden="true"
                            />
                            <span className="text-slate-700">
                              Thương nhân:{' '}
                              <strong className={agreement.buyer_confirmed_at ? 'text-emerald-800' : 'text-slate-500 font-medium'}>
                                {agreement.buyer_confirmed_at ? 'Đã xác nhận' : 'Chưa xác nhận'}
                              </strong>
                            </span>
                          </span>
                          {(agreement.status === 'CONFIRMED' || agreement.status === 'COMPLETED') && (
                            <span className="inline-flex items-center gap-1.5">
                              <FileCheck2
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  agreement.farmer_completed_at && agreement.buyer_completed_at
                                    ? 'text-emerald-600'
                                    : 'text-slate-400'
                                }`}
                                aria-hidden="true"
                              />
                              <span className="text-slate-700">
                                Hoàn tất:{' '}
                                <strong className="text-slate-900">
                                  Nhà vườn {agreement.farmer_completed_at ? '✓' : '—'} · Thương nhân{' '}
                                  {agreement.buyer_completed_at ? '✓' : '—'}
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
                            className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline cursor-pointer"
                            data-testid={`contact-logs-btn-${agreement.id}`}
                          >
                            <History className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Lịch sử mở liên hệ</span>
                          </button>
                        )}
                      </div>

                      {/* Agreement Terms */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
                        <div className="p-3 rounded-[var(--radius-md,8px)] bg-white border border-[var(--color-border-subtle)]">
                          <div className="text-xs text-[var(--color-text-muted)]">Khối lượng</div>
                          <div className="font-heading text-base font-bold text-[var(--color-text-primary)] tabular-nums mt-0.5">
                            {formatKgValue(agreement.agreed_quantity_kg)}
                          </div>
                        </div>

                        <div className="p-3 rounded-[var(--radius-md,8px)] bg-white border border-[var(--color-border-subtle)]">
                          <div className="text-xs text-[var(--color-text-muted)]">Giá thống nhất</div>
                          <div className="font-heading text-base font-bold text-[var(--color-text-primary)] mt-0.5">
                            {agreement.agreed_price}
                          </div>
                          <div className="text-xs text-[var(--color-text-muted)] mt-0.5 truncate" title={agreement.agreed_packaging}>
                            {agreement.agreed_packaging}
                          </div>
                        </div>

                        <div className="p-3 rounded-[var(--radius-md,8px)] bg-white border border-[var(--color-border-subtle)]">
                          <div className="text-xs text-[var(--color-text-muted)]">Nhận hàng</div>
                          <div className="font-semibold text-[var(--color-text-primary)] tabular-nums mt-0.5">
                            {formatViDate(agreement.agreed_pickup_date)}
                          </div>
                          <div className="text-xs text-[var(--color-text-muted)] mt-0.5">
                            {getPickupMethodLabel(agreement.agreed_pickup_method)}
                          </div>
                        </div>

                        {listing && (
                          <div className="p-3 rounded-[var(--radius-md,8px)] bg-white border border-[var(--color-border-subtle)]">
                            <div className="text-xs text-[var(--color-text-muted)]">Còn khả dụng</div>
                            <div className="font-heading text-base font-bold text-emerald-800 tabular-nums mt-0.5">
                              {formatKgValue(listing.available_quantity_kg)}
                            </div>
                            <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5 tabular-nums">
                              Giữ chỗ {formatKgValue(listing.reserved_quantity_kg)} · Cam kết{' '}
                              {formatKgValue(listing.committed_quantity_kg)}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Cancellation Details */}
                      {agreement.status === 'CANCELLED' && (
                        <div className="text-xs text-red-900 bg-red-50/70 border border-red-200 rounded-[var(--radius-md,8px)] px-3.5 py-2.5 space-y-1">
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

          {!loadingAgreements && !agreementsError && agreementsMeta && agreementsMeta.last_page > 1 && (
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
        </section>
      )}

      {/* =================================================================== */}
      {/* MODAL 1: PROPOSAL DETAIL                                             */}
      {/* =================================================================== */}
      <Modal
        isOpen={detailProposal !== null}
        onClose={() => setDetailProposal(null)}
        title="Chi tiết đề nghị thu mua"
        size="lg"
      >
        {detailProposal && (
          <div className="space-y-4 text-sm">
            {loadingDetailProposal && (
              <div className="text-xs text-[var(--color-text-muted)]">
                Đang cập nhật dữ liệu mới nhất...
              </div>
            )}
            {detailProposalError && <Alert variant="error">{detailProposalError}</Alert>}

            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--color-border-subtle)]">
              <div>
                <div className="font-heading font-bold text-base text-[var(--color-text-primary)]">
                  {[detailProposal.listing_summary?.crop_name, detailProposal.listing_summary?.variety]
                    .filter(Boolean)
                    .join(' — ') || 'Đề nghị thu mua'}
                </div>
                <div className="text-xs text-[var(--color-text-muted)] mt-0.5">
                  Đơn vị gửi: <strong className="text-[var(--color-text-primary)]">{detailProposal.buyer_summary.company_name}</strong>
                  {getBuyerTypeLabel(detailProposal.buyer_summary.buyer_type)
                    ? ` (${getBuyerTypeLabel(detailProposal.buyer_summary.buyer_type)})`
                    : ''}
                </div>
              </div>
              <Badge
                variant={PROPOSAL_STATUS_DISPLAY[detailProposal.status]?.variant ?? 'neutral'}
              >
                {PROPOSAL_STATUS_DISPLAY[detailProposal.status]?.label ?? detailProposal.status}
              </Badge>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 rounded-[var(--radius-md,8px)] bg-slate-50 border border-[var(--color-border-subtle)]">
                <div className="text-xs text-[var(--color-text-muted)]">Khối lượng đề nghị</div>
                <div className="font-semibold text-[var(--color-text-primary)] mt-0.5">
                  {formatKgValue(detailProposal.proposed_quantity_kg)}
                </div>
              </div>
              <div className="p-3 rounded-[var(--radius-md,8px)] bg-slate-50 border border-[var(--color-border-subtle)]">
                <div className="text-xs text-[var(--color-text-muted)]">Mức giá đề xuất</div>
                <div className="font-semibold text-[var(--color-text-primary)] mt-0.5">
                  {detailProposal.proposed_price}
                </div>
              </div>
              <div className="p-3 rounded-[var(--radius-md,8px)] bg-slate-50 border border-[var(--color-border-subtle)]">
                <div className="text-xs text-[var(--color-text-muted)]">Ngày nhận hàng dự kiến</div>
                <div className="font-medium text-[var(--color-text-primary)] mt-0.5 inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  <span>{formatViDate(detailProposal.pickup_date)}</span>
                </div>
              </div>
              <div className="p-3 rounded-[var(--radius-md,8px)] bg-slate-50 border border-[var(--color-border-subtle)]">
                <div className="text-xs text-[var(--color-text-muted)]">Hình thức giao nhận</div>
                <div className="font-medium text-[var(--color-text-primary)] mt-0.5">
                  {getPickupMethodLabel(detailProposal.pickup_method)}
                </div>
              </div>
            </div>

            {detailProposal.note && (
              <div className="p-3.5 rounded-[var(--radius-md,8px)] bg-white border border-[var(--color-border-subtle)]">
                <div className="text-xs font-semibold text-[var(--color-text-muted)] mb-1">
                  Ghi chú của thương nhân
                </div>
                <p className="text-sm text-[var(--color-text-primary)] whitespace-pre-line">
                  {detailProposal.note}
                </p>
              </div>
            )}

            {detailProposal.listing_summary && (
              <div className="p-3.5 rounded-[var(--radius-md,8px)] bg-emerald-50/40 border border-emerald-200/70 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-emerald-900">
                    Tin nguồn cung liên quan ({detailProposal.listing_summary.code})
                  </div>
                  <span className="text-xs text-emerald-800 font-medium">
                    {getListingStatusLabel(detailProposal.listing_summary.status)}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div>
                    <div className="text-[var(--color-text-muted)]">Dự kiến cung ứng</div>
                    <div className="font-semibold text-[var(--color-text-primary)]">
                      {formatKgValue(detailProposal.listing_summary.expected_quantity_kg)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[var(--color-text-muted)]">Khả dụng</div>
                    <div className="font-semibold text-emerald-800">
                      {formatKgValue(detailProposal.listing_summary.available_quantity_kg)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[var(--color-text-muted)]">Đang giữ chỗ</div>
                    <div className="font-semibold text-amber-800">
                      {formatKgValue(detailProposal.listing_summary.reserved_quantity_kg)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[var(--color-text-muted)]">Đã cam kết</div>
                    <div className="font-semibold text-[var(--color-text-primary)]">
                      {formatKgValue(detailProposal.listing_summary.committed_quantity_kg)}
                    </div>
                  </div>
                </div>
                {renderLocationText(detailProposal.listing_summary.location) && (
                  <div className="text-xs text-[var(--color-text-muted)] inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                    <span>{renderLocationText(detailProposal.listing_summary.location)}</span>
                  </div>
                )}
              </div>
            )}

            {detailProposal.decision_reason && (
              <Alert variant="info" title="Ghi chú trạng thái">
                {detailProposal.decision_reason}
              </Alert>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-[var(--color-border-subtle)]">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setDetailProposal(null)}
              >
                Đóng
              </Button>
              {detailProposal.status === 'PENDING' && detailProposal.initiated_by !== 'FARMER' && (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="text-red-700 border-red-200 hover:bg-red-50"
                    onClick={() => {
                      const target = detailProposal
                      setDetailProposal(null)
                      handleOpenRejectModal(target)
                    }}
                  >
                    Từ chối đề nghị
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={!detailProposal.can_accept_now}
                    onClick={() => {
                      const target = detailProposal
                      setDetailProposal(null)
                      setAcceptTarget(target)
                    }}
                  >
                    Chấp nhận đề nghị
                  </Button>
                </>
              )}
              {detailProposal.status === 'PENDING' && detailProposal.initiated_by === 'FARMER' && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="text-red-700 border-red-200 hover:bg-red-50"
                  onClick={() => {
                    const target = detailProposal
                    setDetailProposal(null)
                    setWithdrawQuoteTarget(target)
                    setWithdrawQuoteReason('')
                  }}
                >
                  Rút báo giá
                </Button>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* =================================================================== */}
      {/* MODAL 2: ACCEPT PROPOSAL CONFIRMATION                                */}
      {/* =================================================================== */}
      <Modal
        isOpen={acceptTarget !== null}
        onClose={() => !accepting && setAcceptTarget(null)}
        title="Xác nhận chấp nhận đề nghị thu mua"
        size="md"
      >
        {acceptTarget && (
          <div className="space-y-4 text-sm">
            <p className="text-[var(--color-text-secondary)] leading-relaxed">
              Bạn chuẩn bị chấp nhận đề nghị thu mua{' '}
              <strong className="text-[var(--color-text-primary)]">
                {formatKgValue(acceptTarget.proposed_quantity_kg)}
              </strong>{' '}
              với mức giá{' '}
              <strong className="text-[var(--color-text-primary)]">
                {acceptTarget.proposed_price}
              </strong>{' '}
              từ{' '}
              <strong className="text-[var(--color-text-primary)]">
                {acceptTarget.buyer_summary.company_name}
              </strong>
              .
            </p>

            <Alert variant="info">
              Khi chấp nhận, hệ thống sẽ <strong>tạm giữ chỗ</strong> đúng khối lượng này trên tin
              nguồn cung và khởi tạo thỏa thuận ở trạng thái <strong>chờ hai bên xác nhận</strong>.
              Thông tin liên hệ chỉ mở sau khi cả Nhà vườn và Thương nhân cùng bấm xác nhận thỏa
              thuận.
            </Alert>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={accepting}
                onClick={() => setAcceptTarget(null)}
              >
                Quay lại
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={accepting}
                onClick={() => void handleConfirmAccept()}
                data-testid="confirm-accept-proposal-modal-btn"
              >
                {accepting ? 'Đang xử lý...' : 'Chấp nhận & tạo thỏa thuận'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* =================================================================== */}
      {/* MODAL 3: REJECT PROPOSAL                                             */}
      {/* =================================================================== */}
      <Modal
        isOpen={rejectTarget !== null}
        onClose={() => !rejecting && setRejectTarget(null)}
        title="Từ chối đề nghị thu mua"
        size="md"
      >
        {rejectTarget && (
          <form onSubmit={handleSubmitReject} className="space-y-4 text-sm">
            <p className="text-[var(--color-text-secondary)]">
              Từ chối đề nghị{' '}
              <strong className="text-[var(--color-text-primary)]">
                {formatKgValue(rejectTarget.proposed_quantity_kg)}
              </strong>{' '}
              từ{' '}
              <strong className="text-[var(--color-text-primary)]">
                {rejectTarget.buyer_summary.company_name}
              </strong>
              . Khối lượng nguồn cung của bạn sẽ không bị ảnh hưởng.
            </p>

            <Textarea
              id="reject-proposal-reason"
              label="Lý do từ chối"
              required
              rows={3}
              value={rejectReason}
              onChange={(e) => {
                setRejectReason(e.target.value)
                if (rejectError) setRejectError(null)
              }}
              placeholder="Ví dụ: Giá đề xuất chưa phù hợp chi phí thu hoạch hoặc lịch bốc hàng chưa trùng ngày cắt trái..."
              error={rejectError ?? undefined}
            />

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={rejecting}
                onClick={() => setRejectTarget(null)}
              >
                Hủy bỏ
              </Button>
              <Button
                type="submit"
                variant="destructive"
                size="sm"
                disabled={rejecting}
                loading={rejecting}
                loadingText="Đang gửi..."
                data-testid="confirm-reject-proposal-modal-btn"
              >
                Xác nhận từ chối
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* =================================================================== */}
      {/* MODAL 4: AGREEMENT DETAIL                                            */}
      {/* =================================================================== */}
      <Modal
        isOpen={detailAgreement !== null}
        onClose={() => setDetailAgreement(null)}
        title="Chi tiết thỏa thuận thu mua"
        size="lg"
      >
        {detailAgreement && (
          <div className="space-y-4 text-sm">
            {loadingDetailAgreement && (
              <div className="text-xs text-[var(--color-text-muted)]">
                Đang tải dữ liệu thỏa thuận mới nhất...
              </div>
            )}
            {detailAgreementError && <Alert variant="error">{detailAgreementError}</Alert>}

            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--color-border-subtle)]">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                    {detailAgreement.code}
                  </span>
                  <span className="font-heading font-bold text-base text-[var(--color-text-primary)]">
                    {detailAgreement.agreed_crop_name} — {detailAgreement.agreed_variety}
                  </span>
                </div>
                <div className="text-xs text-[var(--color-text-muted)] mt-1">
                  Đơn vị thu mua:{' '}
                  <strong className="text-[var(--color-text-primary)]">
                    {detailAgreement.buyer_summary.company_name}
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

            {/* Confirmation timestamps */}
            <div className="p-3.5 rounded-[var(--radius-md,8px)] bg-slate-50 border border-[var(--color-border-subtle)] space-y-1.5 text-xs">
              <div className="font-semibold text-[var(--color-text-primary)]">
                Trạng thái xác nhận hai chiều
              </div>
              <div>
                Nhà vườn xác nhận:{' '}
                <strong>
                  {detailAgreement.farmer_confirmed_at
                    ? formatViDateTime(detailAgreement.farmer_confirmed_at)
                    : 'Chưa xác nhận'}
                </strong>
              </div>
              <div>
                Thương nhân xác nhận:{' '}
                <strong>
                  {detailAgreement.buyer_confirmed_at
                    ? formatViDateTime(detailAgreement.buyer_confirmed_at)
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
                    Nhà vườn báo hoàn tất:{' '}
                    <strong>
                      {detailAgreement.farmer_completed_at
                        ? formatViDateTime(detailAgreement.farmer_completed_at)
                        : 'Chưa xác nhận'}
                    </strong>
                  </div>
                  <div>
                    Thương nhân báo hoàn tất:{' '}
                    <strong>
                      {detailAgreement.buyer_completed_at
                        ? formatViDateTime(detailAgreement.buyer_completed_at)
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

            {/* Non-legal disclaimer from server (BR-047/BR-048) */}
            <p className="text-xs text-[var(--color-text-muted)] leading-relaxed bg-slate-50/60 border border-[var(--color-border-subtle)] rounded-[var(--radius-md,8px)] px-3.5 py-2.5">
              {detailAgreement.disclaimer}
            </p>

            {/* Footer actions */}
            <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-[var(--color-border-subtle)]">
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
                  Xem liên hệ thương nhân
                </Button>
              )}
              {detailAgreement.status === 'CONFIRMED' &&
                detailAgreement.farmer_completed_at === null && (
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
                detailAgreement.farmer_confirmed_at === null && (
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

      {/* =================================================================== */}
      {/* MODAL 5: CONFIRM AGREEMENT                                           */}
      {/* =================================================================== */}
      <Modal
        isOpen={confirmTarget !== null}
        onClose={() => !confirming && setConfirmTarget(null)}
        title="Xác nhận thỏa thuận thu mua"
        size="md"
      >
        {confirmTarget && (
          <div className="space-y-4 text-sm">
            <p className="text-[var(--color-text-secondary)] leading-relaxed">
              Xác nhận thỏa thuận <strong>{confirmTarget.code}</strong> cung ứng{' '}
              <strong>{formatKgValue(confirmTarget.agreed_quantity_kg)}</strong>{' '}
              {confirmTarget.agreed_crop_name} ({confirmTarget.agreed_variety}) với mức giá{' '}
              <strong>{confirmTarget.agreed_price}</strong> cho{' '}
              <strong>{confirmTarget.buyer_summary.company_name}</strong>.
            </p>

            <Alert variant="info">
              {confirmTarget.buyer_confirmed_at
                ? 'Thương nhân đã xác nhận trước đó. Khi bạn bấm xác nhận, thỏa thuận sẽ chuyển sang cam kết chính thức và mở quyền xem thông tin liên hệ cho cả hai bên.'
                : 'Sau khi bạn xác nhận, thỏa thuận sẽ chờ thương nhân xác nhận nốt. Khối lượng chỉ chuyển sang cam kết chính thức và mở thông tin liên hệ khi cả hai bên đã xác nhận.'}
            </Alert>

            <p className="text-xs text-[var(--color-text-muted)]">{confirmTarget.disclaimer}</p>

            <div className="flex items-center justify-end gap-2 pt-2">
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
                onClick={() => void handleSubmitConfirmAgreement()}
                data-testid="confirm-agreement-modal-btn"
              >
                {confirming ? 'Đang xác nhận...' : 'Xác nhận thỏa thuận'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* =================================================================== */}
      {/* MODAL 5B: DUAL-PARTY COMPLETE AGREEMENT                              */}
      {/* =================================================================== */}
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
              {completeTarget.agreed_crop_name} — {completeTarget.agreed_variety}) với{' '}
              <strong>{completeTarget.buyer_summary.company_name}</strong>.
            </p>

            <Alert variant="info">
              {completeTarget.buyer_completed_at
                ? 'Thương nhân đã xác nhận hoàn tất trước đó. Khi bạn bấm xác nhận, thỏa thuận sẽ chính thức chuyển sang trạng thái Hoàn tất (quyền xem liên hệ SĐT/Email thương nhân vẫn được giữ nguyên).'
                : 'Sau khi bạn xác nhận, hệ thống sẽ chờ thương nhân xác nhận hoàn tất nốt. Thỏa thuận chỉ chuyển sang Hoàn tất khi cả hai bên cùng xác nhận.'}
            </Alert>

            <div className="flex items-center justify-end gap-2 pt-2">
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
                onClick={() => void handleSubmitCompleteAgreement()}
                data-testid="farmer-complete-agreement-modal-btn"
              >
                {completing ? 'Đang xác nhận...' : 'Xác nhận hoàn tất'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* =================================================================== */}
      {/* MODAL 6: CANCEL PENDING AGREEMENT                                    */}
      {/* =================================================================== */}
      <Modal
        isOpen={cancelTarget !== null}
        onClose={() => !cancelling && setCancelTarget(null)}
        title="Hủy thỏa thuận chờ xác nhận"
        size="md"
      >
        {cancelTarget && (
          <form onSubmit={handleSubmitCancelAgreement} className="space-y-4 text-sm">
            <p className="text-[var(--color-text-secondary)] leading-relaxed">
              Hủy thỏa thuận <strong>{cancelTarget.code}</strong> (
              {formatKgValue(cancelTarget.agreed_quantity_kg)}). Hệ thống sẽ giải phóng toàn bộ khối
              lượng đang giữ chỗ trở lại phần khả dụng của tin nguồn cung.
            </p>

            <Textarea
              id="cancel-agreement-reason"
              label="Lý do hủy thỏa thuận"
              required
              rows={2}
              value={cancelReason}
              onChange={(e) => {
                setCancelReason(e.target.value)
                if (cancelError) setCancelError(null)
              }}
              placeholder="Ví dụ: Không thống nhất được thời gian bốc hàng hoặc thời tiết thay đổi..."
              error={cancelError ?? undefined}
            />

            <Textarea
              id="cancel-agreement-note"
              label="Ghi chú thêm (không bắt buộc)"
              rows={2}
              value={cancelNote}
              onChange={(e) => setCancelNote(e.target.value)}
              placeholder="Ghi chú bổ sung nếu cần trao đổi lại ở đợt thu hoạch sau..."
            />

            <div className="flex items-center justify-end gap-2 pt-2">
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
                variant="destructive"
                size="sm"
                disabled={cancelling}
                loading={cancelling}
                loadingText="Đang hủy..."
                data-testid="confirm-cancel-agreement-modal-btn"
              >
                Xác nhận hủy thỏa thuận
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* =================================================================== */}
      {/* MODAL 7: CONTROLLED BUYER CONTACT & ACCESS AUDIT LOGS                */}
      {/* =================================================================== */}
      <Modal
        isOpen={contactTarget !== null}
        onClose={() => setContactTarget(null)}
        title="Thông tin liên hệ thương nhân & Lịch sử truy cập"
        size="lg"
      >
        {contactTarget && (
          <div className="space-y-5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--color-border-subtle)]">
              <div>
                <div className="font-heading font-bold text-base text-[var(--color-text-primary)]">
                  {contactTarget.buyer_summary.company_name}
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

            {/* Contact Info Block */}
            {!contactTarget.can_access_contact ? (
              <Alert variant="warning" title="Chưa đủ điều kiện mở thông tin liên hệ">
                Thông tin liên hệ chỉ được hiển thị sau khi cả Nhà vườn và Thương nhân đều đã xác
                nhận thỏa thuận.
              </Alert>
            ) : loadingContact ? (
              <div className="space-y-2" aria-label="Đang mở thông tin liên hệ">
                <Skeleton variant="rectangular" className="h-20 w-full" />
              </div>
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
                data-testid="unlocked-buyer-contact-box"
                className="p-4 rounded-[var(--radius-md,8px)] bg-emerald-50/70 border border-emerald-200 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-emerald-900">
                    Thông tin liên hệ trực tiếp (đã ghi nhận lịch sử truy cập)
                  </div>
                  <span className="text-[11px] text-emerald-800">
                    Mở lúc {formatViDateTime(contactData.accessed_at)}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="bg-white rounded-[var(--radius-md,8px)] border border-emerald-200/80 p-3">
                    <div className="text-xs text-[var(--color-text-muted)]">Người đại diện</div>
                    <div className="font-semibold text-[var(--color-text-primary)] mt-0.5">
                      {contactData.contact_person}
                    </div>
                  </div>

                  <div className="bg-white rounded-[var(--radius-md,8px)] border border-emerald-200/80 p-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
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
                    {contactData.contact.phone && (
                      <button
                        type="button"
                        onClick={() => void handleCopyContact('phone', contactData.contact.phone!)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#E8F5EC] hover:bg-[#D7EEDF] text-xs font-semibold text-[#063D2C] transition-colors cursor-pointer shrink-0"
                      >
                        {copiedContactField === 'phone' ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#087F5B]" aria-hidden="true" />
                            <span>Đã chép</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 text-[#087F5B]" aria-hidden="true" />
                            <span>Sao chép</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  {contactData.contact.email && (
                    <div className="bg-white rounded-[var(--radius-md,8px)] border border-emerald-200/80 p-3 sm:col-span-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs text-[var(--color-text-muted)]">Email liên hệ</div>
                        <a
                          href={`mailto:${contactData.contact.email}`}
                          className="inline-flex items-center gap-1.5 font-medium text-emerald-800 hover:underline mt-0.5 break-all"
                        >
                          <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{contactData.contact.email}</span>
                        </a>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopyContact('email', contactData.contact.email!)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#E8F5EC] hover:bg-[#D7EEDF] text-xs font-semibold text-[#063D2C] transition-colors cursor-pointer shrink-0"
                      >
                        {copiedContactField === 'email' ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#087F5B]" aria-hidden="true" />
                            <span>Đã chép</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 text-[#087F5B]" aria-hidden="true" />
                            <span>Sao chép</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-[var(--radius-md,8px)] bg-slate-50 border border-[var(--color-border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs text-[var(--color-text-secondary)]">
                  Bấm nút bên cạnh để hiển thị số điện thoại liên hệ của thương nhân. Mỗi lần mở sẽ
                  được lưu vào lịch sử truy cập bên dưới.
                </div>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => void handleUnlockContactNow()}
                  icon={<Phone className="w-3.5 h-3.5" />}
                  className="shrink-0"
                >
                  Mở số liên hệ
                </Button>
              </div>
            )}

            {/* Contact Access Audit Logs */}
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
                  Chưa có lượt mở thông tin liên hệ nào được ghi nhận cho thỏa thuận này.
                </div>
              )}

              {!loadingLogs && !logsError && contactLogs.length > 0 && (
                <div
                  data-testid="contact-access-logs-list"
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

      {/* Withdraw Farmer Quote Modal */}
      <Modal
        isOpen={withdrawQuoteTarget !== null}
        onClose={() => !withdrawingQuote && setWithdrawQuoteTarget(null)}
        title="Rút báo giá đã gửi"
        size="md"
      >
        {withdrawQuoteTarget && (
          <form onSubmit={handleWithdrawFarmerQuote} className="space-y-4 text-sm">
            <p className="text-[var(--color-text-secondary)]">
              Bạn muốn rút báo giá{' '}
              <strong className="text-[var(--color-text-primary)]">
                {formatKgValue(withdrawQuoteTarget.proposed_quantity_kg)}
              </strong>{' '}
              ({withdrawQuoteTarget.proposed_price}) đã gửi tới{' '}
              <strong className="text-[var(--color-text-primary)]">
                {withdrawQuoteTarget.buyer_summary.company_name}
              </strong>
              ?
            </p>
            <Textarea
              id="farmer-withdraw-quote-reason"
              label="Lý do rút báo giá (không bắt buộc)"
              rows={2}
              value={withdrawQuoteReason}
              onChange={(e) => setWithdrawQuoteReason(e.target.value)}
              placeholder="Ví dụ: Điều chỉnh lịch thu hoạch hoặc đã bán tại vườn..."
              disabled={withdrawingQuote}
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={withdrawingQuote}
                onClick={() => setWithdrawQuoteTarget(null)}
              >
                Quay lại
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={withdrawingQuote}
                className="bg-red-600 hover:bg-red-700 border-red-600"
              >
                {withdrawingQuote ? 'Đang xử lý...' : 'Xác nhận rút báo giá'}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  )
}

export default FarmerProposalsPage
