import { useCallback, useEffect, useRef, useState } from 'react'
import { RotateCw } from 'lucide-react'
import { Alert, Button, Skeleton } from '../../components/ui'
import { adminPortalService } from '../../services/api/adminPortalService'
import { formatKgValue, parseApiValidationError } from '../../utils/apiError'
import type { AdminReportData } from '../../types/adminPortal'

function formatAreaHa(raw: string | number): string {
  const num = typeof raw === 'number' ? raw : Number(raw)
  if (!Number.isFinite(num)) return '0 ha'
  return `${new Intl.NumberFormat('vi-VN', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(num)} ha`
}

export function AdminReportsPage() {
  const [periodMonths, setPeriodMonths] = useState<3 | 6 | 12>(6)
  const [data, setData] = useState<AdminReportData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const reqSeqRef = useRef(0)

  const fetchReportData = useCallback(async () => {
    const seq = ++reqSeqRef.current
    try {
      setLoading(true)
      setError(null)
      const res = await adminPortalService.getReports(periodMonths)
      if (seq !== reqSeqRef.current) return
      setData(res)
    } catch (err) {
      if (seq !== reqSeqRef.current) return
      setError(parseApiValidationError(err, 'Không thể tải dữ liệu thống kê hệ thống.').message)
    } finally {
      if (seq === reqSeqRef.current) {
        setLoading(false)
      }
    }
  }, [periodMonths])

  useEffect(() => {
    void Promise.resolve().then(() => fetchReportData())
  }, [fetchReportData])

  const totalManagedAccounts = data ? data.accounts.total_managed : 0
  const totalActiveAccounts = data
    ? data.accounts.farmers_active + data.accounts.buyers_active
    : 0
  const totalSuspendedAccounts = data
    ? data.accounts.farmers_suspended + data.accounts.buyers_suspended
    : 0

  const farmerPct =
    totalManagedAccounts > 0 && data
      ? Math.round((data.accounts.farmers_total / totalManagedAccounts) * 100)
      : 0
  const buyerPct = totalManagedAccounts > 0 ? 100 - farmerPct : 0

  // Pure SVG Donut geometry (168x168 viewBox, r=66, strokeWidth=24)
  const donutRadius = 66
  const donutCircumference = 2 * Math.PI * donutRadius
  const farmerArcLength =
    totalManagedAccounts > 0 && data
      ? (data.accounts.farmers_total / totalManagedAccounts) * donutCircumference
      : 0
  const buyerArcLength =
    totalManagedAccounts > 0 ? Math.max(0, donutCircumference - farmerArcLength) : 0

  const maxPendingBar = data
    ? Math.max(data.moderation.pending_listings, data.moderation.pending_demands, 1)
    : 1
  const listingPendingPct =
    data && data.moderation.pending_listings > 0
      ? Math.max(6, Math.round((data.moderation.pending_listings / maxPendingBar) * 100))
      : 0
  const demandPendingPct =
    data && data.moderation.pending_demands > 0
      ? Math.max(6, Math.round((data.moderation.pending_demands / maxPendingBar) * 100))
      : 0

  const maxCropSeasons =
    data && data.cultivation.crop_structure.length > 0
      ? Math.max(...data.cultivation.crop_structure.map((c) => c.seasons_count), 1)
      : 1

  const maxTrendActivity =
    data && data.monthly_trends.length > 0
      ? Math.max(
          ...data.monthly_trends.map((m) =>
            Math.max(m.new_farmers + m.new_buyers, m.new_seasons, m.new_listings, m.new_agreements),
          ),
          1,
        )
      : 1

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-7 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <h1 className="text-[28px] sm:text-[30px] font-bold font-heading text-[#063D2C] tracking-tight leading-tight">
            Thống kê &amp; báo cáo
          </h1>
          <p className="text-[14px] text-[#52645C] mt-1.5">
            Tổng hợp dữ liệu toàn hệ thống theo thời gian thực
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="group"
            aria-label="Chu kỳ thống kê theo tháng"
            className="inline-flex items-center rounded-[12px] bg-white border border-[#DFE7E2] p-1"
          >
            {([3, 6, 12] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setPeriodMonths(m)}
                className={`h-[34px] px-3 rounded-[8px] text-[13px] font-semibold transition-colors cursor-pointer ${
                  periodMonths === m
                    ? 'bg-[#087F5B] text-white'
                    : 'text-[#52645C] hover:text-[#063D2C] hover:bg-[#F5F7F6]'
                }`}
              >
                {m} tháng
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={fetchReportData}
            disabled={loading}
            className="h-[42px] inline-flex items-center justify-center gap-2 px-4 rounded-[12px] bg-white border border-[#DFE7E2] text-[14px] font-semibold text-[#063D2C] hover:bg-[#F5F7F6] hover:border-[#087F5B]/40 transition-colors cursor-pointer disabled:opacity-60"
          >
            <RotateCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {error && (
        <Alert variant="error">
          <div className="flex flex-wrap items-center justify-between gap-3 text-[14px]">
            <span>{error}</span>
            <Button size="sm" variant="secondary" onClick={fetchReportData}>
              Thử lại
            </Button>
          </div>
        </Alert>
      )}

      {loading && !data ? (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <Skeleton variant="rectangular" height={142} />
            <Skeleton variant="rectangular" height={142} />
            <Skeleton variant="rectangular" height={142} />
            <Skeleton variant="rectangular" height={142} />
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Skeleton variant="rectangular" height={266} />
            <Skeleton variant="rectangular" height={266} />
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Skeleton variant="rectangular" height={290} />
            <Skeleton variant="rectangular" height={290} />
          </div>
        </div>
      ) : data ? (
        <>
          {/* 4 Summary KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="flex flex-col justify-between rounded-[12px] bg-white border border-[#E1E7E3] p-5 min-h-[142px]">
              <span className="text-[15px] font-medium text-[#52645C]">Tổng tài khoản</span>
              <div className="font-heading text-[38px] sm:text-[40px] font-bold text-[#063D2C] tabular-nums leading-none my-2.5 tracking-tight">
                {totalManagedAccounts}
              </div>
              <span className="text-[13px] text-[#52645C] tabular-nums">
                Hoạt động {totalActiveAccounts}
                {totalSuspendedAccounts > 0 ? ` · Khóa ${totalSuspendedAccounts}` : ''}
              </span>
            </div>

            <div className="flex flex-col justify-between rounded-[12px] bg-white border border-[#E1E7E3] p-5 min-h-[142px]">
              <span className="text-[15px] font-medium text-[#52645C]">Nông dân</span>
              <div className="font-heading text-[38px] sm:text-[40px] font-bold text-[#063D2C] tabular-nums leading-none my-2.5 tracking-tight">
                {data.accounts.farmers_total}
              </div>
              <span className="text-[13px] text-[#52645C] tabular-nums">
                Đang hoạt động: {data.accounts.farmers_active}
                {data.accounts.farmers_suspended > 0
                  ? ` · Khóa: ${data.accounts.farmers_suspended}`
                  : ''}
              </span>
            </div>

            <div className="flex flex-col justify-between rounded-[12px] bg-white border border-[#E1E7E3] p-5 min-h-[142px]">
              <span className="text-[15px] font-medium text-[#52645C]">Thương nhân</span>
              <div className="font-heading text-[38px] sm:text-[40px] font-bold text-[#063D2C] tabular-nums leading-none my-2.5 tracking-tight">
                {data.accounts.buyers_total}
              </div>
              <span className="text-[13px] text-[#52645C] tabular-nums">
                Đang hoạt động: {data.accounts.buyers_active}
                {data.accounts.buyers_suspended > 0
                  ? ` · Khóa: ${data.accounts.buyers_suspended}`
                  : ''}
              </span>
            </div>

            <div className="flex flex-col justify-between rounded-[12px] bg-white border border-[#E1E7E3] p-5 min-h-[142px]">
              <span className="text-[15px] font-medium text-[#52645C]">Khối lượng cam kết</span>
              <div className="font-heading text-[32px] sm:text-[36px] font-bold text-[#063D2C] tabular-nums leading-none my-2.5 tracking-tight">
                {formatKgValue(data.connections.total_committed_quantity_kg)}
              </div>
              <span className="text-[13px] text-[#52645C] tabular-nums">
                {data.connections.agreements_active} thỏa thuận hoạt động
              </span>
            </div>
          </div>

          {/* Section 1: Người dùng & kiểm duyệt */}
          <div className="space-y-4">
            <h2 className="text-[20px] font-semibold font-heading text-[#172B24]">
              Người dùng &amp; kiểm duyệt
            </h2>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Account Structure Donut */}
              <section className="rounded-[12px] bg-white border border-[#DFE7E2] p-5 sm:p-6">
                <div>
                  <h3 className="text-[20px] font-semibold font-heading text-[#172B24] leading-snug">
                    Cơ cấu tài khoản
                  </h3>
                  <p className="text-[13px] text-[#52645C] mt-0.5">Theo vai trò</p>
                </div>

                <div className="mt-5 flex flex-col sm:flex-row items-center gap-6 sm:gap-10">
                  <div className="relative w-[168px] h-[168px] shrink-0">
                    <svg
                      viewBox="0 0 168 168"
                      className="w-full h-full -rotate-90"
                      role="img"
                      aria-label={`Biểu đồ cơ cấu tài khoản: ${data.accounts.farmers_total} Nông dân và ${data.accounts.buyers_total} Thương nhân`}
                    >
                      <circle
                        cx="84"
                        cy="84"
                        r={donutRadius}
                        fill="none"
                        stroke="#E6F3EB"
                        strokeWidth="24"
                      />
                      {totalManagedAccounts > 0 && buyerArcLength > 0 && (
                        <circle
                          cx="84"
                          cy="84"
                          r={donutRadius}
                          fill="none"
                          stroke="#A7D5B9"
                          strokeWidth="24"
                          strokeDasharray={`${buyerArcLength} ${donutCircumference}`}
                          strokeDashoffset={-farmerArcLength}
                        />
                      )}
                      {totalManagedAccounts > 0 && farmerArcLength > 0 && (
                        <circle
                          cx="84"
                          cy="84"
                          r={donutRadius}
                          fill="none"
                          stroke="#087F5B"
                          strokeWidth="24"
                          strokeDasharray={`${farmerArcLength} ${donutCircumference}`}
                          strokeDashoffset="0"
                        />
                      )}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                      <span className="font-heading text-[32px] font-bold text-[#063D2C] tabular-nums leading-none">
                        {totalManagedAccounts}
                      </span>
                      <span className="text-[13px] text-[#52645C] mt-1">Tài khoản</span>
                    </div>
                  </div>

                  <div className="flex-1 w-full space-y-5">
                    <div className="flex items-start gap-3">
                      <span
                        className="w-3 h-3 rounded-[3px] bg-[#087F5B] mt-1.5 shrink-0"
                        aria-hidden="true"
                      />
                      <div>
                        <div className="text-[15px] font-medium text-[#172B24]">Nông dân</div>
                        <div className="text-[18px] font-semibold text-[#063D2C] tabular-nums mt-0.5">
                          {data.accounts.farmers_total} · {farmerPct}%
                        </div>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <span
                        className="w-3 h-3 rounded-[3px] bg-[#A7D5B9] mt-1.5 shrink-0"
                        aria-hidden="true"
                      />
                      <div>
                        <div className="text-[15px] font-medium text-[#172B24]">Thương nhân</div>
                        <div className="text-[18px] font-semibold text-[#063D2C] tabular-nums mt-0.5">
                          {data.accounts.buyers_total} · {buyerPct}%
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* Moderation Queue Breakdown */}
              <section className="rounded-[12px] bg-white border border-[#DFE7E2] p-5 sm:p-6 flex flex-col justify-between">
                <div>
                  <h3 className="text-[20px] font-semibold font-heading text-[#172B24] leading-snug">
                    Nội dung cần duyệt
                  </h3>
                  <p className="text-[13px] text-[#52645C] mt-0.5">
                    Chỉ tính tin còn hiệu lực (loại trừ đã hủy / đã đóng)
                  </p>

                  <div className="mt-6 space-y-5">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="text-[15px] font-medium text-[#172B24]">
                          Tin nguồn cung
                        </span>
                        <span
                          className={`text-[16px] font-semibold tabular-nums ${
                            data.moderation.pending_listings > 0
                              ? 'text-[#A36509]'
                              : 'text-[#52645C]'
                          }`}
                        >
                          {data.moderation.pending_listings}
                        </span>
                      </div>
                      <div className="w-full h-4 rounded-[8px] bg-[#E6F3EB] overflow-hidden">
                        <div
                          className="h-full rounded-[8px] bg-[#D7A33D] transition-all duration-300"
                          style={{ width: `${listingPendingPct}%` }}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="text-[15px] font-medium text-[#172B24]">
                          Nhu cầu thu mua
                        </span>
                        <span
                          className={`text-[16px] font-semibold tabular-nums ${
                            data.moderation.pending_demands > 0
                              ? 'text-[#A36509]'
                              : 'text-[#52645C]'
                          }`}
                        >
                          {data.moderation.pending_demands}
                        </span>
                      </div>
                      <div className="w-full h-4 rounded-[8px] bg-[#E6F3EB] overflow-hidden">
                        <div
                          className="h-full rounded-[8px] bg-[#D7A33D] transition-all duration-300"
                          style={{ width: `${demandPendingPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-5 pt-3 border-t border-[#DFE7E2] text-[13px] text-[#52645C] flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
                  <span>
                    Đã công bố:{' '}
                    <strong className="text-[#063D2C]">
                      {data.moderation.approved_listings}
                    </strong>{' '}
                    nguồn cung ·{' '}
                    <strong className="text-[#063D2C]">{data.moderation.approved_demands}</strong>{' '}
                    nhu cầu
                  </span>
                  <span>
                    Tạm ẩn:{' '}
                    <strong className="text-[#172B24]">
                      {data.moderation.hidden_listings + data.moderation.hidden_demands}
                    </strong>
                  </span>
                  <span>
                    Từ chối:{' '}
                    <strong className="text-[#172B24]">
                      {data.moderation.rejected_listings + data.moderation.rejected_demands}
                    </strong>
                  </span>
                </div>
              </section>
            </div>
          </div>

          {/* Section 2: Kết nối đầu ra + Thống kê canh tác (REAL DATABASE STATS) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
            {/* Output Connections */}
            <section className="rounded-[12px] bg-white border border-[#DFE7E2] p-5 sm:p-6">
              <h3 className="text-[20px] font-semibold font-heading text-[#172B24] mb-3">
                Kết nối đầu ra
              </h3>

              <div className="divide-y divide-[#DFE7E2]">
                <div className="flex items-center justify-between gap-4 py-3">
                  <span className="text-[15px] font-medium text-[#172B24]">
                    Tổng đề nghị thu mua
                  </span>
                  <span className="text-[17px] font-semibold text-[#063D2C] tabular-nums">
                    {data.connections.proposals_total}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 py-3">
                  <span className="text-[15px] font-medium text-[#172B24]">
                    Đề nghị chờ phản hồi
                  </span>
                  <span className="text-[17px] font-semibold text-[#063D2C] tabular-nums">
                    {data.connections.proposals_pending}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 py-3">
                  <span className="text-[15px] font-medium text-[#172B24]">
                    Đề nghị đã chấp nhận
                  </span>
                  <span className="text-[17px] font-semibold text-[#063D2C] tabular-nums">
                    {data.connections.proposals_accepted}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 py-3">
                  <span className="text-[15px] font-medium text-[#172B24]">
                    Thỏa thuận hoạt động
                  </span>
                  <span className="text-[17px] font-semibold text-[#063D2C] tabular-nums">
                    {data.connections.agreements_active}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 py-3">
                  <span className="text-[15px] font-medium text-[#172B24]">
                    Hoàn tất / Đã hủy
                  </span>
                  <span className="text-[17px] font-semibold text-[#063D2C] tabular-nums">
                    {data.connections.agreements_completed} /{' '}
                    {data.connections.agreements_cancelled}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 py-3">
                  <span className="text-[15px] font-medium text-[#172B24]">Khối lượng cam kết</span>
                  <span className="text-[17px] font-semibold text-[#063D2C] tabular-nums">
                    {formatKgValue(data.connections.total_committed_quantity_kg)}
                  </span>
                </div>
              </div>
            </section>

            {/* Real Cultivation Statistics */}
            <section className="rounded-[12px] bg-white border border-[#DFE7E2] p-5 sm:p-6">
              <div>
                <h3 className="text-[20px] font-semibold font-heading text-[#172B24]">
                  Thống kê canh tác
                </h3>
                <p className="text-[13px] text-[#52645C] mt-0.5">
                  Tổng hợp toàn hệ thống (quy đổi m² → ha, không cộng trùng vùng trồng qua mùa vụ)
                </p>
              </div>

              <div className="divide-y divide-[#DFE7E2] mt-3">
                <div className="flex items-center justify-between gap-4 py-3">
                  <span className="text-[15px] font-medium text-[#172B24]">Diện tích canh tác</span>
                  <span className="text-[17px] font-semibold text-[#063D2C] tabular-nums">
                    {formatAreaHa(data.cultivation.total_area_ha)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 py-3">
                  <span className="text-[15px] font-medium text-[#172B24]">Số vùng trồng</span>
                  <span className="text-[17px] font-semibold text-[#063D2C] tabular-nums">
                    {data.cultivation.active_areas_count} hoạt động
                    {data.cultivation.inactive_areas_count > 0
                      ? ` · ${data.cultivation.inactive_areas_count} tạm ngưng`
                      : ''}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 py-3">
                  <span className="text-[15px] font-medium text-[#172B24]">
                    Số mùa vụ (không hủy)
                  </span>
                  <span className="text-[17px] font-semibold text-[#063D2C] tabular-nums">
                    {data.cultivation.total_seasons_non_cancelled}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 py-3">
                  <span className="text-[15px] font-medium text-[#172B24]">
                    Sản lượng nguồn cung đăng ký
                  </span>
                  <span className="text-[17px] font-semibold text-[#063D2C] tabular-nums">
                    {formatKgValue(data.cultivation.registered_supply_kg)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 py-3">
                  <span className="text-[15px] font-medium text-[#172B24]">
                    Sản lượng đã duyệt công bố
                  </span>
                  <span className="text-[17px] font-semibold text-[#087F5B] tabular-nums">
                    {formatKgValue(data.cultivation.approved_supply_kg)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 py-3">
                  <span className="text-[15px] font-medium text-[#172B24]">Cơ cấu cây trồng</span>
                  <span className="text-[17px] font-semibold text-[#063D2C] tabular-nums">
                    {data.cultivation.crop_structure.length} loại cây
                  </span>
                </div>
              </div>
            </section>
          </div>

          {/* Section 3: Cơ cấu cây trồng & Địa bàn Nam Bộ */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
            {/* Crop Structure */}
            <section className="rounded-[12px] bg-white border border-[#DFE7E2] p-5 sm:p-6">
              <div className="mb-4">
                <h3 className="text-[20px] font-semibold font-heading text-[#172B24]">
                  Cơ cấu cây trồng
                </h3>
                <p className="text-[13px] text-[#52645C] mt-0.5">
                  Theo số mùa vụ đang ghi nhận (không tính mùa vụ đã hủy)
                </p>
              </div>

              {data.cultivation.crop_structure.length === 0 ? (
                <p className="py-8 text-center text-[14px] text-[#52645C]">
                  Chưa có mùa vụ canh tác nào được ghi nhận.
                </p>
              ) : (
                <div className="space-y-4">
                  {data.cultivation.crop_structure.map((crop) => {
                    const barPct = Math.max(
                      8,
                      Math.round((crop.seasons_count / maxCropSeasons) * 100),
                    )
                    return (
                      <div key={crop.crop_name} className="space-y-1.5">
                        <div className="flex items-baseline justify-between gap-2 text-[14px]">
                          <span className="font-medium text-[#172B24] truncate">
                            {crop.crop_name}
                          </span>
                          <span className="text-[13px] text-[#52645C] tabular-nums shrink-0">
                            <strong className="text-[#063D2C]">{crop.seasons_count}</strong> mùa vụ
                            · {crop.active_areas_count} vùng ({formatAreaHa(crop.area_ha)})
                          </span>
                        </div>
                        <div className="w-full h-2.5 rounded-full bg-[#E6F3EB] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#087F5B]"
                            style={{ width: `${barPct}%` }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>

            {/* Southern Vietnam Province Breakdown */}
            <section className="rounded-[12px] bg-white border border-[#DFE7E2] overflow-hidden">
              <div className="p-5 sm:p-6 pb-3">
                <h3 className="text-[20px] font-semibold font-heading text-[#172B24]">
                  Phân bố theo địa bàn Nam Bộ
                </h3>
                <p className="text-[13px] text-[#52645C] mt-0.5">
                  Tổng hợp vùng trồng đang hoạt động và mùa vụ theo tỉnh/thành
                </p>
              </div>

              {data.cultivation.by_province.length === 0 ? (
                <p className="px-6 py-8 text-center text-[14px] text-[#52645C]">
                  Chưa có dữ liệu vùng trồng theo tỉnh/thành.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[14px]">
                    <thead>
                      <tr className="bg-[#F0F4F1] text-[13px] font-semibold text-[#52645C] border-y border-[#DFE7E2]">
                        <th className="py-3 px-5">Tỉnh / Thành</th>
                        <th className="py-3 px-4 text-right">Vùng trồng</th>
                        <th className="py-3 px-4 text-right">Diện tích</th>
                        <th className="py-3 px-5 text-right">Mùa vụ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DFE7E2]">
                      {data.cultivation.by_province.map((prov) => (
                        <tr key={prov.province_code}>
                          <td className="py-3.5 px-5 font-medium text-[#172B24]">
                            {prov.province_name}
                          </td>
                          <td className="py-3.5 px-4 text-right text-[#52645C] tabular-nums">
                            {prov.areas_count}
                          </td>
                          <td className="py-3.5 px-4 text-right font-semibold text-[#063D2C] tabular-nums">
                            {formatAreaHa(prov.area_ha)}
                          </td>
                          <td className="py-3.5 px-5 text-right text-[#172B24] tabular-nums">
                            {prov.seasons_count}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          {/* Section 4: Monthly Trends (Real Time-Series) */}
          <section className="rounded-[12px] bg-white border border-[#DFE7E2] p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-[20px] font-semibold font-heading text-[#172B24]">
                  Biến động theo thời gian ({data.period_months} tháng gần nhất)
                </h3>
                <p className="text-[13px] text-[#52645C] mt-0.5">
                  Số liệu thực tế theo ngày tạo bản ghi trong cơ sở dữ liệu
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-[12.5px] text-[#52645C]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-[2px] bg-[#063D2C]" />
                  Tài khoản mới
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-[2px] bg-[#087F5B]" />
                  Mùa vụ mới
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-[2px] bg-[#A7D5B9]" />
                  Tin nguồn cung
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-[2px] bg-[#D7A33D]" />
                  Thỏa thuận
                </span>
              </div>
            </div>

            {/* Responsive Grouped Bar Chart (Pure CSS — renders full 3/6/12 month selection without truncation) */}
            <div className="overflow-x-auto">
              <div
                className={`grid gap-3 pt-2 items-end min-h-[156px] ${
                  data.monthly_trends.length <= 3
                    ? 'grid-cols-3'
                    : data.monthly_trends.length <= 6
                      ? 'grid-cols-3 sm:grid-cols-6'
                      : 'grid-cols-12 min-w-[780px]'
                }`}
              >
                {data.monthly_trends.map((m) => {
                  const accountsNew = m.new_farmers + m.new_buyers
                  const hAcc =
                    accountsNew > 0 ? Math.max(10, Math.round((accountsNew / maxTrendActivity) * 112)) : 4
                  const hSea =
                    m.new_seasons > 0 ? Math.max(10, Math.round((m.new_seasons / maxTrendActivity) * 112)) : 4
                  const hList =
                    m.new_listings > 0 ? Math.max(10, Math.round((m.new_listings / maxTrendActivity) * 112)) : 4
                  const hAgr =
                    m.new_agreements > 0 ? Math.max(10, Math.round((m.new_agreements / maxTrendActivity) * 112)) : 4

                  return (
                    <div key={m.month} className="flex flex-col items-center gap-2">
                      <div className="h-[116px] w-full flex items-end justify-center gap-1 px-1 border-b border-[#DFE7E2]">
                        <div
                          title={`Tài khoản mới: ${accountsNew}`}
                          className="w-2.5 sm:w-3 rounded-t-[4px] bg-[#063D2C] transition-all"
                          style={{ height: `${hAcc}px` }}
                        />
                        <div
                          title={`Mùa vụ mới: ${m.new_seasons}`}
                          className="w-2.5 sm:w-3 rounded-t-[4px] bg-[#087F5B] transition-all"
                          style={{ height: `${hSea}px` }}
                        />
                        <div
                          title={`Tin nguồn cung: ${m.new_listings}`}
                          className="w-2.5 sm:w-3 rounded-t-[4px] bg-[#A7D5B9] transition-all"
                          style={{ height: `${hList}px` }}
                        />
                        <div
                          title={`Thỏa thuận: ${m.new_agreements}`}
                          className="w-2.5 sm:w-3 rounded-t-[4px] bg-[#D7A33D] transition-all"
                          style={{ height: `${hAgr}px` }}
                        />
                      </div>
                      <span className="text-[12px] font-medium text-[#52645C] tabular-nums whitespace-nowrap">
                        {m.label}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Monthly Breakdown Table */}
            <div className="overflow-x-auto border border-[#DFE7E2] rounded-[10px]">
              <table className="w-full text-left border-collapse text-[13.5px]">
                <thead>
                  <tr className="bg-[#F0F4F1] text-[12.5px] font-semibold text-[#52645C] border-b border-[#DFE7E2]">
                    <th className="py-2.5 px-4">Tháng</th>
                    <th className="py-2.5 px-3 text-right">Nông dân mới</th>
                    <th className="py-2.5 px-3 text-right">Thương nhân mới</th>
                    <th className="py-2.5 px-3 text-right">Mùa vụ mới</th>
                    <th className="py-2.5 px-3 text-right">Tin nguồn cung</th>
                    <th className="py-2.5 px-3 text-right">Thỏa thuận</th>
                    <th className="py-2.5 px-4 text-right">Cam kết</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DFE7E2] tabular-nums">
                  {data.monthly_trends.map((m) => (
                    <tr key={m.month}>
                      <td className="py-2.5 px-4 font-medium text-[#172B24]">{m.label}</td>
                      <td className="py-2.5 px-3 text-right text-[#52645C]">{m.new_farmers}</td>
                      <td className="py-2.5 px-3 text-right text-[#52645C]">{m.new_buyers}</td>
                      <td className="py-2.5 px-3 text-right text-[#172B24]">{m.new_seasons}</td>
                      <td className="py-2.5 px-3 text-right text-[#172B24]">{m.new_listings}</td>
                      <td className="py-2.5 px-3 text-right text-[#172B24]">{m.new_agreements}</td>
                      <td className="py-2.5 px-4 text-right font-semibold text-[#063D2C]">
                        {formatKgValue(m.committed_kg)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : null}
    </div>
  )
}

export default AdminReportsPage
