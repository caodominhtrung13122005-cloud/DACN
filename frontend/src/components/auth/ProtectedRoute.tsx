import { Link, Navigate, Outlet, useLocation } from 'react-router-dom'
import { AlertTriangle, RotateCw } from 'lucide-react'
import { Button } from '../ui'
import { useAuth } from '../../features/auth'
import type { UserRole } from '../../types/auth'

interface ProtectedRouteProps {
  allowedRoles?: UserRole[]
  children?: React.ReactNode
}

export function ProtectedRoute({ allowedRoles, children }: ProtectedRouteProps) {
  const { user, isAuthenticated, isLoading, sessionError, refreshUser } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--color-bg-page)]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-medium text-[var(--color-text-secondary)]">
            Đang kiểm tra phiên đăng nhập...
          </p>
        </div>
      </div>
    )
  }

  // Transient error (HTTP 429 / 5xx / network drop) while verifying an existing session:
  // Keep session intact and show retryable Vietnamese notice instead of forcing logout.
  if (!isAuthenticated && sessionError) {
    return (
      <div
        data-testid="session-recovery-screen"
        className="min-h-screen flex items-center justify-center bg-[var(--color-bg-page)] p-4"
      >
        <div className="max-w-md w-full rounded-[var(--radius-lg,12px)] border border-slate-200 bg-white p-6 space-y-4 shadow-sm">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <h1 className="text-base font-bold text-slate-900">
                {sessionError.type === 'RATE_LIMITED'
                  ? 'Hệ thống tạm giới hạn yêu cầu'
                  : 'Tạm thời chưa kết nối được máy chủ'}
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">{sessionError.message}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button
              variant="primary"
              size="sm"
              icon={<RotateCw className="w-3.5 h-3.5" />}
              onClick={() => void refreshUser()}
            >
              Thử lại
            </Button>
            <Link
              to="/login"
              state={{ from: location }}
              className="text-xs font-medium text-slate-600 hover:text-slate-900 px-2 py-1.5"
            >
              Về trang đăng nhập
            </Link>
          </div>
        </div>
      </div>
    )
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    const roleRedirectMap: Record<UserRole, string> = {
      FARMER: '/farmer',
      BUYER: '/buyer',
      ADMIN: '/admin',
    }
    return <Navigate to={roleRedirectMap[user.role] || '/'} replace />
  }

  return children ? <>{children}</> : <Outlet />
}

export default ProtectedRoute
