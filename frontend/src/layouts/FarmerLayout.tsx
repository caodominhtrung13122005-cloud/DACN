import { Suspense, useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Calendar,
  ChevronDown,
  ClipboardList,
  Globe,
  Handshake,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Sprout,
  Trees,
  TrendingUp,
  User,
} from 'lucide-react'
import { ChangePasswordModal } from '../components/auth/ChangePasswordModal'
import { Drawer } from '../components/ui'
import { useAuth } from '../features/auth'

function getFarmerPageTitle(pathname: string): string {
  if (pathname === '/farmer' || pathname === '/farmer/') return 'Tổng quan'
  if (pathname.startsWith('/farmer/profile')) return 'Hồ sơ nông hộ'
  if (pathname.startsWith('/farmer/production-areas/new')) return 'Thêm vùng trồng mới'
  if (pathname.startsWith('/farmer/production-areas/')) return 'Chi tiết vùng trồng'
  if (pathname.startsWith('/farmer/production-areas')) return 'Vùng trồng của tôi'
  if (pathname.startsWith('/farmer/seasons')) return 'Mùa vụ canh tác'
  if (pathname.startsWith('/farmer/logs')) return 'Nhật ký canh tác'
  if (pathname.startsWith('/farmer/output-support')) return 'Hỗ trợ đầu ra'
  if (pathname.startsWith('/farmer/proposals')) return 'Đề nghị & Cam kết'
  return 'Cổng Nông dân'
}

function getUserInitials(name?: string | null): string {
  if (!name?.trim()) return 'ND'
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase()
}

