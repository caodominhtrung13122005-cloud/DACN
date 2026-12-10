import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  BarChart3,
  Calendar,
  ClipboardList,
  Package,
  Sprout,
  Trees,
} from 'lucide-react'
import { PortalRefreshButton } from '../../components/portal/PortalRefreshButton'
import { Alert, Select, Skeleton } from '../../components/ui'
import { FARMING_ACTIVITY_DISPLAY } from '../../features/farming/constants/farmerLabels'
import { farmerPortalService } from '../../services/api/farmerPortalService'
import { productionAreaService } from '../../services/api/productionAreaService'
import type { FarmerReportsData } from '../../types/farmerPortal'
import type { ProductionArea } from '../../types/productionArea'
import { formatKgValue, parseApiValidationError } from '../../utils/apiError'

type MonthRange = 3 | 6 | 12

function formatHa(value: number): string {
  return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(value)} ha`
}

export function FarmerReportsPage() {
  const [months, setMonths] = useState<MonthRange>(6)
  const [selectedAreaId, setSelectedAreaId] = useState<string>('')
  const [areas, setAreas] = useState<ProductionArea[]>([])
  const [report, setReport] = useState<FarmerReportsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let mounted = true
    void productionAreaService
      .getProductionAreas(1, 100)
      .then((res) => {
        if (mounted) setAreas(res.data || [])
      })
      .catch(() => {
        // Optional filter list
      })
    return () => {
      mounted = false
    }
  }, [])

  const loadReport = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const data = await farmerPortalService.getReports({
        months,
        production_area_id: selectedAreaId || undefined,
      })
      setReport(data)
    } catch (err) {
      setError(parseApiValidationError(err, 'Không thể tải dữ liệu thống kê canh tác.').message)
    } finally {
      setLoading(false)
    }
  }, [months, selectedAreaId])

  useEffect(() => {
    void Promise.resolve().then(() => loadReport())
  }, [loadReport])

  const maxAreaHa = useMemo(() => {
    if (!report || report.areas_breakdown.length === 0) return 1
    return Math.max(0.01, ...report.areas_breakdown.map((a) => a.area_ha))
  }, [report])

  const chartMaxLogs = useMemo(() => {
    if (!report || report.monthly_series.length === 0) return 1
    return Math.max(
      1,
      ...report.monthly_series.map((p) =>
        Math.max(p.logs_count, p.seasons_started_count, p.listings_created_count),
      ),
    )
  }, [report])

  const supplyRateDisplay = useMemo(() => {
    if (!report) return null
    const rate = report.summary.supply_registration_rate_pct
    if (rate === null) return null
    return Math.min(100, Math.max(0, rate))
  }, [report])

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[28px] sm:text-[30px] font-bold text-[#063D2C] tracking-tight leading-tight">
            Thống kê canh tác
          </h1>
          <p className="text-[14px] text-[#52645C] mt-1">
            Tổng hợp diện tích, sản lượng dự kiến, tỷ lệ đăng nguồn cung và tiến độ theo tháng từ dữ liệu thực tế.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="w-full sm:w-48">
            <Select
              aria-label="Lọc theo vùng trồng"
              value={selectedAreaId}
              onChange={(e) => setSelectedAreaId(e.target.value)}
            >
              <option value="">Tất cả vùng trồng</option>
              {areas.map((a) => (
                <option key={a.id} value={String(a.id)}>
                  {a.name}
                </option>
              ))}
            </Select>
          </div>

          <div
            role="group"
            aria-label="Khoảng thời gian thống kê"
            className="inline-flex rounded-xl bg-white border border-[#DFE7E2] p-1"
          >
            {([3, 6, 12] as MonthRange[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMonths(m)}
                className={`px-3 h-9 rounded-lg text-[13px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  months === m
                    ? 'bg-[#087F5B] text-white'
                    : 'text-[#52645C] hover:text-[#063D2C] hover:bg-[#F5F7F6]'
                }`}
              >
                {m} tháng
              </button>
            ))}
          </div>

          <PortalRefreshButton onClick={() => void loadReport()} loading={loading} />
        </div>
      </div>

      {error && (
        <Alert variant="error" title="Không thể tải báo cáo">
          {error}
        </Alert>
      )}

      {/* 4 KPI Cards (Figma 21:610) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {loading && !report ? (
          Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[128px] rounded-xl" />
          ))
        ) : (
          <>
            <div className="bg-white border border-[#DFE7E2] rounded-xl p-5 flex flex-col justify-between min-h-[128px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-[#52645C]">Diện tích vùng trồng</span>
                <Trees className="w-4 h-4 text-[#087F5B]" aria-hidden="true" />
              </div>
              <div className="text-[28px] font-bold text-[#063D2C] leading-tight">
                {formatHa(report?.summary.total_area_ha ?? 0)}
              </div>
              <div className="text-[12px] text-[#52645C]">
                {report?.summary.active_areas ?? 0}/{report?.summary.total_areas ?? 0} vùng đang hoạt động (quy đổi ha)
              </div>
            </div>

            <div className="bg-white border border-[#DFE7E2] rounded-xl p-5 flex flex-col justify-between min-h-[128px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-[#52645C]">Mùa vụ</span>
                <Calendar className="w-4 h-4 text-[#087F5B]" aria-hidden="true" />
              </div>
              <div className="text-[28px] font-bold text-[#063D2C] leading-tight">
                {report?.summary.seasons_count ?? 0}
              </div>
              <div className="text-[12px] text-[#52645C]">
                {report?.summary.active_seasons_count ?? 0} mùa vụ đang theo dõi
              </div>
            </div>

            <div className="bg-white border border-[#DFE7E2] rounded-xl p-5 flex flex-col justify-between min-h-[128px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-[#52645C]">Sản lượng dự kiến cả vụ</span>
                <Sprout className="w-4 h-4 text-[#087F5B]" aria-hidden="true" />
              </div>
              <div className="text-[26px] font-bold text-[#063D2C] leading-tight">
                {formatKgValue(report?.summary.season_expected_yield_total_kg ?? 0)}
              </div>
              <div className="text-[12px] text-[#52645C]">
                Ước tính từ các mùa vụ (tách riêng tin đăng)
              </div>
            </div>

            <div className="bg-white border border-[#DFE7E2] rounded-xl p-5 flex flex-col justify-between min-h-[128px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-[#52645C]">Đã đăng nguồn cung</span>
                <Package className="w-4 h-4 text-[#087F5B]" aria-hidden="true" />
              </div>
              <div className="text-[26px] font-bold text-[#063D2C] leading-tight">
                {formatKgValue(report?.summary.listed_harvest_quantity_total_kg ?? 0)}
              </div>
              <div className="text-[12px] text-[#52645C]">
                Cam kết: {formatKgValue(report?.summary.committed_harvest_quantity_total_kg ?? 0)}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Row 2: Area Breakdown + Supply Registration Rate (Figma 21:610) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 bg-white border border-[#DFE7E2] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[18px] font-semibold text-[#063D2C]">
                Diện tích theo vùng trồng
              </h2>
              <p className="text-[13px] text-[#52645C]">
                Mỗi vùng trồng tính đúng 1 lần, đã chuẩn hóa đơn vị m² sang ha.
              </p>
            </div>
            <Link
              to="/farmer/production-areas"
              className="text-[13px] font-semibold text-[#087F5B] hover:underline shrink-0"
            >
              Xem vùng trồng →
            </Link>
          </div>

          {loading && !report ? (
            <div className="space-y-3">
              <Skeleton className="h-12 rounded-lg" />
              <Skeleton className="h-12 rounded-lg" />
            </div>
          ) : !report || report.areas_breakdown.length === 0 ? (
            <div className="rounded-xl bg-[#F5F7F6] border border-[#DFE7E2] p-6 text-center text-sm text-[#52645C]">
              Chưa có vùng trồng nào để thống kê diện tích.
            </div>
          ) : (
            <div className="space-y-3.5">
              {report.areas_breakdown.map((area) => {
                const pct = Math.max(4, Math.round((area.area_ha / maxAreaHa) * 100))
                return (
                  <div key={area.id} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2 text-[14px]">
                      <div className="min-w-0">
                        <Link
                          to={`/farmer/production-areas/${area.id}`}
                          className="font-semibold text-[#172B24] hover:text-[#087F5B] truncate"
                        >
                          {area.name}
                        </Link>
                        <span className="text-[12px] text-[#52645C] ml-2">
                          {area.seasons_count} vụ · {area.logs_count} nhật ký
                        </span>
                      </div>
                      <span className="font-semibold text-[#063D2C] shrink-0">
                        {formatHa(area.area_ha)}
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-[#F0F4F1] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#087F5B] transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-white border border-[#DFE7E2] rounded-xl p-5 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div>
              <h2 className="text-[18px] font-semibold text-[#063D2C]">
                Tỷ lệ đăng nguồn cung
              </h2>
              <p className="text-[13px] text-[#52645C]">
                So sánh khối lượng đã đăng nguồn cung với sản lượng dự kiến cả vụ (không phải sản lượng đã bán).
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-baseline justify-between">
                <span className="text-[13px] font-medium text-[#52645C]">Tỷ lệ đăng ký đầu ra</span>
                <span className="text-[24px] font-bold text-[#063D2C]">
                  {report?.summary.supply_registration_rate_pct !== null &&
                  report?.summary.supply_registration_rate_pct !== undefined
                    ? `${report.summary.supply_registration_rate_pct}%`
                    : 'Chưa có ước tính'}
                </span>
              </div>
              <div className="h-3 w-full rounded-full bg-[#F0F4F1] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#087F5B] transition-all duration-300"
                  style={{ width: `${supplyRateDisplay ?? 0}%` }}
                />
              </div>
              <p className="text-[12px] text-[#52645C]">
                Đã đăng {formatKgValue(report?.summary.listed_harvest_quantity_total_kg ?? 0)} / Dự kiến{' '}
                {formatKgValue(report?.summary.season_expected_yield_total_kg ?? 0)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-4 border-t border-[#DFE7E2]">
            <div className="rounded-xl bg-[#F5F7F6] border border-[#DFE7E2] p-3.5">
              <div className="flex items-center gap-1.5 text-[12px] text-[#52645C]">
                <ClipboardList className="w-3.5 h-3.5 text-[#087F5B]" />
                <span>Nhật ký canh tác</span>
              </div>
              <div className="text-[22px] font-bold text-[#063D2C] mt-1">
                {report?.summary.farming_logs_count ?? 0}
              </div>
            </div>
            <div className="rounded-xl bg-[#F5F7F6] border border-[#DFE7E2] p-3.5">
              <div className="flex items-center gap-1.5 text-[12px] text-[#52645C]">
                <Package className="w-3.5 h-3.5 text-[#087F5B]" />
                <span>Tin đã duyệt</span>
              </div>
              <div className="text-[22px] font-bold text-[#063D2C] mt-1">
                {report?.summary.listings_approved ?? 0}
              </div>
              <div className="text-[11px] text-[#52645C]">
                Chờ duyệt: {report?.summary.listings_pending ?? 0}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Row 3: Monthly Trends (Real SVG + Tailwind chart, NO fake data when empty) */}
      <section className="bg-white border border-[#DFE7E2] rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-[18px] font-semibold text-[#063D2C] flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-[#087F5B]" aria-hidden="true" />
              <span>Xu hướng hoạt động {months} tháng gần nhất</span>
            </h2>
            <p className="text-[13px] text-[#52645C]">
              Số ghi chép nhật ký, mùa vụ bắt đầu và tin nguồn cung được tạo theo từng tháng.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-[12px] text-[#52645C]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-[#087F5B]" /> Nhật ký
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-[#63B995]" /> Tin nguồn cung
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-[#063D2C]" /> Mùa vụ mới
            </span>
          </div>
        </div>

        {loading && !report ? (
          <Skeleton className="h-[220px] rounded-xl" />
        ) : !report || !report.has_monthly_activity ? (
          <div className="rounded-xl bg-[#F5F7F6] border border-[#DFE7E2] p-8 text-center space-y-2">
            <p className="text-[15px] font-semibold text-[#063D2C]">
              Chưa có hoạt động canh tác trong {months} tháng gần nhất
            </p>
            <p className="text-[13px] text-[#52645C]">
              Biểu đồ sẽ hiển thị tự động khi bạn ghi nhật ký canh tác, tạo mùa vụ mới hoặc đăng tin nguồn cung.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <svg
              role="img"
              aria-label={`Biểu đồ xu hướng hoạt động ${months} tháng gần nhất`}
              viewBox={`0 0 ${Math.max(540, report.monthly_series.length * 88)} 220`}
              className="w-full min-w-[520px] h-[220px]"
            >
              {(chartMaxLogs <= 1 ? [0, 1] : [0, 0.5, 1]).map((ratio, idx) => {
                const y = 175 - ratio * 140
                const labelVal = Math.round(chartMaxLogs * ratio)
                return (
                  <g key={idx}>
                    <line
                      x1="36"
                      y1={y}
                      x2={Math.max(520, report.monthly_series.length * 88 - 16)}
                      y2={y}
                      stroke="#DFE7E2"
                      strokeDasharray={ratio === 0 ? undefined : '4 4'}
                    />
                    <text x="6" y={y + 4} fontSize="11" fill="#52645C">
                      {labelVal}
                    </text>
                  </g>
                )
              })}

              {report.monthly_series.map((point, index) => {
                const groupWidth = Math.max(
                  72,
                  Math.floor((Math.max(500, report.monthly_series.length * 88) - 52) / report.monthly_series.length),
                )
                const baseX = 48 + index * groupWidth
                const hLog = Math.round((point.logs_count / chartMaxLogs) * 140)
                const hList = Math.round((point.listings_created_count / chartMaxLogs) * 140)
                const hSeason = Math.round((point.seasons_started_count / chartMaxLogs) * 140)

                return (
                  <g key={point.month}>
                    <rect
                      x={baseX}
                      y={175 - hLog}
                      width="16"
                      height={Math.max(0, hLog)}
                      rx="4"
                      fill="#087F5B"
                    >
                      <title>{`${point.label}: ${point.logs_count} nhật ký`}</title>
                    </rect>
                    <rect
                      x={baseX + 20}
                      y={175 - hList}
                      width="16"
                      height={Math.max(0, hList)}
                      rx="4"
                      fill="#63B995"
                    >
                      <title>{`${point.label}: ${point.listings_created_count} tin nguồn cung`}</title>
                    </rect>
                    <rect
                      x={baseX + 40}
                      y={175 - hSeason}
                      width="16"
                      height={Math.max(0, hSeason)}
                      rx="4"
                      fill="#063D2C"
                    >
                      <title>{`${point.label}: ${point.seasons_started_count} mùa vụ mới`}</title>
                    </rect>
                    <text
                      x={baseX + 28}
                      y="198"
                      textAnchor="middle"
                      fontSize="11"
                      fill="#52645C"
                    >
                      {point.label}
                    </text>
                  </g>
                )
              })}
            </svg>
          </div>
        )}
      </section>

      {/* Row 4: Crops Breakdown & Activity Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 bg-white border border-[#DFE7E2] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#DFE7E2]">
            <h2 className="text-[17px] font-semibold text-[#063D2C]">Cơ cấu theo cây trồng</h2>
          </div>
          {!report || report.crops_breakdown.length === 0 ? (
            <div className="p-6 text-sm text-[#52645C] space-y-2">
              <p>Chưa có dữ liệu mùa vụ theo cây trồng.</p>
              <Link to="/farmer/seasons?tab=create" className="inline-flex font-semibold text-[#087F5B] hover:underline">
                + Tạo mùa vụ mới →
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F0F4F1] text-[13px] font-semibold text-[#52645C]">
                    <th className="py-3 px-4">Cây trồng</th>
                    <th className="py-3 px-4 text-right">Số vụ</th>
                    <th className="py-3 px-4 text-right">Dự kiến cả vụ</th>
                    <th className="py-3 px-4 text-right">Đã đăng cung</th>
                    <th className="py-3 px-4 text-right">Đã cam kết</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DFE7E2] text-[14px]">
                  {report.crops_breakdown.map((row) => (
                    <tr key={row.crop_name} className="hover:bg-[#F5F7F6]/60">
                      <td className="py-3 px-4 font-semibold text-[#172B24]">{row.crop_name}</td>
                      <td className="py-3 px-4 text-right text-[#52645C]">{row.seasons_count}</td>
                      <td className="py-3 px-4 text-right text-[#172B24]">
                        {formatKgValue(row.expected_yield_kg)}
                      </td>
                      <td className="py-3 px-4 text-right text-[#087F5B] font-medium">
                        {formatKgValue(row.listed_quantity_kg)}
                      </td>
                      <td className="py-3 px-4 text-right text-[#063D2C] font-semibold">
                        {formatKgValue(row.committed_quantity_kg)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-white border border-[#DFE7E2] rounded-xl p-5 space-y-3.5">
          <h2 className="text-[17px] font-semibold text-[#063D2C]">Phân bổ công việc nhật ký</h2>
          {!report || Object.keys(report.activity_breakdown).length === 0 ? (
            <div className="text-sm text-[#52645C] space-y-2">
              <p>Chưa có ghi chép nhật ký nào.</p>
              <Link to="/farmer/logs" className="inline-flex font-semibold text-[#087F5B] hover:underline">
                Mở sổ nhật ký canh tác →
              </Link>
            </div>
          ) : (
            <div className="space-y-2.5">
              {Object.entries(report.activity_breakdown)
                .sort((a, b) => b[1] - a[1])
                .map(([key, count]) => (
                  <div
                    key={key}
                    className="flex items-center justify-between gap-2 py-2 border-b border-[#DFE7E2] last:border-b-0 text-[14px]"
                  >
                    <span className="text-[#172B24]">
                      {FARMING_ACTIVITY_DISPLAY[key as keyof typeof FARMING_ACTIVITY_DISPLAY]?.label || key}
                    </span>
                    <span className="font-semibold text-[#063D2C]">{count} lượt</span>
                  </div>
                ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

export default FarmerReportsPage
