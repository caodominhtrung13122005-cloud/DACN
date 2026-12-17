import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CheckCircle2, Clock, RotateCcw, RotateCw, Search } from 'lucide-react'
import { Alert, Button, Modal, Skeleton } from '../../components/ui'
import { adminPortalService } from '../../services/api/adminPortalService'
import { formatKgValue, parseApiValidationError } from '../../utils/apiError'
import { formatViDate } from '../../features/farming/constants/farmerLabels'
import { formatAdminDateTime, type AdminDashboardData } from '../../types/adminPortal'
import type {
  AgreementStatus,
  ApiProcurementAgreement,
  ApiPurchaseProposal,
  ProposalStatus,
} from '../../types/connectionCore'

const PROPOSAL_STATUS_META: Record<ProposalStatus, { label: string; color: string }> = {
  PENDING: { label: 'Chờ nông dân phản hồi', color: 'text-[#A36509]' },
  ACCEPTED: { label: 'Đã chấp nhận', color: 'text-[#087F5B]' },
  REJECTED: { label: 'Đã từ chối', color: 'text-[#A52D30]' },
  WITHDRAWN: { label: 'Thương nhân đã rút', color: 'text-[#52645C]' },
  EXPIRED: { label: 'Hết hiệu lực', color: 'text-[#52645C]' },
}

const AGREEMENT_STATUS_META: Record<AgreementStatus, { label: string; color: string }> = {
  PENDING_CONFIRMATION: { label: 'Chờ xác nhận hai bên', color: 'text-[#A36509]' },
  CONFIRMED: { label: 'Đang hoạt động', color: 'text-[#087F5B]' },
  COMPLETED: { label: 'Đã hoàn tất', color: 'text-[#063D2C]' },
  CANCELLED: { label: 'Đã hủy', color: 'text-[#A52D30]' },
}

const PICKUP_METHOD_LABEL: Record<string, string> = {
  AT_FARM: 'Thu mua tại vườn',
  AT_COLLECTION_POINT: 'Giao tại điểm tập kết',
  NEGOTIABLE: 'Thỏa thuận địa điểm',
}

function isPureNumericPrice(value: string | null | undefined): boolean {
  if (!value) return false
  return /^\d+([.,]\d+)?$/.test(value.trim())
}

function renderPriceWithUnitHint(price: string | null | undefined) {
  if (!price || !price.trim()) {
    return <span className="text-[#52645C]">Thỏa thuận</span>
  }
  return (
    <>
      <span>{price}</span>
      {isPureNumericPrice(price) && (
        <span className="text-[#A36509] font-medium ml-1 text-[12px]">(chưa ghi đơn vị)</span>
      )}
    </>
  )
}

