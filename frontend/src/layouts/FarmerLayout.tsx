import { Suspense, useEffect, useRef, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Calendar,
  CalendarClock,
  ChevronDown,
  ClipboardList,
  FileCheck2,
  Globe,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  SearchCheck,
  Trees,
  User,
  type LucideIcon,
} from 'lucide-react'
import { ChangePasswordModal } from '../components/auth/ChangePasswordModal'
import { MekaAiFloatingWidget } from '../components/meka-ai/MekaAiFloatingWidget'
import { NotificationBell } from '../components/portal/NotificationBell'
import { getPortalUserInitials } from '../components/portal/portalUtils'
import { Drawer } from '../components/ui'
import { useAuth } from '../features/auth'
import { useMekaAiChat } from '../features/meka-ai/MekaAiChatContext'

const SIDEBAR_COLLAPSED_STORAGE_KEY = 'mekagreen_farmer_sidebar_collapsed'

interface FarmerNavItem {
  id: string
  label: string
  to: string
  icon: LucideIcon
  isActive: (pathname: string, params: URLSearchParams) => boolean
}

interface FarmerNavGroup {
  id: string
  label: string
  items: FarmerNavItem[]
}

const FARMER_NAV_GROUPS: FarmerNavGroup[] = [
  {
    id: 'overview',
    label: 'Tổng quan',
    items: [
      {
        id: 'dashboard',
        label: 'Tổng quan',
        to: '/farmer',
        icon: LayoutDashboard,
        isActive: (pathname) => pathname === '/farmer' || pathname === '/farmer/',
      },
      {
        id: 'reports',
        label: 'Thống kê canh tác',
        to: '/farmer/reports',
        icon: BarChart3,
        isActive: (pathname) => pathname.startsWith('/farmer/reports'),
      },
    ],
  },
  {
    id: 'cultivation',
    label: 'Quản lý canh tác',
    items: [
      {
        id: 'areas',
        label: 'Vùng trồng của tôi',
        to: '/farmer/production-areas',
        icon: Trees,
        isActive: (pathname) => pathname.startsWith('/farmer/production-areas'),
      },
      {
        id: 'seasons',
        label: 'Mùa vụ canh tác',
        to: '/farmer/seasons',
        icon: Calendar,
        isActive: (pathname) => pathname.startsWith('/farmer/seasons'),
      },
      {
        id: 'logs',
        label: 'Nhật ký canh tác',
        to: '/farmer/logs',
        icon: ClipboardList,
        isActive: (pathname) => pathname.startsWith('/farmer/logs'),
      },
      {
        id: 'calendar',
        label: 'Lịch & nhắc việc',
        to: '/farmer/calendar',
        icon: CalendarClock,
        isActive: (pathname) => pathname.startsWith('/farmer/calendar'),
      },
    ],
  },
  {
    id: 'output',
    label: 'Kết nối đầu ra',
    items: [
      {
        id: 'supply',
        label: 'Tin nguồn cung',
        to: '/farmer/output-support?tab=listings',
        icon: Package,
        isActive: (pathname, params) =>
          pathname.startsWith('/farmer/output-support') &&
          params.get('tab') !== 'matches' &&
          params.get('tab') !== 'demands',
      },
      {
        id: 'demands',
        label: 'Nhu cầu thu mua',
        to: '/farmer/output-support?tab=matches',
        icon: SearchCheck,
        isActive: (pathname, params) =>
          pathname.startsWith('/farmer/output-support') &&
          (params.get('tab') === 'matches' || params.get('tab') === 'demands'),
      },
      {
        id: 'proposals',
        label: 'Đề nghị thu mua',
        to: '/farmer/proposals',
        icon: ArrowLeftRight,
        isActive: (pathname, params) =>
          pathname.startsWith('/farmer/proposals') && params.get('tab') !== 'agreements',
      },
      {
        id: 'agreements',
        label: 'Thỏa thuận cam kết',
        to: '/farmer/proposals?tab=agreements',
        icon: FileCheck2,
        isActive: (pathname, params) =>
          pathname.startsWith('/farmer/proposals') && params.get('tab') === 'agreements',
      },
    ],
  },
]

