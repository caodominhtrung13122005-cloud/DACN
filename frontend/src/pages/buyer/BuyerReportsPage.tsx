import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  BarChart3,
  CheckCircle2,
  Clock,
  FileCheck2,
  Info,
  MapPin,
  Package,
  RefreshCw,
  Sprout,
} from 'lucide-react'
import { Alert, Button, Skeleton } from '../../components/ui'
import { buyerPortalService } from '../../services/api/buyerPortalService'
import type { ApiBuyerReportData } from '../../types/buyerPortal'
import { formatKgValue, parseApiValidationError } from '../../utils/apiError'

const PERIOD_OPTIONS: Array<{ value: 3 | 6 | 12; label: string }> = [
  { value: 3, label: '3 tháng' },
  { value: 6, label: '6 tháng' },
  { value: 12, label: '12 tháng' },
]

export function BuyerReportsPage() {
  const [months, setMonths] = useState<3 | 6 | 12>(6)
  const [report, setReport] = useState<ApiBuyerReportData | null>(null)
  const [loading, setLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)

  const loadReport = useCallback(async (selectedMonths: 3 | 6 | 12) => {
    setLoading(true)
    setError(null)
    try {
      const data = await buyerPortalService.getReports(selectedMonths)
      setReport(data)
    } catch (err) {
      const parsed = parseApiValidationError(
        err,
        'Không thể tải báo cáo thống kê thu mua. Vui lòng thử lại.',
      )
      setError(parsed.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void Promise.resolve().then(() => loadReport(months))
  }, [months, loadReport])

  const trend = report?.monthly_trend ?? []
  const maxTrendKg = Math.max(
    1,
    ...trend.map((row) => Math.max(Number(row.committed_quantity_kg) || 0, 0)),
  )
  const maxTrendProposals = Math.max(1, ...trend.map((row) => row.proposals_sent))
  const maxFunnel = Math.max(1, ...(report?.funnel ?? []).map((s) => s.count))

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-7 space-y-6">
      {/* Header + Timeframe Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-[26px] font-extrabold text-[#063D2C] tracking-[-0.02em]">
            Thống kê thu mua
          </h1>
          <p className="text-sm text-[#52645C] mt-1">
            Tổng hợp số liệu thực tế về đề nghị, thỏa thuận cam kết, sản lượng và địa bàn thu mua của bạn.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white border border-[#DFE7E2] self-start sm:self-auto">
          {PERIOD_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setMonths(opt.value)}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                months === opt.value
                  ? 'bg-[#087F5B] text-white'
                  : 'text-[#52645C] hover:text-[#063D2C] hover:bg-[#F5F7F6]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <Alert variant="error" title="Không tải được thống kê">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>{error}</span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void loadReport(months)}
              icon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Thử lại
            </Button>
          </div>
        </Alert>
      )}

      {/* 4 Strict Quantity & Conversion KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white border border-[#DFE7E2] p-5 flex items-start justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="text-[13px] font-medium text-[#52645C]">Đã cam kết (chưa hoàn tất)</div>
            {loading ? (
              <Skeleton className="h-7 w-24" />
            ) : (
              <div className="font-heading text-[24px] font-extrabold text-[#087F5B] leading-none tabular-nums">
                {formatKgValue(report?.kpi.confirmed_committed_kg ?? '0')}
              </div>
            )}
            <div className="text-xs text-[#52645C] tabular-nums">
              {report?.kpi.agreements_confirmed ?? 0} thỏa thuận đã xác nhận 2 phía
            </div>
          </div>
          <span className="w-10 h-10 rounded-xl bg-[#E6F3EB] text-[#087F5B] flex items-center justify-center shrink-0">
            <FileCheck2 className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>

        <div className="rounded-2xl bg-white border border-[#DFE7E2] p-5 flex items-start justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="text-[13px] font-medium text-[#52645C]">Đã xác nhận hoàn tất</div>
            {loading ? (
              <Skeleton className="h-7 w-24" />
            ) : (
              <div className="font-heading text-[24px] font-extrabold text-[#063D2C] leading-none tabular-nums">
                {formatKgValue(report?.kpi.completed_quantity_kg ?? '0')}
              </div>
            )}
            <div className="text-xs text-[#52645C] tabular-nums">
              {report?.kpi.agreements_completed ?? 0} thỏa thuận hoàn tất 2 phía
            </div>
          </div>
          <span className="w-10 h-10 rounded-xl bg-[#E6F3EB] text-[#063D2C] flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>

        <div className="rounded-2xl bg-white border border-[#DFE7E2] p-5 flex items-start justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="text-[13px] font-medium text-[#52645C]">Đang giữ chỗ chờ chốt</div>
            {loading ? (
              <Skeleton className="h-7 w-24" />
            ) : (
              <div className="font-heading text-[24px] font-extrabold text-amber-700 leading-none tabular-nums">
                {formatKgValue(report?.kpi.reserved_quantity_kg ?? '0')}
              </div>
            )}
            <div className="text-xs text-[#52645C] tabular-nums">
              {report?.kpi.agreements_pending_confirmation ?? 0} thỏa thuận chờ xác nhận
            </div>
          </div>
          <span className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>

        <div className="rounded-2xl bg-white border border-[#DFE7E2] p-5 flex items-start justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="text-[13px] font-medium text-[#52645C]">Tỉ lệ chấp nhận đề nghị</div>
            {loading ? (
              <Skeleton className="h-7 w-20" />
            ) : (
              <div className="font-heading text-[24px] font-extrabold text-[#063D2C] leading-none tabular-nums">
                {report?.kpi.proposal_acceptance_rate_pct !== null &&
                report?.kpi.proposal_acceptance_rate_pct !== undefined
                  ? `${report.kpi.proposal_acceptance_rate_pct}%`
                  : '—'}
              </div>
            )}
            <div className="text-xs text-[#52645C] tabular-nums">
              {report?.kpi.proposals_accepted ?? 0} chấp nhận · {report?.kpi.proposals_rejected ?? 0} từ chối ·{' '}
              {report?.kpi.proposals_pending ?? 0} chờ
            </div>
          </div>
          <span className="w-10 h-10 rounded-xl bg-[#E6F3EB] text-[#087F5B] flex items-center justify-center shrink-0">
            <BarChart3 className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>
      </div>

      {/* Main Chart + Funnel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Monthly Procurement Trend (SVG + Tailwind) */}
        <section className="xl:col-span-8 rounded-2xl bg-white border border-[#DFE7E2] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-heading text-[16px] font-bold text-[#063D2C]">
                Xu hướng thu mua theo tháng ({months} tháng gần nhất)
              </h2>
              <p className="text-xs text-[#52645C] mt-0.5">
                So sánh sản lượng đã cam kết/hoàn tất (kg) và số lượng đề nghị gửi đi theo từng tháng.
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-[#52645C]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-[#087F5B]" />
                Sản lượng cam kết (kg)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-[#94D3B2]" />
                Đề nghị đã gửi
              </span>
            </div>
          </div>

          {loading ? (
            <Skeleton className="h-56 w-full rounded-xl" />
          ) : (
            <div className="space-y-2">
              <div className="overflow-x-auto">
                <div style={{ minWidth: `${Math.max(480, trend.length * 80)}px` }}>
                  <svg
                    viewBox={`0 0 ${Math.max(480, trend.length * 80)} 234`}
                    className="w-full h-60"
                    role="img"
                    aria-label="Biểu đồ xu hướng thu mua theo tháng"
                  >
                    {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                      const y = 30 + (1 - ratio) * 144
                      return (
                        <line
                          key={ratio}
                          x1="12"
                          y1={y}
                          x2={Math.max(468, trend.length * 80 - 12)}
                          y2={y}
                          stroke="#E7EFEA"
                          strokeWidth="1"
                        />
                      )
                    })}
                    {trend.map((row, idx) => {
                      const totalW = Math.max(480, trend.length * 80)
                      const slotWidth = totalW / Math.max(1, trend.length)
                      const centerX = idx * slotWidth + slotWidth / 2
                      const kgVal = Number(row.committed_quantity_kg) || 0
                      const kgHeight = Math.max(kgVal > 0 ? 6 : 2, (kgVal / maxTrendKg) * 136)
                      const propHeight = Math.max(
                        row.proposals_sent > 0 ? 6 : 2,
                        (row.proposals_sent / maxTrendProposals) * 108,
                      )

                      return (
                        <g key={row.month}>
                          <rect
                            x={centerX - 20}
                            y={174 - kgHeight}
                            width={16}
                            height={kgHeight}
                            rx={4}
                            fill="#087F5B"
                          >
                            <title>{`${row.label}: ${formatKgValue(row.committed_quantity_kg)} cam kết`}</title>
                          </rect>
                          <rect
                            x={centerX + 4}
                            y={174 - propHeight}
                            width={16}
                            height={propHeight}
                            rx={4}
                            fill="#94D3B2"
                          >
                            <title>{`${row.label}: ${row.proposals_sent} đề nghị đã gửi`}</title>
                          </rect>
                          {row.proposals_sent > 0 && (
                            <text
                              x={centerX + 12}
                              y={Math.max(14, 174 - propHeight - 5)}
                              textAnchor="middle"
                              fontSize="9.5"
                              fill="#063D2C"
                              fontWeight="600"
                            >
                              {row.proposals_sent} ĐN
                            </text>
                          )}
                          <text
                            x={centerX}
                            y={198}
                            textAnchor="middle"
                            fontSize="11"
                            fill="#52645C"
                          >
                            {row.label}
                          </text>
                          <text
                            x={centerX}
                            y={214}
                            textAnchor="middle"
                            fontSize="10"
                            fill="#063D2C"
                            fontWeight="600"
                          >
                            {kgVal > 0 ? `${Math.round(kgVal).toLocaleString('vi-VN')}kg` : '0'}
                          </text>
                        </g>
                      )
                    })}
                  </svg>
                </div>
              </div>
              <p className="text-[11.5px] text-[#52645C]">
                Hai cột dùng thang tỷ lệ độc lập (trái: kg cam kết; phải: số đề nghị đã gửi — ký hiệu ĐN).
              </p>
            </div>
          )}
        </section>

        {/* Connection Funnel */}
        <section className="xl:col-span-4 rounded-2xl bg-white border border-[#DFE7E2] p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="font-heading text-[16px] font-bold text-[#063D2C]">
              Tiến trình kết nối thu mua
            </h2>
            <p className="text-xs text-[#52645C] mt-0.5">
              Số lượng thực tế qua từng bước từ đề nghị đến thỏa thuận hoàn tất.
            </p>
          </div>

          {loading ? (
            <div className="space-y-3">
              <Skeleton className="h-12 rounded-xl" />
              <Skeleton className="h-12 rounded-xl" />
              <Skeleton className="h-12 rounded-xl" />
            </div>
          ) : (
            <div className="space-y-3.5">
              {(report?.funnel ?? []).map((step) => {
                const widthPct = Math.max(step.count > 0 ? 8 : 0, Math.round((step.count / maxFunnel) * 100))
                return (
                  <div key={step.key} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[#172B24]">{step.label}</span>
                      <span className="font-bold text-[#063D2C] tabular-nums">{step.count}</span>
                    </div>
                    <div className="h-2.5 rounded-full bg-[#F5F7F6] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#087F5B] transition-all duration-300"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {!loading && report && (
            <div className="pt-3 border-t border-[#DFE7E2] grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl bg-[#F5F7F6] p-2.5">
                <div className="text-[#52645C]">Nhu cầu đang mở</div>
                <div className="font-bold text-[#063D2C] text-sm mt-0.5 tabular-nums">
                  {report.kpi.demands_approved_open} / {report.kpi.demands_total}
                </div>
              </div>
              <div className="rounded-xl bg-[#F5F7F6] p-2.5">
                <div className="text-[#52645C]">Nguồn cung đã lưu</div>
                <div className="font-bold text-[#063D2C] text-sm mt-0.5 tabular-nums">
                  {report.kpi.saved_listings_count} tin
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Crop Breakdown + Province Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl bg-white border border-[#DFE7E2] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sprout className="w-5 h-5 text-[#087F5B]" aria-hidden="true" />
              <h2 className="font-heading text-[16px] font-bold text-[#063D2C]">
                Cơ cấu sản lượng theo cây trồng
              </h2>
            </div>
            <span className="text-xs text-[#52645C]">Đã cam kết &amp; hoàn tất</span>
          </div>

          {loading ? (
            <Skeleton className="h-40 rounded-xl" />
          ) : (report?.by_crop.length ?? 0) === 0 ? (
            <div className="py-8 text-center text-sm text-[#52645C]">
              Chưa có thỏa thuận đã xác nhận hoặc hoàn tất để thống kê theo cây trồng.
            </div>
          ) : (
            <div className="space-y-3.5">
              {report?.by_crop.map((crop) => (
                <div key={crop.crop_name} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="font-semibold text-[#063D2C]">
                      {crop.crop_name}{' '}
                      <span className="text-xs font-normal text-[#52645C]">
                        ({crop.agreements_count} thỏa thuận)
                      </span>
                    </span>
                    <span className="font-bold text-[#087F5B] tabular-nums">
                      {formatKgValue(crop.total_committed_kg)} ({crop.share_pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#F5F7F6] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#087F5B]"
                      style={{ width: `${Math.min(100, crop.share_pct)}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-[#52645C] tabular-nums">
                    Cam kết chưa hoàn tất: {formatKgValue(crop.confirmed_quantity_kg)} · Đã hoàn tất:{' '}
                    {formatKgValue(crop.completed_quantity_kg)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl bg-white border border-[#DFE7E2] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MapPin className="w-5 h-5 text-[#087F5B]" aria-hidden="true" />
              <h2 className="font-heading text-[16px] font-bold text-[#063D2C]">
                Phân bổ theo địa bàn thu mua
              </h2>
            </div>
            <Link
              to="/map"
              className="text-xs font-semibold text-[#087F5B] hover:text-[#063D2C]"
            >
              Mở bản đồ nông nghiệp
            </Link>
          </div>

          {loading ? (
            <Skeleton className="h-40 rounded-xl" />
          ) : (report?.by_province.length ?? 0) === 0 ? (
            <div className="py-8 text-center text-sm text-[#52645C]">
              Chưa có dữ liệu địa bàn từ các thỏa thuận đã xác nhận.
            </div>
          ) : (
            <div className="space-y-3.5">
              {report?.by_province.map((prov) => (
                <div key={prov.province_code} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="font-semibold text-[#063D2C]">
                      {prov.province_name}{' '}
                      <span className="text-xs font-normal text-[#52645C]">
                        ({prov.agreements_count} thỏa thuận)
                      </span>
                    </span>
                    <span className="font-bold text-[#063D2C] tabular-nums">
                      {formatKgValue(prov.total_committed_kg)} ({prov.share_pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#F5F7F6] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#063D2C]"
                      style={{ width: `${Math.min(100, prov.share_pct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Transparency & Data Semantics Note */}
      {report && (
        <div className="rounded-2xl bg-[#E6F3EB]/60 border border-[#CBEAD5] p-4 flex items-start gap-3 text-xs text-[#172B24] leading-relaxed">
          <Info className="w-4 h-4 text-[#087F5B] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-semibold text-[#063D2C] flex items-center gap-1.5">
              <Package className="w-3.5 h-3.5 text-[#087F5B]" aria-hidden="true" />
              <span>Quy ước số liệu thống kê minh bạch</span>
            </p>
            <p>{report.notes.quantity_semantics}</p>
            <p className="text-[#52645C]">{report.notes.no_financial_estimation}</p>
          </div>
        </div>
      )}
    </div>
  )
}

export default BuyerReportsPage
