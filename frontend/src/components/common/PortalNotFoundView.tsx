import { Link, useLocation } from 'react-router-dom'
import { ArrowLeft, FileQuestion } from 'lucide-react'

interface PortalNotFoundViewProps {
  portalName: string
  dashboardPath: string
  dashboardLabel: string
}

/**
 * In-layout 404 screen for Farmer, Buyer, and Admin portals (P3-01).
 * Preserves the authenticated Sidebar & Topbar so users see an honest
 * "not found" state instead of being silently redirected to Dashboard.
 */
export function PortalNotFoundView({
  portalName,
  dashboardPath,
  dashboardLabel,
}: PortalNotFoundViewProps) {
  const location = useLocation()

  return (
    <div className="max-w-xl mx-auto my-8 sm:my-14">
      <div className="bg-white border border-slate-200/90 rounded-2xl p-6 sm:p-8 text-center space-y-4 shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-[#ECF8F0] border border-[#CFE6D7] text-[#087F5B] flex items-center justify-center">
          <FileQuestion className="w-7 h-7" aria-hidden="true" />
        </div>

        <div className="space-y-1.5">
          <p className="text-xs font-bold uppercase tracking-wider text-[#087F5B]">
            404 · {portalName}
          </p>
          <h1 className="font-heading text-xl sm:text-2xl font-extrabold text-[#063D2C]">
            Không tìm thấy trang yêu cầu
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Đường dẫn{' '}
            <code className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 text-xs font-mono break-all">
              {location.pathname}
            </code>{' '}
            không tồn tại trong {portalName}. Vui lòng chọn chức năng trên thanh điều hướng hoặc
            quay lại trang tổng quan.
          </p>
        </div>

        <div className="pt-2">
          <Link
            to={dashboardPath}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#087F5B] hover:bg-[#063D2C] text-white text-sm font-semibold transition-colors"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{dashboardLabel}</span>
          </Link>
        </div>
      </div>
    </div>
  )
}

export default PortalNotFoundView
