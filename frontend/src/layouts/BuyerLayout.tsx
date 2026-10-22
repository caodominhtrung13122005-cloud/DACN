import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { LayoutDashboard, LogOut, Store, Truck, UserCheck } from 'lucide-react'
import { Button } from '../components/ui'
import { useAuth } from '../features/auth'

export function BuyerLayout() {
  const navigate = useNavigate()
  const { user, logout } = useAuth()

  const handleLogout = async () => {
    await logout()
    navigate('/', { replace: true })
  }

  return (
    <div className="min-h-screen flex flex-col bg-[var(--color-bg-page)]">
      <header className="p-4 border-b border-[var(--color-border-subtle)] bg-white shadow-xs">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-[var(--radius-md,8px)] bg-teal-700 text-white flex items-center justify-center shrink-0">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-sm text-slate-800">MEKAGREEN Bên mua</span>
              <span className="text-[11px] text-slate-500 block">Thương nhân / Đơn vị thu mua Nam Bộ</span>
            </div>
          </div>

          {/* Navigation & Actions */}
          <div className="flex items-center flex-wrap gap-2 sm:gap-3 text-xs">
            <NavLink
              to="/buyer"
              end
              className={({ isActive }) =>
                `flex items-center gap-1.5 px-3 py-1.5 rounded transition-colors ${
                  isActive
                    ? 'bg-teal-50 text-teal-800 font-bold'
                    : 'text-slate-600 hover:bg-slate-100 font-medium'
                }`
              }
            >
              <LayoutDashboard className="w-3.5 h-3.5 text-teal-700" />
              Bảng điều khiển
            </NavLink>

            <NavLink
              to="/buyer/profile"
              className={({ isActive }) =>
                `flex items-center gap-1.5 px-3 py-1.5 rounded transition-colors ${
                  isActive
                    ? 'bg-teal-50 text-teal-800 font-bold'
                    : 'text-slate-600 hover:bg-slate-100 font-medium'
                }`
              }
            >
              <UserCheck className="w-3.5 h-3.5 text-teal-700" />
              Hồ sơ Thương nhân
              {!user?.is_profile_completed && (
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse ml-0.5" />
              )}
            </NavLink>

            <Link to="/marketplace">
              <Button variant="ghost" size="sm" className="text-xs">
                <Store className="w-3.5 h-3.5 mr-1" />
                Chợ nguồn cung
              </Button>
            </Link>

            <Button
              variant="ghost"
              size="sm"
              onClick={handleLogout}
              className="text-xs text-red-600 hover:bg-red-50 ml-auto sm:ml-0"
            >
              <LogOut className="w-3.5 h-3.5 mr-1" />
              Đăng xuất
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto">
        <Outlet />
      </main>
    </div>
  )
}

export default BuyerLayout
