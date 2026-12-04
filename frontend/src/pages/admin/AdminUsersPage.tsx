import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { History, Lock, MapPin, RotateCcw, RotateCw, Search, Unlock } from 'lucide-react'
import { Alert, Button, Modal, Skeleton, Textarea } from '../../components/ui'
import { adminPortalService } from '../../services/api/adminPortalService'
import { parseApiValidationError } from '../../utils/apiError'
import {
  ACCOUNT_TYPE_LABELS,
  BUYER_TYPE_LABELS,
  formatAdminDateTime,
  formatAdminModerationAction,
  USER_ROLE_LABELS,
  USER_STATUS_META,
  type AdminDashboardData,
  type AdminManagedUserRole,
  type AdminUserDetailResponse,
  type AdminUserItem,
  type AdminUserStatus,
} from '../../types/adminPortal'

function parseRoleParam(raw: string | null): AdminManagedUserRole | 'ALL' {
  if (raw === 'FARMER' || raw === 'BUYER') return raw
  return 'ALL'
}

function parseStatusParam(raw: string | null): AdminUserStatus | 'ALL' {
  if (raw === 'ACTIVE' || raw === 'SUSPENDED' || raw === 'PENDING_REVIEW') return raw
  return 'ALL'
}

function getStatusTextClass(status: AdminUserStatus): string {
  if (status === 'ACTIVE') return 'text-[#087F5B]'
  if (status === 'SUSPENDED') return 'text-[#A52D30]'
  return 'text-[#A36509]'
}

