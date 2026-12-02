import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Calendar,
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
  PROPOSAL_STATUS_DISPLAY,
  formatViDate,
  formatViDateTime,
  getListingStatusLabel,
  getPickupMethodLabel,
} from '../../features/farming/constants/farmerLabels'
import { connectionCoreService } from '../../services/api/connectionCoreService'
import type { ApiPaginationMeta } from '../../features/farming/types/apiContract'
import type { ApiPurchaseProposal, ProposalStatus } from '../../types/connectionCore'
import { formatKgValue, parseApiValidationError } from '../../utils/apiError'

function getHttpStatus(err: unknown): number | null {
  if (typeof err === 'object' && err !== null && 'response' in err) {
    const resp = (err as { response?: { status?: number } }).response
    if (typeof resp?.status === 'number') return resp.status
  }
  return null
}

export function BuyerProposalsPage() {
  const navigate = useNavigate()

  const [statusFilter, setStatusFilter] = useState<ProposalStatus | 'ALL'>('ALL')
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

  // Withdraw Modal
  const [withdrawTarget, setWithdrawTarget] = useState<ApiPurchaseProposal | null>(null)
  const [withdrawReason, setWithdrawReason] = useState<string>('')
  const [withdrawing, setWithdrawing] = useState<boolean>(false)

  const reqSeqRef = useRef(0)

  const fetchProposals = useCallback(async (filter: ProposalStatus | 'ALL', pageNum: number = 1) => {
    const reqId = reqSeqRef.current + 1
    reqSeqRef.current = reqId
    setLoading(true)
    setLoadError(null)

    try {
      const res = await connectionCoreService.getBuyerProposals({
        status: filter,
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
        'Không thể tải danh sách đề nghị thu mua đã gửi. Vui lòng thử lại.',
      )
      setLoadError(parsed.message)
    } finally {
      if (reqSeqRef.current === reqId) {
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    void Promise.resolve().then(() => fetchProposals(statusFilter, proposalsPage))
  }, [fetchProposals, statusFilter, proposalsPage])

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
      await fetchProposals(statusFilter)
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
      await fetchProposals(statusFilter)
    } finally {
      setWithdrawing(false)
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[var(--color-border-subtle)] pb-5">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[var(--color-text-primary)] tracking-tight">
            Đề nghị thu mua đã gửi
          </h1>
          <p className="text-sm text-[var(--color-text-muted)] mt-1">
            Theo dõi phản hồi từ nhà vườn và chuyển sang xác nhận thỏa thuận khi được chấp nhận.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-center shrink-0">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void fetchProposals(statusFilter)}
            disabled={loading}
            icon={<RefreshCw className="w-4 h-4" />}
          >
            Làm mới
          </Button>
          <Link to="/buyer/supply">
            <Button variant="primary" size="sm" icon={<Search className="w-4 h-4" />}>
              Tìm nguồn cung để gửi đề nghị
            </Button>
          </Link>
        </div>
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

      {/* Filter Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="w-full sm:w-64">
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
            <option value="WITHDRAWN">Thương nhân đã rút</option>
            <option value="EXPIRED">Đã hết hiệu lực</option>
          </Select>
        </div>
        <div className="text-xs text-[var(--color-text-muted)]">
          Hiển thị {proposals.length} đề nghị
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
        <Card>
          <CardContent className="p-8 text-center space-y-3">
            <div className="w-11 h-11 rounded-full bg-emerald-50 text-[var(--color-brand-primary)] flex items-center justify-center mx-auto">
              <Handshake className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
                {statusFilter === 'ALL'
                  ? 'Bạn chưa gửi đề nghị thu mua nào'
                  : 'Không có đề nghị nào ở trạng thái đã chọn'}
              </h2>
              <p className="text-sm text-[var(--color-text-muted)] max-w-md mx-auto">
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

      {/* List */}
      {!loading && !loadError && proposals.length > 0 && (
        <div data-testid="buyer-proposals-list" className="space-y-4">
          {proposals.map((proposal) => {
            const statusMeta = PROPOSAL_STATUS_DISPLAY[proposal.status] ?? {
              label: proposal.status,
              variant: 'neutral' as BadgeVariant,
            }
            const listing = proposal.listing_summary
            const cropTitle = [listing?.crop_name, listing?.variety].filter(Boolean).join(' — ')

            return (
              <Card
                key={proposal.id}
                data-testid={`buyer-proposal-card-${proposal.id}`}
                className="overflow-hidden"
              >
                <CardContent className="p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-heading text-base font-bold text-[var(--color-text-primary)]">
                          {cropTitle || 'Đề nghị thu mua nông sản'}
                        </h2>
                        <Badge variant={statusMeta.variant} size="sm">
                          {statusMeta.label}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--color-text-muted)]">
                        <span className="inline-flex items-center gap-1 font-medium text-[var(--color-text-secondary)]">
                          <Sprout className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                          <span>{proposal.farmer_summary.farm_name}</span>
                        </span>
                        {listing?.code && (
                          <span className="inline-flex items-center gap-1">
                            <Package className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                            <span>Tin {listing.code}</span>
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

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => void handleOpenDetail(proposal)}
                        icon={<Eye className="w-3.5 h-3.5" />}
                      >
                        Chi tiết
                      </Button>

                      {proposal.status === 'PENDING' && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => handleOpenWithdraw(proposal)}
                          icon={<Undo2 className="w-3.5 h-3.5 text-red-600" />}
                          className="text-red-700 border-red-200 hover:bg-red-50"
                          data-testid={`withdraw-proposal-btn-${proposal.id}`}
                        >
                          Rút đề nghị
                        </Button>
                      )}

                      {proposal.agreement_summary && (
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          onClick={() => navigate('/buyer/agreements')}
                          icon={<FileCheck2 className="w-3.5 h-3.5" />}
                        >
                          Mở thỏa thuận
                        </Button>
                      )}
                    </div>
                  </div>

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
                            Giữ chỗ {formatKgValue(listing.reserved_quantity_kg)} · Cam kết{' '}
                            {formatKgValue(listing.committed_quantity_kg)}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {proposal.decision_reason && (
                    <div className="text-xs text-[var(--color-text-secondary)] bg-slate-50 border border-[var(--color-border-subtle)] rounded-[var(--radius-md,8px)] px-3.5 py-2.5">
                      <span className="font-semibold text-[var(--color-text-primary)]">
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
              {detailProposal.status === 'PENDING' && (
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
