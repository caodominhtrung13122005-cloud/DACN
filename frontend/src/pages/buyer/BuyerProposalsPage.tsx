import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  FileCheck2,
  Handshake,
  MapPin,
  Package,
  RefreshCw,
  Search,
  Sprout,
  Undo2,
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
  PROPOSAL_STATUS_DISPLAY,
  formatViDate,
  formatViDateTime,
  getListingStatusLabel,
  getPickupMethodLabel,
} from '../../features/farming/constants/farmerLabels'
import { normalizeVietnameseSearch } from '../../features/farming/utils/searchUtils'
import { connectionCoreService } from '../../services/api/connectionCoreService'
import { buyerDemandService } from '../../services/api/buyerDemandService'
import type { ApiPaginationMeta } from '../../features/farming/types/apiContract'
import type {
  ApiPurchaseProposal,
  ProposalInitiator,
  ProposalStatus,
} from '../../types/connectionCore'
import { formatKgValue, parseApiValidationError } from '../../utils/apiError'

function getHttpStatus(err: unknown): number | null {
  if (typeof err === 'object' && err !== null && 'response' in err) {
    const resp = (err as { response?: { status?: number } }).response
    if (typeof resp?.status === 'number') return resp.status
  }
  return null
}

function resolveProposalCropSlug(cropName?: string | null): string | null {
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

function getProposalNextStepBanner(proposal: ApiPurchaseProposal): {
  tone: 'amber' | 'emerald' | 'slate'
  text: string
} {
  const isFarmerQuote = proposal.initiated_by === 'FARMER'
  switch (proposal.status) {
    case 'PENDING':
      return {
        tone: 'amber',
        text: isFarmerQuote
          ? 'Nhà vườn vừa gửi báo giá — Hãy xem xét và chọn Chấp nhận hoặc Từ chối.'
          : 'Đang chờ nhà vườn phản hồi — Bạn có thể xem chi tiết hoặc rút đề nghị nếu thay đổi kế hoạch.',
      }
    case 'ACCEPTED':
      return {
        tone: 'emerald',
        text: proposal.agreement_summary
          ? isFarmerQuote
            ? 'Bạn đã chấp nhận báo giá — Mở thỏa thuận để hai bên xác nhận cam kết.'
            : 'Nhà vườn đã chấp nhận — Mở thỏa thuận để hoàn tất xác nhận hai chiều và kết nối.'
          : isFarmerQuote
            ? 'Bạn đã chấp nhận báo giá của nhà vườn.'
            : 'Nhà vườn đã chấp nhận đề nghị thu mua của bạn.',
      }
    case 'REJECTED':
      return {
        tone: 'slate',
        text: isFarmerQuote
          ? 'Bạn đã từ chối báo giá này từ nhà vườn.'
          : 'Nhà vườn chưa thể đáp ứng đề nghị này.',
      }
    case 'WITHDRAWN':
      return {
        tone: 'slate',
        text: isFarmerQuote ? 'Nhà vườn đã rút báo giá này.' : 'Bạn đã rút đề nghị thu mua này.',
      }
    case 'EXPIRED':
      return {
        tone: 'slate',
        text: 'Đề nghị đã hết hiệu lực do nguồn cung đóng hoặc thay đổi.',
      }
  }
}

export function BuyerProposalsPage() {
  const navigate = useNavigate()

  const [statusFilter, setStatusFilter] = useState<ProposalStatus | 'ALL'>('ALL')
  const [directionFilter, setDirectionFilter] = useState<ProposalInitiator | 'ALL'>('ALL')
  const [proposals, setProposals] = useState<ApiPurchaseProposal[]>([])
  const [proposalsPage, setProposalsPage] = useState<number>(1)
  const [proposalsMeta, setProposalsMeta] = useState<ApiPaginationMeta | null>(null)
  const [loading, setLoading] = useState<boolean>(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [banner, setBanner] = useState<{
    variant: 'success' | 'error' | 'warning'
    title?: string
    text: string
  } | null>(null)

  // Detail Modal
  const [detailProposal, setDetailProposal] = useState<ApiPurchaseProposal | null>(null)
  const [loadingDetail, setLoadingDetail] = useState<boolean>(false)
  const [detailError, setDetailError] = useState<string | null>(null)

  // Withdraw Modal (BUYER-initiated)
  const [withdrawTarget, setWithdrawTarget] = useState<ApiPurchaseProposal | null>(null)
  const [withdrawReason, setWithdrawReason] = useState<string>('')
  const [withdrawing, setWithdrawing] = useState<boolean>(false)

  // Accept / Reject Farmer Quote Modals (FARMER-initiated)
  const [acceptTarget, setAcceptTarget] = useState<ApiPurchaseProposal | null>(null)
  const [accepting, setAccepting] = useState<boolean>(false)
  const [rejectTarget, setRejectTarget] = useState<ApiPurchaseProposal | null>(null)
  const [rejectReason, setRejectReason] = useState<string>('')
  const [rejectError, setRejectError] = useState<string | null>(null)
  const [rejecting, setRejecting] = useState<boolean>(false)

  // KPI Summary (Figma 35:1196)
  const [proposalKpi, setProposalKpi] = useState({ total: 0, pending: 0, accepted: 0 })

  const reqSeqRef = useRef(0)

  const [kpiLoaded, setKpiLoaded] = useState(false)

  const loadProposalKpi = useCallback(async () => {
    try {
      const dash = await buyerDemandService.getBuyerDashboard()
      if (dash?.proposals) {
        setProposalKpi({
          total: dash.proposals.total,
          pending: dash.proposals.pending,
          accepted: dash.proposals.accepted,
        })
      }
    } catch {
      // Keep last known KPI summary
    } finally {
      setKpiLoaded(true)
    }
  }, [])

  const fetchProposals = useCallback(
    async (
      filter: ProposalStatus | 'ALL',
      pageNum: number = 1,
      dirFilter: ProposalInitiator | 'ALL' = 'ALL',
    ) => {
      const reqId = reqSeqRef.current + 1
      reqSeqRef.current = reqId
      setLoading(true)
      setLoadError(null)

      try {
        const res = await connectionCoreService.getBuyerProposals({
          status: filter,
          initiated_by: dirFilter,
          page: pageNum,
          per_page: 20,
        })
        if (reqSeqRef.current !== reqId) return
        setProposals(res.data ?? [])
        setProposalsMeta(res.meta ?? null)
      } catch (err) {
        if (reqSeqRef.current !== reqId) return
        const parsed = parseApiValidationError(
          err,
          'Không thể tải danh sách đề nghị và báo giá. Vui lòng thử lại.',
        )
        setLoadError(parsed.message)
      } finally {
        if (reqSeqRef.current === reqId) {
          setLoading(false)
        }
      }
    },
    [],
  )

  useEffect(() => {
    void Promise.resolve().then(() => loadProposalKpi())
  }, [loadProposalKpi])

  useEffect(() => {
    void Promise.resolve().then(() => fetchProposals(statusFilter, proposalsPage, directionFilter))
  }, [fetchProposals, statusFilter, proposalsPage, directionFilter])

  const handleConfirmAcceptQuote = async () => {
    if (!acceptTarget || accepting) return
    setAccepting(true)
    setBanner(null)
    try {
      const res = await connectionCoreService.acceptBuyerProposal(acceptTarget.id)
      setAcceptTarget(null)
      setDetailProposal(null)
      setBanner({
        variant: 'success',
        text:
          res.message ||
          'Đã chấp nhận báo giá và khởi tạo thỏa thuận thu mua chờ hai bên xác nhận.',
      })
      await Promise.all([
        fetchProposals(statusFilter, proposalsPage, directionFilter),
        loadProposalKpi(),
      ])
    } catch (err) {
      const status = getHttpStatus(err)
      const parsed = parseApiValidationError(
        err,
        'Không thể chấp nhận báo giá lúc này. Vui lòng tải lại dữ liệu.',
      )
      setAcceptTarget(null)
      setBanner({
        variant: status === 409 ? 'warning' : 'error',
        title: status === 409 ? 'Sản lượng hoặc trạng thái đã thay đổi' : 'Không thể chấp nhận báo giá',
        text: parsed.message,
      })
      await Promise.all([
        fetchProposals(statusFilter, proposalsPage, directionFilter),
        loadProposalKpi(),
      ])
    } finally {
      setAccepting(false)
    }
  }

  const handleSubmitRejectQuote = async (e: FormEvent) => {
    e.preventDefault()
    if (!rejectTarget || rejecting) return
    if (rejectReason.trim().length < 3) {
      setRejectError('Vui lòng nhập lý do từ chối tối thiểu 3 ký tự.')
      return
    }
    setRejecting(true)
    setRejectError(null)
    setBanner(null)
    try {
      const res = await connectionCoreService.rejectBuyerProposal(
        rejectTarget.id,
        rejectReason.trim(),
      )
      setRejectTarget(null)
      setRejectReason('')
      setDetailProposal(null)
      setBanner({ variant: 'success', text: res.message || 'Đã từ chối báo giá của nhà vườn.' })
      await Promise.all([
        fetchProposals(statusFilter, proposalsPage, directionFilter),
        loadProposalKpi(),
      ])
    } catch (err) {
      const parsed = parseApiValidationError(err, 'Không thể từ chối báo giá lúc này.')
      setRejectError(parsed.message)
    } finally {
      setRejecting(false)
    }
  }

  const handleOpenDetail = async (proposal: ApiPurchaseProposal) => {
    setDetailProposal(proposal)
    setDetailError(null)
    setLoadingDetail(true)
    try {
      const fresh = await connectionCoreService.getBuyerProposal(proposal.id)
      setDetailProposal(fresh)
    } catch (err) {
      const parsed = parseApiValidationError(err, 'Không thể tải chi tiết đề nghị thu mua.')
      setDetailError(parsed.message)
    } finally {
      setLoadingDetail(false)
    }
  }

  const handleOpenWithdraw = (proposal: ApiPurchaseProposal) => {
    setWithdrawTarget(proposal)
    setWithdrawReason('')
  }

  const handleSubmitWithdraw = async (e: FormEvent) => {
    e.preventDefault()
    if (!withdrawTarget || withdrawing) return

    setWithdrawing(true)
    setBanner(null)
    try {
      const res = await connectionCoreService.withdrawBuyerProposal(
        withdrawTarget.id,
        withdrawReason.trim() || undefined,
      )
      setWithdrawTarget(null)
      setDetailProposal(null)
      setBanner({
        variant: 'success',
        text: res.message || 'Đã rút đề nghị thu mua thành công.',
      })
      await Promise.all([fetchProposals(statusFilter, proposalsPage), loadProposalKpi()])
    } catch (err) {
      const status = getHttpStatus(err)
      const parsed = parseApiValidationError(
        err,
        'Không thể rút đề nghị lúc này. Vui lòng tải lại dữ liệu.',
      )
      setWithdrawTarget(null)
      setBanner({
        variant: status === 409 ? 'warning' : 'error',
        title: status === 409 ? 'Trạng thái đề nghị đã thay đổi' : 'Không thể rút đề nghị',
        text: parsed.message,
      })
      await Promise.all([fetchProposals(statusFilter, proposalsPage), loadProposalKpi()])
    } finally {
      setWithdrawing(false)
    }
  }

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-7 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#DFE7E2] pb-5">
        <div>
          <h1 className="font-heading text-[28px] sm:text-[30px] font-bold text-[#063D2C] tracking-tight leading-tight">
            Đề nghị &amp; Báo giá thu mua
          </h1>
          <p className="text-sm text-[#52645C] mt-1">
            Quản lý đề nghị đã gửi tới nhà vườn và tiếp nhận báo giá chủ động cho nhu cầu thu mua của bạn.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-center shrink-0">
          <PortalRefreshButton
            onClick={() => void Promise.all([fetchProposals(statusFilter, proposalsPage), loadProposalKpi()])}
            loading={loading}
          />
          <Link to="/buyer/supply">
            <Button
              variant="primary"
              size="sm"
              icon={<Search className="w-4 h-4" />}
              className="rounded-xl h-10 px-4 whitespace-nowrap"
            >
              Tìm nguồn cung để gửi đề nghị
            </Button>
          </Link>
        </div>
      </div>

      {/* 3 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <PortalKpiCard
          label="Tổng đề nghị đã gửi"
          value={proposalKpi.total}
          icon={<Handshake className="w-5 h-5" />}
          loading={!kpiLoaded}
        />
        <PortalKpiCard
          label="Đang chờ nhà vườn phản hồi"
          value={proposalKpi.pending}
          icon={<Clock className="w-5 h-5" />}
          tone={proposalKpi.pending > 0 ? 'warning' : 'default'}
          loading={!kpiLoaded}
        />
        <PortalKpiCard
          label="Đã được chấp nhận"
          value={proposalKpi.accepted}
          icon={<FileCheck2 className="w-5 h-5" />}
          loading={!kpiLoaded}
        />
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
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="w-full sm:w-56">
            <Select
              id="buyer-proposal-direction-filter"
              aria-label="Lọc theo chiều kết nối"
              value={directionFilter}
              onChange={(e) => {
                setDirectionFilter(e.target.value as ProposalInitiator | 'ALL')
                setProposalsPage(1)
              }}
            >
              <option value="ALL">Tất cả chiều kết nối</option>
              <option value="FARMER">Báo giá từ nhà vườn</option>
              <option value="BUYER">Đề nghị tôi đã gửi</option>
            </Select>
          </div>
          <div className="w-full sm:w-56">
            <Select
              id="buyer-proposal-status-filter"
              aria-label="Lọc theo trạng thái đề nghị"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as ProposalStatus | 'ALL')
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
        <div className="text-xs text-slate-500 tabular-nums shrink-0">
          Hiển thị <strong className="text-[#063D2C]">{proposals.length}</strong> đề nghị / báo giá
        </div>
      </div>

      {/* Loading */}
      {loading && (
        <div className="space-y-3" aria-label="Đang tải danh sách đề nghị">
          <Skeleton variant="rectangular" className="h-36 w-full" />
          <Skeleton variant="rectangular" className="h-36 w-full" />
        </div>
      )}

      {/* Error */}
      {!loading && loadError && (
        <Alert variant="error" title="Không tải được danh sách đề nghị">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>{loadError}</span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void fetchProposals(statusFilter)}
              icon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Thử lại
            </Button>
          </div>
        </Alert>
      )}

      {/* Empty */}
      {!loading && !loadError && proposals.length === 0 && (
        <Card className="rounded-2xl border-slate-200/90">
          <CardContent className="p-8 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#E8F5EC] text-[#087F5B] flex items-center justify-center mx-auto">
              <Handshake className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="font-heading text-base font-bold text-[#063D2C]">
                {statusFilter === 'ALL'
                  ? 'Bạn chưa gửi đề nghị thu mua nào'
                  : 'Không có đề nghị nào ở trạng thái đã chọn'}
              </h2>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                {statusFilter === 'ALL'
                  ? 'Hãy chọn nguồn cung phù hợp tại mục Khám phá nguồn cung để gửi đề nghị thu mua trực tiếp đến nhà vườn.'
                  : 'Thử chuyển bộ lọc sang "Tất cả trạng thái đề nghị" để xem toàn bộ lịch sử.'}
              </p>
            </div>
            <div className="pt-1">
              {statusFilter === 'ALL' ? (
                <Link to="/buyer/supply">
                  <Button variant="primary" size="sm" icon={<Search className="w-3.5 h-3.5" />}>
                    Khám phá nguồn cung
                  </Button>
                </Link>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setStatusFilter('ALL')}
                >
                  Xem tất cả đề nghị
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Status-First 1-Column Proposal Cards */}
      {!loading && !loadError && proposals.length > 0 && (
        <div data-testid="buyer-proposals-list" className="space-y-3.5">
          {proposals.map((proposal) => {
            const isFarmerQuote = proposal.initiated_by === 'FARMER'
            const statusMeta = PROPOSAL_STATUS_DISPLAY[proposal.status] ?? {
              label: proposal.status,
              variant: 'neutral' as BadgeVariant,
            }
            const listing = proposal.listing_summary
            const cropTitle = [listing?.crop_name, listing?.variety].filter(Boolean).join(' — ')
            const cropSlug = resolveProposalCropSlug(listing?.crop_name)
            const nextStep = getProposalNextStepBanner(proposal)

            return (
              <Card
                key={proposal.id}
                data-testid={`buyer-proposal-card-${proposal.id}`}
                className={`rounded-2xl shadow-[0_1px_4px_rgba(15,23,42,0.03)] overflow-hidden transition-colors duration-150 ${
                  proposal.status === 'PENDING'
                    ? 'border-amber-300/90'
                    : proposal.status === 'ACCEPTED'
                      ? 'border-[#B7DFC4]'
                      : 'border-slate-200/90'
                }`}
              >
                {/* Status & Next-Step Cue Bar (answers: Status? Waiting on whom? Next action?) */}
                <div
                  className={`px-4 sm:px-5 py-2 border-b text-xs flex flex-wrap items-center justify-between gap-2 ${
                    nextStep.tone === 'amber'
                      ? 'bg-amber-50/75 border-amber-200/70 text-amber-950'
                      : nextStep.tone === 'emerald'
                        ? 'bg-[#E8F5EC]/75 border-[#CBEAD5] text-[#063D2C]'
                        : 'bg-slate-50/90 border-slate-200/70 text-slate-600'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <Badge variant={isFarmerQuote ? 'info' : 'neutral'} size="sm">
                      {isFarmerQuote ? 'Báo giá từ nhà vườn' : 'Đề nghị bạn đã gửi'}
                    </Badge>
                    <Badge variant={statusMeta.variant} size="sm">
                      {statusMeta.label}
                    </Badge>
                    <span className="font-medium leading-snug">{nextStep.text}</span>
                  </div>
                  {proposal.created_at && (
                    <span className="inline-flex items-center gap-1 text-[11px] opacity-80 shrink-0 tabular-nums">
                      <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>Gửi lúc {formatViDateTime(proposal.created_at)}</span>
                    </span>
                  )}
                </div>

                <CardContent className="p-4 sm:p-5 space-y-3.5">
                  {/* Top Content Row: Identity + Action Priority */}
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
                          {cropTitle || 'Đề nghị thu mua nông sản'}
                        </h2>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                          <span className="font-semibold text-slate-700">
                            {proposal.farmer_summary.farm_name}
                          </span>
                          {listing?.code && (
                            <Link
                              to={`/buyer/supply/${listing.id}`}
                              className="inline-flex items-center gap-1 text-[#087F5B] hover:underline font-mono font-medium"
                            >
                              <Package className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>Tin {listing.code}</span>
                            </Link>
                          )}
                          {proposal.buyer_demand_summary && (
                            <span className="text-[#063D2C] font-medium">
                              Cho nhu cầu {proposal.buyer_demand_summary.code}:{' '}
                              {proposal.buyer_demand_summary.title}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Prioritized Next Actions */}
                    <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
                      {proposal.agreement_summary && (
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          onClick={() =>
                            navigate(`/buyer/agreements?agreement_id=${proposal.agreement_summary!.id}`)
                          }
                          icon={<FileCheck2 className="w-3.5 h-3.5" />}
                          className="min-h-[38px] px-3.5 rounded-xl"
                        >
                          Mở thỏa thuận
                        </Button>
                      )}

                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => void handleOpenDetail(proposal)}
                        icon={<Eye className="w-3.5 h-3.5" />}
                        className="min-h-[38px] px-3 rounded-xl"
                      >
                        Chi tiết
                      </Button>

                      {proposal.status === 'PENDING' && isFarmerQuote && (
                        <>
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            disabled={!proposal.can_accept_now}
                            onClick={() => setAcceptTarget(proposal)}
                            icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                            className="min-h-[38px] px-3.5 rounded-xl"
                            data-testid={`buyer-accept-quote-btn-${proposal.id}`}
                          >
                            Chấp nhận
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setRejectTarget(proposal)
                              setRejectReason('')
                              setRejectError(null)
                            }}
                            icon={<XCircle className="w-3.5 h-3.5 text-red-600" />}
                            className="min-h-[38px] px-3 rounded-xl text-red-700 border-red-200 hover:bg-red-50"
                            data-testid={`buyer-reject-quote-btn-${proposal.id}`}
                          >
                            Từ chối
                          </Button>
                        </>
                      )}

                      {proposal.status === 'PENDING' && !isFarmerQuote && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => handleOpenWithdraw(proposal)}
                          icon={<Undo2 className="w-3.5 h-3.5 text-red-600" />}
                          className="min-h-[38px] px-3 rounded-xl text-red-700 border-red-200 hover:bg-red-50"
                          data-testid={`withdraw-proposal-btn-${proposal.id}`}
                        >
                          Rút đề nghị
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Single Compact Metrics Band (replaces 4 heavy boxed cards) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 rounded-xl bg-[#FAFAF7] border border-slate-200/80 px-4 py-3 text-xs sm:text-sm">
                    <div>
                      <div className="text-[11px] font-medium text-slate-500">Khối lượng đề nghị</div>
                      <div className="font-heading text-base font-extrabold text-[#063D2C] tabular-nums mt-0.5">
                        {formatKgValue(proposal.proposed_quantity_kg)}
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] font-medium text-slate-500">Giá đề xuất</div>
                      <div className="font-heading text-base font-bold text-[#063D2C] mt-0.5">
                        {proposal.proposed_price}
                        {isPureNumericPriceWithoutUnit(proposal.proposed_price) && (
                          <span className="font-sans text-xs font-medium text-amber-700 ml-1">
                            (chưa ghi đơn vị)
                          </span>
                        )}
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] font-medium text-slate-500">Ngày &amp; hình thức nhận</div>
                      <div className="font-semibold text-[#063D2C] tabular-nums mt-0.5">
                        {formatViDate(proposal.pickup_date)} ·{' '}
                        <span className="font-medium text-slate-600">
                          {getPickupMethodLabel(proposal.pickup_method)}
                        </span>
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
                        {(Number(listing.reserved_quantity_kg || 0) > 0 ||
                          Number(listing.committed_quantity_kg || 0) > 0) && (
                          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                            Giữ chỗ {formatKgValue(listing.reserved_quantity_kg)} · Cam kết{' '}
                            {formatKgValue(listing.committed_quantity_kg)}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {proposal.decision_reason && (
                    <div className="text-xs text-slate-700 bg-slate-50 border border-slate-200/80 rounded-xl px-3.5 py-2.5">
                      <span className="font-semibold text-[#063D2C]">
                        {proposal.status === 'REJECTED'
                          ? 'Lý do nhà vườn từ chối: '
                          : proposal.status === 'WITHDRAWN'
                            ? 'Lý do rút đề nghị: '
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

      {!loading && !loadError && proposalsMeta && proposalsMeta.last_page > 1 && (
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

      {/* Proposal Detail Modal */}
      <Modal
        isOpen={detailProposal !== null}
        onClose={() => setDetailProposal(null)}
        title="Chi tiết đề nghị thu mua"
        size="lg"
      >
        {detailProposal && (
          <div className="space-y-4 text-sm">
            {loadingDetail && (
              <div className="text-xs text-[var(--color-text-muted)]">Đang cập nhật dữ liệu...</div>
            )}
            {detailError && <Alert variant="error">{detailError}</Alert>}

            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--color-border-subtle)]">
              <div>
                <div className="font-heading font-bold text-base text-[var(--color-text-primary)]">
                  {[detailProposal.listing_summary?.crop_name, detailProposal.listing_summary?.variety]
                    .filter(Boolean)
                    .join(' — ') || 'Đề nghị thu mua'}
                </div>
                <div className="text-xs text-[var(--color-text-muted)] mt-0.5">
                  Nhà vườn:{' '}
                  <strong className="text-[var(--color-text-primary)]">
                    {detailProposal.farmer_summary.farm_name}
                  </strong>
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
                  {isPureNumericPriceWithoutUnit(detailProposal.proposed_price) && (
                    <span className="text-xs font-medium text-amber-700 ml-1">(chưa ghi đơn vị)</span>
                  )}
                </div>
              </div>
              <div className="p-3 rounded-[var(--radius-md,8px)] bg-slate-50 border border-[var(--color-border-subtle)]">
                <div className="text-xs text-[var(--color-text-muted)]">Ngày nhận hàng</div>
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
              <div className="p-3 rounded-[var(--radius-md,8px)] bg-white border border-[var(--color-border-subtle)]">
                <div className="text-xs font-semibold text-[var(--color-text-muted)] mb-1">
                  Ghi chú đã gửi
                </div>
                <p className="text-sm text-[var(--color-text-primary)] whitespace-pre-line">
                  {detailProposal.note}
                </p>
              </div>
            )}

            {detailProposal.listing_summary && (
              <div className="p-3.5 rounded-[var(--radius-md,8px)] bg-emerald-50/40 border border-emerald-200/70 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-emerald-900">
                    Tin nguồn cung ({detailProposal.listing_summary.code})
                  </span>
                  <span className="text-emerald-800 font-medium">
                    {getListingStatusLabel(detailProposal.listing_summary.status)}
                  </span>
                </div>
                <div className="text-[var(--color-text-muted)] inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  <span>
                    {[
                      detailProposal.listing_summary.location?.commune_name,
                      detailProposal.listing_summary.location?.province_name,
                    ]
                      .filter(Boolean)
                      .join(', ') || 'Nam Bộ'}
                  </span>
                </div>
              </div>
            )}

            {detailProposal.decision_reason && (
              <Alert variant="info" title="Phản hồi trạng thái">
                {detailProposal.decision_reason}
              </Alert>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-[var(--color-border-subtle)]">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setDetailProposal(null)}
              >
                Đóng
              </Button>
              {detailProposal.status === 'PENDING' && detailProposal.initiated_by !== 'FARMER' && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="text-red-700 border-red-200 hover:bg-red-50"
                  onClick={() => {
                    const target = detailProposal
                    setDetailProposal(null)
                    handleOpenWithdraw(target)
                  }}
                >
                  Rút đề nghị
                </Button>
              )}
              {detailProposal.status === 'PENDING' && detailProposal.initiated_by === 'FARMER' && (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="text-red-700 border-red-200 hover:bg-red-50"
                    onClick={() => {
                      const target = detailProposal
                      setDetailProposal(null)
                      setRejectTarget(target)
                      setRejectReason('')
                      setRejectError(null)
                    }}
                  >
                    Từ chối báo giá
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
                    Chấp nhận báo giá
                  </Button>
                </>
              )}
              {detailProposal.agreement_summary && (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setDetailProposal(null)
                    navigate('/buyer/agreements')
                  }}
                >
                  Mở thỏa thuận
                </Button>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Accept Farmer Quote Confirmation Modal */}
      <Modal
        isOpen={acceptTarget !== null}
        onClose={() => !accepting && setAcceptTarget(null)}
        title="Chấp nhận báo giá từ nhà vườn"
        size="md"
      >
        {acceptTarget && (
          <div className="space-y-4 text-sm">
            <p className="text-[var(--color-text-secondary)]">
              Bạn xác nhận chấp nhận báo giá{' '}
              <strong className="text-[var(--color-text-primary)]">
                {formatKgValue(acceptTarget.proposed_quantity_kg)}
              </strong>{' '}
              với giá{' '}
              <strong className="text-[var(--color-text-primary)]">
                {acceptTarget.proposed_price}
              </strong>{' '}
              từ{' '}
              <strong className="text-[var(--color-text-primary)]">
                {acceptTarget.farmer_summary.farm_name}
              </strong>
              ? Hệ thống sẽ tạm giữ sản lượng tương ứng và khởi tạo thỏa thuận chờ cả hai bên xác
              nhận cam kết.
            </p>
            <div className="flex justify-end gap-2 pt-2">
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
                onClick={() => void handleConfirmAcceptQuote()}
                data-testid="confirm-buyer-accept-quote-btn"
              >
                {accepting ? 'Đang xử lý...' : 'Xác nhận chấp nhận'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Reject Farmer Quote Modal */}
      <Modal
        isOpen={rejectTarget !== null}
        onClose={() => !rejecting && setRejectTarget(null)}
        title="Từ chối báo giá từ nhà vườn"
        size="md"
      >
        {rejectTarget && (
          <form onSubmit={handleSubmitRejectQuote} className="space-y-4 text-sm">
            <p className="text-[var(--color-text-secondary)]">
              Vui lòng nêu lý do từ chối báo giá{' '}
              <strong className="text-[var(--color-text-primary)]">
                {formatKgValue(rejectTarget.proposed_quantity_kg)}
              </strong>{' '}
              từ{' '}
              <strong className="text-[var(--color-text-primary)]">
                {rejectTarget.farmer_summary.farm_name}
              </strong>
              :
            </p>
            <Textarea
              id="buyer-reject-quote-reason"
              label="Lý do từ chối"
              rows={3}
              value={rejectReason}
              onChange={(e) => {
                setRejectReason(e.target.value)
                setRejectError(null)
              }}
              error={rejectError ?? undefined}
              placeholder="Ví dụ: Giá chào cao hơn ngân sách hoặc lịch giao hàng chưa phù hợp..."
              required
              disabled={rejecting}
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={rejecting}
                onClick={() => setRejectTarget(null)}
              >
                Quay lại
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={rejecting}
                className="bg-red-600 hover:bg-red-700 border-red-600"
                data-testid="confirm-buyer-reject-quote-btn"
              >
                {rejecting ? 'Đang xử lý...' : 'Xác nhận từ chối'}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Withdraw Proposal Modal */}
      <Modal
        isOpen={withdrawTarget !== null}
        onClose={() => !withdrawing && setWithdrawTarget(null)}
        title="Rút đề nghị thu mua"
        size="md"
      >
        {withdrawTarget && (
          <form onSubmit={handleSubmitWithdraw} className="space-y-4 text-sm">
            <p className="text-[var(--color-text-secondary)]">
              Bạn muốn rút đề nghị{' '}
              <strong className="text-[var(--color-text-primary)]">
                {formatKgValue(withdrawTarget.proposed_quantity_kg)}
              </strong>{' '}
              đã gửi tới{' '}
              <strong className="text-[var(--color-text-primary)]">
                {withdrawTarget.farmer_summary.farm_name}
              </strong>
              ? Sau khi rút, đề nghị sẽ chuyển sang trạng thái đã rút và nhà vườn không thể chấp
              nhận lại.
            </p>

            <Textarea
              id="withdraw-proposal-reason"
              label="Lý do rút đề nghị (không bắt buộc)"
              rows={2}
              value={withdrawReason}
              onChange={(e) => setWithdrawReason(e.target.value)}
              placeholder="Ví dụ: Điều chỉnh kế hoạch thu mua hoặc thay đổi lịch vận chuyển..."
              disabled={withdrawing}
            />

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={withdrawing}
                onClick={() => setWithdrawTarget(null)}
              >
                Quay lại
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={withdrawing}
                className="bg-red-600 hover:bg-red-700 border-red-600"
                data-testid="confirm-withdraw-modal-btn"
              >
                {withdrawing ? 'Đang xử lý...' : 'Xác nhận rút đề nghị'}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  )
}

export default BuyerProposalsPage
