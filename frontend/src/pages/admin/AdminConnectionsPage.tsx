import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { FileCheck2, Handshake, RotateCw, Search } from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  Input,
  Select,
  Skeleton,
} from '../../components/ui'
import { adminPortalService } from '../../services/api/adminPortalService'
import { formatKgValue, parseApiValidationError } from '../../utils/apiError'
import { formatAdminDateTime } from '../../types/adminPortal'
import type {
  AgreementStatus,
  ApiProcurementAgreement,
  ApiPurchaseProposal,
  ProposalStatus,
} from '../../types/connectionCore'

type ConnectionTab = 'proposals' | 'agreements'

const PROPOSAL_STATUS_META: Record<
  ProposalStatus,
  { label: string; variant: 'warning' | 'success' | 'error' | 'neutral' }
> = {
  PENDING: { label: 'Chờ nông dân phản hồi', variant: 'warning' },
  ACCEPTED: { label: 'Đã chấp nhận', variant: 'success' },
  REJECTED: { label: 'Đã từ chối', variant: 'error' },
  WITHDRAWN: { label: 'Thương nhân đã rút', variant: 'neutral' },
  EXPIRED: { label: 'Hết hiệu lực', variant: 'neutral' },
}

const AGREEMENT_STATUS_META: Record<
  AgreementStatus,
  { label: string; variant: 'warning' | 'success' | 'error' | 'info' }
> = {
  PENDING_CONFIRMATION: { label: 'Chờ xác nhận hai bên', variant: 'warning' },
  CONFIRMED: { label: 'Đã xác nhận hai bên', variant: 'success' },
  COMPLETED: { label: 'Đã hoàn tất', variant: 'info' },
  CANCELLED: { label: 'Đã hủy', variant: 'error' },
}

const PICKUP_METHOD_LABEL: Record<string, string> = {
  AT_FARM: 'Thu mua tại vườn',
  AT_COLLECTION_POINT: 'Giao tại điểm tập kết',
  NEGOTIABLE: 'Thỏa thuận địa điểm',
}

