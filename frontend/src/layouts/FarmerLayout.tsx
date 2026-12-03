import { Suspense, useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  Calendar,
  ChevronDown,
  ClipboardList,
  Globe,
  Handshake,
  Home,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Sparkles,
  Sprout,
  Trees,
  TrendingUp,
  User,
} from 'lucide-react'
import { ChangePasswordModal } from '../components/auth/ChangePasswordModal'
import { Drawer } from '../components/ui'
import { useAuth } from '../features/auth'

const SIDEBAR_COLLAPSED_STORAGE_KEY = 'mekagreen_farmer_sidebar_collapsed'

function getInitialSidebarCollapsed(): boolean {
  try {
    if (typeof window === 'undefined') return false
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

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

  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(getInitialSidebarCollapsed)
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [changePasswordOpen, setChangePasswordOpen] = useState(false)
  const userMenuRef = useRef<HTMLDivElement>(null)

  const handleToggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, next ? '1' : '0')
      } catch {
        // Ignore storage errors
      }
      return next
    })
  }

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

  const getNavLinkClass =
    (collapsed: boolean) =>
    ({ isActive }: { isActive: boolean }) =>
      `group min-h-[44px] flex items-center ${
        collapsed ? 'justify-center px-2.5' : 'gap-3 px-3.5'
      } py-2.5 rounded-xl text-sm transition-all duration-150 ${
        isActive
          ? 'bg-[#E8F5EC] text-[#063D2C] font-semibold ring-1 ring-[#B7DFC4] border-l-[3px] border-[#087F5B] shadow-[0_1px_3px_rgba(6,61,44,0.06)]'
          : 'font-medium text-slate-600 hover:bg-slate-100/85 hover:text-[#063D2C] border-l-[3px] border-transparent'
      }`

  const renderSidebarNavigation = (collapsed: boolean, onNavigate?: () => void) => {
    const linkClass = getNavLinkClass(collapsed)

    return (
      <div className="flex-1 flex flex-col justify-between gap-6">
        <nav aria-label="Điều hướng Cổng Nông dân" className="space-y-5">
          <div>
            <NavLink
              to="/farmer"
              end
              title={collapsed ? 'Tổng quan' : undefined}
              onClick={onNavigate}
              className={linkClass}
            >
              <LayoutDashboard
                className="w-[18px] h-[18px] text-[#087F5B] shrink-0"
                aria-hidden="true"
              />
              {!collapsed && <span className="truncate">Tổng quan</span>}
            </NavLink>
          </div>

          <div className="space-y-1">
            {!collapsed ? (
              <div className="px-3.5 pb-1 text-[11px] font-bold uppercase tracking-[0.08em] text-slate-400">
                Quản lý canh tác
              </div>
            ) : (
              <div className="h-px bg-slate-200/80 mx-2 my-2" aria-hidden="true" />
            )}
            <NavLink
              to="/farmer/production-areas"
              title={collapsed ? 'Vùng trồng của tôi' : undefined}
              onClick={onNavigate}
              className={linkClass}
            >
              <Trees
                className="w-[18px] h-[18px] text-[#087F5B] shrink-0"
                aria-hidden="true"
              />
              {!collapsed && <span className="truncate">Vùng trồng của tôi</span>}
            </NavLink>
            <NavLink
              to="/farmer/seasons"
              title={collapsed ? 'Mùa vụ canh tác' : undefined}
              onClick={onNavigate}
              className={linkClass}
            >
              <Calendar
                className="w-[18px] h-[18px] text-[#087F5B] shrink-0"
                aria-hidden="true"
              />
              {!collapsed && <span className="truncate">Mùa vụ canh tác</span>}
            </NavLink>
            <NavLink
              to="/farmer/logs"
              title={collapsed ? 'Nhật ký canh tác' : undefined}
              onClick={onNavigate}
              className={linkClass}
            >
              <ClipboardList
                className="w-[18px] h-[18px] text-[#087F5B] shrink-0"
                aria-hidden="true"
              />
              {!collapsed && <span className="truncate">Nhật ký canh tác</span>}
            </NavLink>
          </div>

          <div className="space-y-1">
            {!collapsed ? (
              <div className="px-3.5 pb-1 text-[11px] font-bold uppercase tracking-[0.08em] text-slate-400">
                Kết nối &amp; Hỗ trợ
              </div>
            ) : (
              <div className="h-px bg-slate-200/80 mx-2 my-2" aria-hidden="true" />
            )}
            <NavLink
              to="/farmer/output-support"
              title={collapsed ? 'Hỗ trợ đầu ra' : undefined}
              onClick={onNavigate}
              className={linkClass}
            >
              <TrendingUp
                className="w-[18px] h-[18px] text-[#087F5B] shrink-0"
                aria-hidden="true"
              />
              {!collapsed && <span className="truncate">Hỗ trợ đầu ra</span>}
            </NavLink>
            <NavLink
              to="/farmer/proposals"
              title={collapsed ? 'Đề nghị & Cam kết' : undefined}
              onClick={onNavigate}
              className={linkClass}
            >
              <Handshake
                className="w-[18px] h-[18px] text-[#087F5B] shrink-0"
                aria-hidden="true"
              />
              {!collapsed && <span className="truncate">Đề nghị &amp; Cam kết</span>}
            </NavLink>
          </div>
        </nav>

        {/* Bottom Sidebar: Quick Meka AI Shortcut + Clear Home Link */}
        <div className="space-y-2.5 pt-4 border-t border-slate-200/80">
          {collapsed ? (
            <Link
              to="/farming-solutions/ai"
              title="Hỏi Meka AI — Hỗ trợ chăm sóc cây trồng"
              aria-label="Hỏi Meka AI"
              onClick={onNavigate}
              className="min-h-[44px] w-full flex items-center justify-center rounded-xl bg-[#E8F5EC] hover:bg-[#D7EEDF] text-[#087F5B] border border-[#CBEAD5] transition-colors duration-150"
            >
              <Sparkles className="w-[18px] h-[18px]" aria-hidden="true" />
            </Link>
          ) : (
            <div className="rounded-2xl bg-[#E8F5EC]/85 border border-[#CBEAD5] p-3.5 space-y-2.5">
              <div className="flex items-start gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-[#087F5B] text-white flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="font-heading text-sm font-bold text-[#063D2C] leading-tight">
                    Meka AI
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5 leading-snug">
                    Hỗ trợ chăm sóc cây trồng.
                  </p>
                </div>
              </div>
              <Link
                to="/farming-solutions/ai"
                onClick={onNavigate}
                className="min-h-[38px] w-full inline-flex items-center justify-center gap-1.5 px-3 rounded-xl bg-white hover:bg-[#F5FBF7] text-[#063D2C] border border-[#B7DFC4] text-xs font-semibold transition-colors duration-150"
              >
                <span>Hỏi Meka AI</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#087F5B]" aria-hidden="true" />
              </Link>
            </div>
          )}

          <Link
            to="/"
            title={collapsed ? 'Về trang chủ' : undefined}
            onClick={onNavigate}
            className={`min-h-[42px] flex items-center ${
              collapsed ? 'justify-center px-2.5' : 'gap-2.5 px-3.5'
            } py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-[#063D2C] transition-colors duration-150`}
          >
            <Home className="w-[18px] h-[18px] text-slate-400 shrink-0" aria-hidden="true" />
            {!collapsed && <span>Về trang chủ</span>}
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex bg-[#FAFAF7]">
      {/* Desktop Sidebar (256px expanded / 76px collapsed) */}
      <aside
        data-testid="farmer-desktop-sidebar"
        className={`hidden md:flex ${
          sidebarCollapsed ? 'md:w-[76px] px-2.5' : 'md:w-64 px-4'
        } py-4 md:sticky md:top-0 md:h-screen md:overflow-y-auto border-r border-slate-200/90 bg-white flex-col shrink-0 transition-[width] duration-150`}
      >
        <div
          className={`flex items-center ${
            sidebarCollapsed ? 'justify-center' : 'justify-between gap-2'
          } pb-4 mb-4 border-b border-slate-200/80`}
        >
          {!sidebarCollapsed && (
            <Link to="/farmer" className="flex items-center gap-2.5 min-w-0 group">
              <div className="w-9 h-9 rounded-xl bg-[#087F5B] text-white flex items-center justify-center shrink-0 shadow-[0_2px_8px_rgba(8,127,91,0.22)]">
                <Sprout className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="font-heading font-extrabold text-[15px] text-[#063D2C] leading-tight tracking-tight">
                  MEKAGREEN
                </div>
                <div className="text-xs font-medium text-slate-500 truncate">Cổng Nông dân</div>
              </div>
            </Link>
          )}

          <button
            type="button"
            id="farmer-sidebar-collapse-btn"
            onClick={handleToggleSidebar}
            title={sidebarCollapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
            aria-label={sidebarCollapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
            className="w-9 h-9 rounded-xl border border-slate-200/90 bg-white hover:bg-[#F5FBF7] hover:border-[#087F5B]/40 text-slate-500 hover:text-[#063D2C] inline-flex items-center justify-center transition-colors duration-150 cursor-pointer shrink-0"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {renderSidebarNavigation(sidebarCollapsed)}
      </aside>

      {/* Mobile Drawer Sidebar */}
      <Drawer
        isOpen={mobileDrawerOpen}
        onClose={() => setMobileDrawerOpen(false)}
        position="left"
        size="sm"
        title={
          <span className="inline-flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-[#087F5B] text-white inline-flex items-center justify-center">
              <Sprout className="w-4 h-4" aria-hidden="true" />
            </span>
            <span className="font-heading font-bold text-[#063D2C]">
              MEKAGREEN — Cổng Nông dân
            </span>
          </span>
        }
      >
        <div className="flex flex-col min-h-[calc(100vh-110px)]">
          {renderSidebarNavigation(false, () => setMobileDrawerOpen(false))}
        </div>
      </Drawer>

      {/* Main Column: 64px Sticky Topbar + Page Outlet */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-xs border-b border-slate-200/85 px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0">
          {/* Mobile menu trigger */}
          <div className="flex items-center gap-2.5 md:hidden">
            <button
              type="button"
              id="farmer-mobile-menu-btn"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Mở menu điều hướng"
              className="inline-flex items-center justify-center w-10 h-10 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-[#063D2C] transition-colors cursor-pointer"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <Link to="/farmer" className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-[#087F5B] text-white flex items-center justify-center shrink-0">
                <Sprout className="w-4 h-4" aria-hidden="true" />
              </div>
              <span className="font-heading font-bold text-sm text-[#063D2C]">
                MEKAGREEN
              </span>
            </Link>
          </div>

          {/* Desktop Page Context Breadcrumb */}
          <div className="hidden md:flex items-center gap-2 text-sm min-w-0">
            <Link
              to="/farmer"
              className="text-xs font-medium text-slate-500 hover:text-[#087F5B] transition-colors shrink-0"
            >
              Cổng Nông dân
            </Link>
            <span className="text-slate-300 select-none" aria-hidden="true">/</span>
            <span className="font-heading font-bold text-[15px] text-[#063D2C] truncate">
              {currentPageTitle}
            </span>
          </div>

          {/* Topbar Right: Clear Home Link | User Profile Pill */}
          <div className="flex items-center gap-2.5 ml-auto">
            <Link
              to="/"
              id="farmer-topbar-globe-btn"
              title="Về trang chủ MEKAGREEN"
              aria-label="Về trang chủ"
              className="min-h-[40px] inline-flex items-center justify-center gap-2 px-2.5 sm:px-3.5 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-[#F5FBF7] hover:border-[#087F5B]/40 hover:text-[#063D2C] text-xs sm:text-sm font-medium transition-colors duration-150"
            >
              <Globe className="w-4 h-4 text-[#087F5B] shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Về trang chủ</span>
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
                className="min-h-[40px] inline-flex items-center justify-center gap-2 px-2.5 sm:px-3 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300 hover:text-[#063D2C] transition-colors duration-150 cursor-pointer"
              >
                <span className="w-7 h-7 rounded-full bg-[#E8F5EC] text-[#063D2C] border border-[#B7DFC4] text-xs font-bold inline-flex items-center justify-center shrink-0">
                  {getUserInitials(user?.full_name)}
                </span>
                {user?.full_name && (
                  <span className="hidden sm:inline text-xs sm:text-[13px] font-semibold text-[#063D2C] max-w-[150px] truncate">
                    {user.full_name}
                  </span>
                )}
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
                    userMenuOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {userMenuOpen && (
                <div
                  role="menu"
                  aria-label="Menu tài khoản nông hộ"
                  className="absolute right-0 mt-2 w-60 rounded-2xl bg-white border border-slate-200 shadow-lg py-1.5 z-40"
                >
                  {user && (
                    <div className="px-4 py-2.5 border-b border-slate-100">
                      <div className="text-sm font-semibold text-[#063D2C] truncate">
                        {user.full_name}
                      </div>
                      <div className="text-xs text-slate-500 font-mono mt-0.5">
                        {user.phone}
                      </div>
                    </div>
                  )}

                  <Link
                    to="/farmer/profile"
                    role="menuitem"
                    onClick={() => setUserMenuOpen(false)}
                    className="min-h-[40px] flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-[#F5FBF7] hover:text-[#063D2C] transition-colors"
                  >
                    <User className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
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
                    className="w-full min-h-[40px] flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-[#F5FBF7] hover:text-[#063D2C] transition-colors cursor-pointer text-left"
                  >
                    <KeyRound className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                    <span>Đổi mật khẩu</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleLogout}
                    className="w-full min-h-[40px] flex items-center gap-2.5 px-4 py-2 text-sm text-red-600 hover:bg-red-50 transition-colors cursor-pointer text-left"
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
                  className="w-8 h-8 rounded-full border-2 border-[#087F5B] border-t-transparent animate-spin"
                  aria-hidden="true"
                />
                <span className="text-xs font-medium text-slate-500">Đang tải...</span>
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
