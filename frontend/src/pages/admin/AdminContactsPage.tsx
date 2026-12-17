import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { CheckCircle2, Clock, Mail, Phone, RotateCw, Search, X } from 'lucide-react'
import { Alert, Button, Modal, Skeleton } from '../../components/ui'
import {
  contactSubmissionService,
  type AdminContactSubmissionItem,
  type ContactSubmissionStatus,
} from '../../services/api/contactSubmissionService'
import { formatAdminDateTime } from '../../types/adminPortal'
import { parseApiValidationError } from '../../utils/apiError'

type StatusFilter = ContactSubmissionStatus | 'ALL'

const STATUS_LABELS: Record<ContactSubmissionStatus, string> = {
  NEW: 'Mới tiếp nhận',
  IN_PROGRESS: 'Đang xử lý',
  RESOLVED: 'Đã xử lý',
}

function getStatusBadgeClass(status: ContactSubmissionStatus): string {
  if (status === 'NEW') {
    return 'bg-amber-50 text-amber-800 border-amber-200'
  }
  if (status === 'IN_PROGRESS') {
    return 'bg-sky-50 text-sky-800 border-sky-200'
  }
  return 'bg-emerald-50 text-emerald-800 border-emerald-200'
}

export function AdminContactsPage() {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL')
  const [searchInput, setSearchInput] = useState('')
  const [appliedSearch, setAppliedSearch] = useState('')
  const [page, setPage] = useState(1)

  const [items, setItems] = useState<AdminContactSubmissionItem[]>([])
  const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 })
  const [summary, setSummary] = useState({
    total: 0,
    new_count: 0,
    in_progress_count: 0,
    resolved_count: 0,
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [successNotice, setSuccessNotice] = useState<string | null>(null)

  const [selectedItem, setSelectedItem] = useState<AdminContactSubmissionItem | null>(null)
  const [editStatus, setEditStatus] = useState<ContactSubmissionStatus>('IN_PROGRESS')
  const [editNote, setEditNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [modalError, setModalError] = useState<string | null>(null)

  const reqSeqRef = useRef(0)

  const fetchItems = useCallback(async () => {
    const seq = ++reqSeqRef.current
    try {
      setLoading(true)
      setError(null)
      const res = await contactSubmissionService.listAdmin({
        status: statusFilter,
        search: appliedSearch,
        page,
        per_page: 20,
      })
      if (seq !== reqSeqRef.current) return
      setItems(res.data || [])
      setMeta({
        current_page: res.meta?.current_page ?? page,
        last_page: res.meta?.last_page ?? 1,
        total: res.meta?.total ?? (res.data?.length || 0),
      })
      setSummary(
        res.summary ?? {
          total: res.meta?.total ?? 0,
          new_count: 0,
          in_progress_count: 0,
          resolved_count: 0,
        }
      )
    } catch (err) {
      if (seq !== reqSeqRef.current) return
      setError(parseApiValidationError(err, 'Không thể tải danh sách liên hệ tiếp nhận.').message)
    } finally {
      if (seq === reqSeqRef.current) {
        setLoading(false)
      }
    }
  }, [statusFilter, appliedSearch, page])

  useEffect(() => {
    void Promise.resolve().then(() => fetchItems())
  }, [fetchItems])

  const openDetailModal = (item: AdminContactSubmissionItem) => {
    setSelectedItem(item)
    setEditStatus(item.status === 'NEW' ? 'IN_PROGRESS' : item.status)
    setEditNote(item.admin_note ?? '')
    setModalError(null)
  }

  const handleSearchSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setPage(1)
    setAppliedSearch(searchInput.trim())
  }

  const handleClearSearch = () => {
    setSearchInput('')
    setPage(1)
    setAppliedSearch('')
  }

  const handleSaveUpdate = async () => {
    if (!selectedItem) return
    try {
      setSaving(true)
      setModalError(null)
      const res = await contactSubmissionService.updateAdmin(selectedItem.id, {
        status: editStatus,
        admin_note: editNote.trim() || null,
      })
      setSuccessNotice(`Đã cập nhật liên hệ ${res.data.reference_code} sang trạng thái "${STATUS_LABELS[res.data.status]}".`)
      setSelectedItem(null)
      await fetchItems()
    } catch (err) {
      setModalError(parseApiValidationError(err, 'Không thể cập nhật trạng thái liên hệ.').message)
    } finally {
      setSaving(false)
    }
  }

  const filterTabs: Array<{ key: StatusFilter; label: string; count: number }> = [
    { key: 'ALL', label: 'Tất cả', count: summary.total },
    { key: 'NEW', label: 'Mới tiếp nhận', count: summary.new_count },
    { key: 'IN_PROGRESS', label: 'Đang xử lý', count: summary.in_progress_count },
    { key: 'RESOLVED', label: 'Đã xử lý', count: summary.resolved_count },
  ]

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-7 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] sm:text-[30px] font-bold font-heading text-[#063D2C] tracking-tight leading-tight">
            Liên hệ tiếp nhận
          </h1>
          <p className="text-sm text-stone-600 mt-1">
            Quản lý các yêu cầu trao đổi và góp ý gửi từ biểu mẫu trang Về chúng tôi.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchItems()}
          disabled={loading}
          className="self-start sm:self-auto h-[42px] inline-flex items-center justify-center gap-2 px-4 rounded-[12px] bg-white border border-[#DFE7E2] text-[14px] font-semibold text-[#063D2C] hover:bg-[#F5F7F6] hover:border-[#087F5B]/40 transition-colors cursor-pointer disabled:opacity-60"
        >
          <RotateCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Làm mới</span>
        </button>
      </div>

      {successNotice && (
        <Alert variant="success" title="Cập nhật thành công">
          <div className="flex items-center justify-between gap-3">
            <span>{successNotice}</span>
            <button
              type="button"
              onClick={() => setSuccessNotice(null)}
              className="text-xs font-semibold underline cursor-pointer shrink-0"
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

      {/* Filter Tabs + Full-DB Search */}
      <div className="bg-white rounded-2xl border border-[#DFE7E2] p-4 space-y-4 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2">
          {filterTabs.map((tab) => {
            const active = statusFilter === tab.key
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.key)
                  setPage(1)
                }}
                className={`h-10 px-3.5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#087F5B] text-white border-[#087F5B]'
                    : 'bg-[#F8FAF9] text-stone-700 border-[#DFE7E2] hover:bg-[#EEF6F1]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                    active ? 'bg-white/20 text-white' : 'bg-white text-stone-600 border border-stone-200'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            )
          })}
        </div>

        <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Tìm theo mã LH-..., họ tên, email, SĐT hoặc nội dung..."
              aria-label="Tìm kiếm liên hệ"
              className="w-full h-11 pl-10 pr-9 rounded-xl border border-[#DFE7E2] text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#087F5B]/25 focus:border-[#087F5B]"
            />
            {searchInput && (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <Button type="submit" variant="primary" className="h-11 px-5 shrink-0">
            Tìm kiếm
          </Button>
        </form>
      </div>

      {/* List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((idx) => (
            <div key={idx} className="bg-white rounded-2xl border border-[#DFE7E2] p-5">
              <Skeleton className="h-5 w-48 mb-3" />
              <Skeleton className="h-4 w-full mb-2" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#DFE7E2] p-10 text-center space-y-2">
          <p className="text-base font-bold text-[#063D2C]">
            {appliedSearch ? 'Không tìm thấy yêu cầu phù hợp' : 'Chưa có yêu cầu liên hệ nào'}
          </p>
          <p className="text-sm text-stone-600">
            {appliedSearch
              ? 'Thử đổi từ khóa hoặc xóa bộ lọc trạng thái để xem toàn bộ danh sách.'
              : 'Các yêu cầu gửi từ biểu mẫu trên trang Về chúng tôi sẽ hiển thị tại đây.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <article
              key={item.id}
              className="bg-white rounded-2xl border border-[#DFE7E2] p-5 shadow-2xs hover:border-[#087F5B]/40 transition-colors"
            >
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="space-y-2 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-[#F2F7F4] text-[#063D2C] border border-[#DFE7E2]">
                      {item.reference_code}
                    </span>
                    <span
                      className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold border ${getStatusBadgeClass(
                        item.status
                      )}`}
                    >
                      {STATUS_LABELS[item.status]}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs text-stone-500">
                      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                      {formatAdminDateTime(item.created_at)}
                    </span>
                  </div>

                  <h2 className="text-base font-bold text-[#063D2C]">{item.full_name}</h2>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-stone-600">
                    <span className="inline-flex items-center gap-1.5 break-all">
                      <Mail className="w-4 h-4 text-[#087F5B] shrink-0" aria-hidden="true" />
                      {item.email}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Phone className="w-4 h-4 text-[#087F5B] shrink-0" aria-hidden="true" />
                      {item.phone}
                    </span>
                  </div>

                  <p className="text-sm text-stone-800 whitespace-pre-line leading-relaxed bg-[#F8FAF9] border border-[#E6EFEA] rounded-xl p-3.5">
                    {item.message}
                  </p>

                  {item.admin_note && (
                    <div className="text-xs sm:text-sm text-[#065F46] bg-emerald-50/70 border border-emerald-200/80 rounded-xl px-3.5 py-2.5">
                      <span className="font-bold">Ghi chú xử lý:</span> {item.admin_note}
                      {item.handler && (
                        <span className="text-stone-500">
                          {' '}
                          • {item.handler.full_name} ({formatAdminDateTime(item.handled_at)})
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex lg:flex-col items-stretch sm:items-end gap-2 shrink-0">
                  <Button
                    type="button"
                    variant={item.status === 'NEW' ? 'primary' : 'secondary'}
                    onClick={() => openDetailModal(item)}
                    className="h-10 px-4 text-sm whitespace-nowrap"
                  >
                    {item.status === 'RESOLVED' ? 'Xem / Sửa ghi chú' : 'Xử lý yêu cầu'}
                  </Button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Pagination */}
      {meta.last_page > 1 && (
        <div className="flex items-center justify-between gap-3 pt-2">
          <p className="text-sm text-stone-600">
            Trang <strong>{meta.current_page}</strong> / {meta.last_page} ({meta.total} yêu cầu)
          </p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={meta.current_page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Trang trước
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={meta.current_page >= meta.last_page || loading}
              onClick={() => setPage((p) => Math.min(meta.last_page, p + 1))}
            >
              Trang sau
            </Button>
          </div>
        </div>
      )}

      {/* Update Modal */}
      <Modal
        isOpen={selectedItem !== null}
        onClose={() => !saving && setSelectedItem(null)}
        title={
          selectedItem
            ? `Cập nhật liên hệ ${selectedItem.reference_code}`
            : 'Cập nhật liên hệ'
        }
      >
        {selectedItem && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-[#F8FAF9] border border-[#DFE7E2] space-y-1.5 text-sm">
              <p className="font-bold text-[#063D2C]">{selectedItem.full_name}</p>
              <p className="text-stone-600">
                {selectedItem.phone} • {selectedItem.email}
              </p>
              <p className="text-stone-800 whitespace-pre-line pt-1">{selectedItem.message}</p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="contact-admin-status" className="text-sm font-bold text-stone-800 block">
                Trạng thái xử lý
              </label>
              <select
                id="contact-admin-status"
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value as ContactSubmissionStatus)}
                disabled={saving}
                className="w-full h-11 px-3.5 rounded-xl border border-[#DFE7E2] text-sm bg-white text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#087F5B]/25 focus:border-[#087F5B]"
              >
                <option value="NEW">Mới tiếp nhận</option>
                <option value="IN_PROGRESS">Đang xử lý</option>
                <option value="RESOLVED">Đã xử lý</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="contact-admin-note" className="text-sm font-bold text-stone-800 block">
                Ghi chú quản trị (tùy chọn)
              </label>
              <textarea
                id="contact-admin-note"
                rows={3}
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                disabled={saving}
                maxLength={1000}
                placeholder="Ghi nhận kết quả liên hệ lại hoặc hướng xử lý..."
                className="w-full p-3 rounded-xl border border-[#DFE7E2] text-sm bg-white text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#087F5B]/25 focus:border-[#087F5B] resize-none"
              />
            </div>

            {modalError && (
              <Alert variant="error" title="Không thể lưu">
                {modalError}
              </Alert>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setSelectedItem(null)}
                disabled={saving}
              >
                Hủy
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={() => void handleSaveUpdate()}
                disabled={saving}
              >
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>{saving ? 'Đang lưu...' : 'Lưu cập nhật'}</span>
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}

export default AdminContactsPage