export function AdminConnectionsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const initialTab = searchParams.get('tab') === 'agreements' ? 'agreements' : 'proposals'
  const [activeTab, setActiveTab] = useState<ConnectionTab>(initialTab)

  const [searchInput, setSearchInput] = useState('')
  const [appliedQuery, setAppliedQuery] = useState('')

  // Proposals state
  const [proposalStatus, setProposalStatus] = useState<ProposalStatus | 'ALL'>('ALL')
  const [proposals, setProposals] = useState<ApiPurchaseProposal[]>([])
  const [loadingProposals, setLoadingProposals] = useState(true)
  const [proposalsError, setProposalsError] = useState<string | null>(null)
  const [proposalPage, setProposalPage] = useState(1)
  const [proposalMeta, setProposalMeta] = useState({ current_page: 1, last_page: 1, total: 0 })
  const proposalSeqRef = useRef(0)

  // Agreements state
  const [agreementStatus, setAgreementStatus] = useState<AgreementStatus | 'ALL'>('ALL')
  const [agreements, setAgreements] = useState<ApiProcurementAgreement[]>([])
  const [loadingAgreements, setLoadingAgreements] = useState(false)
  const [agreementsError, setAgreementsError] = useState<string | null>(null)
  const [agreementPage, setAgreementPage] = useState(1)
  const [agreementMeta, setAgreementMeta] = useState({ current_page: 1, last_page: 1, total: 0 })
  const agreementSeqRef = useRef(0)

  const handleTabChange = (tab: ConnectionTab) => {
    setActiveTab(tab)
    const next = new URLSearchParams(searchParams)
    next.set('tab', tab)
    setSearchParams(next, { replace: true })
  }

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
      setProposalsError(parseApiValidationError(err, 'Không thể tải danh sách đề nghị thu mua.').message)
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
      setAgreementsError(parseApiValidationError(err, 'Không thể tải danh sách thỏa thuận cam kết.').message)
    } finally {
      if (seq === agreementSeqRef.current) {
        setLoadingAgreements(false)
      }
    }
  }, [agreementStatus, appliedQuery, agreementPage])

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

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault()
    setProposalPage(1)
    setAgreementPage(1)
    setAppliedQuery(searchInput.trim())
  }

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold font-heading text-slate-900">
            Giám sát kết nối
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Theo dõi đề nghị thu mua và thỏa thuận cam kết giữa nông dân và thương nhân theo chế độ
            chỉ xem.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={activeTab === 'proposals' ? fetchProposals : fetchAgreements}
          disabled={activeTab === 'proposals' ? loadingProposals : loadingAgreements}
          icon={
            <RotateCw
              className={`w-3.5 h-3.5 ${
                (activeTab === 'proposals' ? loadingProposals : loadingAgreements)
                  ? 'animate-spin'
                  : ''
              }`}
            />
          }
          className="self-start sm:self-auto"
        >
          Tải lại
        </Button>
      </div>

      <Alert variant="info">
        <span className="text-xs">
          Màn hình chỉ xem để giám sát tiến độ kết nối. Quản trị viên không chỉnh sửa thỏa thuận và
          không xem thông tin liên hệ riêng tư của hai bên.
        </span>
      </Alert>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Danh mục giám sát kết nối"
        className="flex items-center gap-1 border-b border-slate-200 overflow-x-auto"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'proposals'}
          onClick={() => handleTabChange('proposals')}
          className={`px-2.5 sm:px-3.5 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 sm:gap-2 shrink-0 ${
            activeTab === 'proposals'
              ? 'border-[var(--color-brand-primary)] text-[var(--color-brand-dark)]'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Handshake className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Đề nghị thu mua</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'agreements'}
          onClick={() => handleTabChange('agreements')}
          className={`px-2.5 sm:px-3.5 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 sm:gap-2 shrink-0 ${
            activeTab === 'agreements'
              ? 'border-[var(--color-brand-primary)] text-[var(--color-brand-dark)]'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <FileCheck2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Thỏa thuận cam kết</span>
        </button>
      </div>

      {/* Filter Bar */}
      <Card className="border border-slate-200 bg-white">
        <CardContent className="p-4">
          <form
            onSubmit={handleSearchSubmit}
            className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
          >
            <div className="sm:col-span-6">
              <Input
                label="Tìm kiếm"
                placeholder="Mã tin, nông sản, nông hộ hoặc đơn vị thu mua..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
              />
            </div>

            <div className="sm:col-span-4">
              {activeTab === 'proposals' ? (
                <Select
                  label="Trạng thái đề nghị"
                  value={proposalStatus}
                  onChange={(e) => {
                    setProposalStatus(e.target.value as ProposalStatus | 'ALL')
                    setProposalPage(1)
                  }}
                >
                  <option value="ALL">Tất cả trạng thái</option>
                  <option value="PENDING">Chờ nông dân phản hồi</option>
                  <option value="ACCEPTED">Đã chấp nhận</option>
                  <option value="REJECTED">Đã từ chối</option>
                  <option value="WITHDRAWN">Thương nhân đã rút</option>
                  <option value="EXPIRED">Hết hiệu lực</option>
                </Select>
              ) : (
                <Select
                  label="Trạng thái thỏa thuận"
                  value={agreementStatus}
                  onChange={(e) => {
                    setAgreementStatus(e.target.value as AgreementStatus | 'ALL')
                    setAgreementPage(1)
                  }}
                >
                  <option value="ALL">Tất cả trạng thái</option>
                  <option value="PENDING_CONFIRMATION">Chờ xác nhận hai bên</option>
                  <option value="CONFIRMED">Đã xác nhận hai bên</option>
                  <option value="COMPLETED">Đã hoàn tất</option>
                  <option value="CANCELLED">Đã hủy</option>
                </Select>
              )}
            </div>

            <div className="sm:col-span-2">
              <Button
                type="submit"
                variant="primary"
                size="md"
                icon={<Search className="w-4 h-4" />}
                className="w-full"
              >
                Tìm
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* TAB 1: PROPOSALS (READ-ONLY) */}
      {activeTab === 'proposals' && (
        <div className="space-y-4">
          {proposalsError && (
            <Alert variant="error">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span>{proposalsError}</span>
                <Button size="sm" variant="secondary" onClick={fetchProposals}>
                  Thử lại
                </Button>
              </div>
            </Alert>
          )}

          {loadingProposals ? (
            <div className="space-y-3">
              <Skeleton variant="rectangular" height={100} />
              <Skeleton variant="rectangular" height={100} />
            </div>
          ) : proposals.length === 0 && !proposalsError ? (
            <div className="rounded-[var(--radius-lg,12px)] border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
              Chưa có đề nghị thu mua nào phù hợp với điều kiện lọc.
            </div>
          ) : (
            <div className="rounded-[var(--radius-lg,12px)] border border-slate-200 bg-white divide-y divide-slate-100">
              {proposals.map((p) => {
                const meta = PROPOSAL_STATUS_META[p.status]
                return (
                  <div key={p.id} className="p-4 sm:p-5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono text-slate-500">
                          {p.listing_summary?.code ?? `Tin #${p.listing_id}`}
                        </span>
                        <Badge variant={meta.variant} size="sm">
                          {meta.label}
                        </Badge>
                        {p.agreement_summary && (
                          <Badge variant="info" size="sm">
                            Thỏa thuận {p.agreement_summary.code}
                          </Badge>
                        )}
                      </div>
                      <span className="text-xs text-slate-500">
                        Gửi lúc: {formatAdminDateTime(p.created_at)}
                      </span>
                    </div>

                    <div className="font-semibold text-slate-900">
                      {p.listing_summary?.crop_name
                        ? `${p.listing_summary.crop_name}${p.listing_summary.variety ? ` (${p.listing_summary.variety})` : ''}`
                        : `Nguồn cung #${p.listing_id}`}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs bg-slate-50 rounded-[var(--radius-md,8px)] border border-slate-100 p-3">
                      <div>
                        <span className="text-slate-500 block">Nông hộ</span>
                        <strong className="text-slate-900">{p.farmer_summary.farm_name}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Đơn vị thu mua</span>
                        <strong className="text-slate-900">{p.buyer_summary.company_name}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Khối lượng &amp; giá đề nghị</span>
                        <strong className="text-slate-900">
                          {formatKgValue(p.proposed_quantity_kg)} • {p.proposed_price}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Dự kiến thu mua</span>
                        <strong className="text-slate-900">
                          {p.pickup_date} ({PICKUP_METHOD_LABEL[p.pickup_method] ?? p.pickup_method})
                        </strong>
                      </div>
                    </div>

                    {(p.decision_reason || p.expired_reason) && (
                      <div className="text-xs text-slate-600">
                        <strong>Ghi chú trạng thái:</strong> {p.decision_reason || p.expired_reason}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}

          {proposalMeta.last_page > 1 && (
            <div className="flex items-center justify-between px-4 py-3 rounded-[var(--radius-lg,12px)] border border-slate-200 bg-white text-xs text-slate-600">
              <span>
                Trang {proposalMeta.current_page} / {proposalMeta.last_page} (Tổng {proposalMeta.total} đề nghị)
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

      {/* TAB 2: AGREEMENTS (READ-ONLY) */}
      {activeTab === 'agreements' && (
        <div className="space-y-4">
          {agreementsError && (
            <Alert variant="error">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span>{agreementsError}</span>
                <Button size="sm" variant="secondary" onClick={fetchAgreements}>
                  Thử lại
                </Button>
              </div>
            </Alert>
          )}

          {loadingAgreements ? (
            <div className="space-y-3">
              <Skeleton variant="rectangular" height={110} />
              <Skeleton variant="rectangular" height={110} />
            </div>
          ) : agreements.length === 0 && !agreementsError ? (
            <div className="rounded-[var(--radius-lg,12px)] border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
              Chưa có thỏa thuận cam kết nào phù hợp với điều kiện lọc.
            </div>
          ) : (
            <div className="rounded-[var(--radius-lg,12px)] border border-slate-200 bg-white divide-y divide-slate-100">
              {agreements.map((a) => {
                const meta = AGREEMENT_STATUS_META[a.status]
                return (
                  <div key={a.id} className="p-4 sm:p-5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono text-slate-500">{a.code}</span>
                        <Badge variant={meta.variant} size="sm">
                          {meta.label}
                        </Badge>
                        {a.listing_summary?.code && (
                          <span className="text-xs text-slate-500">
                            Nguồn cung: {a.listing_summary.code}
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-slate-500">
                        Tạo lúc: {formatAdminDateTime(a.created_at)}
                      </span>
                    </div>

                    <div className="font-semibold text-slate-900">
                      {a.agreed_crop_name} ({a.agreed_variety})
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs bg-slate-50 rounded-[var(--radius-md,8px)] border border-slate-100 p-3">
                      <div>
                        <span className="text-slate-500 block">Nông hộ</span>
                        <strong className="text-slate-900">{a.farmer_summary.farm_name}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Đơn vị thu mua</span>
                        <strong className="text-slate-900">{a.buyer_summary.company_name}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Khối lượng &amp; đơn giá</span>
                        <strong className="text-slate-900">
                          {formatKgValue(a.agreed_quantity_kg)} • {a.agreed_price}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Ngày giao dự kiến</span>
                        <strong className="text-slate-900">
                          {a.agreed_pickup_date} (
                          {PICKUP_METHOD_LABEL[a.agreed_pickup_method] ?? a.agreed_pickup_method})
                        </strong>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span>
                        <strong>Nông dân xác nhận:</strong>{' '}
                        {a.farmer_confirmed_at ? formatAdminDateTime(a.farmer_confirmed_at) : 'Chưa'}
                      </span>
                      <span>
                        <strong>Thương nhân xác nhận:</strong>{' '}
                        {a.buyer_confirmed_at ? formatAdminDateTime(a.buyer_confirmed_at) : 'Chưa'}
                      </span>
                      {a.confirmed_at && (
                        <span>
                          <strong>Xác nhận hai bên:</strong>{' '}
                          {formatAdminDateTime(a.confirmed_at)}
                        </span>
                      )}
                    </div>

                    {(a.status === 'CONFIRMED' ||
                      a.status === 'COMPLETED' ||
                      a.farmer_completed_at ||
                      a.buyer_completed_at ||
                      a.completed_at) && (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-emerald-800 bg-emerald-50/60 rounded-[var(--radius-md,8px)] border border-emerald-100 px-3 py-2">
                        <span>
                          <strong>Nông dân báo hoàn tất:</strong>{' '}
                          {a.farmer_completed_at
                            ? formatAdminDateTime(a.farmer_completed_at)
                            : 'Chưa'}
                        </span>
                        <span>
                          <strong>Thương nhân báo hoàn tất:</strong>{' '}
                          {a.buyer_completed_at
                            ? formatAdminDateTime(a.buyer_completed_at)
                            : 'Chưa'}
                        </span>
                        {a.completed_at && (
                          <span>
                            <strong>Hoàn tất hai chiều:</strong>{' '}
                            {formatAdminDateTime(a.completed_at)}
                          </span>
                        )}
                      </div>
                    )}

                    {a.cancellation_reason && (
                      <div className="text-xs text-red-700">
                        <strong>Lý do hủy:</strong> {a.cancellation_reason}
                        {a.cancellation_note ? ` — ${a.cancellation_note}` : ''}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}

          {agreementMeta.last_page > 1 && (
            <div className="flex items-center justify-between px-4 py-3 rounded-[var(--radius-lg,12px)] border border-slate-200 bg-white text-xs text-slate-600">
              <span>
                Trang {agreementMeta.current_page} / {agreementMeta.last_page} (Tổng {agreementMeta.total} thỏa thuận)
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
                  onClick={() => setAgreementPage((p) => Math.min(agreementMeta.last_page, p + 1))}
                >
                  Trang sau
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default AdminConnectionsPage
