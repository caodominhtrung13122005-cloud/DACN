import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Eye,
  History,
  Lock,
  MapPin,
  RotateCw,
  Search,
  Unlock,
} from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  Input,
  Modal,
  Select,
  Skeleton,
} from '../../components/ui'
import { adminPortalService } from '../../services/api/adminPortalService'
import { parseApiValidationError } from '../../utils/apiError'
import {
  ACCOUNT_TYPE_LABELS,
  BUYER_TYPE_LABELS,
  formatAdminDateTime,
  formatAdminModerationAction,
  USER_ROLE_LABELS,
  USER_STATUS_META,
  type AdminManagedUserRole,
  type AdminUserDetailResponse,
  type AdminUserItem,
  type AdminUserStatus,
} from '../../types/adminPortal'

export function AdminUsersPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const initialRole = (searchParams.get('role') as AdminManagedUserRole | 'ALL') || 'ALL'
  const initialStatus = (searchParams.get('status') as AdminUserStatus | 'ALL') || 'ALL'

  const [roleFilter, setRoleFilter] = useState<AdminManagedUserRole | 'ALL'>(
    ['FARMER', 'BUYER'].includes(initialRole) ? initialRole : 'ALL',
  )
  const [statusFilter, setStatusFilter] = useState<AdminUserStatus | 'ALL'>(
    ['ACTIVE', 'SUSPENDED', 'PENDING_REVIEW'].includes(initialStatus) ? initialStatus : 'ALL',
  )
  const [searchInput, setSearchInput] = useState('')
  const [appliedQuery, setAppliedQuery] = useState('')
  const [page, setPage] = useState(1)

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

  // Detail modal state
  const [detailTargetId, setDetailTargetId] = useState<number | null>(null)
  const [detailData, setDetailData] = useState<AdminUserDetailResponse | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)

  // Suspend / Activate modal state
  const [actionModal, setActionModal] = useState<{
    mode: 'suspend' | 'activate'
    user: AdminUserItem
  } | null>(null)
  const [actionReason, setActionReason] = useState('')
  const [actionError, setActionError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const fetchUsers = useCallback(async () => {
    const seq = ++reqSeqRef.current
    try {
      setLoading(true)
      setError(null)
      const res = await adminPortalService.getUsers({
        role: roleFilter,
        status: statusFilter,
        q: appliedQuery,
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
  }, [roleFilter, statusFilter, appliedQuery, page])

  useEffect(() => {
    void Promise.resolve().then(() => fetchUsers())
  }, [fetchUsers])

  const loadUserDetail = useCallback(async (userId: number) => {
    setDetailTargetId(userId)
    setDetailData(null)
    setDetailError(null)
    setDetailLoading(true)
    try {
      const res = await adminPortalService.getUserDetail(userId)
      setDetailData(res)
    } catch (err) {
      setDetailError(parseApiValidationError(err, 'Không thể tải chi tiết tài khoản.').message)
    } finally {
      setDetailLoading(false)
    }
  }, [])

  const handleFilterChange = (
    nextRole: AdminManagedUserRole | 'ALL',
    nextStatus: AdminUserStatus | 'ALL',
  ) => {
    setRoleFilter(nextRole)
    setStatusFilter(nextStatus)
    setPage(1)
    const next = new URLSearchParams(searchParams)
    if (nextRole === 'ALL') next.delete('role')
    else next.set('role', nextRole)
    if (nextStatus === 'ALL') next.delete('status')
    else next.set('status', nextStatus)
    setSearchParams(next, { replace: true })
  }

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault()
    setPage(1)
    setAppliedQuery(searchInput.trim())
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
      setActionModal(null)
      setActionReason('')
      setBanner({
        variant: 'success',
        text: `${res.message} (${actionModal.user.full_name})`,
      })
      await fetchUsers()
      if (detailTargetId === updatedUserId) {
        await loadUserDetail(updatedUserId)
      }
    } catch (err) {
      setActionError(parseApiValidationError(err).message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold font-heading text-slate-900">
            Quản lý tài khoản
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Tra cứu tài khoản Nông dân và Thương nhân, xem hồ sơ theo phân quyền và xử lý khóa hoặc
            mở khóa có ghi nhận lý do.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={fetchUsers}
          disabled={loading}
          icon={<RotateCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
          className="self-start sm:self-auto"
        >
          Tải lại
        </Button>
      </div>

      {banner && (
        <Alert variant={banner.variant}>
          <div className="flex items-center justify-between gap-2 text-xs">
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

      {/* Filters & Search */}
      <Card className="border border-slate-200 bg-white">
        <CardContent className="p-4">
          <form
            onSubmit={handleSearchSubmit}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end"
          >
            <div className="lg:col-span-5">
              <Input
                label="Tìm kiếm tài khoản"
                placeholder="Họ tên, số điện thoại, trang trại hoặc đơn vị thu mua..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
              />
            </div>

            <div className="lg:col-span-3">
              <Select
                label="Vai trò"
                value={roleFilter}
                onChange={(e) =>
                  handleFilterChange(e.target.value as AdminManagedUserRole | 'ALL', statusFilter)
                }
              >
                <option value="ALL">Tất cả vai trò</option>
                <option value="FARMER">Nông dân</option>
                <option value="BUYER">Thương nhân</option>
              </Select>
            </div>

            <div className="lg:col-span-2">
              <Select
                label="Trạng thái"
                value={statusFilter}
                onChange={(e) =>
                  handleFilterChange(roleFilter, e.target.value as AdminUserStatus | 'ALL')
                }
              >
                <option value="ALL">Tất cả trạng thái</option>
                <option value="ACTIVE">Đang hoạt động</option>
                <option value="SUSPENDED">Đang khóa</option>
                <option value="PENDING_REVIEW">Chờ xét duyệt</option>
              </Select>
            </div>

            <div className="lg:col-span-2 flex gap-2">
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

      {error && (
        <Alert variant="error">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span>{error}</span>
            <Button size="sm" variant="secondary" onClick={fetchUsers}>
              Thử lại
            </Button>
          </div>
        </Alert>
      )}

      {/* Results Summary */}
      {!loading && !error && (
        <div className="flex items-center justify-between text-xs text-slate-600">
          <span>
            Tổng cộng <strong>{meta.total}</strong> tài khoản phù hợp
          </span>
          {meta.last_page > 1 && (
            <span>
              Trang {meta.current_page} / {meta.last_page}
            </span>
          )}
        </div>
      )}

      {/* Accounts List */}
      {loading ? (
        <div className="space-y-3">
          <Skeleton variant="rectangular" height={84} />
          <Skeleton variant="rectangular" height={84} />
          <Skeleton variant="rectangular" height={84} />
        </div>
      ) : users.length === 0 && !error ? (
        <div className="rounded-[var(--radius-lg,12px)] border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
          Không tìm thấy tài khoản nào khớp với điều kiện lọc hiện tại.
        </div>
      ) : (
        <div className="rounded-[var(--radius-lg,12px)] border border-slate-200 bg-white overflow-hidden">
          {/* Desktop Table */}
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Tài khoản &amp; Đơn vị</th>
                  <th className="py-3 px-4">Vai trò</th>
                  <th className="py-3 px-4">Số điện thoại</th>
                  <th className="py-3 px-4">Địa bàn</th>
                  <th className="py-3 px-4">Trạng thái</th>
                  <th className="py-3 px-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {users.map((u) => {
                  const statusMeta = USER_STATUS_META[u.status] ?? {
                    label: 'Không xác định',
                    variant: 'warning' as const,
                  }
                  const locationText = [u.location.commune_name, u.location.province_name]
                    .filter(Boolean)
                    .join(', ')

                  return (
                    <tr key={u.id} className="hover:bg-slate-50/60">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900">{u.full_name}</div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {u.organization_name || 'Chưa cập nhật tên trang trại / đơn vị'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <Badge variant={u.role === 'FARMER' ? 'success' : 'info'} size="sm">
                          {USER_ROLE_LABELS[u.role] ?? u.role}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-mono text-xs text-slate-800">{u.phone}</div>
                        {u.email && <div className="text-xs text-slate-500 mt-0.5">{u.email}</div>}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600">
                        {locationText || 'Chưa cập nhật'}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <Badge variant={statusMeta.variant} size="sm">
                          {statusMeta.label}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="secondary"
                            size="sm"
                            icon={<Eye className="w-3.5 h-3.5" />}
                            onClick={() => void loadUserDetail(u.id)}
                            className="whitespace-nowrap"
                          >
                            Chi tiết
                          </Button>
                          {u.status === 'ACTIVE' ? (
                            <Button
                              variant="destructive"
                              size="sm"
                              icon={<Lock className="w-3.5 h-3.5" />}
                              onClick={() => openActionModal('suspend', u)}
                              className="whitespace-nowrap"
                            >
                              Khóa
                            </Button>
                          ) : (
                            <Button
                              variant="primary"
                              size="sm"
                              icon={<Unlock className="w-3.5 h-3.5" />}
                              onClick={() => openActionModal('activate', u)}
                              className="whitespace-nowrap"
                            >
                              Mở khóa
                            </Button>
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
          <div className="lg:hidden divide-y divide-slate-100">
            {users.map((u) => {
              const statusMeta = USER_STATUS_META[u.status] ?? {
                label: 'Không xác định',
                variant: 'warning' as const,
              }
              const locationText = [u.location.commune_name, u.location.province_name]
                .filter(Boolean)
                .join(', ')

              return (
                <div key={u.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900">{u.full_name}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {u.organization_name || 'Chưa cập nhật tên trang trại / đơn vị'}
                      </div>
                    </div>
                    <Badge variant={statusMeta.variant} size="sm" className="shrink-0 whitespace-nowrap">
                      {statusMeta.label}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                    <Badge variant={u.role === 'FARMER' ? 'success' : 'info'} size="sm">
                      {USER_ROLE_LABELS[u.role] ?? u.role}
                    </Badge>
                    <span className="font-mono text-slate-800">{u.phone}</span>
                    {locationText && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                        {locationText}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={<Eye className="w-3.5 h-3.5" />}
                      onClick={() => void loadUserDetail(u.id)}
                    >
                      Chi tiết
                    </Button>
                    {u.status === 'ACTIVE' ? (
                      <Button
                        variant="destructive"
                        size="sm"
                        icon={<Lock className="w-3.5 h-3.5" />}
                        onClick={() => openActionModal('suspend', u)}
                      >
                        Khóa tài khoản
                      </Button>
                    ) : (
                      <Button
                        variant="primary"
                        size="sm"
                        icon={<Unlock className="w-3.5 h-3.5" />}
                        onClick={() => openActionModal('activate', u)}
                      >
                        Mở khóa
                      </Button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Pagination */}
      {meta.last_page > 1 && (
        <div className="flex items-center justify-end gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Trang trước
          </Button>
          <span className="text-xs text-slate-600 px-2">
            Trang {meta.current_page} / {meta.last_page}
          </span>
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

      {/* Account Detail Modal */}
      <Modal
        isOpen={detailTargetId !== null}
        onClose={() => {
          setDetailTargetId(null)
          setDetailData(null)
          setDetailError(null)
        }}
        title={detailData ? `Hồ sơ tài khoản — ${detailData.data.full_name}` : 'Chi tiết tài khoản'}
        size="lg"
      >
        {detailLoading ? (
          <div className="space-y-3 py-2">
            <Skeleton variant="rectangular" height={72} />
            <Skeleton variant="rectangular" height={96} />
          </div>
        ) : detailError ? (
          <Alert variant="error">
            <div className="text-xs">{detailError}</div>
          </Alert>
        ) : detailData ? (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={detailData.data.role === 'FARMER' ? 'success' : 'info'} size="sm">
                  {USER_ROLE_LABELS[detailData.data.role] ?? detailData.data.role}
                </Badge>
                <Badge
                  variant={USER_STATUS_META[detailData.data.status]?.variant ?? 'warning'}
                  size="sm"
                >
                  {USER_STATUS_META[detailData.data.status]?.label ?? detailData.data.status}
                </Badge>
                <Badge variant={detailData.data.is_profile_completed ? 'success' : 'neutral'} size="sm">
                  {detailData.data.is_profile_completed ? 'Hồ sơ đã hoàn thiện' : 'Hồ sơ chưa hoàn thiện'}
                </Badge>
              </div>
              <span className="text-xs text-slate-500">
                Ngày tạo: {formatAdminDateTime(detailData.data.created_at)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 rounded-[var(--radius-md,8px)] border border-slate-200 p-3.5">
              <div>
                <span className="text-slate-500 block">Họ tên</span>
                <strong className="text-slate-900">{detailData.data.full_name}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Số điện thoại đăng nhập</span>
                <strong className="text-slate-900 font-mono">{detailData.data.phone}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">
                  {detailData.data.role === 'FARMER' ? 'Tên trang trại / hộ sản xuất' : 'Đơn vị thu mua'}
                </span>
                <strong className="text-slate-900">
                  {detailData.data.organization_name || 'Chưa cập nhật'}
                </strong>
              </div>
              <div>
                <span className="text-slate-500 block">Loại hình</span>
                <strong className="text-slate-900">
                  {detailData.data.role === 'BUYER' && detailData.data.buyer_type
                    ? (BUYER_TYPE_LABELS[detailData.data.buyer_type] ?? detailData.data.buyer_type)
                    : detailData.data.account_type
                      ? (ACCOUNT_TYPE_LABELS[detailData.data.account_type] ??
                        detailData.data.account_type)
                      : 'Chưa cập nhật'}
                </strong>
              </div>
              <div>
                <span className="text-slate-500 block">Địa bàn hành chính</span>
                <strong className="text-slate-900">
                  {[
                    detailData.data.location.commune_name,
                    detailData.data.location.province_name,
                  ]
                    .filter(Boolean)
                    .join(', ') || 'Chưa cập nhật'}
                </strong>
              </div>
              <div>
                <span className="text-slate-500 block">Email tài khoản</span>
                <strong className="text-slate-900">{detailData.data.email || 'Không có'}</strong>
              </div>
              {detailData.data.role === 'BUYER' && detailData.data.tax_code && (
                <div>
                  <span className="text-slate-500 block">Mã số thuế</span>
                  <strong className="text-slate-900 font-mono">{detailData.data.tax_code}</strong>
                </div>
              )}
              {detailData.data.role === 'BUYER' && detailData.data.target_crops && (
                <div className="sm:col-span-2">
                  <span className="text-slate-500 block">Nhóm nông sản quan tâm</span>
                  <strong className="text-slate-900 font-medium">
                    {detailData.data.target_crops}
                  </strong>
                </div>
              )}
            </div>

            {/* Activity Stats */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-700">Thống kê hoạt động</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                {detailData.data.role === 'FARMER' ? (
                  <>
                    <div className="rounded border border-slate-200 p-2.5 bg-white">
                      <div className="text-slate-500">Vùng trồng</div>
                      <div className="text-base font-bold text-slate-900 mt-0.5">
                        {detailData.stats.production_areas_count ?? 0}
                      </div>
                    </div>
                    <div className="rounded border border-slate-200 p-2.5 bg-white">
                      <div className="text-slate-500">Tin nguồn cung</div>
                      <div className="text-base font-bold text-slate-900 mt-0.5">
                        {detailData.stats.harvest_listings_count ?? 0}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="rounded border border-slate-200 p-2.5 bg-white">
                    <div className="text-slate-500">Nhu cầu thu mua</div>
                    <div className="text-base font-bold text-slate-900 mt-0.5">
                      {detailData.stats.buyer_demands_count ?? 0}
                    </div>
                  </div>
                )}
                <div className="rounded border border-slate-200 p-2.5 bg-white">
                  <div className="text-slate-500">Đề nghị thu mua</div>
                  <div className="text-base font-bold text-slate-900 mt-0.5">
                    {detailData.stats.proposals_count}
                  </div>
                </div>
                <div className="rounded border border-slate-200 p-2.5 bg-white">
                  <div className="text-slate-500">Thỏa thuận</div>
                  <div className="text-base font-bold text-slate-900 mt-0.5">
                    {detailData.stats.agreements_count}
                  </div>
                </div>
              </div>
            </div>

            {/* Account Moderation History */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <History className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                <span>Lịch sử khóa / mở khóa ({detailData.moderation_history.length})</span>
              </div>
              {detailData.moderation_history.length === 0 ? (
                <div className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded p-3">
                  Chưa có thao tác khóa hoặc mở khóa nào trên tài khoản này.
                </div>
              ) : (
                <ul className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {detailData.moderation_history.map((log) => (
                    <li
                      key={log.id}
                      className="text-xs rounded border border-slate-200 p-2.5 bg-white space-y-1"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">
                          {formatAdminModerationAction(log.action, 'USER')}
                          {log.admin_name ? ` — ${log.admin_name}` : ''}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {formatAdminDateTime(log.created_at)}
                        </span>
                      </div>
                      <p className="text-slate-600">{log.reason}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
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
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setDetailTargetId(null)
                  setDetailData(null)
                }}
              >
                Đóng
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Suspend / Activate Modal */}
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
            <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-[var(--radius-md,8px)] p-3">
              {actionModal.mode === 'suspend' ? (
                <span>
                  Khi khóa tài khoản này, toàn bộ phiên truy cập hiện tại sẽ bị thu hồi ngay lập tức
                  và các nội dung công bố của tài khoản sẽ tạm ngừng hiển thị trên hệ thống.
                </span>
              ) : (
                <span>
                  Mở khóa sẽ khôi phục quyền đăng nhập và hiển thị các nội dung đã duyệt hợp lệ của
                  tài khoản này.
                </span>
              )}
            </div>

            {actionError && (
              <Alert variant="error">
                <span className="text-xs">{actionError}</span>
              </Alert>
            )}

            <Input
              label={actionModal.mode === 'suspend' ? 'Lý do khóa tài khoản' : 'Lý do mở khóa tài khoản'}
              required
              placeholder={
                actionModal.mode === 'suspend'
                  ? 'Nhập lý do cụ thể (ví dụ: Đăng tải thông tin sai lệch cần xác minh)...'
                  : 'Nhập lý do mở khóa (ví dụ: Đã hoàn tất xác minh thông tin)...'
              }
              value={actionReason}
              onChange={(e) => setActionReason(e.target.value)}
              disabled={submitting}
            />

            <div className="flex justify-end gap-2">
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
                {actionModal.mode === 'suspend' ? 'Xác nhận khóa' : 'Xác nhận mở khóa'}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  )
}

export default AdminUsersPage
