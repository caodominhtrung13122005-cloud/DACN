import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { RotateCw } from 'lucide-react'
import { Alert, Button, Modal, Skeleton } from '../../components/ui'
import { adminPortalService } from '../../services/api/adminPortalService'
import { parseApiValidationError } from '../../utils/apiError'
import {
  formatAdminDateTime,
  formatAdminModerationAction,
  MODERATION_TARGET_LABELS,
  type AdminModerationLogItem,
  type AdminModerationTargetType,
} from '../../types/adminPortal'

function parseTargetType(raw: string | null): AdminModerationTargetType | 'ALL' {
  if (
    raw === 'HARVEST_LISTING' ||
    raw === 'BUYER_DEMAND' ||
    raw === 'USER' ||
    raw === 'PRODUCTION_AREA'
  ) {
    return raw
  }
  return 'ALL'
}

function getActionColorClass(action: string): string {
  if (action === 'SUSPEND_USER' || action === 'REJECT_LISTING' || action === 'REJECT_DEMAND') {
    return 'text-[#A52D30]'
  }
  if (action === 'HIDE' || action === 'FLAG') {
    return 'text-[#A36509]'
  }
  return 'text-[#087F5B]'
}

function formatTargetLabel(log: AdminModerationLogItem): string {
  const label = log.target_type
    ? (MODERATION_TARGET_LABELS[log.target_type] ?? 'Mục')
    : 'Đối tượng'
  return log.target_id != null ? `${label} #${log.target_id}` : label
}