export function FarmerLayout() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { user, logout } = useAuth()
  const currentPageTitle = getFarmerPageTitle(pathname)

  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [changePasswordOpen, setChangePasswordOpen] = useState(false)
  const userMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!userMenuOpen) return

    const handleMouseDown = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false)
      }
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setUserMenuOpen(false)
      }
    }

    document.addEventListener('mousedown', handleMouseDown)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleMouseDown)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [userMenuOpen])

  const handleLogout = async () => {
    setUserMenuOpen(false)
    setMobileDrawerOpen(false)
    await logout()
    navigate('/', { replace: true })
  }

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2.5 px-3 py-2.5 rounded-[var(--radius-md,8px)] text-sm transition-all ${
      isActive
        ? 'bg-emerald-50 text-[#14532D] font-semibold ring-1 ring-emerald-200/80 border-l-[3px] border-[var(--color-brand-primary)] shadow-[0_1px_2px_rgba(20,83,45,0.06)]'
        : 'font-medium text-[var(--color-text-secondary)] hover:bg-slate-100/80 hover:text-[var(--color-text-primary)] border-l-[3px] border-transparent'
    }`

  const renderSidebarNavigation = (onNavigate?: () => void) => (
    <nav aria-label="Điều hướng Cổng Nông dân" className="space-y-5">
      <div>
        <NavLink to="/farmer" end onClick={onNavigate} className={navLinkClass}>
          <LayoutDashboard
            className="w-4 h-4 text-[var(--color-brand-primary)] shrink-0"
            aria-hidden="true"
          />
          <span>Tổng quan</span>
        </NavLink>
      </div>

      <div className="space-y-1">
        <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
          Quản lý canh tác
        </div>
        <NavLink to="/farmer/production-areas" onClick={onNavigate} className={navLinkClass}>
          <Trees
            className="w-4 h-4 text-[var(--color-brand-primary)] shrink-0"
            aria-hidden="true"
          />
          <span>Vùng trồng của tôi</span>
        </NavLink>
        <NavLink to="/farmer/seasons" onClick={onNavigate} className={navLinkClass}>
          <Calendar
            className="w-4 h-4 text-[var(--color-brand-primary)] shrink-0"
            aria-hidden="true"
          />
          <span>Mùa vụ canh tác</span>
        </NavLink>
        <NavLink to="/farmer/logs" onClick={onNavigate} className={navLinkClass}>
          <ClipboardList
            className="w-4 h-4 text-[var(--color-brand-primary)] shrink-0"
            aria-hidden="true"
          />
          <span>Nhật ký canh tác</span>
        </NavLink>
      </div>

      <div className="space-y-1">
        <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
          Kết nối &amp; Hỗ trợ
        </div>
        <NavLink to="/farmer/output-support" onClick={onNavigate} className={navLinkClass}>
          <TrendingUp
            className="w-4 h-4 text-[var(--color-brand-primary)] shrink-0"
            aria-hidden="true"
          />
          <span>Hỗ trợ đầu ra</span>
        </NavLink>
        <NavLink to="/farmer/proposals" onClick={onNavigate} className={navLinkClass}>
          <Handshake
            className="w-4 h-4 text-[var(--color-brand-primary)] shrink-0"
            aria-hidden="true"
          />
          <span>Đề nghị &amp; Cam kết</span>
        </NavLink>
      </div>
    </nav>
  )

  return (
    <div className="min-h-screen flex bg-[var(--color-bg-page)]">
      {/* Desktop Sidebar */}
      <aside
        data-testid="farmer-desktop-sidebar"
        className="hidden md:flex md:w-64 md:sticky md:top-0 md:h-screen md:overflow-y-auto border-r border-slate-200/90 bg-white p-4 flex-col shrink-0"
      >
        <div className="flex items-center gap-2.5 px-2 pb-5 mb-4 border-b border-[var(--color-border-subtle)]">
          <div className="w-8 h-8 rounded-[var(--radius-md,8px)] bg-[var(--color-brand-primary)] text-white flex items-center justify-center shrink-0">
            <Sprout className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="font-heading font-bold text-sm text-[var(--color-brand-dark)] leading-tight">
              MEKAGREEN
            </div>
            <div className="text-xs text-[var(--color-text-muted)] truncate">Cổng Nông dân</div>
          </div>
        </div>

        {renderSidebarNavigation()}
      </aside>

      {/* Mobile Drawer Sidebar */}
      <Drawer
        isOpen={mobileDrawerOpen}
        onClose={() => setMobileDrawerOpen(false)}
        position="left"
        size="sm"
        title={
          <span className="inline-flex items-center gap-2">
            <span className="w-7 h-7 rounded-[var(--radius-md,8px)] bg-[var(--color-brand-primary)] text-white inline-flex items-center justify-center">
              <Sprout className="w-4 h-4" aria-hidden="true" />
            </span>
            <span>MEKAGREEN — Cổng Nông dân</span>
          </span>
        }
      >
        {renderSidebarNavigation(() => setMobileDrawerOpen(false))}
      </Drawer>

      {/* Main Column: Topbar + Page Outlet */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-xs border-b border-slate-200/85 px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0">
          {/* Mobile menu trigger */}
          <div className="flex items-center gap-2.5 md:hidden">
            <button
              type="button"
              id="farmer-mobile-menu-btn"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Mở menu điều hướng"
              className="inline-flex items-center justify-center w-9 h-9 rounded-[var(--radius-md,8px)] border border-slate-200 bg-white text-[var(--color-text-secondary)] hover:bg-slate-50 hover:text-[var(--color-text-primary)] transition-colors cursor-pointer"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-[var(--radius-md,8px)] bg-[var(--color-brand-primary)] text-white flex items-center justify-center shrink-0">
                <Sprout className="w-4 h-4" aria-hidden="true" />
              </div>
              <span className="font-heading font-bold text-sm text-[var(--color-brand-dark)]">
                MEKAGREEN
              </span>
            </div>
          </div>

          {/* Desktop Page Context Breadcrumb */}
          <div className="hidden md:flex items-center gap-2 text-sm min-w-0">
            <span className="text-xs font-medium text-[var(--color-text-muted)] shrink-0">
              Cổng Nông dân
            </span>
            <span className="text-slate-300 select-none" aria-hidden="true">/</span>
            <span className="font-heading font-semibold text-[var(--color-text-primary)] truncate">
              {currentPageTitle}
            </span>
          </div>

          {/* Topbar Right: Globe | User Profile Pill */}
          <div className="flex items-center gap-2.5 ml-auto">
            <Link
              to="/"
              id="farmer-topbar-globe-btn"
              title="Về website"
              aria-label="Về website"
              className="inline-flex items-center justify-center w-9 h-9 rounded-[var(--radius-md,8px)] border border-slate-200 bg-white text-[var(--color-text-secondary)] hover:bg-slate-50 hover:text-[var(--color-brand-primary)] transition-colors"
            >
              <Globe className="w-4 h-4" aria-hidden="true" />
            </Link>

            <div
              data-testid="farmer-topbar-divider"
              className="h-5 w-px bg-slate-200"
              aria-hidden="true"
            />

            <div ref={userMenuRef} className="relative">
              <button
                type="button"
                id="farmer-topbar-user-btn"
                title="Tài khoản nông hộ"
                aria-label="Tài khoản nông hộ"
                aria-haspopup="menu"
                aria-expanded={userMenuOpen}
                onClick={() => setUserMenuOpen((prev) => !prev)}
                className="inline-flex items-center justify-center gap-2 h-9 px-2 sm:px-2.5 rounded-[var(--radius-md,8px)] border border-slate-200 bg-white text-[var(--color-text-secondary)] hover:bg-slate-50 hover:border-slate-300 hover:text-[var(--color-text-primary)] transition-colors cursor-pointer"
              >
                <span className="w-6 h-6 rounded-full bg-emerald-100 text-[#14532D] text-[11px] font-bold inline-flex items-center justify-center shrink-0">
                  {getUserInitials(user?.full_name)}
                </span>
                {user?.full_name && (
                  <span className="hidden sm:inline text-xs font-semibold text-[var(--color-text-primary)] max-w-[140px] truncate">
                    {user.full_name}
                  </span>
                )}
                <ChevronDown
                  className={`w-3.5 h-3.5 text-[var(--color-text-muted)] transition-transform ${
                    userMenuOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {userMenuOpen && (
                <div
                  role="menu"
                  aria-label="Menu tài khoản nông hộ"
                  className="absolute right-0 mt-2 w-56 rounded-[var(--radius-md,8px)] bg-white border border-[var(--color-border-default)] shadow-md py-1.5 z-40"
                >
                  {user && (
                    <div className="px-3.5 py-2 border-b border-[var(--color-border-subtle)]">
                      <div className="text-xs font-semibold text-[var(--color-text-primary)] truncate">
                        {user.full_name}
                      </div>
                      <div className="text-[11px] text-[var(--color-text-muted)] font-mono mt-0.5">
                        {user.phone}
                      </div>
                    </div>
                  )}

                  <Link
                    to="/farmer/profile"
                    role="menuitem"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-2.5 px-3.5 py-2 text-sm text-[var(--color-text-primary)] hover:bg-slate-50 transition-colors"
                  >
                    <User className="w-4 h-4 text-[var(--color-text-muted)] shrink-0" aria-hidden="true" />
                    <span>Hồ sơ nông hộ</span>
                  </Link>

                  <button
                    type="button"
                    role="menuitem"
                    id="farmer-change-password-menu-btn"
                    onClick={() => {
                      setUserMenuOpen(false)
                      setChangePasswordOpen(true)
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-sm text-[var(--color-text-primary)] hover:bg-slate-50 transition-colors cursor-pointer text-left"
                  >
                    <KeyRound className="w-4 h-4 text-[var(--color-text-muted)] shrink-0" aria-hidden="true" />
                    <span>Đổi mật khẩu</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-sm text-red-600 hover:bg-red-50 transition-colors cursor-pointer text-left"
                  >
                    <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Đăng xuất</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 min-w-0">
          <Suspense
            fallback={
              <div className="min-h-[50vh] flex flex-col items-center justify-center gap-3 p-8">
                <div
                  className="w-8 h-8 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin"
                  aria-hidden="true"
                />
                <span className="text-xs font-medium text-stone-500">Đang tải...</span>
              </div>
            }
          >
            <Outlet />
          </Suspense>
        </main>
      </div>

      <ChangePasswordModal
        isOpen={changePasswordOpen}
        onClose={() => setChangePasswordOpen(false)}
      />
    </div>
  )
}

export default FarmerLayout
