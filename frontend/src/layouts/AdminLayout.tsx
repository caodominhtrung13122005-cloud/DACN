import { Suspense, useEffect, useRef, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowLeftRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  ChevronDown,
  ClipboardList,
  FileCheck2,
  Globe,
  History,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Sprout,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { ChangePasswordModal } from '../components/auth/ChangePasswordModal'
import { Drawer } from '../components/ui'
import { useAuth } from '../features/auth'

const SIDEBAR_STORAGE_KEY = 'mekagreen_admin_sidebar_collapsed'

interface AdminNavItem {
  id: string
  label: string
  to: string
  icon: LucideIcon
  isActive: (pathname: string, params: URLSearchParams) => boolean
}

interface AdminNavGroup {
  id: string
  label: string
  items: AdminNavItem[]
}

const ADMIN_NAV_GROUPS: AdminNavGroup[] = [
  {
    id: 'overview',
    label: 'Tổng quan',
    items: [
      {
        id: 'dashboard',
        label: 'Dashboard',
        to: '/admin',
        icon: LayoutDashboard,
        isActive: (pathname) => pathname === '/admin' || pathname === '/admin/',
      },
      {
        id: 'reports',
        label: 'Thống kê & báo cáo',
        to: '/admin/reports',
        icon: BarChart3,
        isActive: (pathname) => pathname.startsWith('/admin/reports'),
      },
    ],
  },
  {
    id: 'operations',
    label: 'Quản trị vận hành',
    items: [
      {
        id: 'users',
        label: 'Quản lý tài khoản',
        to: '/admin/users',
        icon: Users,
        isActive: (pathname) => pathname.startsWith('/admin/users'),
      },
      {
        id: 'moderation-listings',
        label: 'Tin nguồn cung',
        to: '/admin/moderation?tab=listings',
        icon: Package,
        isActive: (pathname, params) =>
          pathname.startsWith('/admin/moderation') && params.get('tab') !== 'demands',
      },
      {
        id: 'moderation-demands',
        label: 'Nhu cầu thu mua',
        to: '/admin/moderation?tab=demands',
        icon: ClipboardList,
        isActive: (pathname, params) =>
          pathname.startsWith('/admin/moderation') && params.get('tab') === 'demands',
      },
    ],
  },
  {
    id: 'knowledge',
    label: 'Quản lý kiến thức',
    items: [
      {
        id: 'crops-profiles',
        label: 'Hồ sơ cây trồng',
        to: '/admin/crops',
        icon: Sprout,
        isActive: (pathname, params) =>
          pathname.startsWith('/admin/crops') && params.get('tab') !== 'sources',
      },
      {
        id: 'crops-sources',
        label: 'Nguồn tài liệu',
        to: '/admin/crops?tab=sources',
        icon: BookOpen,
        isActive: (pathname, params) =>
          pathname.startsWith('/admin/crops') && params.get('tab') === 'sources',
      },
    ],
  },
  {
    id: 'connections',
    label: 'Kết nối đầu ra',
    items: [
      {
        id: 'connections-proposals',
        label: 'Đề nghị thu mua',
        to: '/admin/connections',
        icon: ArrowLeftRight,
        isActive: (pathname, params) =>
          pathname.startsWith('/admin/connections') && params.get('tab') !== 'agreements',
      },
      {
        id: 'connections-agreements',
        label: 'Thỏa thuận cam kết',
        to: '/admin/connections?tab=agreements',
        icon: FileCheck2,
        isActive: (pathname, params) =>
          pathname.startsWith('/admin/connections') && params.get('tab') === 'agreements',
      },
    ],
  },
  {
    id: 'system',
    label: 'Hệ thống',
    items: [
      {
        id: 'audit-logs',
        label: 'Nhật ký quản trị',
        to: '/admin/logs',
        icon: History,
        isActive: (pathname) => pathname.startsWith('/admin/logs'),
      },
    ],
  },
]

function getAdminPageTitle(pathname: string, search: string): string {
  const params = new URLSearchParams(search)
  if (pathname === '/admin' || pathname === '/admin/') return 'Dashboard'
  if (pathname.startsWith('/admin/reports')) return 'Thống kê & báo cáo'
  if (pathname.startsWith('/admin/users')) return 'Quản lý tài khoản'
  if (pathname.startsWith('/admin/moderation')) {
    return params.get('tab') === 'demands' ? 'Nhu cầu thu mua' : 'Tin nguồn cung'
  }
  if (pathname.startsWith('/admin/crops')) {
    return params.get('tab') === 'sources' ? 'Nguồn tài liệu' : 'Hồ sơ cây trồng'
  }
  if (pathname.startsWith('/admin/connections')) {
    return params.get('tab') === 'agreements' ? 'Thỏa thuận cam kết' : 'Đề nghị thu mua'
  }
  if (pathname.startsWith('/admin/logs')) return 'Nhật ký quản trị'
  return 'Cổng quản trị'
}

function getUserInitials(name?: string | null): string {
  if (!name?.trim()) return 'QM'
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase()
}

export function AdminLayout() {
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const { user, logout } = useAuth()
  const searchParams = new URLSearchParams(search)
  const currentPageTitle = getAdminPageTitle(pathname, search)

  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [changePasswordOpen, setChangePasswordOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1'
    } catch {
      return false
    }
  })
  const userMenuRef = useRef<HTMLDivElement>(null)

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0')
      } catch {
        // Ignore storage write errors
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

  const renderNavItem = (
    item: AdminNavItem,
    options?: { collapsed?: boolean; onNavigate?: () => void },
  ) => {
    const collapsed = Boolean(options?.collapsed)
    const active = item.isActive(pathname, searchParams)
    const Icon = item.icon

    return (
      <Link
        key={item.id}
        to={item.to}
        title={collapsed ? item.label : undefined}
        aria-current={active ? 'page' : undefined}
        onClick={options?.onNavigate}
        className={`relative min-h-[38px] flex items-center ${
          collapsed ? 'justify-center px-2' : 'gap-2.5 pl-3.5 pr-3'
        } py-2 rounded-[8px] text-[14.5px] leading-snug transition-colors duration-150 ${
          active
            ? 'bg-[#E6F3EB] text-[#063D2C] font-semibold'
            : 'font-medium text-[#52645C] hover:bg-[#F5F7F6] hover:text-[#063D2C]'
        }`}
      >
        {active && (
          <span
            className="absolute left-0 top-1/2 -translate-y-1/2 h-[22px] w-[3px] rounded-[2px] bg-[#087F5B]"
            aria-hidden="true"
          />
        )}
        <Icon
          className={`w-[18px] h-[18px] shrink-0 ${
            active ? 'text-[#087F5B]' : 'text-[#52645C]'
          }`}
          strokeWidth={active ? 2 : 1.75}
          aria-hidden="true"
        />
        {!collapsed && <span className="truncate">{item.label}</span>}
      </Link>
    )
  }

  const renderSidebarNavigation = (options?: { collapsed?: boolean; onNavigate?: () => void }) => {
    const collapsed = Boolean(options?.collapsed)

    return (
      <div className="flex-1 flex flex-col justify-between gap-6">
        <nav aria-label="Điều hướng Cổng quản trị" className="space-y-4">
          {ADMIN_NAV_GROUPS.map((group, idx) => (
            <div
              key={group.id}
              className={
                collapsed && idx > 0
                  ? 'pt-3 border-t border-[#DFE7E2] space-y-1'
                  : 'space-y-1'
              }
            >
              {!collapsed && (
                <div className="px-3 pt-1 pb-1 text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[#52645C]">
                  {group.label}
                </div>
              )}
              {group.items.map((item) => renderNavItem(item, options))}
            </div>
          ))}
        </nav>

        {/* Bottom Home Link */}
        <div className="pt-4 border-t border-[#DFE7E2]">
          <Link
            to="/"
            title={collapsed ? 'Về trang chủ' : undefined}
            onClick={options?.onNavigate}
            className={`min-h-[40px] flex items-center ${
              collapsed ? 'justify-center px-2' : 'gap-2.5 px-3'
            } py-2 rounded-[8px] text-[14.5px] font-medium text-[#52645C] hover:bg-[#F5F7F6] hover:text-[#063D2C] transition-colors duration-150`}
          >
            {collapsed ? (
              <ArrowUpRight className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
            ) : (
              <>
                <span>Về trang chủ</span>
                <ArrowUpRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </>
            )}
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex bg-[#F5F7F6] text-[#172B24]">
      {/* Desktop Sidebar (248px expanded / 76px collapsed) */}
      <aside
        data-testid="admin-desktop-sidebar"
        className={`hidden md:flex ${
          sidebarCollapsed ? 'md:w-[76px] px-2.5' : 'md:w-[248px] px-3'
        } py-5 md:sticky md:top-0 md:h-screen md:overflow-y-auto border-r border-[#DFE7E2] bg-white flex-col shrink-0 transition-[width] duration-150`}
      >
        <div
          className={`flex items-center ${
            sidebarCollapsed ? 'justify-center' : 'justify-between gap-2 px-2'
          } pb-4 mb-4 border-b border-[#DFE7E2]`}
        >
          {!sidebarCollapsed && (
            <Link to="/admin" className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-[10px] bg-[#063D2C] text-white flex items-center justify-center shrink-0 font-heading font-bold text-[20px] leading-none">
                M
              </div>
              <div className="min-w-0">
                <div className="font-heading font-bold text-[16px] text-[#063D2C] leading-tight tracking-tight">
                  MEKAGREEN
                </div>
                <div className="text-[12.5px] font-normal text-[#52645C] truncate">
                  Cổng quản trị
                </div>
              </div>
            </Link>
          )}

          <button
            type="button"
            id="admin-sidebar-collapse-btn"
            onClick={toggleSidebarCollapsed}
            title={sidebarCollapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
            aria-label={sidebarCollapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
            className="w-8 h-8 rounded-[8px] border border-[#DFE7E2] bg-white hover:bg-[#F5F7F6] text-[#52645C] hover:text-[#063D2C] inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {renderSidebarNavigation({ collapsed: sidebarCollapsed })}
      </aside>

      {/* Mobile Drawer Sidebar */}
      <Drawer
        isOpen={mobileDrawerOpen}
        onClose={() => setMobileDrawerOpen(false)}
        position="left"
        size="sm"
        title={
          <span className="inline-flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-[10px] bg-[#063D2C] text-white inline-flex items-center justify-center font-heading font-bold text-[17px]">
              M
            </span>
            <span className="font-heading font-bold text-[#063D2C]">
              MEKAGREEN · Cổng quản trị
            </span>
          </span>
        }
      >
        <div className="flex flex-col min-h-[calc(100vh-110px)]">
          {renderSidebarNavigation({ onNavigate: () => setMobileDrawerOpen(false) })}
        </div>
      </Drawer>

      {/* Main Column: Topbar (72px) + Page Outlet */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-[72px] bg-white border-b border-[#DFE7E2] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 shrink-0">
          {/* Mobile menu trigger */}
          <div className="flex items-center gap-2.5 md:hidden">
            <button
              type="button"
              id="admin-mobile-menu-btn"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Mở menu điều hướng"
              className="inline-flex items-center justify-center w-10 h-10 rounded-[10px] border border-[#DFE7E2] bg-white text-[#172B24] hover:bg-[#F5F7F6] hover:text-[#063D2C] transition-colors cursor-pointer"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <Link to="/admin" className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-[10px] bg-[#063D2C] text-white flex items-center justify-center shrink-0 font-heading font-bold text-[17px]">
                M
              </div>
              <span className="font-heading font-bold text-[15px] text-[#063D2C]">MEKAGREEN</span>
            </Link>
          </div>

          {/* Desktop Page Context Breadcrumb */}
          <div className="hidden md:flex items-center gap-1.5 text-[14px] min-w-0">
            <Link
              to="/admin"
              className="font-medium text-[#52645C] hover:text-[#087F5B] transition-colors shrink-0"
            >
              Cổng quản trị
            </Link>
            <span className="text-[#52645C]/60 select-none" aria-hidden="true">
              /
            </span>
            <span className="font-medium text-[#172B24] truncate">{currentPageTitle}</span>
          </div>

          {/* Topbar Right: Home Link (kept until GĐ4.5) | Admin User Profile */}
          <div className="flex items-center gap-3 ml-auto">
            <Link
              to="/"
              id="admin-topbar-globe-btn"
              title="Về trang chủ MEKAGREEN"
              aria-label="Về trang chủ"
              className="min-h-[40px] inline-flex items-center justify-center gap-2 px-3 sm:px-3.5 rounded-[12px] border border-[#DFE7E2] bg-white text-[#52645C] hover:bg-[#F5F7F6] hover:text-[#063D2C] text-[13.5px] font-medium transition-colors duration-150"
            >
              <Globe className="w-4 h-4 text-[#087F5B] shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Về trang chủ</span>
            </Link>

            <div
              data-testid="admin-topbar-divider"
              className="h-5 w-px bg-[#DFE7E2]"
              aria-hidden="true"
            />

            <div ref={userMenuRef} className="relative">
              <button
                type="button"
                id="admin-topbar-user-btn"
                title="Tài khoản quản trị viên"
                aria-label="Tài khoản quản trị viên"
                aria-haspopup="menu"
                aria-expanded={userMenuOpen}
                onClick={() => setUserMenuOpen((prev) => !prev)}
                className="relative min-h-[44px] inline-flex items-center gap-2.5 px-2 sm:px-2.5 rounded-[12px] hover:bg-[#F5F7F6] transition-colors duration-150 cursor-pointer text-left"
              >
                <span className="w-10 h-10 rounded-full bg-[#E6F3EB] text-[#063D2C] text-[13px] font-bold inline-flex items-center justify-center shrink-0">
                  {getUserInitials(user?.full_name)}
                </span>
                <span className="hidden sm:flex flex-col min-w-0">
                  <span className="text-[14px] font-semibold text-[#142C25] leading-tight max-w-[160px] truncate">
                    {user?.full_name || 'Quản trị viên'}
                  </span>
                  <span className="text-[12px] font-normal text-[#52645C] leading-tight mt-0.5">
                    MEKAGREEN
                  </span>
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-[#52645C] transition-transform duration-150 shrink-0 ${
                    userMenuOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {userMenuOpen && (
                <div
                  role="menu"
                  aria-label="Menu tài khoản quản trị viên"
                  className="absolute right-0 mt-2 w-64 rounded-[12px] bg-white border border-[#DFE7E2] shadow-lg py-1.5 z-40"
                >
                  {user && (
                    <div className="px-4 py-3 border-b border-[#DFE7E2]">
                      <div className="text-[14px] font-semibold text-[#063D2C] truncate">
                        {user.full_name}
                      </div>
                      <div className="text-[13px] text-[#52645C] font-mono mt-0.5">{user.phone}</div>
                      <div className="text-[12.5px] text-[#087F5B] font-medium mt-1">
                        Quản trị viên hệ thống
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    id="admin-change-password-menu-btn"
                    onClick={() => {
                      setUserMenuOpen(false)
                      setChangePasswordOpen(true)
                    }}
                    className="w-full min-h-[42px] flex items-center gap-2.5 px-4 py-2 text-[14px] text-[#172B24] hover:bg-[#F5F7F6] hover:text-[#063D2C] transition-colors cursor-pointer text-left"
                  >
                    <KeyRound className="w-4 h-4 text-[#52645C] shrink-0" aria-hidden="true" />
                    <span>Đổi mật khẩu</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleLogout}
                    className="w-full min-h-[42px] flex items-center gap-2.5 px-4 py-2 text-[14px] text-[#A52D30] hover:bg-red-50 transition-colors cursor-pointer text-left"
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
                <span className="text-[13px] font-medium text-[#52645C]">Đang tải...</span>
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

export default AdminLayout
