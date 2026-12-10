import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  ClipboardList,
  FileCheck2,
  PackageCheck,
  RefreshCw,
} from 'lucide-react'
import axios from 'axios'
import { useAuth } from '../../features/auth'
import {
  notificationService,
  type PortalNotificationItem,
} from '../../services/api/notificationService'

const POLL_INTERVAL_MS = 45_000

function formatRelativeTimeVi(iso: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''

  const diffMs = Date.now() - date.getTime()
  const diffSec = Math.floor(diffMs / 1000)

  if (diffSec < 60) return 'Vừa xong'
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin} phút trước`
  const diffHour = Math.floor(diffMin / 60)
  if (diffHour < 24) return `${diffHour} giờ trước`
  const diffDay = Math.floor(diffHour / 24)
  if (diffDay === 1) return 'Hôm qua'
  if (diffDay < 7) return `${diffDay} ngày trước`

  return date.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

function getNotificationIcon(item: PortalNotificationItem) {
  const type = item.type || ''
  if (type.includes('REMINDER') || type.includes('PICKUP')) {
    return {
      Icon: CalendarClock,
      bg: item.severity === 'WARNING' ? 'bg-amber-50 text-amber-700' : 'bg-[#E6F3EB] text-[#087F5B]',
    }
  }
  if (type.includes('AGREEMENT')) {
    return {
      Icon: FileCheck2,
      bg:
        item.severity === 'WARNING'
          ? 'bg-amber-50 text-amber-700'
          : item.severity === 'SUCCESS'
            ? 'bg-[#E6F3EB] text-[#087F5B]'
            : 'bg-sky-50 text-sky-700',
    }
  }
  if (type.includes('LISTING')) {
    return {
      Icon: PackageCheck,
      bg: item.severity === 'WARNING' ? 'bg-amber-50 text-amber-700' : 'bg-[#E6F3EB] text-[#087F5B]',
    }
  }
  if (type.includes('DEMAND') || type.includes('ADMIN_')) {
    return {
      Icon: ClipboardList,
      bg: item.severity === 'WARNING' ? 'bg-amber-50 text-amber-700' : 'bg-[#E6F3EB] text-[#087F5B]',
    }
  }
  if (item.severity === 'WARNING') {
    return { Icon: AlertTriangle, bg: 'bg-amber-50 text-amber-700' }
  }
  if (item.severity === 'SUCCESS') {
    return { Icon: CheckCircle2, bg: 'bg-[#E6F3EB] text-[#087F5B]' }
  }
  return { Icon: Bell, bg: 'bg-[#E6F3EB] text-[#087F5B]' }
}

export interface NotificationBellProps {
  idPrefix?: string
}

export function NotificationBell({ idPrefix = 'portal' }: NotificationBellProps) {
  const navigate = useNavigate()
  const { user, isAuthenticated } = useAuth()

  const [isOpen, setIsOpen] = useState(false)
  const [filter, setFilter] = useState<'all' | 'unread'>('all')
  const [items, setItems] = useState<PortalNotificationItem[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [markingAll, setMarkingAll] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const containerRef = useRef<HTMLDivElement | null>(null)
  const fetchSeqRef = useRef(0)
  const isActiveUser = Boolean(isAuthenticated && user && user.status === 'ACTIVE')
  const activeUserId = isActiveUser ? (user?.id ?? null) : null

  const fetchList = useCallback(
    async (targetFilter: 'all' | 'unread' = filter) => {
      if (!isActiveUser) return
      const seq = ++fetchSeqRef.current
      setLoading(true)
      setError(null)
      try {
        const res = await notificationService.list({ filter: targetFilter, per_page: 20 })
        if (seq !== fetchSeqRef.current) return
        setItems(res.data || [])
        setUnreadCount(Number(res.unread_count ?? 0))
      } catch (err) {
        if (seq !== fetchSeqRef.current) return
        const status = axios.isAxiosError(err) ? (err.response?.status ?? null) : null
        if (status === 401) {
          setError('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.')
        } else if (status === 403) {
          setError('Tài khoản hiện không có quyền truy cập thông báo.')
        } else {
          setError('Không thể tải danh sách thông báo lúc này.')
        }
      } finally {
        if (seq === fetchSeqRef.current) {
          setLoading(false)
        }
      }
    },
    [filter, isActiveUser],
  )

  // Initial badge fetch + lightweight 45s polling while tab is visible (auto-stops on 401/403 or unmount/logout)
  useEffect(() => {
    if (!isActiveUser || !activeUserId) return
    let active = true
    let stoppedOnAuth = false

    const poll = () => {
      if (!active || stoppedOnAuth) return
      void notificationService
        .getUnreadCount()
        .then((count) => {
          if (active) setUnreadCount(count)
        })
        .catch((err) => {
          const status = axios.isAxiosError(err) ? (err.response?.status ?? null) : null
          if (status === 401 || status === 403) {
            stoppedOnAuth = true
            window.clearInterval(timer)
          }
        })
    }

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        poll()
      }
    }, POLL_INTERVAL_MS)

    poll()

    const onVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        poll()
      }
    }

    window.addEventListener('focus', onVisibilityOrFocus)
    document.addEventListener('visibilitychange', onVisibilityOrFocus)

    return () => {
      active = false
      window.clearInterval(timer)
      window.removeEventListener('focus', onVisibilityOrFocus)
      document.removeEventListener('visibilitychange', onVisibilityOrFocus)
    }
  }, [isActiveUser, activeUserId])

  // Close on outside click or Escape
  useEffect(() => {
    if (!isOpen) return
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [isOpen])

  const handleToggle = () => {
    setIsOpen((prev) => {
      const next = !prev
      if (next) {
        void fetchList(filter)
      }
      return next
    })
  }

  const handleFilterChange = (nextFilter: 'all' | 'unread') => {
    setFilter(nextFilter)
    void fetchList(nextFilter)
  }

  const handleItemClick = async (item: PortalNotificationItem) => {
    if (!item.is_read) {
      // Optimistic local state update
      setItems((prev) =>
        prev
          .map((row) => (row.id === item.id ? { ...row, is_read: true, read_at: new Date().toISOString() } : row))
          .filter((row) => (filter === 'unread' ? !row.is_read : true)),
      )
      setUnreadCount((prev) => Math.max(0, prev - 1))

      try {
        const res = await notificationService.markAsRead(item.id)
        setUnreadCount(Number(res.unread_count ?? 0))
      } catch {
        // Re-sync silently on next open/poll
      }
    }

    setIsOpen(false)
    if (item.action_url) {
      navigate(item.action_url)
    }
  }

  const handleMarkAllRead = async () => {
    if (markingAll || unreadCount === 0) return
    setMarkingAll(true)
    try {
      await notificationService.markAllAsRead()
      setUnreadCount(0)
      setItems((prev) =>
        filter === 'unread'
          ? []
          : prev.map((row) => ({ ...row, is_read: true, read_at: row.read_at || new Date().toISOString() })),
      )
    } catch {
      setError('Không thể cập nhật trạng thái đã đọc. Vui lòng thử lại.')
    } finally {
      setMarkingAll(false)
    }
  }

  if (!isActiveUser) return null

  const badgeLabel = unreadCount > 99 ? '99+' : String(unreadCount)

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        id={`${idPrefix}-notification-bell-btn`}
        data-testid={`${idPrefix}-notification-bell-btn`}
        onClick={handleToggle}
        aria-label={
          unreadCount > 0 ? `Thông báo (${unreadCount} chưa đọc)` : 'Thông báo'
        }
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        title="Thông báo"
        className={`relative w-10 h-10 rounded-xl border transition-colors inline-flex items-center justify-center cursor-pointer ${
          isOpen
            ? 'border-[#087F5B] bg-[#E6F3EB] text-[#063D2C]'
            : 'border-[#DFE7E2] bg-white hover:bg-[#F5F7F6] text-[#172B24]'
        }`}
      >
        <Bell className="w-[18px] h-[18px]" aria-hidden="true" />
        {unreadCount > 0 && (
          <span
            data-testid={`${idPrefix}-notification-badge`}
            className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-[#DC2626] text-white text-[11px] font-bold leading-none inline-flex items-center justify-center border-2 border-white tabular-nums"
          >
            {badgeLabel}
          </span>
        )}
      </button>

      {isOpen && (
        <section
          role="dialog"
          aria-label="Danh sách thông báo"
          data-testid={`${idPrefix}-notification-panel`}
          className="fixed inset-x-3 top-[76px] sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-[392px] rounded-2xl bg-white border border-[#DFE7E2] shadow-[0_16px_36px_rgba(6,61,44,0.14)] z-50 overflow-hidden flex flex-col"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-[#DFE7E2] flex items-center justify-between gap-2 bg-white">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="font-heading text-[15px] font-bold text-[#063D2C] truncate">
                Thông báo
              </h2>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-[#E6F3EB] text-[#087F5B] text-xs font-semibold tabular-nums">
                  {unreadCount} mới
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => void handleMarkAllRead()}
                  disabled={markingAll}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold text-[#087F5B] hover:bg-[#E6F3EB] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Đọc tất cả</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void fetchList(filter)}
                disabled={loading}
                aria-label="Làm mới thông báo"
                title="Làm mới"
                className="w-7 h-7 rounded-lg text-[#52645C] hover:text-[#063D2C] hover:bg-[#F5F7F6] inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="px-4 py-2 border-b border-[#DFE7E2] bg-[#FAFBF9] flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleFilterChange('all')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                filter === 'all'
                  ? 'bg-[#087F5B] text-white'
                  : 'text-[#52645C] hover:bg-[#E6F3EB]/70 hover:text-[#063D2C]'
              }`}
            >
              Tất cả
            </button>
            <button
              type="button"
              onClick={() => handleFilterChange('unread')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                filter === 'unread'
                  ? 'bg-[#087F5B] text-white'
                  : 'text-[#52645C] hover:bg-[#E6F3EB]/70 hover:text-[#063D2C]'
              }`}
            >
              Chưa đọc {unreadCount > 0 ? `(${unreadCount})` : ''}
            </button>
          </div>

          {/* Notification Items List */}
          <div className="max-h-[min(420px,calc(100dvh-210px))] overflow-y-auto divide-y divide-[#EDF2EE]">
            {loading && items.length === 0 ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="flex items-start gap-3 animate-pulse">
                    <div className="w-9 h-9 rounded-xl bg-[#EDF2EE] shrink-0" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3.5 w-2/3 bg-[#EDF2EE] rounded" />
                      <div className="h-3 w-full bg-[#F5F7F6] rounded" />
                    </div>
                  </div>
                ))}
              </div>
            ) : error ? (
              <div className="p-6 text-center space-y-2.5">
                <p className="text-sm text-[#A52D30]">{error}</p>
                <button
                  type="button"
                  onClick={() => void fetchList(filter)}
                  className="px-3 py-1.5 rounded-lg border border-[#DFE7E2] text-xs font-semibold text-[#063D2C] hover:bg-[#F5F7F6] cursor-pointer"
                >
                  Thử lại
                </button>
              </div>
            ) : items.length === 0 ? (
              <div className="px-6 py-10 text-center space-y-1.5">
                <div className="w-10 h-10 rounded-full bg-[#F5F7F6] text-[#52645C] mx-auto inline-flex items-center justify-center">
                  <Bell className="w-5 h-5" aria-hidden="true" />
                </div>
                <p className="text-sm font-semibold text-[#172B24]">
                  {filter === 'unread' ? 'Không còn thông báo chưa đọc' : 'Chưa có thông báo nào'}
                </p>
                <p className="text-xs text-[#52645C]">
                  {filter === 'unread'
                    ? 'Bạn đã xem hết các thông báo mới nhất.'
                    : 'Các cập nhật về kiểm duyệt, đề nghị, thỏa thuận và lịch sẽ hiển thị tại đây.'}
                </p>
              </div>
            ) : (
              items.map((item) => {
                const { Icon, bg } = getNotificationIcon(item)
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void handleItemClick(item)}
                    className={`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors cursor-pointer ${
                      item.is_read
                        ? 'bg-white hover:bg-[#F5F7F6]'
                        : 'bg-[#F2FAF5] hover:bg-[#E6F3EB]/80'
                    }`}
                  >
                    <span
                      className={`w-9 h-9 rounded-xl ${bg} inline-flex items-center justify-center shrink-0 mt-0.5`}
                    >
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </span>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <p
                          className={`text-[13.5px] leading-snug ${
                            item.is_read
                              ? 'font-medium text-[#172B24]'
                              : 'font-semibold text-[#063D2C]'
                          }`}
                        >
                          {item.title}
                        </p>
                        {!item.is_read && (
                          <span
                            aria-label="Chưa đọc"
                            className="w-2 h-2 rounded-full bg-[#087F5B] shrink-0 mt-1.5"
                          />
                        )}
                      </div>
                      <p className="text-[12.5px] text-[#52645C] leading-relaxed mt-0.5 line-clamp-2">
                        {item.body}
                      </p>
                      <p className="text-[11.5px] text-[#6B7E75] mt-1">
                        {formatRelativeTimeVi(item.created_at)}
                      </p>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </section>
      )}
    </div>
  )
}

export default NotificationBell
