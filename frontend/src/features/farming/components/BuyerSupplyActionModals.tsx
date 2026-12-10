import { useEffect, useState, type FormEvent } from 'react'
import { AlertTriangle, Bookmark, BookmarkCheck, Lock, Send, ShieldCheck } from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Input,
  Modal,
  Select,
  Skeleton,
  Textarea,
} from '../../../components/ui'
import {
  formatViDate,
  getListingStatusLabel,
} from '../constants/farmerLabels'
import type { ApiApprovedHarvestSupply } from '../types/apiContract'
import {
  canSubmitProposalForSupply,
  getSupplyStatusBadgeVariant,
} from '../utils/buyerSupplyUtils'
import { buyerPortalService } from '../../../services/api/buyerPortalService'
import { connectionCoreService } from '../../../services/api/connectionCoreService'
import type { ProposalPickupMethod } from '../../../types/connectionCore'
import {
  formatKgValue,
  parseApiValidationError,
  validatePositiveQuantityKg,
} from '../../../utils/apiError'

interface ProposalDraft {
  proposed_quantity_kg: string
  proposed_price: string
  pickup_date: string
  pickup_method: ProposalPickupMethod
  note: string
}

export interface BuyerSupplyDetailModalProps {
  isOpen: boolean
  supply: ApiApprovedHarvestSupply | null
  loading: boolean
  error: string | null
  isSaved?: boolean
  onClose: () => void
  onOpenProposal: (supply: ApiApprovedHarvestSupply) => void
  onOpenSave?: (supply: ApiApprovedHarvestSupply) => void
}

