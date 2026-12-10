import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { LogOut, Menu } from 'lucide-react'
import { useAuth } from '../../features/auth'
import type { UserRole } from '../../types/auth'
import { MobileNavDrawer } from './MobileNavDrawer'

const PRIMARY_NAV_ITEMS: Array<{ label: string; path: string; end?: boolean }> = [
  { label: 'Trang chủ', path: '/', end: true },
  { label: 'Về chúng tôi', path: '/about' },
  { label: 'Giải pháp canh tác', path: '/farming-solutions' },
  { label: 'Công cụ nông vụ', path: '/farming-tools' },
  { label: 'Bản đồ nông nghiệp', path: '/map' },
  { label: 'Hỗ trợ đầu ra', path: '/output-support' },
]

function isPrimaryNavItemActive(itemPath: string, pathname: string): boolean {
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

export function PublicHeader() {
  const location = useLocation()
  const navigate = useNavigate()
  const { user, isAuthenticated, logout } = useAuth()

  const [isScrolled, setIsScrolled] = useState(false)
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false)

  const headerRef = useRef<HTMLDivElement>(null)

  const isHomepage = location.pathname === '/'
  const isAboutPage = location.pathname === '/about'
  const isOverlayHeader = isHomepage || isAboutPage

  // Track Dark/Light section boundaries intersecting the fixed Header band via IntersectionObserver
  // (zero scroll event listeners, zero per-frame getBoundingClientRect)
  useEffect(() => {
    if (!isOverlayHeader) {
      return
    }

    const DARK_SURFACE_SELECTOR = '[data-header-dark-zone], footer'
    const observedElements = new Set<Element>()
    const intersectingDarkZones = new Set<Element>()

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            intersectingDarkZones.add(entry.target)
          } else {
            intersectingDarkZones.delete(entry.target)
          }
        }
        const nextScrolled = intersectingDarkZones.size === 0
        setIsScrolled((prev) => (prev === nextScrolled ? prev : nextScrolled))
      },
      {
        root: null,
        rootMargin: '-28px 0px -88% 0px',
        threshold: 0,
      }
    )

    const syncTargets = () => {
      const candidates = document.querySelectorAll(DARK_SURFACE_SELECTOR)
      candidates.forEach((el) => {
        if (!observedElements.has(el)) {
          observedElements.add(el)
          intersectionObserver.observe(el)
        }
      })
    }

    syncTargets()

    const mutationObserver = new MutationObserver(() => {
      syncTargets()
    })
    mutationObserver.observe(document.body, { childList: true, subtree: true })

    return () => {
      intersectionObserver.disconnect()
      mutationObserver.disconnect()
      observedElements.clear()
      intersectingDarkZones.clear()
    }
  }, [location.pathname, isOverlayHeader])

  // Auto close Mobile Drawer on route change
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    setIsMobileDrawerOpen(false)
  }, [location.pathname])

  const rolePortalMap: Record<UserRole, { path: string; label: string }> = {
    FARMER: { path: '/farmer', label: 'Cổng Nông dân' },
    BUYER: { path: '/buyer', label: 'Cổng Thương nhân' },
    ADMIN: { path: '/admin', label: 'Quản trị' },
  }

  const handleLogout = async () => {
    await logout()
    navigate('/', { replace: true })
  }

  // Dynamic Theme calculation
  const isDarkGlass = isOverlayHeader && !isScrolled

  return (
    <header
      ref={headerRef}
      className={`w-full transition-all duration-300 ${
        isOverlayHeader
          ? 'fixed top-3 sm:top-5 left-0 right-0 z-50 px-3 sm:px-6 lg:px-8 pointer-events-none'
          : 'sticky top-0 left-0 right-0 z-50 py-2.5 sm:py-3 px-3 sm:px-6 lg:px-8 bg-[#FAFAF7]/95 backdrop-blur-md border-b border-stone-200/80 shadow-2xs pointer-events-auto'
      }`}
    >
      <div className="max-w-7xl xl:max-w-[1380px] 2xl:max-w-[1440px] mx-auto relative pointer-events-none">
        {/* 3-Cluster Modern Header Bar: Standalone Logo Left — Nav Capsule Center — Auth CTA Right */}
        <div className="relative z-50 flex items-center justify-between gap-2.5 sm:gap-3.5 2xl:gap-4">
          {/* =================================================================
              CLUSTER 1 (LEFT): Standalone Official MEKAGREEN Logo (No Capsule/Border)
              ================================================================= */}
          <Link
            to="/"
            aria-label="MEKAGREEN — Nông sản Nam Bộ (Trang chủ)"
            className="pointer-events-auto inline-flex items-center select-none shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-500 focus-visible:outline-offset-4"
          >
            <div className="h-[38px] sm:h-[46px] md:h-[50px] lg:h-[52px] xl:h-[50px] 2xl:h-[58px] aspect-[1768/380] shrink-0">
              <picture className="block w-full h-full">
                <source
                  srcSet={
                    isDarkGlass
                      ? '/images/mekagreen-logo-light.webp'
                      : '/images/mekagreen-logo-dark.webp'
                  }
                  type="image/webp"
                />
                <img
                  src={
                    isDarkGlass
                      ? '/images/mekagreen-logo-light.png'
                      : '/images/mekagreen-logo-dark.png'
                  }
                  alt="MEKAGREEN — Nông sản Nam Bộ"
                  width={1768}
                  height={380}
                  decoding="async"
                  fetchPriority="high"
                  style={{ height: '100%', width: 'auto' }}
                  className="h-full w-auto object-contain block"
                />
              </picture>
            </div>
          </Link>

          {/* =================================================================
              CLUSTER 2 (CENTER): Dedicated 6-Item Navigation Capsule (Desktop)
              ================================================================= */}
          <nav
            className={`pointer-events-auto hidden xl:flex items-center gap-0.5 2xl:gap-1.5 px-2 2xl:px-2.5 py-1.5 rounded-full transition-all duration-300 ${
              isDarkGlass
                ? 'bg-black/35 backdrop-blur-md border border-white/25 shadow-xl text-white'
                : 'bg-white/92 backdrop-blur-md border border-slate-200/90 shadow-md text-slate-800'
            }`}
            aria-label="Điều hướng chính"
          >
            {PRIMARY_NAV_ITEMS.map((item) => {
              const active = isPrimaryNavItemActive(item.path, location.pathname)
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  aria-current={active ? 'page' : undefined}
                  className={`px-2.5 2xl:px-4 py-2 text-xs 2xl:text-[13px] font-medium rounded-full transition-all whitespace-nowrap shrink-0 ${
                    isDarkGlass
                      ? active
                        ? 'bg-white/20 text-white font-semibold shadow-2xs'
                        : 'text-white/85 hover:text-white hover:bg-white/10'
                      : active
                        ? 'bg-emerald-50 text-emerald-800 font-semibold border border-emerald-200/70'
                        : 'text-slate-700 hover:text-emerald-800 hover:bg-slate-100/80'
                  }`}
                >
                  {item.label}
                </Link>
              )
            })}
          </nav>

          {/* =================================================================
              CLUSTER 3 (RIGHT): Standalone Auth CTA (Desktop)
              ================================================================= */}
          <div className="pointer-events-auto hidden xl:flex items-center shrink-0">
            {isAuthenticated && user ? (
              <div
                className={`flex items-center gap-1.5 p-1.5 rounded-full transition-all duration-300 ${
                  isDarkGlass
                    ? 'bg-black/40 backdrop-blur-md border border-white/25 shadow-xl text-white'
                    : 'bg-white/92 backdrop-blur-md border border-slate-200/90 shadow-md text-slate-800'
                }`}
              >
                <Link
                  to={rolePortalMap[user.role as UserRole]?.path || '/'}
                  className={`max-w-[200px] 2xl:max-w-[260px] px-3 2xl:px-3.5 py-2 text-xs font-semibold rounded-full border transition-all cursor-pointer inline-flex items-center justify-center ${
                    isDarkGlass
                      ? 'bg-emerald-700/85 hover:bg-emerald-600 text-white border-emerald-400/40'
                      : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                  }`}
                >
                  <span className="truncate">
                    {rolePortalMap[user.role as UserRole]?.label || 'Tài khoản'}: {user.full_name}
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Đăng xuất"
                  className={`p-2 rounded-full transition-colors cursor-pointer ${
                    isDarkGlass ? 'text-white/80 hover:text-red-400 hover:bg-white/10' : 'text-slate-600 hover:text-red-600 hover:bg-slate-100'
                  }`}
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                className={`h-11 2xl:h-12 px-5 2xl:px-6 text-xs 2xl:text-sm font-semibold rounded-full transition-all duration-300 cursor-pointer inline-flex items-center justify-center shrink-0 whitespace-nowrap ${
                  isDarkGlass
                    ? 'bg-[#087F5B] hover:bg-emerald-600 text-white border border-emerald-300/35 shadow-xl shadow-black/25'
                    : 'bg-[#087F5B] hover:bg-[#063D2C] text-white border border-emerald-900/15 shadow-md shadow-emerald-950/15'
                }`}
              >
                Đăng nhập
              </Link>
            )}
          </div>

          {/* =================================================================
              CLUSTER 3 (MOBILE / TABLET): Standalone Action Capsule (< xl)
              ================================================================= */}
          <div
            className={`pointer-events-auto flex xl:hidden items-center gap-1.5 p-1.5 rounded-full transition-all duration-300 ${
              isDarkGlass
                ? 'bg-black/40 backdrop-blur-md border border-white/25 shadow-xl text-white'
                : 'bg-white/92 backdrop-blur-md border border-slate-200/90 shadow-md text-slate-800'
            }`}
          >
            {isAuthenticated && user ? (
              <Link
                to={rolePortalMap[user.role as UserRole]?.path || '/'}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-semibold inline-flex items-center justify-center ${
                  isDarkGlass ? 'bg-emerald-700/90 text-white' : 'bg-emerald-50 text-emerald-800'
                }`}
              >
                {user.full_name.split(' ').pop()}
              </Link>
            ) : (
              <Link
                to="/login"
                className="min-h-[36px] px-4 py-1.5 rounded-full text-xs font-semibold inline-flex items-center justify-center transition-colors bg-[#087F5B] hover:bg-[#063D2C] text-white shadow-xs"
              >
                Đăng nhập
              </Link>
            )}

            <button
              type="button"
              onClick={() => setIsMobileDrawerOpen(true)}
              aria-label="Mở danh mục điều hướng"
              className={`min-w-[38px] min-h-[38px] flex items-center justify-center p-2 rounded-full transition-colors cursor-pointer ${
                isDarkGlass ? 'text-white hover:bg-white/15' : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer */}
      <MobileNavDrawer
        isOpen={isMobileDrawerOpen}
        onClose={() => setIsMobileDrawerOpen(false)}
        isAuthenticated={isAuthenticated}
        user={user}
        onLogout={handleLogout}
        rolePortalMap={rolePortalMap}
      />
    </header>
  )
}