function getInitialSidebarCollapsed(): boolean {
  try {
    if (typeof window === 'undefined') return false
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

function getFarmerPageTitle(pathname: string, search: string): string {
  const params = new URLSearchParams(search)
  if (pathname === '/farmer' || pathname === '/farmer/') return 'Tổng quan'
  if (pathname.startsWith('/farmer/reports')) return 'Thống kê canh tác'
  if (pathname.startsWith('/farmer/profile')) return 'Hồ sơ nông hộ'
  if (pathname.startsWith('/farmer/production-areas/new')) return 'Thêm vùng trồng mới'
  if (pathname.startsWith('/farmer/production-areas/')) return 'Chi tiết vùng trồng'
  if (pathname.startsWith('/farmer/production-areas')) return 'Vùng trồng của tôi'
  if (pathname.startsWith('/farmer/seasons')) return 'Mùa vụ canh tác'
  if (pathname.startsWith('/farmer/logs')) return 'Nhật ký canh tác'
  if (pathname.startsWith('/farmer/calendar')) return 'Lịch & nhắc việc'
  if (pathname.startsWith('/farmer/output-support')) {
    return params.get('tab') === 'matches' || params.get('tab') === 'demands'
      ? 'Nhu cầu thu mua'
      : 'Tin nguồn cung'
  }
  if (pathname.startsWith('/farmer/proposals')) {
    return params.get('tab') === 'agreements' ? 'Thỏa thuận cam kết' : 'Đề nghị thu mua'
  }
  return 'Cổng Nông dân'
}

function getUserInitials(name?: string | null): string {
  return getPortalUserInitials(name, 'ND')
}

export function FarmerLayout() {
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const { user, logout } = useAuth()
  const { openChat } = useMekaAiChat()
  const searchParams = new URLSearchParams(search)
  const currentPageTitle = getFarmerPageTitle(pathname, search)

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
      if (e.key === 'Escape') setUserMenuOpen(false)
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

  const renderSidebarNavigation = (collapsed: boolean, onNavigate?: () => void) => (
    <div className="flex-1 flex flex-col justify-between gap-5">
      <nav aria-label="Điều hướng Cổng Nông dân" className="space-y-4">
        {FARMER_NAV_GROUPS.map((group) => (
          <div key={group.id} className="space-y-1">
            {!collapsed ? (
              <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#52645C]">
                {group.label}
              </div>
            ) : (
              <div className="h-px bg-[#DFE7E2] mx-2 my-2" aria-hidden="true" />
            )}

            {group.items.map((item) => {
              const Icon = item.icon
              const active = item.isActive(pathname, searchParams)
              return (
                <Link
                  key={item.id}
                  to={item.to}
                  title={collapsed ? item.label : undefined}
                  aria-current={active ? 'page' : undefined}
                  onClick={onNavigate}
                  className={`relative min-h-[42px] flex items-center ${
                    collapsed ? 'justify-center px-2' : 'gap-3 px-3.5'
                  } py-2 rounded-lg text-[14px] transition-colors duration-150 ${
                    active
                      ? 'bg-[#E6F3EB] text-[#063D2C] font-semibold'
                      : 'font-medium text-[#52645C] hover:bg-[#F5F7F6] hover:text-[#063D2C]'
                  }`}
                >
                  {active && (
                    <span
                      className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-[#087F5B]"
                      aria-hidden="true"
                    />
                  )}
                  <Icon
                    className={`w-[18px] h-[18px] shrink-0 ${
                      active ? 'text-[#087F5B]' : 'text-[#52645C]'
                    }`}
                    aria-hidden="true"
                  />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </Link>
              )
            })}
          </div>
        ))}
      </nav>

      {/* Bottom: Meka AI Shortcut Card + Home Link */}
      <div className="space-y-3 pt-4 border-t border-[#DFE7E2]">
        {collapsed ? (
          <button
            type="button"
            title="Hỏi Meka AI — Hỗ trợ chăm sóc cây trồng"
            aria-label="Hỏi Meka AI"
            onClick={() => {
              onNavigate?.()
              openChat()
            }}
            className="min-h-[42px] w-full flex items-center justify-center rounded-xl bg-[#E6F3EB] hover:bg-[#D7EEDF] text-[#087F5B] border border-[#DFE7E2] transition-colors cursor-pointer"
          >
            <img
              src="/images/farming/ai-mascot-left.webp"
              alt="Meka AI"
              className="w-7 h-7 object-contain"
            />
          </button>
        ) : (
          <div className="rounded-xl bg-[#E6F3EB] border border-[#DFE7E2] p-3.5 space-y-2.5">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-full bg-white border border-[#DFE7E2] flex items-center justify-center overflow-hidden shrink-0">
                <img
                  src="/images/farming/ai-mascot-left.webp"
                  alt=""
                  aria-hidden="true"
                  className="w-8 h-8 object-contain translate-y-0.5"
                />
              </span>
              <div className="min-w-0">
                <div className="text-[14.5px] font-bold text-[#063D2C] leading-tight">
                  Meka AI
                </div>
                <p className="text-[11.5px] text-[#52645C] mt-0.5 leading-snug">
                  Hỗ trợ chăm sóc cây trồng
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onNavigate?.()
                openChat()
              }}
              className="min-h-[40px] w-full inline-flex items-center justify-between px-3 rounded-xl bg-white hover:bg-[#F5F7F6] text-[#063D2C] border border-[#DFE7E2] text-[13px] font-semibold transition-colors cursor-pointer"
            >
              <span>Hỏi Meka AI</span>
              <ArrowRight className="w-4 h-4 text-[#087F5B]" aria-hidden="true" />
            </button>
          </div>
        )}

        <Link
          to="/"
          title={collapsed ? 'Về trang chủ' : undefined}
          onClick={onNavigate}
          className={`min-h-[40px] flex items-center ${
            collapsed ? 'justify-center px-2' : 'justify-between px-3.5'
          } py-2 rounded-lg text-[14px] font-medium text-[#52645C] hover:bg-[#F5F7F6] hover:text-[#063D2C] transition-colors`}
        >
          {collapsed ? (
            <Globe className="w-[18px] h-[18px]" aria-hidden="true" />
          ) : (
            <>
              <span>Về trang chủ</span>
              <ArrowUpRight className="w-4 h-4 text-[#52645C]" aria-hidden="true" />
            </>
          )}
        </Link>
      </div>
    </div>
  )

  return (
    <div className="portal-shell min-h-screen flex bg-[#F5F7F6] text-[#172B24]">
      {/* Desktop Sidebar (248px per Figma) */}
      <aside
        data-testid="farmer-desktop-sidebar"
        className={`hidden md:flex ${
          sidebarCollapsed ? 'md:w-[76px] px-2.5' : 'md:w-[248px] px-3'
        } py-5 md:sticky md:top-0 md:h-screen md:overflow-y-auto border-r border-[#DFE7E2] bg-white flex-col shrink-0 transition-[width] duration-150`}
      >
        <div
          className={`flex items-center ${
            sidebarCollapsed ? 'justify-center' : 'justify-between gap-2 px-1.5'
          } pb-5 mb-4 border-b border-[#DFE7E2]`}
        >
          {!sidebarCollapsed && (
            <Link to="/farmer" className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-[10px] bg-[#063D2C] text-white flex items-center justify-center shrink-0 font-bold text-[19px]">
                M
              </div>
              <div className="min-w-0">
                <div className="font-bold text-[16px] text-[#063D2C] leading-tight tracking-tight">
                  MEKAGREEN
                </div>
                <div className="text-[12px] text-[#52645C] truncate">Cổng Nông dân</div>
              </div>
            </Link>
          )}

          <button
            type="button"
            id="farmer-sidebar-collapse-btn"
            onClick={handleToggleSidebar}
            title={sidebarCollapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
            aria-label={sidebarCollapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
            className="w-8 h-8 rounded-lg border border-[#DFE7E2] bg-white hover:bg-[#F5F7F6] text-[#52645C] hover:text-[#063D2C] inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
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
            <span className="w-8 h-8 rounded-[10px] bg-[#063D2C] text-white inline-flex items-center justify-center font-bold text-base">
              M
            </span>
            <span className="font-bold text-[#063D2C]">MEKAGREEN — Cổng Nông dân</span>
          </span>
        }
      >
        <div className="flex flex-col min-h-[calc(100dvh-110px)]">
          {renderSidebarNavigation(false, () => setMobileDrawerOpen(false))}
        </div>
      </Drawer>

      {/* Main Column: 72px Sticky Topbar + Page Outlet */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-[72px] sticky top-0 z-30 bg-white border-b border-[#DFE7E2] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              id="farmer-mobile-menu-btn"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Mở menu điều hướng"
              className="md:hidden w-10 h-10 rounded-xl border border-[#DFE7E2] bg-white hover:bg-[#F5F7F6] text-[#063D2C] inline-flex items-center justify-center cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>

            <nav aria-label="Đường dẫn trang" className="min-w-0 flex items-center gap-1.5 text-[14px] font-medium text-[#52645C] truncate">
              <Link
                to="/farmer"
                className="hidden sm:inline hover:text-[#087F5B] transition-colors shrink-0"
              >
                Cổng Nông dân
              </Link>
              <span className="hidden sm:inline text-[#52645C]/60 select-none" aria-hidden="true">
                /
              </span>
              {(pathname.startsWith('/farmer/production-areas/new') ||
                (pathname.startsWith('/farmer/production-areas/') &&
                  pathname !== '/farmer/production-areas/')) && (
                <>
                  <Link
                    to="/farmer/production-areas"
                    className="hidden md:inline hover:text-[#087F5B] transition-colors shrink-0"
                  >
                    Vùng trồng của tôi
                  </Link>
                  <span className="hidden md:inline text-[#52645C]/60 select-none" aria-hidden="true">
                    /
                  </span>
                </>
              )}
              <span className="text-[#172B24] font-semibold truncate">{currentPageTitle}</span>
            </nav>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <NotificationBell idPrefix="farmer" />
            <div className="relative" ref={userMenuRef}>
              <button
                type="button"
                id="farmer-user-menu-btn"
                onClick={() => setUserMenuOpen((prev) => !prev)}
                aria-expanded={userMenuOpen}
                aria-haspopup="menu"
                className="flex items-center gap-2.5 pl-1 pr-2 py-1 rounded-xl hover:bg-[#F5F7F6] transition-colors cursor-pointer"
              >
                <span className="w-10 h-10 rounded-full bg-[#E6F3EB] text-[#063D2C] text-[13px] font-bold inline-flex items-center justify-center shrink-0">
                  {getUserInitials(user?.full_name)}
                </span>
                <span className="hidden sm:inline text-[14px] font-medium text-[#172B24] max-w-[160px] truncate">
                  {user?.full_name?.trim() || 'Tài khoản của tôi'}
                </span>
                <ChevronDown className="w-4 h-4 text-[#52645C]" aria-hidden="true" />
              </button>

              {userMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-60 rounded-xl bg-white border border-[#DFE7E2] shadow-lg py-1.5 z-50"
                >
                  <div className="px-4 py-2.5 border-b border-[#DFE7E2]">
                    <p className="text-sm font-semibold text-[#063D2C] truncate">
                      {user?.full_name || 'Nông dân MEKAGREEN'}
                    </p>
                    <p className="text-xs text-[#52645C] truncate mt-0.5">
                      {user?.phone || 'Tài khoản Nông dân'}
                    </p>
                  </div>

                  <Link
                    to="/farmer/profile"
                    role="menuitem"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-[#172B24] hover:bg-[#F5F7F6]"
                  >
                    <User className="w-4 h-4 text-[#087F5B]" aria-hidden="true" />
                    <span>Hồ sơ nông hộ</span>
                  </Link>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false)
                      setChangePasswordOpen(true)
                    }}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-[#172B24] hover:bg-[#F5F7F6] cursor-pointer text-left"
                  >
                    <KeyRound className="w-4 h-4 text-[#087F5B]" aria-hidden="true" />
                    <span>Đổi mật khẩu</span>
                  </button>

                  <div className="my-1 border-t border-[#DFE7E2]" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleLogout()}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium text-red-700 hover:bg-red-50 cursor-pointer text-left"
                  >
                    <LogOut className="w-4 h-4" aria-hidden="true" />
                    <span>Đăng xuất</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-7 pb-24 md:pb-8">
          <Suspense
            fallback={
              <div className="min-h-[50vh] flex flex-col items-center justify-center gap-3 p-8">
                <div
                  className="w-8 h-8 rounded-full border-2 border-[#087F5B] border-t-transparent animate-spin"
                  aria-hidden="true"
                />
                <span className="text-[13px] font-medium text-[#52645C]">Đang tải dữ liệu...</span>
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

      <MekaAiFloatingWidget hideClosedTriggerOnDesktop />
    </div>
  )
}

export default FarmerLayout