function PartyStatusBadge({ label, done }: { label: string; done: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[8px] text-[12px] font-medium ${
        done ? 'bg-[#E6F3EB] text-[#063D2C]' : 'bg-[#F5F7F6] text-[#52645C]'
      }`}
    >
      {done ? (
        <CheckCircle2 className="w-3.5 h-3.5 text-[#087F5B] shrink-0" aria-hidden="true" />
      ) : (
        <Clock className="w-3.5 h-3.5 text-[#52645C] shrink-0" aria-hidden="true" />
      )}
      <span>
        {label}: {done ? 'Đã xác nhận' : 'Chưa'}
      </span>
    </span>
  )
}

const VALID_PROPOSAL_STATUSES = new Set<ProposalStatus | 'ALL'>([
  'ALL',
  'PENDING',
  'ACCEPTED',
  'REJECTED',
  'WITHDRAWN',
  'EXPIRED',
])
const VALID_AGREEMENT_STATUSES = new Set<AgreementStatus | 'ALL'>([
  'ALL',
  'PENDING_CONFIRMATION',
  'CONFIRMED',
  'COMPLETED',
  'CANCELLED',
])

export function AdminConnectionsPage() {
  const [searchParams] = useSearchParams()
  const activeTab = searchParams.get('tab') === 'agreements' ? 'agreements' : 'proposals'
  const urlStatusParam = (searchParams.get('status') || '').toUpperCase()

  const [connSummary, setConnSummary] = useState<AdminDashboardData['connections'] | null>(null)
  const [searchInput, setSearchInput] = useState('')
  const [appliedQuery, setAppliedQuery] = useState('')

  // Proposals state
  const [proposalStatus, setProposalStatus] = useState<ProposalStatus | 'ALL'>(() =>
    activeTab === 'proposals' && VALID_PROPOSAL_STATUSES.has(urlStatusParam as ProposalStatus)
      ? (urlStatusParam as ProposalStatus)
      : 'ALL',
  )
  const [proposals, setProposals] = useState<ApiPurchaseProposal[]>([])
  const [loadingProposals, setLoadingProposals] = useState(true)
  const [proposalsError, setProposalsError] = useState<string | null>(null)
  const [proposalPage, setProposalPage] = useState(1)
  const [proposalMeta, setProposalMeta] = useState({ current_page: 1, last_page: 1, total: 0 })
  const proposalSeqRef = useRef(0)

  // Agreements state
  const [agreementStatus, setAgreementStatus] = useState<AgreementStatus | 'ALL'>(() =>
    activeTab === 'agreements' && VALID_AGREEMENT_STATUSES.has(urlStatusParam as AgreementStatus)
      ? (urlStatusParam as AgreementStatus)
      : 'ALL',
  )
  const [agreements, setAgreements] = useState<ApiProcurementAgreement[]>([])
  const [loadingAgreements, setLoadingAgreements] = useState(false)
  const [agreementsError, setAgreementsError] = useState<string | null>(null)
  const [agreementPage, setAgreementPage] = useState(1)
  const [agreementMeta, setAgreementMeta] = useState({ current_page: 1, last_page: 1, total: 0 })
  const agreementSeqRef = useRef(0)
  const prevTabRef = useRef(activeTab)

  // Reset search when switching between Proposals & Agreements tabs and sync URL ?status= deep links
  useEffect(() => {
    const tabChanged = prevTabRef.current !== activeTab
    prevTabRef.current = activeTab
    void Promise.resolve().then(() => {
      if (tabChanged) {
        setSearchInput('')
        setAppliedQuery('')
        setProposalPage(1)
        setAgreementPage(1)
      }
      if (urlStatusParam) {
        if (activeTab === 'proposals' && VALID_PROPOSAL_STATUSES.has(urlStatusParam as ProposalStatus)) {
          setProposalStatus(urlStatusParam as ProposalStatus)
          setProposalPage(1)
        } else if (
          activeTab === 'agreements' &&
          VALID_AGREEMENT_STATUSES.has(urlStatusParam as AgreementStatus)
        ) {
          setAgreementStatus(urlStatusParam as AgreementStatus)
          setAgreementPage(1)
        }
      }
    })
  }, [activeTab, urlStatusParam])

  // Modals 10 & 11: Read-only Detail Modals (Figma 11:605 & 11:622)
  const [detailProposal, setDetailProposal] = useState<ApiPurchaseProposal | null>(null)
  const [detailAgreement, setDetailAgreement] = useState<ApiProcurementAgreement | null>(null)

  const fetchSummary = useCallback(async () => {
    try {
      const dash = await adminPortalService.getDashboard()
      setConnSummary(dash.connections)
    } catch {
      // Non-blocking KPI fetch
    }
  }, [])

  const fetchProposals = useCallback(async () => {
    const seq = ++proposalSeqRef.current
    try {
      setLoadingProposals(true)
      setProposalsError(null)
      const res = await adminPortalService.getProposals({
        status: proposalStatus,
        q: appliedQuery,
        page: proposalPage,
        per_page: 25,
      })
      if (seq !== proposalSeqRef.current) return
      setProposals(res.data || [])
      setProposalMeta({
        current_page: res.meta?.current_page ?? proposalPage,
        last_page: res.meta?.last_page ?? 1,
        total: res.meta?.total ?? (res.data?.length || 0),
      })
    } catch (err) {
      if (seq !== proposalSeqRef.current) return
      setProposalsError(
        parseApiValidationError(err, 'Không thể tải danh sách đề nghị thu mua.').message,
      )
    } finally {
      if (seq === proposalSeqRef.current) {
        setLoadingProposals(false)
      }
    }
  }, [proposalStatus, appliedQuery, proposalPage])

  const fetchAgreements = useCallback(async () => {
    const seq = ++agreementSeqRef.current
    try {
      setLoadingAgreements(true)
      setAgreementsError(null)
      const res = await adminPortalService.getAgreements({
        status: agreementStatus,
        q: appliedQuery,
        page: agreementPage,
        per_page: 25,
      })
      if (seq !== agreementSeqRef.current) return
      setAgreements(res.data || [])
      setAgreementMeta({
        current_page: res.meta?.current_page ?? agreementPage,
        last_page: res.meta?.last_page ?? 1,
        total: res.meta?.total ?? (res.data?.length || 0),
      })
    } catch (err) {
      if (seq !== agreementSeqRef.current) return
      setAgreementsError(
        parseApiValidationError(err, 'Không thể tải danh sách thỏa thuận cam kết.').message,
      )
    } finally {
      if (seq === agreementSeqRef.current) {
        setLoadingAgreements(false)
      }
    }
  }, [agreementStatus, appliedQuery, agreementPage])

  useEffect(() => {
    void Promise.resolve().then(() => fetchSummary())
  }, [fetchSummary])

  useEffect(() => {
    if (activeTab === 'proposals') {
      void Promise.resolve().then(() => fetchProposals())
    }
  }, [activeTab, fetchProposals])

  useEffect(() => {
    if (activeTab === 'agreements') {
      void Promise.resolve().then(() => fetchAgreements())
    }
  }, [activeTab, fetchAgreements])

  const handleRefresh = () => {
    void fetchSummary()
    if (activeTab === 'proposals') void fetchProposals()
    else void fetchAgreements()
  }

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault()
    setProposalPage(1)
    setAgreementPage(1)
    setAppliedQuery(searchInput.trim())
  }

  const hasActiveFilters =
    searchInput.trim() !== '' ||
    appliedQuery !== '' ||
    (activeTab === 'proposals' ? proposalStatus !== 'ALL' : agreementStatus !== 'ALL')

  const handleResetFilters = () => {
    setSearchInput('')
    setAppliedQuery('')
    if (activeTab === 'proposals') {
      setProposalStatus('ALL')
      setProposalPage(1)
    } else {
      setAgreementStatus('ALL')
      setAgreementPage(1)
    }
  }

  const activeLoading = activeTab === 'proposals' ? loadingProposals : loadingAgreements

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-7 space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-[28px] sm:text-[30px] font-bold font-heading text-[#063D2C] tracking-tight leading-tight">
          {activeTab === 'proposals' ? 'Đề nghị thu mua' : 'Thỏa thuận cam kết'}
        </h1>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={activeLoading}
          className="self-start sm:self-auto h-[42px] inline-flex items-center justify-center gap-2 px-4 rounded-[12px] bg-white border border-[#DFE7E2] text-[14px] font-semibold text-[#063D2C] hover:bg-[#F5F7F6] hover:border-[#087F5B]/40 transition-colors cursor-pointer disabled:opacity-60"
        >
          <RotateCw
            className={`w-4 h-4 ${activeLoading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>Làm mới</span>
        </button>
      </div>

      {/* KPI Cards */}
      {activeTab === 'proposals' ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-[920px]">
          <button
            type="button"
            onClick={() => {
              setProposalStatus('PENDING')
              setProposalPage(1)
            }}
            className={`text-left flex flex-col justify-between rounded-[12px] bg-white border p-5 min-h-[136px] transition-colors cursor-pointer ${
              proposalStatus === 'PENDING'
                ? 'border-[#087F5B] ring-1 ring-[#087F5B]/15'
                : 'border-[#E1E7E3] hover:border-[#087F5B]/60'
            }`}
          >
            <span className="text-[15px] font-medium text-[#52645C]">Chờ phản hồi</span>
            <div className="font-heading text-[38px] font-bold text-[#063D2C] tabular-nums leading-none my-2">
              {connSummary ? connSummary.proposals_pending : '—'}
            </div>
            <span className="text-[13px] text-[#52645C]">Đang chờ nhà vườn phản hồi</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setProposalStatus('ACCEPTED')
              setProposalPage(1)
            }}
            className={`text-left flex flex-col justify-between rounded-[12px] bg-white border p-5 min-h-[136px] transition-colors cursor-pointer ${
              proposalStatus === 'ACCEPTED'
                ? 'border-[#087F5B] ring-1 ring-[#087F5B]/15'
                : 'border-[#E1E7E3] hover:border-[#087F5B]/60'
            }`}
          >
            <span className="text-[15px] font-medium text-[#52645C]">Đã chấp nhận</span>
            <div className="font-heading text-[38px] font-bold text-[#063D2C] tabular-nums leading-none my-2">
              {connSummary ? connSummary.proposals_accepted : '—'}
            </div>
            <span className="text-[13px] text-[#52645C]">Đã thống nhất nguyên tắc</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setProposalStatus('ALL')
              setProposalPage(1)
            }}
            className={`text-left flex flex-col justify-between rounded-[12px] bg-white border p-5 min-h-[136px] transition-colors cursor-pointer ${
              proposalStatus === 'ALL'
                ? 'border-[#087F5B] ring-1 ring-[#087F5B]/15'
                : 'border-[#E1E7E3] hover:border-[#087F5B]/60'
            }`}
          >
            <span className="text-[15px] font-medium text-[#52645C]">Tổng đề nghị</span>
            <div className="font-heading text-[38px] font-bold text-[#063D2C] tabular-nums leading-none my-2">
              {connSummary ? connSummary.proposals_total : '—'}
            </div>
            <span className="text-[13px] text-[#52645C]">Toàn bộ đề nghị trên hệ thống</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={() => {
              setAgreementStatus('CONFIRMED')
              setAgreementPage(1)
            }}
            className={`text-left flex flex-col justify-between rounded-[12px] bg-white border p-5 min-h-[136px] transition-colors cursor-pointer ${
              agreementStatus === 'CONFIRMED'
                ? 'border-[#087F5B] ring-1 ring-[#087F5B]/15'
                : 'border-[#E1E7E3] hover:border-[#087F5B]/60'
            }`}
          >
            <span className="text-[15px] font-medium text-[#52645C]">Đang hoạt động</span>
            <div className="font-heading text-[38px] font-bold text-[#063D2C] tabular-nums leading-none my-2">
              {connSummary ? connSummary.agreements_active : '—'}
            </div>
            <span className="text-[13px] text-[#52645C]">Chờ xác nhận hoặc đã cam kết</span>
          </button>

          <div className="flex flex-col justify-between rounded-[12px] bg-white border border-[#E1E7E3] p-5 min-h-[136px]">
            <span className="text-[15px] font-medium text-[#52645C]">Khối lượng cam kết</span>
            <div className="font-heading text-[30px] sm:text-[34px] font-bold text-[#063D2C] tabular-nums leading-none my-2">
              {connSummary ? formatKgValue(connSummary.total_committed_quantity_kg) : '—'}
            </div>
            <span className="text-[13px] text-[#52645C]">Tổng sản lượng đã xác nhận 2 phía</span>
          </div>

          <button
            type="button"
            onClick={() => {
              setAgreementStatus('COMPLETED')
              setAgreementPage(1)
            }}
            className={`text-left flex flex-col justify-between rounded-[12px] bg-white border p-5 min-h-[136px] transition-colors cursor-pointer ${
              agreementStatus === 'COMPLETED'
                ? 'border-[#087F5B] ring-1 ring-[#087F5B]/15'
                : 'border-[#E1E7E3] hover:border-[#087F5B]/60'
            }`}
          >
            <span className="text-[15px] font-medium text-[#52645C]">Hoàn tất</span>
            <div className="font-heading text-[38px] font-bold text-[#063D2C] tabular-nums leading-none my-2">
              {connSummary ? connSummary.agreements_completed : '—'}
            </div>
            <span className="text-[13px] text-[#52645C]">Đã giao nhận hoàn tất 2 phía</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setAgreementStatus('CANCELLED')
              setAgreementPage(1)
            }}
            className={`text-left flex flex-col justify-between rounded-[12px] bg-white border p-5 min-h-[136px] transition-colors cursor-pointer ${
              agreementStatus === 'CANCELLED'
                ? 'border-[#087F5B] ring-1 ring-[#087F5B]/15'
                : 'border-[#E1E7E3] hover:border-[#087F5B]/60'
            }`}
          >
            <span className="text-[15px] font-medium text-[#52645C]">Đã hủy</span>
            <div className="font-heading text-[38px] font-bold text-[#063D2C] tabular-nums leading-none my-2">
              {connSummary ? connSummary.agreements_cancelled : '—'}
            </div>
            <span className="text-[13px] text-[#52645C]">Đã hủy trước khi hoàn tất</span>
          </button>
        </div>
      )}

      {/* Inline Search + Status Filter Bar */}
      <form
        onSubmit={handleSearchSubmit}
        className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
      >
        <div className="relative flex-1 max-w-[620px]">
          <Search
            className="w-4 h-4 text-[#52645C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={
              activeTab === 'proposals'
                ? 'Tìm mã tin, nông sản hoặc đơn vị…'
                : 'Tìm mã thỏa thuận hoặc nông sản…'
            }
            aria-label="Tìm kiếm kết nối"
            className="w-full h-[44px] pl-10 pr-3.5 rounded-[12px] bg-white border border-[#DFE7E2] text-[14px] text-[#172B24] placeholder:text-[#52645C] focus:outline-none focus:border-[#087F5B]"
          />
        </div>

        {activeTab === 'proposals' ? (
          <select
            value={proposalStatus}
            aria-label="Lọc trạng thái đề nghị"
            onChange={(e) => {
              setProposalStatus(e.target.value as ProposalStatus | 'ALL')
              setProposalPage(1)
            }}
            className="h-[44px] sm:w-[240px] px-3.5 rounded-[12px] bg-white border border-[#DFE7E2] text-[14px] text-[#172B24] focus:outline-none focus:border-[#087F5B]"
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="PENDING">Chờ nông dân phản hồi</option>
            <option value="ACCEPTED">Đã chấp nhận</option>
            <option value="REJECTED">Đã từ chối</option>
            <option value="WITHDRAWN">Thương nhân đã rút</option>
            <option value="EXPIRED">Hết hiệu lực</option>
          </select>
        ) : (
          <select
            value={agreementStatus}
            aria-label="Lọc trạng thái thỏa thuận"
            onChange={(e) => {
              setAgreementStatus(e.target.value as AgreementStatus | 'ALL')
              setAgreementPage(1)
            }}
            className="h-[44px] sm:w-[240px] px-3.5 rounded-[12px] bg-white border border-[#DFE7E2] text-[14px] text-[#172B24] focus:outline-none focus:border-[#087F5B]"
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="PENDING_CONFIRMATION">Chờ xác nhận hai bên</option>
            <option value="CONFIRMED">Đang hoạt động</option>
            <option value="COMPLETED">Đã hoàn tất</option>
            <option value="CANCELLED">Đã hủy</option>
          </select>
        )}

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="submit"
            className="h-[44px] px-5 rounded-[12px] bg-[#087F5B] hover:bg-[#063D2C] text-white text-[14px] font-semibold transition-colors cursor-pointer"
          >
            Tìm kiếm
          </button>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              title="Xóa bộ lọc"
              aria-label="Xóa bộ lọc"
              className="h-[44px] px-3.5 rounded-[12px] bg-white border border-[#DFE7E2] text-[#52645C] hover:text-[#063D2C] inline-flex items-center justify-center cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </form>

      {/* ================================================================== */}
      {/* VIEW 1: PROPOSALS (Figma 08 · 7:480)                               */}
      {/* ================================================================== */}
      {activeTab === 'proposals' && (
        <div className="space-y-4">
          {proposalsError && (
            <Alert variant="error">
              <div className="flex items-center justify-between gap-2 text-[13.5px]">
                <span>{proposalsError}</span>
                <Button size="sm" variant="secondary" onClick={fetchProposals}>
                  Thử lại
                </Button>
              </div>
            </Alert>
          )}

          {loadingProposals ? (
            <div className="space-y-4">
              <Skeleton variant="rectangular" height={176} />
              <Skeleton variant="rectangular" height={176} />
            </div>
          ) : proposals.length === 0 && !proposalsError ? (
            <div className="rounded-[12px] border border-[#DFE7E2] bg-white py-12 px-6 text-center space-y-3">
              <div className="w-11 h-11 rounded-[12px] bg-[#E6F3EB] text-[#087F5B] font-bold text-[22px] inline-flex items-center justify-center">
                0
              </div>
              <h2 className="text-[18px] font-semibold text-[#172B24]">
                Không có đề nghị thu mua phù hợp
              </h2>
              {hasActiveFilters && (
                <div>
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="h-[40px] px-4 rounded-[12px] bg-white border border-[#DFE7E2] text-[14px] font-semibold text-[#063D2C] hover:bg-[#F5F7F6] cursor-pointer"
                  >
                    Xóa bộ lọc
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {proposals.map((p) => {
                const isFarmerQuote = p.initiated_by === 'FARMER'
                const statusMeta =
                  p.status === 'PENDING'
                    ? {
                        label: isFarmerQuote ? 'Chờ thương nhân phản hồi' : 'Chờ nông dân phản hồi',
                        color: 'text-[#A36509]',
                      }
                    : p.status === 'WITHDRAWN'
                      ? {
                          label: isFarmerQuote ? 'Nhà vườn đã rút' : 'Thương nhân đã rút',
                          color: 'text-[#52645C]',
                        }
                      : (PROPOSAL_STATUS_META[p.status] ?? {
                          label: p.status,
                          color: 'text-[#52645C]',
                        })
                const title = p.listing_summary?.crop_name
                  ? `${p.listing_summary.crop_name}${
                      p.listing_summary.variety ? ` (${p.listing_summary.variety})` : ''
                    }`
                  : `Nguồn cung #${p.listing_id}`

                return (
                  <article
                    key={p.id}
                    onClick={() => setDetailProposal(p)}
                    className="rounded-[12px] border border-[#DFE7E2] hover:border-[#087F5B]/50 bg-white p-5 space-y-4 transition-colors cursor-pointer"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-heading font-semibold text-[20px] sm:text-[22px] text-[#063D2C] leading-snug">
                            {title}
                          </h2>
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-semibold ${
                              isFarmerQuote
                                ? 'bg-[#E6F3EB] text-[#063D2C]'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {isFarmerQuote ? 'Nhà vườn báo giá' : 'Thương nhân đề nghị'}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[14px] mt-1">
                          <span className={`font-medium ${statusMeta.color}`}>
                            {statusMeta.label}
                          </span>
                          <span className="text-[#DFE7E2]">·</span>
                          <span className="font-mono text-[13px] text-[#52645C]">
                            {p.listing_summary?.code ?? `Tin #${p.listing_id}`}
                          </span>
                          {p.buyer_demand_summary && (
                            <>
                              <span className="text-[#DFE7E2]">·</span>
                              <span className="font-mono text-[13px] text-[#087F5B]">
                                Nhu cầu {p.buyer_demand_summary.code}
                              </span>
                            </>
                          )}
                          {p.agreement_summary && (
                            <>
                              <span className="text-[#DFE7E2]">·</span>
                              <span className="text-[13px] text-[#087F5B] font-medium">
                                Thỏa thuận {p.agreement_summary.code}
                              </span>
                            </>
                          )}
                        </div>
                        <div className="text-[14px] text-[#52645C] mt-1">
                          {isFarmerQuote
                            ? `${p.farmer_summary.farm_name} báo giá → ${p.buyer_summary.company_name}`
                            : `${p.buyer_summary.company_name} đề nghị → ${p.farmer_summary.farm_name}`}
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-[13px] text-[#52645C] tabular-nums">
                          {formatAdminDateTime(p.created_at)}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setDetailProposal(p)
                          }}
                          className="text-[14px] font-semibold text-[#087F5B] hover:text-[#063D2C] cursor-pointer"
                        >
                          Chi tiết
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-[#DFE7E2]/80">
                      <div>
                        <span className="text-[13px] text-[#52645C] block">Khối lượng</span>
                        <strong className="font-heading text-[20px] font-semibold text-[#063D2C] tabular-nums mt-0.5 block">
                          {formatKgValue(p.proposed_quantity_kg)}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[13px] text-[#52645C] block">Giá đề nghị</span>
                        <div className="text-[18px] font-semibold text-[#172B24] mt-0.5">
                          {renderPriceWithUnitHint(p.proposed_price)}
                        </div>
                      </div>
                      <div>
                        <span className="text-[13px] text-[#52645C] block">Dự kiến nhận hàng</span>
                        <strong className="text-[18px] font-semibold text-[#172B24] tabular-nums mt-0.5 block">
                          {formatViDate(p.pickup_date)}
                        </strong>
                        <span className="text-[12.5px] text-[#52645C]">
                          {PICKUP_METHOD_LABEL[p.pickup_method] ?? p.pickup_method}
                        </span>
                      </div>
                    </div>
                  </article>
                )
              })}

              {proposalMeta.last_page > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 rounded-[12px] border border-[#DFE7E2] bg-white text-[13px] text-[#52645C]">
                  <span className="tabular-nums">
                    Trang {proposalMeta.current_page} / {proposalMeta.last_page} (
                    {proposalMeta.total} đề nghị)
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={proposalPage <= 1 || loadingProposals}
                      onClick={() => setProposalPage((p) => Math.max(1, p - 1))}
                    >
                      Trang trước
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={proposalPage >= proposalMeta.last_page || loadingProposals}
                      onClick={() => setProposalPage((p) => Math.min(proposalMeta.last_page, p + 1))}
                    >
                      Trang sau
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          <p className="text-[14px] font-medium text-[#52645C]">
            Chế độ chỉ xem · Không hiển thị thông tin liên hệ riêng tư của hai bên.
          </p>
        </div>
      )}

      {/* ================================================================== */}
      {/* VIEW 2: AGREEMENTS (Figma 09 · 7:556)                              */}
      {/* ================================================================== */}
      {activeTab === 'agreements' && (
        <div className="space-y-4">
          {agreementsError && (
            <Alert variant="error">
              <div className="flex items-center justify-between gap-2 text-[13.5px]">
                <span>{agreementsError}</span>
                <Button size="sm" variant="secondary" onClick={fetchAgreements}>
                  Thử lại
                </Button>
              </div>
            </Alert>
          )}

          {loadingAgreements ? (
            <div className="space-y-4">
              <Skeleton variant="rectangular" height={176} />
              <Skeleton variant="rectangular" height={176} />
            </div>
          ) : agreements.length === 0 && !agreementsError ? (
            <div className="rounded-[12px] border border-[#DFE7E2] bg-white py-12 px-6 text-center space-y-3">
              <div className="w-11 h-11 rounded-[12px] bg-[#E6F3EB] text-[#087F5B] font-bold text-[22px] inline-flex items-center justify-center">
                0
              </div>
              <h2 className="text-[18px] font-semibold text-[#172B24]">
                Không có thỏa thuận cam kết phù hợp
              </h2>
              {hasActiveFilters && (
                <div>
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="h-[40px] px-4 rounded-[12px] bg-white border border-[#DFE7E2] text-[14px] font-semibold text-[#063D2C] hover:bg-[#F5F7F6] cursor-pointer"
                  >
                    Xóa bộ lọc
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {agreements.map((a) => {
                const statusMeta = AGREEMENT_STATUS_META[a.status] ?? {
                  label: a.status,
                  color: 'text-[#52645C]',
                }
                const confirmedCount =
                  (a.farmer_confirmed_at ? 1 : 0) + (a.buyer_confirmed_at ? 1 : 0)
                const completedCount =
                  (a.farmer_completed_at ? 1 : 0) + (a.buyer_completed_at ? 1 : 0)

                return (
                  <article
                    key={a.id}
                    onClick={() => setDetailAgreement(a)}
                    className="rounded-[12px] border border-[#DFE7E2] hover:border-[#087F5B]/50 bg-white p-5 space-y-4 transition-colors cursor-pointer"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                      <div>
                        <h2 className="font-heading font-semibold text-[20px] text-[#063D2C] leading-snug">
                          {a.agreed_crop_name}
                          {a.agreed_variety ? ` (${a.agreed_variety})` : ''}
                        </h2>
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[14px] mt-1">
                          <span className={`font-medium ${statusMeta.color}`}>
                            {statusMeta.label}
                          </span>
                          <span className="text-[#DFE7E2]">·</span>
                          <span className="font-mono text-[13px] text-[#52645C]">{a.code}</span>
                          <span className="text-[#DFE7E2]">·</span>
                          <span className="text-[13.5px] text-[#52645C]">
                            {a.farmer_summary.farm_name} ↔ {a.buyer_summary.company_name}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-[13px] text-[#52645C] tabular-nums">
                          {formatAdminDateTime(a.created_at)}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setDetailAgreement(a)
                          }}
                          className="text-[14px] font-semibold text-[#087F5B] hover:text-[#063D2C] cursor-pointer"
                        >
                          Chi tiết
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-[#DFE7E2]/80">
                      <div>
                        <span className="text-[13px] text-[#52645C] block">Khối lượng cam kết</span>
                        <strong className="font-heading text-[22px] font-bold text-[#063D2C] tabular-nums mt-0.5 block">
                          {formatKgValue(a.agreed_quantity_kg)}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[13px] text-[#52645C] block">
                          Xác nhận thỏa thuận
                        </span>
                        <strong className="text-[17px] font-semibold text-[#172B24] mt-0.5 block">
                          {confirmedCount === 2
                            ? 'Hai bên đã xác nhận'
                            : `Đã xác nhận: ${confirmedCount}/2`}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[13px] text-[#52645C] block">Hoàn tất giao nhận</span>
                        <strong className="text-[17px] font-semibold text-[#172B24] mt-0.5 block">
                          {a.status === 'COMPLETED' || completedCount === 2
                            ? 'Đã hoàn tất'
                            : completedCount === 1
                              ? '1 bên đã xác nhận giao nhận'
                              : 'Chưa hoàn tất'}
                        </strong>
                      </div>
                    </div>
                  </article>
                )
              })}

              {agreementMeta.last_page > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 rounded-[12px] border border-[#DFE7E2] bg-white text-[13px] text-[#52645C]">
                  <span className="tabular-nums">
                    Trang {agreementMeta.current_page} / {agreementMeta.last_page} (
                    {agreementMeta.total} thỏa thuận)
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={agreementPage <= 1 || loadingAgreements}
                      onClick={() => setAgreementPage((p) => Math.max(1, p - 1))}
                    >
                      Trang trước
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={agreementPage >= agreementMeta.last_page || loadingAgreements}
                      onClick={() =>
                        setAgreementPage((p) => Math.min(agreementMeta.last_page, p + 1))
                      }
                    >
                      Trang sau
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          <p className="text-[14px] font-medium text-[#52645C]">
            Chế độ chỉ xem · Quản trị viên không can thiệp thỏa thuận và không mở liên hệ riêng tư.
          </p>
        </div>
      )}

      {/* Modal 10: Chi tiết đề nghị thu mua (Figma 11:605) */}
      <Modal
        isOpen={detailProposal !== null}
        onClose={() => setDetailProposal(null)}
        title="Chi tiết đề nghị thu mua"
        size="md"
      >
        {detailProposal && (
          <div className="space-y-4 text-[14px]">
            <div>
              <h3 className="text-[20px] font-semibold text-[#063D2C]">
                {detailProposal.listing_summary?.crop_name
                  ? `${detailProposal.listing_summary.crop_name}${
                      detailProposal.listing_summary.variety
                        ? ` (${detailProposal.listing_summary.variety})`
                        : ''
                    }`
                  : `Nguồn cung #${detailProposal.listing_id}`}
              </h3>
              <p className="text-[13px] text-[#52645C] mt-0.5">
                {detailProposal.farmer_summary.farm_name} →{' '}
                {detailProposal.buyer_summary.company_name}
              </p>
            </div>

            <div className="divide-y divide-[#DFE7E2] border-y border-[#DFE7E2]">
              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[#52645C]">Trạng thái</span>
                <span
                  className={`font-semibold ${
                    PROPOSAL_STATUS_META[detailProposal.status]?.color ?? 'text-[#172B24]'
                  }`}
                >
                  {PROPOSAL_STATUS_META[detailProposal.status]?.label ?? detailProposal.status}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[#52645C]">Khối lượng</span>
                <span className="font-semibold text-[#063D2C] tabular-nums">
                  {formatKgValue(detailProposal.proposed_quantity_kg)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[#52645C]">Giá đề nghị</span>
                <span className="font-semibold text-[#172B24]">
                  {renderPriceWithUnitHint(detailProposal.proposed_price)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[#52645C]">Ngày nhận hàng</span>
                <span className="font-medium text-[#172B24] tabular-nums">
                  {formatViDate(detailProposal.pickup_date)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[#52645C]">Phương thức giao nhận</span>
                <span className="font-medium text-[#172B24]">
                  {PICKUP_METHOD_LABEL[detailProposal.pickup_method] ??
                    detailProposal.pickup_method}
                </span>
              </div>
              {detailProposal.listing_summary?.code && (
                <div className="flex items-center justify-between gap-4 py-3">
                  <span className="text-[#52645C]">Mã tin nguồn cung</span>
                  <span className="font-mono text-[#172B24]">
                    {detailProposal.listing_summary.code}
                  </span>
                </div>
              )}
            </div>

            {(detailProposal.decision_reason || detailProposal.expired_reason) && (
              <div className="text-[13.5px] bg-[#F5F7F6] border border-[#DFE7E2] rounded-[10px] p-3.5 text-[#52645C]">
                <strong className="text-[#172B24]">Ghi chú trạng thái:</strong>{' '}
                {detailProposal.decision_reason || detailProposal.expired_reason}
              </div>
            )}

            <p className="text-[13px] font-medium text-[#52645C]">
              Chỉ xem · Không hiển thị liên hệ riêng tư
            </p>

            <div className="flex justify-end pt-2 border-t border-[#DFE7E2]">
              <Button variant="secondary" size="sm" onClick={() => setDetailProposal(null)}>
                Đóng
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal 11: Chi tiết thỏa thuận cam kết (Figma 11:622) */}
      <Modal
        isOpen={detailAgreement !== null}
        onClose={() => setDetailAgreement(null)}
        title="Chi tiết thỏa thuận cam kết"
        size="md"
      >
        {detailAgreement && (
          <div className="space-y-4 text-[14px]">
            <div>
              <div className="text-[12.5px] font-mono text-[#52645C]">{detailAgreement.code}</div>
              <h3 className="text-[20px] font-semibold text-[#063D2C] mt-0.5">
                {detailAgreement.agreed_crop_name}
                {detailAgreement.agreed_variety ? ` (${detailAgreement.agreed_variety})` : ''}
              </h3>
              <p className="text-[13px] text-[#52645C] mt-0.5">
                {detailAgreement.farmer_summary.farm_name} ↔{' '}
                {detailAgreement.buyer_summary.company_name}
              </p>
            </div>

            <div className="divide-y divide-[#DFE7E2] border-y border-[#DFE7E2]">
              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[#52645C]">Trạng thái</span>
                <span
                  className={`font-semibold ${
                    AGREEMENT_STATUS_META[detailAgreement.status]?.color ?? 'text-[#172B24]'
                  }`}
                >
                  {AGREEMENT_STATUS_META[detailAgreement.status]?.label ?? detailAgreement.status}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[#52645C]">Khối lượng cam kết</span>
                <span className="font-semibold text-[#063D2C] tabular-nums">
                  {formatKgValue(detailAgreement.agreed_quantity_kg)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[#52645C]">Giá thỏa thuận</span>
                <span className="font-semibold text-[#172B24]">
                  {renderPriceWithUnitHint(detailAgreement.agreed_price)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[#52645C]">Ngày giao dự kiến</span>
                <span className="font-medium text-[#172B24] tabular-nums">
                  {formatViDate(detailAgreement.agreed_pickup_date)}
                </span>
              </div>
              <div className="py-3 space-y-2">
                <span className="text-[#52645C] block">Xác nhận thỏa thuận</span>
                <div className="flex flex-wrap items-center gap-2">
                  <PartyStatusBadge
                    label="Nông dân"
                    done={Boolean(detailAgreement.farmer_confirmed_at)}
                  />
                  <PartyStatusBadge
                    label="Thương nhân"
                    done={Boolean(detailAgreement.buyer_confirmed_at)}
                  />
                </div>
              </div>
              <div className="py-3 space-y-2">
                <span className="text-[#52645C] block">Giao nhận</span>
                <div className="flex flex-wrap items-center gap-2">
                  <PartyStatusBadge
                    label="Nông dân"
                    done={Boolean(detailAgreement.farmer_completed_at)}
                  />
                  <PartyStatusBadge
                    label="Thương nhân"
                    done={Boolean(detailAgreement.buyer_completed_at)}
                  />
                </div>
              </div>
            </div>

            {detailAgreement.cancellation_reason && (
              <div className="text-[13.5px] text-[#A52D30] bg-red-50/70 border border-red-200 rounded-[10px] p-3.5">
                <strong>Lý do hủy:</strong> {detailAgreement.cancellation_reason}
                {detailAgreement.cancellation_note ? ` — ${detailAgreement.cancellation_note}` : ''}
              </div>
            )}

            <p className="text-[13px] font-medium text-[#52645C]">
              Quản trị viên chỉ xem, không chỉnh sửa thỏa thuận
            </p>

            <div className="flex justify-end pt-2 border-t border-[#DFE7E2]">
              <Button variant="secondary" size="sm" onClick={() => setDetailAgreement(null)}>
                Đóng
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}

export default AdminConnectionsPage