export function AdminUsersPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const roleFilter = parseRoleParam(searchParams.get('role'))
  const statusFilter = parseStatusParam(searchParams.get('status'))
  const urlQuery = searchParams.get('q') ?? ''

  const [searchInput, setSearchInput] = useState(urlQuery)
  const [prevUrlQuery, setPrevUrlQuery] = useState(urlQuery)
  const [page, setPage] = useState(1)

  if (prevUrlQuery !== urlQuery) {
    setPrevUrlQuery(urlQuery)
    setSearchInput(urlQuery)
  }

  const [summary, setSummary] = useState<AdminDashboardData['accounts'] | null>(null)
  const [users, setUsers] = useState<AdminUserItem[]>([])
  const [meta, setMeta] = useState<{ current_page: number; last_page: number; total: number }>({
    current_page: 1,
    last_page: 1,
    total: 0,
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [banner, setBanner] = useState<{ variant: 'success' | 'error'; text: string } | null>(null)
  const reqSeqRef = useRef(0)

  // Detail modal state (with async race guard)
  const [detailTargetId, setDetailTargetId] = useState<number | null>(null)
  const [detailData, setDetailData] = useState<AdminUserDetailResponse | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)
  const detailReqSeqRef = useRef(0)

  // Suspend / Activate modal state
  const [actionModal, setActionModal] = useState<{
    mode: 'suspend' | 'activate'
    user: AdminUserItem
  } | null>(null)
  const [actionReason, setActionReason] = useState('')
  const [actionError, setActionError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const fetchSummary = useCallback(async () => {
    try {
      const dash = await adminPortalService.getDashboard()
      setSummary(dash.accounts)
    } catch {
      // Non-blocking: table still loads independently
    }
  }, [])

  const fetchUsers = useCallback(async () => {
    const seq = ++reqSeqRef.current
    try {
      setLoading(true)
      setError(null)
      const res = await adminPortalService.getUsers({
        role: roleFilter,
        status: statusFilter,
        q: urlQuery,
        page,
        per_page: 20,
      })
      if (seq !== reqSeqRef.current) return
      setUsers(res.data || [])
      setMeta({
        current_page: res.meta?.current_page ?? 1,
        last_page: res.meta?.last_page ?? 1,
        total: res.meta?.total ?? (res.data?.length || 0),
      })
    } catch (err) {
      if (seq !== reqSeqRef.current) return
      setError(parseApiValidationError(err, 'Không thể tải danh sách tài khoản.').message)
    } finally {
      if (seq === reqSeqRef.current) {
        setLoading(false)
      }
    }
  }, [roleFilter, statusFilter, urlQuery, page])

  useEffect(() => {
    void Promise.resolve().then(() => fetchSummary())
  }, [fetchSummary])

  useEffect(() => {
    void Promise.resolve().then(() => fetchUsers())
  }, [fetchUsers])

  const handleRefresh = () => {
    void fetchSummary()
    void fetchUsers()
  }

  const loadUserDetail = useCallback(async (userId: number) => {
    const seq = ++detailReqSeqRef.current
    setDetailTargetId(userId)
    setDetailData(null)
    setDetailError(null)
    setDetailLoading(true)
    try {
      const res = await adminPortalService.getUserDetail(userId)
      if (seq !== detailReqSeqRef.current) return
      setDetailData(res)
    } catch (err) {
      if (seq !== detailReqSeqRef.current) return
      setDetailError(parseApiValidationError(err, 'Không thể tải chi tiết tài khoản.').message)
    } finally {
      if (seq === detailReqSeqRef.current) {
        setDetailLoading(false)
      }
    }
  }, [])

  const closeDetailModal = () => {
    detailReqSeqRef.current++
    setDetailTargetId(null)
    setDetailData(null)
    setDetailError(null)
    setDetailLoading(false)
  }

  const updateUrlFilters = (updates: {
    role?: AdminManagedUserRole | 'ALL'
    status?: AdminUserStatus | 'ALL'
    q?: string
  }) => {
    setPage(1)
    const next = new URLSearchParams(searchParams)
    const nextRole = updates.role ?? roleFilter
    const nextStatus = updates.status ?? statusFilter
    const nextQ = updates.q !== undefined ? updates.q.trim() : urlQuery

    if (nextRole === 'ALL') next.delete('role')
    else next.set('role', nextRole)

    if (nextStatus === 'ALL') next.delete('status')
    else next.set('status', nextStatus)

    if (!nextQ) next.delete('q')
    else next.set('q', nextQ)

    setSearchParams(next, { replace: true })
  }

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault()
    updateUrlFilters({ q: searchInput })
  }

  const hasActiveFilters =
    roleFilter !== 'ALL' ||
    statusFilter !== 'ALL' ||
    urlQuery !== '' ||
    searchInput.trim() !== ''

  const handleResetFilters = () => {
    setSearchInput('')
    setPage(1)
    const next = new URLSearchParams(searchParams)
    next.delete('role')
    next.delete('status')
    next.delete('q')
    setSearchParams(next, { replace: true })
  }

  const openActionModal = (mode: 'suspend' | 'activate', user: AdminUserItem) => {
    setActionModal({ mode, user })
    setActionReason('')
    setActionError(null)
  }

  const handleActionSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!actionModal) return
    const trimmed = actionReason.trim()
    if (trimmed.length < 3) {
      setActionError(
        actionModal.mode === 'suspend'
          ? 'Vui lòng nhập lý do khóa tài khoản (tối thiểu 3 ký tự).'
          : 'Vui lòng nhập lý do mở khóa tài khoản (tối thiểu 3 ký tự).',
      )
      return
    }

    try {
      setSubmitting(true)
      setActionError(null)
      const res =
        actionModal.mode === 'suspend'
          ? await adminPortalService.suspendUser(actionModal.user.id, trimmed)
          : await adminPortalService.activateUser(actionModal.user.id, trimmed)

      const updatedUserId = actionModal.user.id
      const updatedUserName = actionModal.user.full_name
      setActionModal(null)
      setActionReason('')
      setBanner({
        variant: 'success',
        text: `${res.message} (${updatedUserName})`,
      })
      await Promise.all([fetchUsers(), fetchSummary()])
      if (detailTargetId === updatedUserId) {
        await loadUserDetail(updatedUserId)
      }
    } catch (err) {
      setActionError(parseApiValidationError(err).message)
    } finally {
      setSubmitting(false)
    }
  }

  const totalAccounts = summary ? summary.farmers_total + summary.buyers_total : null
  const farmersTotal = summary ? summary.farmers_total : null
  const buyersTotal = summary ? summary.buyers_total : null

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-7 space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-[28px] sm:text-[30px] font-bold font-heading text-[#063D2C] tracking-tight leading-tight">
          Quản lý tài khoản
        </h1>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={loading}
          className="self-start sm:self-auto h-[42px] inline-flex items-center justify-center gap-2 px-4 rounded-[12px] bg-white border border-[#DFE7E2] text-[14px] font-semibold text-[#063D2C] hover:bg-[#F5F7F6] hover:border-[#087F5B]/40 transition-colors cursor-pointer disabled:opacity-60"
        >
          <RotateCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Làm mới</span>
        </button>
      </div>

      {banner && (
        <Alert variant={banner.variant}>
          <div className="flex items-center justify-between gap-3 text-[13.5px]">
            <span>{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="font-semibold underline shrink-0 cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </Alert>
      )}

      {/* 3 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-[920px]">
        <button
          type="button"
          onClick={() => updateUrlFilters({ role: 'ALL' })}
          className={`text-left flex flex-col justify-between rounded-[12px] bg-white border p-5 min-h-[136px] transition-colors cursor-pointer ${
            roleFilter === 'ALL'
              ? 'border-[#087F5B]/60'
              : 'border-[#E1E7E3] hover:border-[#087F5B]/40'
          }`}
        >
          <span className="text-[15px] font-medium text-[#52645C]">Tổng tài khoản</span>
          <div className="font-heading text-[38px] font-bold text-[#063D2C] tabular-nums leading-none my-2">
            {totalAccounts ?? '—'}
          </div>
          <span className="text-[13px] text-[#52645C]">Nông dân và thương nhân</span>
        </button>

        <button
          type="button"
          onClick={() => updateUrlFilters({ role: 'FARMER' })}
          className={`text-left flex flex-col justify-between rounded-[12px] bg-white border p-5 min-h-[136px] transition-colors cursor-pointer ${
            roleFilter === 'FARMER'
              ? 'border-[#087F5B]/60'
              : 'border-[#E1E7E3] hover:border-[#087F5B]/40'
          }`}
        >
          <span className="text-[15px] font-medium text-[#52645C]">Nông dân</span>
          <div className="font-heading text-[38px] font-bold text-[#063D2C] tabular-nums leading-none my-2">
            {farmersTotal ?? '—'}
          </div>
          <span className="text-[13px] text-[#52645C] tabular-nums">
            {summary
              ? `Hoạt động: ${summary.farmers_active}${summary.farmers_suspended > 0 ? ` · Khóa: ${summary.farmers_suspended}` : ''}`
              : 'Tài khoản nông dân'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => updateUrlFilters({ role: 'BUYER' })}
          className={`text-left flex flex-col justify-between rounded-[12px] bg-white border p-5 min-h-[136px] transition-colors cursor-pointer ${
            roleFilter === 'BUYER'
              ? 'border-[#087F5B]/60'
              : 'border-[#E1E7E3] hover:border-[#087F5B]/40'
          }`}
        >
          <span className="text-[15px] font-medium text-[#52645C]">Thương nhân</span>
          <div className="font-heading text-[38px] font-bold text-[#063D2C] tabular-nums leading-none my-2">
            {buyersTotal ?? '—'}
          </div>
          <span className="text-[13px] text-[#52645C] tabular-nums">
            {summary
              ? `Hoạt động: ${summary.buyers_active}${summary.buyers_suspended > 0 ? ` · Khóa: ${summary.buyers_suspended}` : ''}`
              : 'Tài khoản thương nhân'}
          </span>
        </button>
      </div>

      {/* Role Quick Tabs */}
      <div
        role="tablist"
        aria-label="Lọc vai trò tài khoản"
        className="flex items-center gap-6 border-b border-[#DFE7E2] overflow-x-auto"
      >
        {[
          {
            value: 'ALL' as const,
            label: totalAccounts !== null ? `Tất cả (${totalAccounts})` : 'Tất cả',
          },
          {
            value: 'FARMER' as const,
            label: farmersTotal !== null ? `Nông dân (${farmersTotal})` : 'Nông dân',
          },
          {
            value: 'BUYER' as const,
            label: buyersTotal !== null ? `Thương nhân (${buyersTotal})` : 'Thương nhân',
          },
        ].map((tab) => {
          const active = roleFilter === tab.value
          return (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => updateUrlFilters({ role: tab.value })}
              className={`relative pb-3 text-[14px] whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? 'font-semibold text-[#063D2C]'
                  : 'font-normal text-[#52645C] hover:text-[#063D2C]'
              }`}
            >
              {tab.label}
              {active && (
                <span className="absolute left-0 right-0 bottom-0 h-[3px] rounded-[2px] bg-[#087F5B]" />
              )}
            </button>
          )
        })}
      </div>

      {/* Inline Search + Status Filter Bar */}
      <form
        onSubmit={handleSearchSubmit}
        className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
      >
        <div className="relative flex-1 max-w-[560px]">
          <Search
            className="w-4 h-4 text-[#52645C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Tìm tên, số điện thoại hoặc đơn vị…"
            aria-label="Tìm kiếm tài khoản"
            className="w-full h-[44px] pl-10 pr-3.5 rounded-[12px] bg-white border border-[#DFE7E2] text-[14px] text-[#172B24] placeholder:text-[#52645C] focus:outline-none focus:border-[#087F5B]"
          />
        </div>

        <select
          value={statusFilter}
          aria-label="Lọc trạng thái tài khoản"
          onChange={(e) =>
            updateUrlFilters({ status: e.target.value as AdminUserStatus | 'ALL' })
          }
          className="h-[44px] sm:w-[230px] px-3.5 rounded-[12px] bg-white border border-[#DFE7E2] text-[14px] text-[#172B24] focus:outline-none focus:border-[#087F5B]"
        >
          <option value="ALL">Tất cả trạng thái</option>
          <option value="ACTIVE">Đang hoạt động</option>
          <option value="SUSPENDED">Đang khóa</option>
          <option value="PENDING_REVIEW">Chờ xét duyệt</option>
        </select>

        <div className="flex items-center gap-2">
          <button
            type="submit"
            className="h-[44px] px-5 rounded-[12px] bg-[#087F5B] hover:bg-[#063D2C] text-white text-[14px] font-semibold transition-colors cursor-pointer shrink-0"
          >
            Tìm kiếm
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              title="Xóa bộ lọc"
              aria-label="Xóa bộ lọc"
              className="h-[44px] px-3.5 rounded-[12px] bg-white border border-[#DFE7E2] text-[#52645C] hover:text-[#063D2C] hover:bg-[#F5F7F6] inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </form>

      {error && (
        <Alert variant="error">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[13.5px]">
            <span>{error}</span>
            <Button size="sm" variant="secondary" onClick={fetchUsers}>
              Thử lại
            </Button>
          </div>
        </Alert>
      )}

      {/* Accounts Table / Cards */}
      {loading ? (
        <div className="space-y-3">
          <Skeleton variant="rectangular" height={64} />
          <Skeleton variant="rectangular" height={64} />
          <Skeleton variant="rectangular" height={64} />
        </div>
      ) : users.length === 0 && !error ? (
        <div className="rounded-[12px] border border-[#DFE7E2] bg-white p-10 text-center space-y-3">
          <div className="w-11 h-11 rounded-[12px] bg-[#E6F3EB] text-[#087F5B] font-bold text-[20px] inline-flex items-center justify-center">
            0
          </div>
          <h2 className="text-[18px] font-semibold text-[#172B24]">
            Không tìm thấy tài khoản phù hợp
          </h2>
          <p className="text-[14px] text-[#52645C]">
            Thử đổi vai trò, trạng thái hoặc từ khóa tìm kiếm.
          </p>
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
        <div className="rounded-[12px] border border-[#DFE7E2] bg-white overflow-hidden">
          {/* Desktop Table */}
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F0F4F1] text-[13px] font-semibold text-[#52645C] border-b border-[#DFE7E2]">
                  <th className="py-3.5 px-5">Tài khoản / Đơn vị</th>
                  <th className="py-3.5 px-4">Vai trò</th>
                  <th className="py-3.5 px-4">Địa bàn</th>
                  <th className="py-3.5 px-4">Trạng thái</th>
                  <th className="py-3.5 px-4">Ngày tạo</th>
                  <th className="py-3.5 px-5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DFE7E2] text-[14px]">
                {users.map((u) => {
                  const statusMeta = USER_STATUS_META[u.status] ?? {
                    label: 'Không xác định',
                    variant: 'warning' as const,
                  }
                  const locationText = [u.location.commune_name, u.location.province_name]
                    .filter(Boolean)
                    .join(', ')

                  return (
                    <tr key={u.id} className="hover:bg-[#F5F7F6]/70 transition-colors">
                      <td className="py-4 px-5">
                        <div className="font-semibold text-[#172B24]">{u.full_name}</div>
                        <div className="text-[13px] text-[#52645C] mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-mono">{u.phone}</span>
                          {u.organization_name && (
                            <>
                              <span className="text-[#DFE7E2]">·</span>
                              <span className="truncate max-w-[240px]">{u.organization_name}</span>
                            </>
                          )}
                          {!u.is_profile_completed && (
                            <span className="text-[12px] font-medium text-[#A36509]">
                              · Chưa hoàn thiện hồ sơ
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap text-[#172B24]">
                        {USER_ROLE_LABELS[u.role] ?? u.role}
                      </td>
                      <td className="py-4 px-4 text-[#52645C]">
                        {locationText || 'Chưa cập nhật'}
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap">
                        <span className={`font-medium ${getStatusTextClass(u.status)}`}>
                          {statusMeta.label}
                        </span>
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap text-[13px] text-[#52645C] tabular-nums">
                        {formatAdminDateTime(u.created_at)}
                      </td>
                      <td className="py-4 px-5 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-2.5 text-[14px] font-semibold">
                          <button
                            type="button"
                            onClick={() => void loadUserDetail(u.id)}
                            className="text-[#087F5B] hover:text-[#063D2C] cursor-pointer"
                          >
                            Chi tiết
                          </button>
                          <span className="text-[#DFE7E2]" aria-hidden="true">
                            ·
                          </span>
                          {u.status === 'ACTIVE' ? (
                            <button
                              type="button"
                              onClick={() => openActionModal('suspend', u)}
                              className="text-[#A52D30] hover:underline cursor-pointer"
                            >
                              Khóa
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openActionModal('activate', u)}
                              className="text-[#087F5B] hover:text-[#063D2C] cursor-pointer"
                            >
                              Mở khóa
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile & Tablet Cards */}
          <div className="lg:hidden divide-y divide-[#DFE7E2]">
            {users.map((u) => {
              const statusMeta = USER_STATUS_META[u.status] ?? {
                label: 'Không xác định',
                variant: 'warning' as const,
              }
              const locationText = [u.location.commune_name, u.location.province_name]
                .filter(Boolean)
                .join(', ')

              return (
                <div key={u.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-[15px] text-[#172B24]">{u.full_name}</div>
                      <div className="text-[13px] text-[#52645C] mt-0.5">
                        {u.organization_name || 'Chưa cập nhật đơn vị'}
                      </div>
                    </div>
                    <span
                      className={`text-[13px] font-medium shrink-0 ${getStatusTextClass(u.status)}`}
                    >
                      {statusMeta.label}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[#52645C]">
                    <span className="font-medium text-[#172B24]">
                      {USER_ROLE_LABELS[u.role] ?? u.role}
                    </span>
                    <span className="font-mono">{u.phone}</span>
                    {locationText && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-[#087F5B]" aria-hidden="true" />
                        {locationText}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[#DFE7E2]/70">
                    <span className="text-[12.5px] text-[#52645C] tabular-nums">
                      {formatAdminDateTime(u.created_at)}
                    </span>
                    <div className="inline-flex items-center gap-3 text-[13.5px] font-semibold">
                      <button
                        type="button"
                        onClick={() => void loadUserDetail(u.id)}
                        className="text-[#087F5B] hover:text-[#063D2C] cursor-pointer"
                      >
                        Chi tiết
                      </button>
                      {u.status === 'ACTIVE' ? (
                        <button
                          type="button"
                          onClick={() => openActionModal('suspend', u)}
                          className="text-[#A52D30] cursor-pointer"
                        >
                          Khóa
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openActionModal('activate', u)}
                          className="text-[#087F5B] cursor-pointer"
                        >
                          Mở khóa
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          {/* Footer Summary & Pagination */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-t border-[#DFE7E2] bg-white text-[13px] text-[#52645C]">
            <span className="tabular-nums">
              {meta.total} tài khoản phù hợp
              {meta.last_page > 1 ? ` · Trang ${meta.current_page} / ${meta.last_page}` : ''}
            </span>
            {meta.last_page > 1 && (
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Trang trước
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page >= meta.last_page || loading}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Trang sau
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal 1: Chi tiết tài khoản (Figma 11:446 + full real API detail/stats/history) */}
      <Modal
        isOpen={detailTargetId !== null}
        onClose={closeDetailModal}
        title="Chi tiết tài khoản"
        size="lg"
      >
        {detailLoading ? (
          <div className="space-y-3 py-2">
            <Skeleton variant="rectangular" height={72} />
            <Skeleton variant="rectangular" height={96} />
          </div>
        ) : detailError ? (
          <Alert variant="error">
            <div className="text-[13.5px]">{detailError}</div>
          </Alert>
        ) : detailData ? (
          <div className="space-y-5 text-[14px]">
            {/* Key-Value Summary matching Figma 11:446 */}
            <div className="divide-y divide-[#DFE7E2] border-y border-[#DFE7E2]">
              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[#52645C]">Tài khoản</span>
                <span className="font-semibold text-[#063D2C] text-right">
                  {detailData.data.full_name}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[#52645C]">Vai trò</span>
                <span className="font-medium text-[#172B24]">
                  {USER_ROLE_LABELS[detailData.data.role] ?? detailData.data.role}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[#52645C]">Trạng thái</span>
                <span className={`font-semibold ${getStatusTextClass(detailData.data.status)}`}>
                  {USER_STATUS_META[detailData.data.status]?.label ?? detailData.data.status}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[#52645C]">Số điện thoại đăng nhập</span>
                <span className="font-mono font-medium text-[#172B24]">
                  {detailData.data.phone}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[#52645C]">Địa bàn</span>
                <span className="font-medium text-[#172B24] text-right">
                  {[
                    detailData.data.location.commune_name,
                    detailData.data.location.province_name,
                  ]
                    .filter(Boolean)
                    .join(', ') || 'Chưa cập nhật'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[#52645C]">
                  {detailData.data.role === 'FARMER' ? 'Trang trại / hộ sản xuất' : 'Đơn vị thu mua'}
                </span>
                <span className="font-medium text-[#172B24] text-right">
                  {detailData.data.organization_name || 'Chưa cập nhật'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[#52645C]">Loại hình &amp; hồ sơ</span>
                <span className="font-medium text-[#172B24] text-right">
                  {detailData.data.role === 'BUYER' && detailData.data.buyer_type
                    ? (BUYER_TYPE_LABELS[detailData.data.buyer_type] ?? detailData.data.buyer_type)
                    : detailData.data.account_type
                      ? (ACCOUNT_TYPE_LABELS[detailData.data.account_type] ??
                        detailData.data.account_type)
                      : 'Chưa cập nhật'}
                  {' · '}
                  {detailData.data.is_profile_completed ? 'Đã hoàn thiện' : 'Chưa hoàn thiện'}
                </span>
              </div>
              {detailData.data.email && (
                <div className="flex items-center justify-between gap-4 py-3">
                  <span className="text-[#52645C]">Email</span>
                  <span className="font-medium text-[#172B24]">{detailData.data.email}</span>
                </div>
              )}
              {detailData.data.role === 'BUYER' && detailData.data.tax_code && (
                <div className="flex items-center justify-between gap-4 py-3">
                  <span className="text-[#52645C]">Mã số thuế</span>
                  <span className="font-mono font-medium text-[#172B24]">
                    {detailData.data.tax_code}
                  </span>
                </div>
              )}
              {detailData.data.role === 'BUYER' && detailData.data.warehouse_info && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3">
                  <span className="text-[#52645C] shrink-0">Kho bãi / điểm tập kết</span>
                  <span className="font-medium text-[#172B24] sm:text-right break-words">
                    {detailData.data.warehouse_info}
                  </span>
                </div>
              )}
              {detailData.data.role === 'BUYER' && detailData.data.target_crops && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3">
                  <span className="text-[#52645C] shrink-0">Nông sản quan tâm</span>
                  <span className="font-medium text-[#172B24] sm:text-right break-words">
                    {detailData.data.target_crops}
                  </span>
                </div>
              )}
            </div>

            {/* Activity Stats */}
            <div>
              <h3 className="text-[13px] font-semibold uppercase tracking-wide text-[#52645C] mb-2.5">
                Thống kê hoạt động
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {detailData.data.role === 'FARMER' ? (
                  <>
                    <div className="rounded-[12px] border border-[#DFE7E2] p-3 bg-[#F5F7F6]">
                      <div className="text-[12.5px] text-[#52645C]">Vùng trồng</div>
                      <div className="text-[20px] font-bold font-heading text-[#063D2C] mt-0.5 tabular-nums">
                        {detailData.stats.production_areas_count ?? 0}
                      </div>
                    </div>
                    <div className="rounded-[12px] border border-[#DFE7E2] p-3 bg-[#F5F7F6]">
                      <div className="text-[12.5px] text-[#52645C]">Tin nguồn cung</div>
                      <div className="text-[20px] font-bold font-heading text-[#063D2C] mt-0.5 tabular-nums">
                        {detailData.stats.harvest_listings_count ?? 0}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="rounded-[12px] border border-[#DFE7E2] p-3 bg-[#F5F7F6]">
                    <div className="text-[12.5px] text-[#52645C]">Nhu cầu thu mua</div>
                    <div className="text-[20px] font-bold font-heading text-[#063D2C] mt-0.5 tabular-nums">
                      {detailData.stats.buyer_demands_count ?? 0}
                    </div>
                  </div>
                )}
                <div className="rounded-[12px] border border-[#DFE7E2] p-3 bg-[#F5F7F6]">
                  <div className="text-[12.5px] text-[#52645C]">Đề nghị thu mua</div>
                  <div className="text-[20px] font-bold font-heading text-[#063D2C] mt-0.5 tabular-nums">
                    {detailData.stats.proposals_count}
                  </div>
                </div>
                <div className="rounded-[12px] border border-[#DFE7E2] p-3 bg-[#F5F7F6]">
                  <div className="text-[12.5px] text-[#52645C]">Thỏa thuận</div>
                  <div className="text-[20px] font-bold font-heading text-[#063D2C] mt-0.5 tabular-nums">
                    {detailData.stats.agreements_count}
                  </div>
                </div>
              </div>
            </div>

            {/* Account Moderation History */}
            <div>
              <div className="flex items-center gap-1.5 text-[13px] font-semibold uppercase tracking-wide text-[#52645C] mb-2.5">
                <History className="w-3.5 h-3.5 text-[#087F5B]" aria-hidden="true" />
                <span>Lịch sử khóa / mở khóa ({detailData.moderation_history.length})</span>
              </div>
              {detailData.moderation_history.length === 0 ? (
                <p className="text-[13px] text-[#52645C] bg-[#F5F7F6] border border-[#DFE7E2] rounded-[12px] p-3.5">
                  Chưa có thao tác khóa hoặc mở khóa nào trên tài khoản này.
                </p>
              ) : (
                <ul className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {detailData.moderation_history.map((log) => (
                    <li
                      key={log.id}
                      className="text-[13px] rounded-[12px] border border-[#DFE7E2] p-3 bg-white space-y-1"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[#063D2C]">
                          {formatAdminModerationAction(log.action, 'USER')}
                          {log.admin_name ? ` · ${log.admin_name}` : ''}
                        </span>
                        <span className="text-[12px] text-[#52645C] tabular-nums">
                          {formatAdminDateTime(log.created_at)}
                        </span>
                      </div>
                      <p className="text-[#52645C] break-words">{log.reason}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex justify-end gap-2.5 pt-3 border-t border-[#DFE7E2]">
              {detailData.data.status === 'ACTIVE' ? (
                <Button
                  variant="destructive"
                  size="sm"
                  icon={<Lock className="w-3.5 h-3.5" />}
                  onClick={() => openActionModal('suspend', detailData.data)}
                >
                  Khóa tài khoản
                </Button>
              ) : (
                <Button
                  variant="primary"
                  size="sm"
                  icon={<Unlock className="w-3.5 h-3.5" />}
                  onClick={() => openActionModal('activate', detailData.data)}
                >
                  Mở khóa tài khoản
                </Button>
              )}
              <Button variant="secondary" size="sm" onClick={closeDetailModal}>
                Đóng
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Modals 2 & 3: Khóa tài khoản (11:462) & Mở khóa tài khoản (11:476) */}
      <Modal
        isOpen={actionModal !== null}
        onClose={() => !submitting && setActionModal(null)}
        title={
          actionModal
            ? actionModal.mode === 'suspend'
              ? `Khóa tài khoản — ${actionModal.user.full_name}`
              : `Mở khóa tài khoản — ${actionModal.user.full_name}`
            : undefined
        }
        size="md"
      >
        {actionModal && (
          <form onSubmit={handleActionSubmit} className="space-y-4">
            <p className="text-[13.5px] text-[#52645C] bg-[#F5F7F6] border border-[#DFE7E2] rounded-[12px] p-3.5 leading-relaxed">
              {actionModal.mode === 'suspend'
                ? 'Khi khóa tài khoản này, toàn bộ phiên truy cập hiện tại sẽ bị thu hồi ngay lập tức và các nội dung công bố của tài khoản sẽ tạm ngừng hiển thị trên hệ thống.'
                : 'Mở khóa sẽ khôi phục quyền đăng nhập và hiển thị các nội dung đã duyệt hợp lệ của tài khoản này.'}
            </p>

            {actionError && (
              <Alert variant="error">
                <span className="text-[13px]">{actionError}</span>
              </Alert>
            )}

            <Textarea
              label={actionModal.mode === 'suspend' ? 'Lý do khóa *' : 'Lý do mở khóa *'}
              rows={3}
              required
              placeholder={
                actionModal.mode === 'suspend'
                  ? 'Nhập lý do khóa tài khoản (tối thiểu 3 ký tự)...'
                  : 'Nhập lý do mở khóa tài khoản (tối thiểu 3 ký tự)...'
              }
              value={actionReason}
              onChange={(e) => setActionReason(e.target.value)}
              disabled={submitting}
            />

            <div className="flex justify-end gap-2.5 pt-2 border-t border-[#DFE7E2]">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={submitting}
                onClick={() => setActionModal(null)}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                variant={actionModal.mode === 'suspend' ? 'destructive' : 'primary'}
                size="sm"
                loading={submitting}
                disabled={submitting}
              >
                {actionModal.mode === 'suspend' ? 'Xác nhận khóa' : 'Mở khóa'}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  )
}

export default AdminUsersPage
