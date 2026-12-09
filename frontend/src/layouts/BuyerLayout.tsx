import { Suspense, useEffect, useRef, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Bookmark,
  CalendarClock,
  ChevronDown,
  ClipboardList,
  FileCheck2,
  Globe,
  Handshake,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Sparkles,
  Target,
  User,
  type LucideIcon,
} from 'lucide-react'
import { ChangePasswordModal } from '../components/auth/ChangePasswordModal'
import { MekaAiFloatingWidget } from '../components/meka-ai/MekaAiFloatingWidget'
import { Drawer } from '../components/ui'
import { useAuth } from '../features/auth'
import { useMekaAiChat } from '../features/meka-ai/MekaAiChatContext'

const SIDEBAR_STORAGE_KEY = 'mekagreen_buyer_sidebar_collapsed'

interface BuyerNavItem {
  id: string
  label: string
  to: string
  icon: LucideIcon
  isActive: (pathname: string) => boolean
}

interface BuyerNavGroup {
  id: string
  label: string
  items: BuyerNavItem[]
}

const BUYER_NAV_GROUPS: BuyerNavGroup[] = [
  {
    id: 'overview',
    label: 'Tổng quan',
    items: [
      {
        id: 'dashboard',
        label: 'Tổng quan',
        to: '/buyer',
        icon: LayoutDashboard,
        isActive: (pathname) => pathname === '/buyer' || pathname === '/buyer/',
      },
      {
        id: 'reports',
        label: 'Thống kê thu mua',
        to: '/buyer/reports',
        icon: BarChart3,
        isActive: (pathname) => pathname.startsWith('/buyer/reports'),
      },
    ],
  },
  {
    id: 'sourcing',
    label: 'Nguồn cung & Nhu cầu',
    items: [
      {
        id: 'supply',
        label: 'Khám phá nguồn cung',
        to: '/buyer/supply',
        icon: Search,
        isActive: (pathname) => pathname.startsWith('/buyer/supply'),
      },
      {
        id: 'matches',
        label: 'Nguồn cung phù hợp',
        to: '/buyer/matches',
        icon: Target,
        isActive: (pathname) => pathname.startsWith('/buyer/matches'),
      },
      {
        id: 'saved',
        label: 'Nguồn cung đã lưu',
        to: '/buyer/saved',
        icon: Bookmark,
        isActive: (pathname) => pathname.startsWith('/buyer/saved'),
      },
      {
        id: 'demands',
        label: 'Nhu cầu thu mua',
        to: '/buyer/demands',
        icon: ClipboardList,
        isActive: (pathname) => pathname.startsWith('/buyer/demands'),
      },
    ],
  },
  {
    id: 'output',
    label: 'Kết nối đầu ra',
    items: [
      {
        id: 'proposals',
        label: 'Đề nghị thu mua',
        to: '/buyer/proposals',
        icon: Handshake,
        isActive: (pathname) => pathname.startsWith('/buyer/proposals'),
      },
      {
        id: 'agreements',
        label: 'Thỏa thuận cam kết',
        to: '/buyer/agreements',
        icon: FileCheck2,
        isActive: (pathname) => pathname.startsWith('/buyer/agreements'),
      },
      {
        id: 'calendar',
        label: 'Lịch nhận hàng',
        to: '/buyer/calendar',
        icon: CalendarClock,
        isActive: (pathname) => pathname.startsWith('/buyer/calendar'),
      },
    ],
  },
]

function getBuyerPageTitle(pathname: string): string {
  if (pathname === '/buyer' || pathname === '/buyer/') return 'Tổng quan'
  if (pathname.startsWith('/buyer/reports')) return 'Thống kê thu mua'
  if (pathname.startsWith('/buyer/supply')) return 'Khám phá nguồn cung'
  if (pathname.startsWith('/buyer/matches')) return 'Nguồn cung phù hợp'
  if (pathname.startsWith('/buyer/saved')) return 'Nguồn cung đã lưu'
  if (pathname.startsWith('/buyer/demands')) return 'Nhu cầu thu mua'
  if (pathname.startsWith('/buyer/proposals')) return 'Đề nghị thu mua'
  if (pathname.startsWith('/buyer/agreements')) return 'Thỏa thuận cam kết'
  if (pathname.startsWith('/buyer/calendar')) return 'Lịch nhận hàng'
  if (pathname.startsWith('/buyer/profile')) return 'Hồ sơ thương nhân'
  return 'Cổng Thương nhân'
}

