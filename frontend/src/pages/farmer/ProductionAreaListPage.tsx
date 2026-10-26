import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  AlertCircle,
  CheckCircle2,
  MapPin,
  Plus,
  RotateCw,
  Sprout,
  Trees,
} from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Pagination,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui'
import { productionAreaService } from '../../services/api/productionAreaService'
import type {
  LaravelPaginationMeta,
  ProductionArea,
} from '../../types/productionArea'

export function ProductionAreaListPage() {
  const location = useLocation()
  const [productionAreas, setProductionAreas] = useState<ProductionArea[]>([])
  const [meta, setMeta] = useState<LaravelPaginationMeta | null>(null)
  const [currentPage, setCurrentPage] = useState<number>(1)
  const [loading, setLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)
  const [successBanner, setSuccessBanner] = useState<string | null>(() => {
    const state = location.state as { createdSuccess?: boolean; createdName?: string } | null
    if (state?.createdSuccess) {
      return state.createdName
        ? `Đã tạo thành công vùng sản xuất "${state.createdName}".`
        : 'Đã tạo thành công vùng sản xuất mới.'
    }
    return null
  })

  const fetchProductionAreas = useCallback(async (page: number) => {
    try {
      setLoading(true)
      setError(null)
      const res = await productionAreaService.getProductionAreas(page, 15)
      setProductionAreas(res.data || [])
      setMeta(res.meta || null)
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'response' in err
          ? (err as { response?: { data?: { message?: string } } }).response?.data?.message ||
            'Không thể tải danh sách vùng sản xuất. Vui lòng kiểm tra kết nối.'
          : 'Không thể tải danh sách vùng sản xuất. Vui lòng kiểm tra kết nối.'
      setError(message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchProductionAreas(currentPage)
  }, [currentPage, fetchProductionAreas])

  const handlePageChange = (newPage: number) => {
    setCurrentPage(newPage)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  // Format administrative location string safely
  const formatLocation = (area: ProductionArea): string => {
    if (area.commune) {
      const communeName = area.commune.name
      const provinceName = area.commune.parent?.name
      if (provinceName) {
        return `${communeName}, ${provinceName}`
      }
      return communeName
    }
    return `Mã xã: ${area.commune_code}`
  }

  // Format area display with unit
  const formatArea = (area: ProductionArea): string => {
    const val = Number(area.area_value)
    const formattedVal = isNaN(val)
      ? area.area_value
      : val.toLocaleString('vi-VN', { maximumFractionDigits: 2 })
    return `${formattedVal} ${area.area_unit}`
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-[var(--color-border-subtle)]">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold font-heading text-[var(--color-text-primary)]">
              Vùng sản xuất của tôi
            </h1>
            {!loading && meta && (
              <Badge variant="neutral" size="sm" className="font-mono">
                {meta.total} vùng
              </Badge>
            )}
          </div>
          <p className="text-xs sm:text-sm text-[var(--color-text-muted)] mt-1">
            Quản lý các thửa vườn, nông trại và tọa độ sản xuất được số hóa phục vụ liên kết chuỗi
          </p>
        </div>

        <Link to="/farmer/production-areas/new">
          <Button
            variant="primary"
            size="md"
            icon={<Plus className="w-4 h-4" />}
            className="w-full sm:w-auto shadow-sm"
          >
            Thêm vùng sản xuất
          </Button>
        </Link>
      </div>

      {/* Creation Success Alert */}
      {successBanner && (
        <Alert
          variant="success"
          title="Thành công"
          icon={<CheckCircle2 className="w-5 h-5" />}
        >
          <div className="flex items-center justify-between gap-3 mt-0.5">
            <span>{successBanner}</span>
            <button
              type="button"
              onClick={() => setSuccessBanner(null)}
              className="text-xs text-emerald-800 hover:text-emerald-950 underline font-medium"
            >
              Đóng
            </button>
          </div>
        </Alert>
      )}

      {/* Error Alert with Retry */}
      {error && (
        <Alert
          variant="error"
          title="Không thể tải dữ liệu"
          icon={<AlertCircle className="w-5 h-5" />}
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mt-1">
            <span>{error}</span>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => fetchProductionAreas(currentPage)}
              icon={<RotateCw className="w-3.5 h-3.5" />}
            >
              Thử lại
            </Button>
          </div>
        </Alert>
      )}

      {/* Loading Skeleton State */}
      {loading && (
        <div className="space-y-3">
          <div className="hidden md:block">
            <div className="bg-white rounded-[var(--radius-md,8px)] border border-[var(--color-border-default)] p-4 space-y-3">
              <Skeleton variant="text" width="30%" height={24} />
              <Skeleton variant="rectangular" height={40} />
              <Skeleton variant="rectangular" height={40} />
              <Skeleton variant="rectangular" height={40} />
            </div>
          </div>
          <div className="md:hidden space-y-3">
            {[1, 2, 3].map((n) => (
              <Card key={n} className="p-4 space-y-2">
                <Skeleton variant="text" width="60%" height={20} />
                <Skeleton variant="text" width="40%" height={16} />
                <Skeleton variant="text" width="80%" height={16} />
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Empty State */}
      {!loading && !error && productionAreas.length === 0 && (
        <EmptyState
          icon={<Trees className="w-8 h-8 text-emerald-600" />}
          title="Chưa có vùng sản xuất nào"
          description="Đăng ký thửa vườn hoặc vùng canh tác đầu tiên của bạn để chuẩn bị liên kết nguồn cung và minh bạch dữ liệu sản xuất."
          action={
            <Link to="/farmer/production-areas/new">
              <Button
                variant="primary"
                size="md"
                icon={<Plus className="w-4 h-4" />}
              >
                Tạo vùng sản xuất đầu tiên
              </Button>
            </Link>
          }
        />
      )}

      {/* Data Presentation (Desktop Table + Mobile Cards) */}
      {!loading && !error && productionAreas.length > 0 && (
        <div className="space-y-4">
          {/* Desktop Table (>= 768px) */}
          <div className="hidden md:block">
            <TableContainer>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12 text-center">STT</TableHead>
                    <TableHead>Tên vùng sản xuất</TableHead>
                    <TableHead>Địa bàn hành chính</TableHead>
                    <TableHead className="text-right">Diện tích</TableHead>
                    <TableHead>Tiêu chuẩn canh tác</TableHead>
                    <TableHead>Mã định danh</TableHead>
                    <TableHead className="text-center">Trạng thái</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {productionAreas.map((area, index) => {
                    const stt = (meta ? (meta.current_page - 1) * meta.per_page : 0) + index + 1
                    return (
                      <TableRow key={area.id}>
                        <TableCell className="text-center font-mono text-xs text-[var(--color-text-muted)]">
                          {stt}
                        </TableCell>
                        <TableCell>
                          <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                            <Sprout className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span>{area.name}</span>
                          </div>
                          {area.is_gps_public && (
                            <span className="text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded font-medium mt-0.5 inline-block">
                              GPS công khai
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1 text-slate-700 text-xs">
                            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{formatLocation(area)}</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-right font-medium text-slate-900 font-mono text-xs">
                          {formatArea(area)}
                        </TableCell>
                        <TableCell>
                          {area.farming_standard ? (
                            <Badge variant="success" size="sm">
                              {area.farming_standard}
                            </Badge>
                          ) : (
                            <span className="text-xs text-[var(--color-text-muted)] italic">
                              Chưa công bố
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="space-y-0.5 text-[11px] font-mono">
                            {area.certified_area_code && (
                              <div className="text-emerald-800 font-semibold">
                                MS: {area.certified_area_code}
                              </div>
                            )}
                            {area.internal_code && (
                              <div className="text-slate-500">
                                NB: {area.internal_code}
                              </div>
                            )}
                            {!area.certified_area_code && !area.internal_code && (
                              <span className="text-slate-400 text-xs">—</span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-center">
                          {area.status === 'ACTIVE' ? (
                            <Badge variant="success" size="sm">
                              Đang hoạt động
                            </Badge>
                          ) : (
                            <Badge variant="neutral" size="sm">
                              Tạm ngưng
                            </Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          </div>

          {/* Mobile Cards (< 768px) */}
          <div className="md:hidden space-y-3">
            {productionAreas.map((area, index) => {
              const stt = (meta ? (meta.current_page - 1) * meta.per_page : 0) + index + 1
              return (
                <Card key={area.id} className="p-4 space-y-3 border-l-4 border-l-emerald-600">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-mono font-bold text-slate-400">
                          #{stt}
                        </span>
                        <h3 className="font-semibold text-slate-900 text-sm flex items-center gap-1">
                          <Sprout className="w-4 h-4 text-emerald-600 shrink-0" />
                          {area.name}
                        </h3>
                      </div>
                      <div className="flex items-center gap-1 text-slate-600 text-xs">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{formatLocation(area)}</span>
                      </div>
                    </div>

                    <div>
                      {area.status === 'ACTIVE' ? (
                        <Badge variant="success" size="sm">
                          Hoạt động
                        </Badge>
                      ) : (
                        <Badge variant="neutral" size="sm">
                          Tạm ngưng
                        </Badge>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-xs">
                    <div>
                      <span className="text-[11px] text-[var(--color-text-muted)] block">
                        Diện tích:
                      </span>
                      <strong className="font-mono text-slate-900">
                        {formatArea(area)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[11px] text-[var(--color-text-muted)] block">
                        Tiêu chuẩn:
                      </span>
                      {area.farming_standard ? (
                        <Badge variant="success" size="sm">
                          {area.farming_standard}
                        </Badge>
                      ) : (
                        <span className="text-slate-400 italic">Chưa công bố</span>
                      )}
                    </div>
                  </div>

                  {(area.certified_area_code || area.internal_code) && (
                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] font-mono text-slate-600">
                      {area.certified_area_code && (
                        <span>MSVT: <strong>{area.certified_area_code}</strong></span>
                      )}
                      {area.internal_code && (
                        <span>Mã NB: <strong>{area.internal_code}</strong></span>
                      )}
                    </div>
                  )}
                </Card>
              )
            })}
          </div>

          {/* Pagination Controls */}
          {meta && meta.last_page > 1 && (
            <div className="pt-4 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-[var(--color-border-subtle)]">
              <div className="text-xs text-[var(--color-text-muted)]">
                Hiển thị {meta.from}–{meta.to} trên tổng số {meta.total} vùng sản xuất
              </div>
              <Pagination
                currentPage={meta.current_page}
                totalPages={meta.last_page}
                onPageChange={handlePageChange}
              />
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default ProductionAreaListPage
