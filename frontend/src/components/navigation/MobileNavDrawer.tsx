import { Link, useLocation } from 'react-router-dom'
import { LogOut, Sprout } from 'lucide-react'
import { Drawer } from '../ui'
import type { UserRole, User } from '../../types/auth'

export interface MobileNavDrawerProps {
  isOpen: boolean
  onClose: () => void
  isAuthenticated: boolean
  user: User | null
  onLogout: () => void
  rolePortalMap: Record<UserRole, { path: string; label: string }>
}

const MOBILE_NAV_ITEMS: Array<{ label: string; path: string; end?: boolean }> = [
  { label: 'Trang chủ', path: '/', end: true },
  { label: 'Về chúng tôi', path: '/about' },
  { label: 'Giải pháp canh tác', path: '/farming-solutions' },
  { label: 'Công cụ nông vụ', path: '/farming-tools' },
  { label: 'Bản đồ nông nghiệp', path: '/map' },
  { label: 'Hỗ trợ đầu ra', path: '/output-support' },
]

function isMobileNavItemActive(itemPath: string, pathname: string): boolean {
  if (itemPath === '/') {
    return pathname === '/'
  }
  if (itemPath === '/farming-solutions') {
    return (
      pathname === '/farming-solutions' ||
      pathname.startsWith('/farming-solutions/crops/')
    )
  }
  return pathname === itemPath || pathname.startsWith(`${itemPath}/`)
}

export function MobileNavDrawer({
  isOpen,
  onClose,
  isAuthenticated,
  user,
  onLogout,
  rolePortalMap,
}: MobileNavDrawerProps) {
  const location = useLocation()

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      position="right"
      size="sm"
      className="bg-white/95 backdrop-blur-2xl border-l border-slate-200/80 rounded-l-[28px] shadow-2xl pointer-events-auto"
      title={
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-[var(--color-brand-primary)] text-white flex items-center justify-center shadow-xs">
            <Sprout className="w-4 h-4 stroke-[2.4]" />
          </div>
          <div>
            <span className="font-heading font-extrabold text-base tracking-tight text-[var(--color-brand-dark)] block">
              MEKAGREEN
            </span>
            <span className="text-[10px] text-slate-500 font-medium uppercase tracking-wider block">
              Nông sản Nam Bộ
            </span>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-4 py-2">
        {/* User Card if Authenticated */}
        {isAuthenticated && user && (
          <div className="p-3 bg-emerald-50/80 rounded-xl border border-emerald-200/70 text-xs space-y-1">
            <div className="font-bold text-emerald-900">{user.full_name}</div>
            <div className="text-[11px] text-emerald-700">
              Vai trò: <span className="font-semibold">{rolePortalMap[user.role as UserRole]?.label || user.role}</span> • {user.phone}
            </div>
          </div>
        )}

        {/* Primary 6-Item Navigation List (Strictly synchronized with Desktop Header) */}
        <nav className="flex flex-col gap-1 text-sm" aria-label="Danh mục điều hướng di động">
          {MOBILE_NAV_ITEMS.map((link) => {
            const active = isMobileNavItemActive(link.path, location.pathname)
            return (
              <Link
                key={link.path}
                to={link.path}
                aria-current={active ? 'page' : undefined}
                onClick={onClose}
                className={`px-3 py-2.5 rounded-xl font-medium transition-colors ${
                  active
                    ? 'bg-emerald-50 text-emerald-800 font-semibold'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                {link.label}
              </Link>
            )
          })}
        </nav>

        <hr className="border-slate-200/80" />

        {/* Auth Buttons */}
        {isAuthenticated && user ? (
          <div className="flex flex-col gap-2 pt-1">
            <Link
              to={rolePortalMap[user.role as UserRole]?.path || '/'}
              onClick={onClose}
              className="w-full py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-xs rounded-xl shadow-xs transition-colors flex items-center justify-center text-center cursor-pointer"
            >
              Truy cập {rolePortalMap[user.role as UserRole]?.label || 'Cổng làm việc'}
            </Link>
            <button
              type="button"
              onClick={() => {
                onLogout()
                onClose()
              }}
              className="w-full py-2.5 px-4 bg-transparent hover:bg-red-50 text-red-600 font-medium text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Đăng xuất tài khoản</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-2 pt-1">
            <Link
              to="/login"
              onClick={onClose}
              className="w-full py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-xs rounded-xl shadow-xs transition-colors flex items-center justify-center text-center cursor-pointer"
            >
              Đăng nhập
            </Link>
            <Link
              to="/register"
              onClick={onClose}
              className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium text-xs rounded-xl transition-colors flex items-center justify-center text-center cursor-pointer"
            >
              Đăng ký tài khoản
            </Link>
          </div>
        )}
      </div>
    </Drawer>
  )
}