export function BuyerSupplyDetailModal({
  isOpen,
  supply,
  loading,
  error,
  isSaved = false,
  onClose,
  onOpenProposal,
  onOpenSave,
}: BuyerSupplyDetailModalProps) {
  const canPropose = supply ? canSubmitProposalForSupply(supply) : false

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={supply && !canPropose ? 'Chi tiết nguồn cung (Tạm hết khả dụng)' : 'Chi tiết nguồn cung nông sản'}
      size="lg"
    >
      {loading && !supply ? (
        <div className="space-y-3 py-4">
          <Skeleton variant="rectangular" className="h-16 w-full" />
          <Skeleton variant="rectangular" className="h-28 w-full" />
        </div>
      ) : error && !supply ? (
        <div className="space-y-4">
          <Alert variant="error">{error}</Alert>
          <div className="flex justify-end">
            <Button type="button" variant="secondary" size="sm" onClick={onClose}>
              Đóng
            </Button>
          </div>
        </div>
      ) : supply ? (
        <div className="space-y-4 text-sm" data-testid="buyer-supply-detail-modal">
          <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-[var(--color-border-subtle)]">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-mono font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                  {supply.code}
                </span>
                <h3 className="font-heading font-bold text-base text-[var(--color-text-primary)]">
                  {[supply.crop_name, supply.variety].filter(Boolean).join(' — ')}
                </h3>
              </div>
              <div className="text-xs text-[var(--color-text-muted)] mt-1">
                Nhà vườn:{' '}
                <strong className="text-[var(--color-text-primary)]">
                  {supply.producer_summary.farm_name}
                </strong>
                {supply.producer_summary.farming_standard
                  ? ` · Tiêu chuẩn ${supply.producer_summary.farming_standard}`
                  : ''}
              </div>
            </div>
            <Badge variant={getSupplyStatusBadgeVariant(supply.status)}>
              {getListingStatusLabel(supply.status)}
            </Badge>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-[var(--radius-md,8px)] bg-emerald-50/70 border border-emerald-200">
              <div className="text-emerald-900">Khả dụng</div>
              <div className="font-bold text-sm text-emerald-800 mt-0.5">
                {formatKgValue(supply.available_quantity_kg)}
              </div>
            </div>
            <div className="p-3 rounded-[var(--radius-md,8px)] bg-slate-50 border border-[var(--color-border-subtle)]">
              <div className="text-[var(--color-text-muted)]">Dự kiến cung ứng</div>
              <div className="font-semibold text-sm text-[var(--color-text-primary)] mt-0.5">
                {formatKgValue(supply.expected_quantity_kg)}
              </div>
            </div>
            <div className="p-3 rounded-[var(--radius-md,8px)] bg-slate-50 border border-[var(--color-border-subtle)]">
              <div className="text-[var(--color-text-muted)]">Đang giữ chỗ</div>
              <div className="font-semibold text-sm text-amber-800 mt-0.5">
                {formatKgValue(supply.reserved_quantity_kg ?? '0')}
              </div>
            </div>
            <div className="p-3 rounded-[var(--radius-md,8px)] bg-slate-50 border border-[var(--color-border-subtle)]">
              <div className="text-[var(--color-text-muted)]">Đã cam kết</div>
              <div className="font-semibold text-sm text-[var(--color-text-primary)] mt-0.5">
                {formatKgValue(supply.committed_quantity_kg ?? '0')}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-[var(--radius-md,8px)] bg-white border border-[var(--color-border-subtle)] space-y-1">
              <div className="text-[var(--color-text-muted)]">Khu vực sản xuất</div>
              <div className="font-medium text-[var(--color-text-primary)]">
                {[supply.location?.commune_name, supply.location?.province_name]
                  .filter(Boolean)
                  .join(', ') || 'Nam Bộ'}
              </div>
              <div className="text-[11px] text-[var(--color-text-muted)]">
                Chỉ hiển thị địa bàn hành chính cấp tỉnh/xã, bảo mật tọa độ chính xác của vườn
              </div>
            </div>

            <div className="p-3 rounded-[var(--radius-md,8px)] bg-white border border-[var(--color-border-subtle)] space-y-1">
              <div className="text-[var(--color-text-muted)]">Thời điểm thu hoạch dự kiến</div>
              <div className="font-medium text-[var(--color-text-primary)]">
                {formatViDate(supply.expected_harvest_date)} (±{supply.harvest_window_days} ngày)
              </div>
              <div className="text-[11px] text-[var(--color-text-muted)]">
                Sản lượng là mức dự kiến của đợt thu hoạch, không phải hàng lưu kho sẵn
              </div>
            </div>

            <div className="p-3 rounded-[var(--radius-md,8px)] bg-white border border-[var(--color-border-subtle)] space-y-1">
              <div className="text-[var(--color-text-muted)]">Quy cách đóng gói</div>
              <div className="font-medium text-[var(--color-text-primary)]">
                {supply.packaging_spec}
              </div>
            </div>

            <div className="p-3 rounded-[var(--radius-md,8px)] bg-white border border-[var(--color-border-subtle)] space-y-1">
              <div className="text-[var(--color-text-muted)]">Giá tham khảo</div>
              <div className="font-semibold text-[var(--color-text-primary)]">
                {supply.reference_price ? (
                  <>
                    <span>{supply.reference_price}</span>
                    {/^\d+([.,]\d+)?$/.test(supply.reference_price.trim()) && (
                      <span className="text-amber-700 font-medium ml-1">(chưa ghi đơn vị)</span>
                    )}
                  </>
                ) : (
                  'Thỏa thuận khi gửi đề nghị'
                )}
              </div>
            </div>
          </div>

          {!canPropose && (
            <div className="flex items-start gap-2.5 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Tin nguồn cung này hiện <strong>tạm hết khối lượng khả dụng</strong> (đã được giữ chỗ hoặc cam kết hết). Bạn không thể gửi thêm đề nghị lúc này nhưng có thể lưu theo dõi phòng trường hợp nhà vườn có lượng mở lại.
              </span>
            </div>
          )}

          <div className="flex items-start gap-2 text-xs text-[var(--color-text-secondary)] bg-slate-50 border border-[var(--color-border-subtle)] rounded-[var(--radius-md,8px)] px-3.5 py-2.5">
            <Lock className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Số điện thoại, Zalo và Facebook của nhà vườn được bảo mật và chỉ mở sau khi nhà
              vườn chấp nhận đề nghị và cả hai bên cùng xác nhận thỏa thuận thu mua.
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--color-border-subtle)]">
            <div>
              {onOpenSave && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  icon={isSaved ? <BookmarkCheck className="w-3.5 h-3.5 text-[#087F5B]" /> : <Bookmark className="w-3.5 h-3.5" />}
                  onClick={() => onOpenSave(supply)}
                >
                  {isSaved ? 'Đã lưu · Sửa ghi chú' : 'Lưu nguồn cung'}
                </Button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={onClose}>
                Đóng
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={!canPropose}
                icon={<Send className="w-3.5 h-3.5" />}
                onClick={() => onOpenProposal(supply)}
                data-testid="detail-modal-propose-btn"
              >
                {canPropose ? 'Gửi đề nghị thu mua' : 'Tạm hết khối lượng'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </Modal>
  )
}

export interface BuyerProposalSubmitModalProps {
  supply: ApiApprovedHarvestSupply | null
  onClose: () => void
  onSuccess: (message: string) => void
}

function BuyerProposalForm({
  supply,
  onClose,
  onSuccess,
}: {
  supply: ApiApprovedHarvestSupply
  onClose: () => void
  onSuccess: (message: string) => void
}) {
  const [draft, setDraft] = useState<ProposalDraft>(() => ({
    proposed_quantity_kg: '',
    proposed_price: supply.reference_price || '',
    pickup_date: supply.expected_harvest_date || '',
    pickup_method: 'AT_FARM',
    note: '',
  }))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting) return

    setSubmitError(null)
    const errs: Record<string, string> = {}

    const maxAvail = Number(supply.available_quantity_kg)
    const qtyCheck = validatePositiveQuantityKg(draft.proposed_quantity_kg, {
      required: true,
      fieldLabel: 'Khối lượng đề nghị',
      requiredMessage: 'Vui lòng nhập khối lượng muốn đề nghị (kg).',
      max: Number.isFinite(maxAvail) ? maxAvail : undefined,
      maxMessage: `Khối lượng đề nghị không được vượt quá phần khả dụng hiện tại (${formatKgValue(supply.available_quantity_kg)}).`,
    })
    if (!qtyCheck.valid && qtyCheck.error) {
      errs.proposed_quantity_kg = qtyCheck.error
    }

    if (!draft.proposed_price.trim() || draft.proposed_price.trim().length < 2) {
      errs.proposed_price = 'Vui lòng nhập mức giá đề xuất.'
    }

    if (!draft.pickup_date) {
      errs.pickup_date = 'Vui lòng chọn ngày nhận hàng dự kiến.'
    }

    setErrors(errs)
    if (Object.keys(errs).length > 0 || !qtyCheck.normalized) return

    setSubmitting(true)
    try {
      const res = await connectionCoreService.createBuyerProposal({
        listing_id: supply.id,
        proposed_quantity_kg: qtyCheck.normalized,
        proposed_price: draft.proposed_price.trim(),
        pickup_date: draft.pickup_date,
        pickup_method: draft.pickup_method,
        note: draft.note.trim() || null,
      })
      onSuccess(
        `${res.message} Bạn có thể theo dõi phản hồi của nhà vườn tại mục Đề nghị thu mua.`,
      )
    } catch (err) {
      const parsed = parseApiValidationError(
        err,
        'Không thể gửi đề nghị thu mua. Vui lòng kiểm tra lại thông tin.',
      )
      setErrors(parsed.fieldErrors)
      setSubmitError(parsed.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4 text-sm">
      <div className="p-3 rounded-[var(--radius-md,8px)] bg-emerald-50/60 border border-emerald-200/80 space-y-1 text-xs">
        <div className="font-semibold text-emerald-950">
          {[supply.crop_name, supply.variety].filter(Boolean).join(' — ')} ({supply.code})
        </div>
        <div className="text-emerald-900">
          Nhà vườn: <strong>{supply.producer_summary.farm_name}</strong> · Khả dụng hiện tại:{' '}
          <strong>{formatKgValue(supply.available_quantity_kg)}</strong>
        </div>
      </div>

      {submitError && <Alert variant="error">{submitError}</Alert>}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Input
          id="proposal-qty-input"
          label="Khối lượng đề nghị (kg)"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          required
          placeholder={`Tối đa ${supply.available_quantity_kg}`}
          value={draft.proposed_quantity_kg}
          onChange={(e) => {
            setDraft((prev) => ({ ...prev, proposed_quantity_kg: e.target.value }))
            setErrors((prev) => ({ ...prev, proposed_quantity_kg: '' }))
          }}
          error={errors.proposed_quantity_kg || undefined}
          disabled={submitting}
        />

        <Input
          id="proposal-price-input"
          label="Mức giá đề xuất"
          required
          placeholder="VD: 46.000 đ/kg tại vườn"
          value={draft.proposed_price}
          onChange={(e) => {
            setDraft((prev) => ({ ...prev, proposed_price: e.target.value }))
            setErrors((prev) => ({ ...prev, proposed_price: '' }))
          }}
          error={errors.proposed_price || undefined}
          disabled={submitting}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Input
          id="proposal-pickup-date-input"
          label="Ngày dự kiến nhận hàng"
          type="date"
          required
          value={draft.pickup_date}
          onChange={(e) => {
            setDraft((prev) => ({ ...prev, pickup_date: e.target.value }))
            setErrors((prev) => ({ ...prev, pickup_date: '' }))
          }}
          error={errors.pickup_date || undefined}
          disabled={submitting}
        />

        <Select
          id="proposal-pickup-method-select"
          label="Hình thức giao nhận"
          required
          value={draft.pickup_method}
          onChange={(e) =>
            setDraft((prev) => ({
              ...prev,
              pickup_method: e.target.value as ProposalPickupMethod,
            }))
          }
          disabled={submitting}
        >
          <option value="AT_FARM">Nhận tại vườn</option>
          <option value="AT_COLLECTION_POINT">Nhận tại điểm tập kết</option>
        </Select>
      </div>

      <Textarea
        id="proposal-note-input"
        label="Ghi chú gửi nhà vườn (không bắt buộc)"
        rows={3}
        placeholder="Ví dụ: Yêu cầu phân loại trái đều, khung giờ xe vào bốc hàng..."
        value={draft.note}
        onChange={(e) => setDraft((prev) => ({ ...prev, note: e.target.value }))}
        disabled={submitting}
      />

      <div className="flex items-start gap-2 text-xs text-[var(--color-text-muted)] bg-slate-50 border border-[var(--color-border-subtle)] rounded-[var(--radius-md,8px)] px-3 py-2">
        <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
        <span>
          Đề nghị mới gửi chưa giữ chỗ khối lượng. Khi nhà vườn chấp nhận, hệ thống mới giữ chỗ
          và tạo thỏa thuận để cả hai bên cùng xác nhận.
        </span>
      </div>

      <div className="flex items-center justify-end gap-2 pt-2">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={submitting}
          onClick={onClose}
        >
          Quay lại
        </Button>
        <Button
          type="submit"
          variant="primary"
          size="sm"
          disabled={submitting}
          loading={submitting}
          icon={<Send className="w-3.5 h-3.5" />}
          data-testid="submit-proposal-modal-btn"
        >
          {submitting ? 'Đang gửi...' : 'Gửi đề nghị thu mua'}
        </Button>
      </div>
    </form>
  )
}

export function BuyerProposalSubmitModal({
  supply,
  onClose,
  onSuccess,
}: BuyerProposalSubmitModalProps) {
  return (
    <Modal
      isOpen={supply !== null}
      onClose={onClose}
      title="Gửi đề nghị thu mua tới nhà vườn"
      size="md"
    >
      {supply && (
        <BuyerProposalForm
          key={supply.id}
          supply={supply}
          onClose={onClose}
          onSuccess={onSuccess}
        />
      )}
    </Modal>
  )
}


export interface BuyerSaveSupplyModalProps {
  supply: ApiApprovedHarvestSupply | null
  isSaved: boolean
  initialNote?: string | null
  onClose: () => void
  onSaved: (listingId: number, saved: boolean, message: string) => void
}

export function BuyerSaveSupplyModal({
  supply,
  isSaved,
  initialNote,
  onClose,
  onSaved,
}: BuyerSaveSupplyModalProps) {
  const [note, setNote] = useState(initialNote || '')
  const [loadingNote, setLoadingNote] = useState(
    Boolean(supply && isSaved && initialNote === undefined),
  )
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Prevent silently wiping an existing saved note when callers omit initialNote
  useEffect(() => {
    if (!supply || !isSaved || initialNote !== undefined) return
    let active = true
    void buyerPortalService
      .getSavedListings()
      .then((res) => {
        if (!active) return
        const matched = (res.data ?? []).find((item) => item.harvest_listing_id === supply.id)
        if (matched?.note) {
          setNote(matched.note)
        }
      })
      .catch(() => {
        // Keep current draft on transient lookup failure
      })
      .finally(() => {
        if (active) setLoadingNote(false)
      })
    return () => {
      active = false
    }
  }, [supply, isSaved, initialNote])

  const handleSave = async () => {
    if (!supply || submitting) return
    setSubmitting(true)
    setError(null)
    try {
      const res = await buyerPortalService.saveListing(supply.id, note.trim() || null)
      onSaved(supply.id, true, res.message)
    } catch (err) {
      const parsed = parseApiValidationError(err, 'Không thể lưu tin nguồn cung. Vui lòng thử lại.')
      setError(parsed.message)
    } finally {
      setSubmitting(false)
    }
  }

  const handleUnsave = async () => {
    if (!supply || submitting) return
    setSubmitting(true)
    setError(null)
    try {
      const res = await buyerPortalService.unsaveListing(supply.id)
      onSaved(supply.id, false, res.message)
    } catch (err) {
      const parsed = parseApiValidationError(err, 'Không thể bỏ lưu tin nguồn cung.')
      setError(parsed.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      isOpen={supply !== null}
      onClose={() => !submitting && onClose()}
      title={isSaved ? 'Cập nhật nguồn cung đã lưu' : 'Lưu nguồn cung theo dõi'}
      size="sm"
    >
      {supply && (
        <div className="space-y-4 text-sm">
          <div className="rounded-xl bg-[#F5F7F6] border border-[#DFE7E2] p-3 text-xs space-y-1">
            <div className="font-semibold text-[#063D2C]">
              {[supply.crop_name, supply.variety].filter(Boolean).join(' — ')} ({supply.code})
            </div>
            <div className="text-[#52645C]">
              Còn khả dụng: <strong className="text-[#087F5B]">{formatKgValue(supply.available_quantity_kg)}</strong> ·{' '}
              {[supply.location?.commune_name, supply.location?.province_name].filter(Boolean).join(', ') || 'Nam Bộ'}
            </div>
          </div>

          {error && <Alert variant="error">{error}</Alert>}

          <Textarea
            label="Ghi chú riêng của bạn (không bắt buộc, tối đa 255 ký tự)"
            value={note}
            onChange={(e) => setNote(e.target.value.slice(0, 255))}
            rows={3}
            placeholder={
              loadingNote
                ? 'Đang tải ghi chú đã lưu...'
                : 'VD: Nguồn đạt VietGAP, ưu tiên kiểm tra độ chín trước thu hoạch...'
            }
            disabled={submitting || loadingNote}
          />

          <p className="text-[11px] text-[#52645C] leading-relaxed">
            Lưu nguồn cung chỉ dùng để đánh dấu theo dõi; không giữ chỗ, không trừ khối lượng khả dụng và không gửi đề nghị tự động.
          </p>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#DFE7E2]">
            {isSaved ? (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleUnsave()}
                className="text-xs font-semibold text-red-700 hover:text-red-800 cursor-pointer disabled:opacity-50"
              >
                Bỏ lưu tin này
              </button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <Button type="button" variant="secondary" size="sm" disabled={submitting} onClick={onClose}>
                Đóng
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={submitting}
                disabled={submitting || loadingNote}
                onClick={() => void handleSave()}
              >
                {isSaved ? 'Cập nhật ghi chú' : 'Lưu nguồn cung'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  )
}