export function AdminModerationLogsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const targetType = parseTargetType(searchParams.get('target_type'))

  const [page, setPage] = useState(1)
  const [logs, setLogs] = useState<AdminModerationLogItem[]>([])
  const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedLog, setSelectedLog] = useState<AdminModerationLogItem | null>(null)
  const reqSeqRef = useRef(0)

  const fetchLogs = useCallback(async () => {
    const seq = ++reqSeqRef.current
    try {
      setLoading(true)
      setError(null)
      const res = await adminPortalService.getModerationLogs({
        target_type: targetType,
        page,
        per_page: 20,
      })
      if (seq !== reqSeqRef.current) return
      setLogs(res.data || [])
      setMeta({
        current_page: res.meta?.current_page ?? page,
        last_page: res.meta?.last_page ?? 1,
        total: res.meta?.total ?? (res.data?.length || 0),
      })
    } catch (err) {
      if (seq !== reqSeqRef.current) return
      setError(parseApiValidationError(err, 'Không thể tải nhật ký quản trị.').message)
    } finally {
      if (seq === reqSeqRef.current) {
        setLoading(false)
      }
    }
  }, [targetType, page])

  useEffect(() => {
    void Promise.resolve().then(() => fetchLogs())
  }, [fetchLogs])

  const handleTargetTypeChange = (nextType: AdminModerationTargetType | 'ALL') => {
    setPage(1)
    const next = new URLSearchParams(searchParams)
    if (nextType === 'ALL') next.delete('target_type')
    else next.set('target_type', nextType)
    setSearchParams(next, { replace: true })
  }

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-7 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-[28px] sm:text-[30px] font-bold font-heading text-[#063D2C] tracking-tight leading-tight">
          Nhật ký quản trị
        </h1>

        <button
          type="button"
          onClick={fetchLogs}
          disabled={loading}
          className="self-start sm:self-auto h-[42px] inline-flex items-center justify-center gap-2 px-4 rounded-[12px] bg-white border border-[#DFE7E2] text-[14px] font-semibold text-[#063D2C] hover:bg-[#F5F7F6] hover:border-[#087F5B]/40 transition-colors cursor-pointer disabled:opacity-60"
        >
          <RotateCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Làm mới</span>
        </button>
      </div>

      {/* Filter: Strictly target_type only (matching real Backend API contract) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <select
          value={targetType}
          aria-label="Lọc loại đối tượng nhật ký"
          onChange={(e) =>
            handleTargetTypeChange(e.target.value as AdminModerationTargetType | 'ALL')
          }
          className="h-[44px] w-full sm:w-[330px] px-3.5 rounded-[12px] bg-white border border-[#DFE7E2] text-[14px] text-[#172B24] focus:outline-none focus:border-[#087F5B]"
        >
          <option value="ALL">Tất cả loại đối tượng</option>
          <option value="HARVEST_LISTING">Tin nguồn cung</option>
          <option value="BUYER_DEMAND">Nhu cầu thu mua</option>
          <option value="USER">Tài khoản</option>
          <option value="PRODUCTION_AREA">Vùng trồng</option>
        </select>

        {!loading && !error && (
          <span className="text-[13px] text-[#52645C] tabular-nums">
            Tổng {meta.total} bản ghi nhật ký
          </span>
        )}
      </div>

      {error && (
        <Alert variant="error">
          <div className="flex items-center justify-between gap-2 text-[13.5px]">
            <span>{error}</span>
            <Button size="sm" variant="secondary" onClick={fetchLogs}>
              Thử lại
            </Button>
          </div>
        </Alert>
      )}

      {/* Logs Table / Mobile Cards */}
      {loading ? (
        <div className="space-y-3">
          <Skeleton variant="rectangular" height={60} />
          <Skeleton variant="rectangular" height={60} />
          <Skeleton variant="rectangular" height={60} />
        </div>
      ) : logs.length === 0 && !error ? (
        <div className="rounded-[12px] border border-[#DFE7E2] bg-white py-12 px-6 text-center space-y-3">
          <div className="w-11 h-11 rounded-[12px] bg-[#E6F3EB] text-[#087F5B] font-bold text-[22px] inline-flex items-center justify-center">
            0
          </div>
          <h2 className="text-[18px] font-semibold text-[#172B24]">Chưa có bản ghi nhật ký nào</h2>
          <p className="text-[14px] text-[#52645C]">
            Mọi thao tác kiểm duyệt và khóa/mở khóa tài khoản sẽ tự động được ghi nhận tại đây.
          </p>
          {targetType !== 'ALL' && (
            <div className="pt-1">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => handleTargetTypeChange('ALL')}
              >
                Xóa bộ lọc
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-[12px] border border-[#DFE7E2] bg-white overflow-hidden">
          {/* Desktop Table */}
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-[14px]">
              <thead>
                <tr className="bg-[#F0F4F1] text-[13px] font-semibold text-[#52645C] border-b border-[#DFE7E2]">
                  <th className="py-3.5 px-5">Đối tượng</th>
                  <th className="py-3.5 px-4">Hành động</th>
                  <th className="py-3.5 px-4">Người thực hiện</th>
                  <th className="py-3.5 px-4">Thời gian</th>
                  <th className="py-3.5 px-4">Lý do</th>
                  <th className="py-3.5 px-5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DFE7E2]">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#F5F7F6]/80 transition-colors">
                    <td className="py-4 px-5 font-semibold text-[#172B24] whitespace-nowrap">
                      {formatTargetLabel(log)}
                    </td>
                    <td className="py-4 px-4 whitespace-nowrap">
                      <span className={`font-medium ${getActionColorClass(log.action)}`}>
                        {formatAdminModerationAction(log.action, log.target_type)}
                      </span>
                    </td>
                    <td className="py-4 px-4 text-[#52645C] whitespace-nowrap">
                      {log.admin_name || 'Quản trị viên'}
                    </td>
                    <td className="py-4 px-4 text-[13px] text-[#52645C] tabular-nums whitespace-nowrap">
                      {formatAdminDateTime(log.created_at)}
                    </td>
                    <td className="py-4 px-4 text-[#52645C] max-w-[300px]">
                      <span className="line-clamp-1">{log.reason || '—'}</span>
                    </td>
                    <td className="py-4 px-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelectedLog(log)}
                        className="text-[13.5px] font-semibold text-[#087F5B] hover:text-[#063D2C] hover:underline cursor-pointer"
                      >
                        Chi tiết
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile & Tablet Cards */}
          <div className="lg:hidden divide-y divide-[#DFE7E2]">
            {logs.map((log) => (
              <button
                key={log.id}
                type="button"
                onClick={() => setSelectedLog(log)}
                className="w-full text-left p-4 space-y-1.5 hover:bg-[#F5F7F6]/70 transition-colors cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold text-[15px] text-[#172B24]">
                    {formatTargetLabel(log)}
                  </span>
                  <span className={`text-[13px] font-medium ${getActionColorClass(log.action)}`}>
                    {formatAdminModerationAction(log.action, log.target_type)}
                  </span>
                </div>
                <div className="text-[12.5px] text-[#52645C] tabular-nums">
                  {log.admin_name || 'Quản trị viên'} · {formatAdminDateTime(log.created_at)}
                </div>
                {log.reason && (
                  <p className="text-[13px] text-[#52645C] line-clamp-2">{log.reason}</p>
                )}
              </button>
            ))}
          </div>

          {/* Pagination Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-t border-[#DFE7E2] text-[13px] text-[#52645C]">
            <span className="tabular-nums">
              Nhật ký chỉ xem · Trang {meta.current_page} / {meta.last_page}
            </span>
            {meta.last_page > 1 && (
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Trang trước
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={page >= meta.last_page || loading}
                  onClick={() => setPage((p) => Math.min(meta.last_page, p + 1))}
                >
                  Trang sau
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal 12: Chi tiết nhật ký quản trị */}
      <Modal
        isOpen={selectedLog !== null}
        onClose={() => setSelectedLog(null)}
        title="Chi tiết nhật ký quản trị"
        size="md"
      >
        {selectedLog && (
          <div className="space-y-4 text-[14px]">
            <div className="divide-y divide-[#DFE7E2] border-y border-[#DFE7E2]">
              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[#52645C]">Đối tượng</span>
                <span className="font-semibold text-[#063D2C]">
                  {formatTargetLabel(selectedLog)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[#52645C]">Hành động</span>
                <span className={`font-semibold ${getActionColorClass(selectedLog.action)}`}>
                  {formatAdminModerationAction(selectedLog.action, selectedLog.target_type)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[#52645C]">Người thực hiện</span>
                <span className="font-medium text-[#172B24]">
                  {selectedLog.admin_name || 'Quản trị viên'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[#52645C]">Thời gian</span>
                <span className="font-medium text-[#172B24] tabular-nums">
                  {formatAdminDateTime(selectedLog.created_at)}
                </span>
              </div>
              <div className="py-3 space-y-1">
                <span className="text-[#52645C] block">Lý do</span>
                <p className="text-[#172B24] leading-relaxed break-words">
                  {selectedLog.reason || 'Không có ghi chú bổ sung.'}
                </p>
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-[#DFE7E2]">
              <Button variant="secondary" size="sm" onClick={() => setSelectedLog(null)}>
                Đóng
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}

export default AdminModerationLogsPage
