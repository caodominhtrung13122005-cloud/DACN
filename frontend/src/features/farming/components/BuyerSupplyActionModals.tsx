import { useState, type FormEvent } from 'react'
import { Lock, Send, ShieldCheck } from 'lucide-react'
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
  onClose: () => void
  onOpenProposal: (supply: ApiApprovedHarvestSupply) => void
}

export function BuyerSupplyDetailModal({
  isOpen,
  supply,
  loading,
  error,
  onClose,
  onOpenProposal,
}: BuyerSupplyDetailModalProps) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Chi tiết nguồn cung nông sản"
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
                {supply.reference_price || 'Thỏa thuận khi gửi đề nghị'}
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2 text-xs text-[var(--color-text-secondary)] bg-slate-50 border border-[var(--color-border-subtle)] rounded-[var(--radius-md,8px)] px-3.5 py-2.5">
            <Lock className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Số điện thoại, Zalo và Facebook của nhà vườn được bảo mật và chỉ mở sau khi nhà
              vườn chấp nhận đề nghị và cả hai bên cùng xác nhận thỏa thuận thu mua.
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-[var(--color-border-subtle)]">
            <Button type="button" variant="secondary" size="sm" onClick={onClose}>
              Đóng
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={!canSubmitProposalForSupply(supply)}
              icon={<Send className="w-3.5 h-3.5" />}
              onClick={() => onOpenProposal(supply)}
              data-testid="detail-modal-propose-btn"
            >
              Gửi đề nghị thu mua
            </Button>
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