function getUserInitials(name?: string | null): string {
  if (!name?.trim()) return 'TN'
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase()
}

export function BuyerLayout() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { user, logout } = useAuth()
  const { openChat } = useMekaAiChat()
  const currentPageTitle = getBuyerPageTitle(pathname)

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
      <nav aria-label="Điều hướng Cổng Thương nhân" className="space-y-4">
        {BUYER_NAV_GROUPS.map((group) => (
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
              const active = item.isActive(pathname)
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
            title="Hỏi Meka AI — Tư vấn thu mua và chất lượng nông sản"
            aria-label="Hỏi Meka AI"
            onClick={() => {
              onNavigate?.()
              openChat()
            }}
            className="min-h-[42px] w-full flex items-center justify-center rounded-xl bg-[#E6F3EB] hover:bg-[#D7EEDF] text-[#087F5B] border border-[#DFE7E2] transition-colors cursor-pointer"
          >
            <Sparkles className="w-[18px] h-[18px]" aria-hidden="true" />
          </button>
        ) : (
          <div className="rounded-xl bg-[#E6F3EB] border border-[#DFE7E2] p-3.5 space-y-2.5">
            <div>
              <div className="text-[15px] font-semibold text-[#063D2C] leading-tight flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#087F5B] shrink-0" aria-hidden="true" />
                <span>Meka AI</span>
              </div>
              <p className="text-[12px] text-[#52645C] mt-1 leading-snug">
                Hỗ trợ thu mua &amp; đối chiếu nguồn cung
              </p>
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
    <div className="min-h-screen flex bg-[#F5F7F6] text-[#172B24]">
      {/* Desktop Sidebar (248px expanded / 76px collapsed — synced with Admin GĐ4C & Farmer GĐ5) */}
      <aside
        data-testid="buyer-desktop-sidebar"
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
            <Link to="/buyer" className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-[10px] bg-[#063D2C] text-white flex items-center justify-center shrink-0 font-bold text-[19px]">
                M
              </div>
              <div className="min-w-0">
                <div className="font-bold text-[16px] text-[#063D2C] leading-tight tracking-tight">
                  MEKAGREEN
                </div>
                <div className="text-[12px] text-[#52645C] truncate">Cổng Thương nhân</div>
              </div>
            </Link>
          )}

          <button
            type="button"
            id="buyer-sidebar-collapse-btn"
            onClick={toggleSidebarCollapsed}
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
            <span className="font-bold text-[#063D2C]">MEKAGREEN — Cổng Thương nhân</span>
          </span>
        }
      >
        <div className="flex flex-col min-h-[calc(100vh-110px)]">
          {renderSidebarNavigation(false, () => setMobileDrawerOpen(false))}
        </div>
      </Drawer>

      {/* Main Column: 72px Sticky Topbar + Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-[72px] sticky top-0 z-30 bg-white border-b border-[#DFE7E2] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              id="buyer-mobile-menu-btn"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Mở menu điều hướng"
              className="md:hidden w-10 h-10 rounded-xl border border-[#DFE7E2] bg-white hover:bg-[#F5F7F6] text-[#063D2C] inline-flex items-center justify-center cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>

            <div className="min-w-0 text-[14px] font-medium text-[#52645C] truncate">
              <span className="hidden sm:inline">Cổng Thương nhân / </span>
              <span className="text-[#172B24] font-semibold">{currentPageTitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <Link
              to="/farming-solutions/ai"
              className="hidden lg:inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl border border-[#CBEAD5] bg-[#E6F3EB]/70 hover:bg-[#E6F3EB] text-[13px] font-semibold text-[#063D2C] transition-colors"
            >
              <Sparkles className="w-4 h-4 text-[#087F5B]" aria-hidden="true" />
              <span>Hỏi Meka AI</span>
            </Link>

            <Link
              to="/buyer/profile"
              className={`hidden sm:inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl border text-[13px] font-semibold transition-colors ${
                pathname.startsWith('/buyer/profile')
                  ? 'border-[#087F5B] bg-[#E6F3EB] text-[#063D2C]'
                  : 'border-[#DFE7E2] bg-white hover:bg-[#F5F7F6] text-[#063D2C]'
              }`}
            >
              <User className="w-4 h-4 text-[#087F5B]" aria-hidden="true" />
              <span>Hồ sơ thương nhân</span>
            </Link>

            <div className="relative" ref={userMenuRef}>
              <button
                type="button"
                id="buyer-user-menu-btn"
                onClick={() => setUserMenuOpen((prev) => !prev)}
                aria-expanded={userMenuOpen}
                aria-haspopup="menu"
                className="flex items-center gap-2.5 pl-1 pr-2 py-1 rounded-xl hover:bg-[#F5F7F6] transition-colors cursor-pointer"
              >
                <span className="w-10 h-10 rounded-full bg-[#E6F3EB] text-[#063D2C] text-[13px] font-bold inline-flex items-center justify-center shrink-0">
                  {getUserInitials(user?.full_name)}
                </span>
                <span className="hidden sm:inline text-[14px] font-medium text-[#172B24] max-w-[160px] truncate">
                  {user?.full_name?.trim() || 'Tài khoản thương nhân'}
                </span>
                <ChevronDown className="w-4 h-4 text-[#52645C]" aria-hidden="true" />
              </button>

              {userMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-60 rounded-2xl bg-white border border-[#DFE7E2] shadow-[0_12px_28px_rgba(6,61,44,0.12)] py-2 z-40"
                >
                  <div className="px-4 py-2.5 border-b border-[#DFE7E2]">
                    <div className="text-sm font-semibold text-[#172B24] truncate">
                      {user?.full_name || 'Thương nhân MEKAGREEN'}
                    </div>
                    <div className="text-xs text-[#52645C] truncate mt-0.5">
                      {user?.phone || user?.email || 'Tài khoản thu mua'}
                    </div>
                  </div>

                  <div className="py-1">
                    <Link
                      to="/buyer/profile"
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium text-[#172B24] hover:bg-[#F5F7F6] hover:text-[#063D2C]"
                    >
                      <User className="w-4 h-4 text-[#087F5B]" aria-hidden="true" />
                      <span>Hồ sơ thương nhân</span>
                    </Link>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setUserMenuOpen(false)
                        setChangePasswordOpen(true)
                      }}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium text-[#172B24] hover:bg-[#F5F7F6] hover:text-[#063D2C] cursor-pointer text-left"
                    >
                      <KeyRound className="w-4 h-4 text-[#087F5B]" aria-hidden="true" />
                      <span>Đổi mật khẩu</span>
                    </button>

                    <Link
                      to="/"
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium text-[#172B24] hover:bg-[#F5F7F6] hover:text-[#063D2C]"
                    >
                      <Globe className="w-4 h-4 text-[#52645C]" aria-hidden="true" />
                      <span>Về trang chủ MEKAGREEN</span>
                    </Link>
                  </div>

                  <div className="pt-1 border-t border-[#DFE7E2]">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => void handleLogout()}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50 cursor-pointer text-left"
                    >
                      <LogOut className="w-4 h-4" aria-hidden="true" />
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 min-w-0">
          <Suspense
            fallback={
              <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 text-sm text-[#52645C]">
                Đang tải dữ liệu Cổng Thương nhân...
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

      <MekaAiFloatingWidget />
    </div>
  )
}

export default BuyerLayout
