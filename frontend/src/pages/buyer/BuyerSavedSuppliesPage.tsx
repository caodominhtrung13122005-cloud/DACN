import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Bookmark,
  BookmarkX,
  Calendar,
  Edit3,
  Eye,
  Info,
  MapPin,
  RefreshCw,
  Search,
  Send,
  Sprout,
} from 'lucide-react'
import { Alert, Badge, Button, Input, Modal, Skeleton, Textarea } from '../../components/ui'
import {
  BuyerProposalSubmitModal,
  BuyerSupplyDetailModal,
} from '../../features/farming/components/BuyerSupplyActionModals'
import { formatViDate } from '../../features/farming/constants/farmerLabels'
import type { ApiApprovedHarvestSupply } from '../../features/farming/types/apiContract'
import { buyerPortalService } from '../../services/api/buyerPortalService'
import type { ApiBuyerSavedListingItem } from '../../types/buyerPortal'
import { formatKgValue, parseApiValidationError } from '../../utils/apiError'

export function BuyerSavedSuppliesPage() {
  const [statusFilter, setStatusFilter] = useState<'all' | 'available' | 'unavailable'>('all')
  const [keyword, setKeyword] = useState('')
  const [items, setItems] = useState<ApiBuyerSavedListingItem[]>([])
  const [summary, setSummary] = useState({ total: 0, available: 0, unavailable: 0 })
  const [disclaimer, setDisclaimer] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [banner, setBanner] = useState<{ variant: 'success' | 'error'; text: string } | null>(null)

  const [detailSupply, setDetailSupply] = useState<ApiApprovedHarvestSupply | null>(null)
  const [proposalTarget, setProposalTarget] = useState<ApiApprovedHarvestSupply | null>(null)
  const [editingNoteItem, setEditingNoteItem] = useState<ApiBuyerSavedListingItem | null>(null)
  const [noteDraft, setNoteDraft] = useState('')
  const [savingNote, setSavingNote] = useState(false)
  const [removingId, setRemovingId] = useState<number | null>(null)

  const loadSaved = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await buyerPortalService.getSavedListings({
        status: statusFilter,
        q: keyword.trim() || undefined,
      })
      setItems(res.data || [])
      setSummary(res.summary || { total: 0, available: 0, unavailable: 0 })
      setDisclaimer(res.disclaimer || '')
    } catch (err) {
      const parsed = parseApiValidationError(
        err,
        'Không thể tải danh sách nguồn cung đã lưu. Vui lòng thử lại.',
      )
      setError(parsed.message)
    } finally {
      setLoading(false)
    }
  }, [statusFilter, keyword])

  useEffect(() => {
    const t = setTimeout(() => {
      void loadSaved()
    }, 200)
    return () => clearTimeout(t)
  }, [loadSaved])

  const handleSaveNote = async () => {
    if (!editingNoteItem || savingNote) return
    setSavingNote(true)
    setBanner(null)
    try {
      const res = await buyerPortalService.saveListing(
        editingNoteItem.harvest_listing_id,
        noteDraft.trim() || null,
      )
      setBanner({ variant: 'success', text: res.message })
      setEditingNoteItem(null)
      await loadSaved()
    } catch (err) {
      const parsed = parseApiValidationError(err, 'Không thể cập nhật ghi chú.')
      setBanner({ variant: 'error', text: parsed.message })
    } finally {
      setSavingNote(false)
    }
  }

  const handleUnsave = async (listingId: number) => {
    if (removingId !== null) return
    setRemovingId(listingId)
    setBanner(null)
    try {
      const res = await buyerPortalService.unsaveListing(listingId)
      setBanner({ variant: 'success', text: res.message })
      await loadSaved()
    } catch (err) {
      const parsed = parseApiValidationError(err, 'Không thể bỏ lưu tin nguồn cung.')
      setBanner({ variant: 'error', text: parsed.message })
    } finally {
      setRemovingId(null)
    }
  }

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-7 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-[26px] font-extrabold text-[#063D2C] tracking-[-0.02em]">
            Nguồn cung đã lưu
          </h1>
          <p className="text-sm text-[#52645C] mt-1">
            Theo dõi các tin nguồn cung đã đánh dấu, cập nhật ghi chú riêng và gửi đề nghị khi phù hợp kế hoạch thu mua.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void loadSaved()}
            disabled={loading}
            icon={<RefreshCw className={`w-4 h-4 text-[#087F5B] ${loading ? 'animate-spin' : ''}`} />}
            className="rounded-xl h-10 whitespace-nowrap"
          >
            Làm mới
          </Button>
          <Link
            to="/buyer/supply"
            className="inline-flex items-center justify-center gap-2 px-4 h-10 rounded-xl bg-[#087F5B] hover:bg-[#06694B] text-white text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <Search className="w-4 h-4" aria-hidden="true" />
            <span>Khám phá thêm nguồn cung</span>
          </Link>
        </div>
      </div>

      {/* 3 Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white border border-[#DFE7E2] p-4 sm:p-5 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-[#52645C]">Tổng nguồn cung đã lưu</div>
            <div className="font-heading text-2xl font-extrabold text-[#063D2C] mt-1 tabular-nums">
              {loading && items.length === 0 ? <Skeleton className="h-7 w-12 rounded" /> : summary.total}
            </div>
          </div>
          <span className="w-10 h-10 rounded-xl bg-[#E6F3EB] text-[#087F5B] flex items-center justify-center shrink-0">
            <Bookmark className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>
        <div className="rounded-2xl bg-white border border-[#DFE7E2] p-4 sm:p-5 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-[#52645C]">Đang mở kết nối</div>
            <div className="font-heading text-2xl font-extrabold text-[#087F5B] mt-1 tabular-nums">
              {loading && items.length === 0 ? <Skeleton className="h-7 w-12 rounded" /> : summary.available}
            </div>
          </div>
          <span className="w-10 h-10 rounded-xl bg-[#E6F3EB] text-[#087F5B] flex items-center justify-center shrink-0">
            <Sprout className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>
        <div className="rounded-2xl bg-white border border-[#DFE7E2] p-4 sm:p-5 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-[#52645C]">Tạm hết / đã đóng</div>
            <div className="font-heading text-2xl font-extrabold text-[#52645C] mt-1 tabular-nums">
              {loading && items.length === 0 ? <Skeleton className="h-7 w-12 rounded" /> : summary.unavailable}
            </div>
          </div>
          <span className="w-10 h-10 rounded-xl bg-[#F5F7F6] text-[#52645C] flex items-center justify-center shrink-0">
            <BookmarkX className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="rounded-2xl bg-white border border-[#DFE7E2] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#F5F7F6] self-start">
          {(
            [
              { key: 'all', label: `Tất cả (${summary.total})` },
              { key: 'available', label: `Đang mở (${summary.available})` },
              { key: 'unavailable', label: `Tạm hết / đóng (${summary.unavailable})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                statusFilter === tab.key
                  ? 'bg-white text-[#063D2C] shadow-xs'
                  : 'text-[#52645C] hover:text-[#063D2C]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="w-full md:w-80">
          <Input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="Tìm theo tên cây, mã tin, địa bàn, ghi chú..."
          />
        </div>
      </div>

      {banner && (
        <Alert variant={banner.variant}>
          <div className="flex items-center justify-between gap-2">
            <span>{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="text-xs font-semibold underline cursor-pointer shrink-0"
            >
              Ẩn
            </button>
          </div>
        </Alert>
      )}

      {error && (
        <Alert variant="error" title="Không tải được nguồn cung đã lưu">
          <div className="flex items-center justify-between gap-3">
            <span>{error}</span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void loadSaved()}
              icon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Thử lại
            </Button>
          </div>
        </Alert>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          <Skeleton className="h-56 rounded-2xl" />
          <Skeleton className="h-56 rounded-2xl" />
          <Skeleton className="h-56 rounded-2xl" />
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#DFE7E2] p-10 text-center space-y-3">
          <Bookmark className="w-10 h-10 text-[#087F5B]/40 mx-auto" aria-hidden="true" />
          <h2 className="font-heading text-lg font-bold text-[#063D2C]">
            {statusFilter !== 'all' || keyword.trim() !== ''
              ? 'Không tìm thấy nguồn cung phù hợp bộ lọc'
              : 'Chưa có tin nguồn cung nào trong mục này'}
          </h2>
          <p className="text-sm text-[#52645C] max-w-md mx-auto">
            {statusFilter !== 'all' || keyword.trim() !== ''
              ? 'Hãy xóa bộ lọc hoặc đổi từ khóa để xem lại toàn bộ các nguồn cung bạn đã lưu.'
              : 'Khi khám phá nguồn cung, bạn có thể nhấn biểu tượng Lưu để gom các nhà vườn phù hợp vào đây theo dõi và so sánh.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {(statusFilter !== 'all' || keyword.trim() !== '') && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setStatusFilter('all')
                  setKeyword('')
                }}
              >
                Xóa bộ lọc
              </Button>
            )}
            <Link
              to="/buyer/supply"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#087F5B] hover:bg-[#06694B] text-white text-sm font-semibold transition-colors"
            >
              <Search className="w-4 h-4" aria-hidden="true" />
              <span>Đi tới Khám phá nguồn cung</span>
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {items.map((item) => {
            const s = item.supply
            const loc = [s.location?.commune_name, s.location?.province_name]
              .filter(Boolean)
              .join(', ')
            const badgeVariant =
              item.availability_state === 'AVAILABLE'
                ? 'success'
                : item.availability_state === 'OUT_OF_STOCK'
                  ? 'warning'
                  : 'neutral'

            return (
              <div
                key={item.id}
                className="rounded-2xl bg-white border border-[#DFE7E2] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[11px] font-mono font-semibold text-[#087F5B] bg-[#E6F3EB] px-2 py-0.5 rounded">
                        {s.code}
                      </span>
                      <h3 className="font-heading font-bold text-base text-[#063D2C] mt-1.5 line-clamp-1">
                        {[s.crop_name, s.variety].filter(Boolean).join(' — ') || 'Tin nguồn cung'}
                      </h3>
                    </div>
                    <Badge variant={badgeVariant} size="sm">
                      {item.availability_label}
                    </Badge>
                  </div>

                  <div className="space-y-1.5 text-xs text-[#52645C]">
                    <div className="flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#087F5B] shrink-0" aria-hidden="true" />
                      <span className="truncate">{loc || 'Nam Bộ'}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[#087F5B] shrink-0" aria-hidden="true" />
                      <span>
                        Thu hoạch dự kiến: <strong className="text-[#172B24]">{formatViDate(s.expected_harvest_date)}</strong>
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#F5F7F6] px-3.5 py-2.5 flex items-center justify-between text-xs">
                    <span className="text-[#52645C]">Khối lượng còn khả dụng</span>
                    <strong className="text-sm text-[#087F5B] tabular-nums">
                      {formatKgValue(s.available_quantity_kg)}
                    </strong>
                  </div>

                  <div className="rounded-xl border border-dashed border-[#DFE7E2] px-3 py-2 text-xs">
                    <div className="flex items-center justify-between gap-2 text-[#52645C] mb-1">
                      <span className="font-semibold">Ghi chú của tôi</span>
                      {item.is_publicly_visible && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingNoteItem(item)
                            setNoteDraft(item.note || '')
                          }}
                          className="inline-flex items-center gap-1 text-[#087F5B] hover:text-[#063D2C] font-semibold cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" aria-hidden="true" />
                          <span>Sửa</span>
                        </button>
                      )}
                    </div>
                    <p className="text-[#172B24] leading-relaxed">
                      {item.note || 'Chưa có ghi chú riêng.'}
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#DFE7E2] flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={removingId === item.harvest_listing_id}
                    onClick={() => {
                      if (
                        item.note &&
                        item.note.trim().length > 0 &&
                        !window.confirm(
                          'Tin này đang có ghi chú riêng của bạn. Bỏ lưu sẽ xóa cả ghi chú — bạn có chắc muốn bỏ lưu?',
                        )
                      ) {
                        return
                      }
                      void handleUnsave(item.harvest_listing_id)
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 hover:text-red-800 cursor-pointer disabled:opacity-50"
                  >
                    <BookmarkX className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{removingId === item.harvest_listing_id ? 'Đang bỏ lưu...' : 'Bỏ lưu'}</span>
                  </button>

                  <div className="flex items-center gap-2">
                    {item.is_publicly_visible && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        icon={<Eye className="w-3.5 h-3.5" />}
                        onClick={() => setDetailSupply(s)}
                      >
                        Chi tiết
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={!item.can_submit_proposal}
                      icon={<Send className="w-3.5 h-3.5" />}
                      onClick={() => setProposalTarget(s)}
                    >
                      Gửi đề nghị
                    </Button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Non-reservation Disclaimer */}
      <div className="rounded-2xl bg-[#E6F3EB]/60 border border-[#CBEAD5] p-4 flex items-start gap-3 text-xs text-[#172B24]">
        <Info className="w-4 h-4 text-[#087F5B] shrink-0 mt-0.5" aria-hidden="true" />
        <span>
          {disclaimer ||
            'Danh sách nguồn cung đã lưu chỉ dùng để theo dõi; không giữ chỗ, không trừ khối lượng khả dụng và không tự động gửi đề nghị thu mua.'}
        </span>
      </div>

      {/* Edit Personal Note Modal */}
      <Modal
        isOpen={editingNoteItem !== null}
        onClose={() => setEditingNoteItem(null)}
        title="Ghi chú nguồn cung đã lưu"
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-xs text-[#52645C]">
            Ghi chú riêng của bạn giúp ghi nhớ tiêu chuẩn, lịch xe hoặc đợt thu gom cho tin{' '}
            <strong className="text-[#063D2C]">{editingNoteItem?.supply.code}</strong>. Ghi chú này chỉ hiển thị cho riêng bạn.
          </p>
          <Textarea
            label="Ghi chú theo dõi (tối đa 255 ký tự)"
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value.slice(0, 255))}
            rows={3}
            placeholder="Ví dụ: Phù hợp xe tải 5 tấn, cần hỏi độ chín trước 3 ngày..."
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setEditingNoteItem(null)}>
              Hủy
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              loading={savingNote}
              onClick={() => void handleSaveNote()}
            >
              Lưu ghi chú
            </Button>
          </div>
        </div>
      </Modal>

      <BuyerSupplyDetailModal
        isOpen={detailSupply !== null}
        supply={detailSupply}
        loading={false}
        error={null}
        isSaved={true}
        onClose={() => setDetailSupply(null)}
        onOpenProposal={(s) => {
          setDetailSupply(null)
          setProposalTarget(s)
        }}
      />

      <BuyerProposalSubmitModal
        supply={proposalTarget}
        onClose={() => setProposalTarget(null)}
        onSuccess={(msg) => {
          setProposalTarget(null)
          setBanner({ variant: 'success', text: msg })
          void loadSaved()
        }}
      />
    </div>
  )
}

export default BuyerSavedSuppliesPage
