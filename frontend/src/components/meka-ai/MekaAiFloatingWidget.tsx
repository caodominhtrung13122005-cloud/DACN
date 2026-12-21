import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  History,
  Image as ImageIcon,
  ImagePlus,
  Info,
  LogIn,
  Maximize2,
  Minimize2,
  Plus,
  RefreshCw,
  Send,
  Square,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react'
import { useAuth } from '../../features/auth'
import { useMekaAiChat } from '../../features/meka-ai/MekaAiChatContext'
import {
  buildMessageCitationPlan,
  planListBlockCitations,
  resolveSourceVerificationMeta,
} from '../../features/meka-ai/citationParser'
import {
  buildSuggestedPrompts,
  resolveContextualPublishedCropName,
  shouldShowBotAvatarAt,
  shouldShowBotAvatarForTrailing,
} from '../../features/meka-ai/mekaAiUxHelpers'
import {
  encodeCropImageToDataUrl,
  extractImageFileFromClipboardData,
  MEKA_AI_MAX_QUESTION_CHARS,
  resolvePastedImageName,
} from '../../services/api/aiAssistantService'
import { ensureCsrfCookie } from '../../services/api/client'
import { productionAreaService } from '../../services/api/productionAreaService'
import { cropSeasonService } from '../../services/api/cropSeasonService'
import { buyerDemandService } from '../../services/api/buyerDemandService'
import type { ProductionArea } from '../../types/productionArea'
import type { ApiBuyerDemand, ApiCropSeason } from '../../features/farming/types/apiContract'
import { CitationBadgeGroup, CitationInlineText } from './CitationBadge'
import { MekaAiAvatar, MekaAiAvatarSpacer } from './MekaAiAvatar'
import { MekaAiMarkdownText } from './MekaAiMarkdownText'

export interface MekaAiFloatingWidgetProps {
  /** In Farmer/Buyer Portals, Desktop uses the dedicated Sidebar Meka AI card instead of a floating pill. */
  hideClosedTriggerOnDesktop?: boolean
}

export function MekaAiFloatingWidget({
  hideClosedTriggerOnDesktop = false,
}: MekaAiFloatingWidgetProps = {}) {
  const location = useLocation()
  const { user, isAuthenticated } = useAuth()
  const {
    isOpen,
    isSending,
    error,
    errorTone,
    authRequired,
    retryCooldownSeconds,
    draft,
    pendingImageDataUrl,
    pendingImageName,
    cropName,
    activeConversationId,
    selectedAreaId,
    selectedSeasonId,
    selectedDemandId,
    messages,
    recentConversations,
    isLoadingHistory,
    deletingConversationId,
    setDraft,
    setPendingImage,
    setSelectedAreaId,
    setSelectedSeasonId,
    setSelectedDemandId,
    closeChat,
    toggleChat,
    startNewChat,
    sendMessage,
    stopSending,
    retryLastMessage,
    retryStoppedMessage,
    loadSavedConversation,
    deleteSavedConversation,
    refreshRecentConversations,
    promptAuthRequired,
    canRetry,
    retryAllowed,
    hasPendingRetry,
  } = useMekaAiChat()

  const [imageError, setImageError] = useState<string | null>(null)
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false)
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null)
  const [expandedSourceIds, setExpandedSourceIds] = useState<Record<string, boolean>>({})
  const [highlightedSourceKey, setHighlightedSourceKey] = useState<string | null>(null)
  const [sendingElapsedSec, setSendingElapsedSec] = useState(0)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [lightboxImage, setLightboxImage] = useState<{ src: string; name: string } | null>(null)

  // Lazy role context lists (loaded only when widget opens for Farmer / Buyer)
  const [farmerAreas, setFarmerAreas] = useState<ProductionArea[]>([])
  const [farmerSeasons, setFarmerSeasons] = useState<ApiCropSeason[]>([])
  const [buyerDemands, setBuyerDemands] = useState<ApiBuyerDemand[]>([])
  const [contextLoadedForUser, setContextLoadedForUser] = useState<number | null>(null)

  const scrollContainerRef = useRef<HTMLDivElement | null>(null)
  const isNearBottomRef = useRef(true)
  const forceScrollToBottomRef = useRef(true)
  const messagesEndRef = useRef<HTMLDivElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const imageLoadSeqRef = useRef<number>(0)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const sourceItemRefs = useRef<Record<string, HTMLLIElement | null>>({})
  const highlightTimerRef = useRef<number | null>(null)
  const lightboxCloseBtnRef = useRef<HTMLButtonElement | null>(null)
  const lightboxTriggerRef = useRef<HTMLButtonElement | null>(null)

  const isAdminRoute = location.pathname.startsWith('/admin')
  const effectiveFullscreen = isOpen && isFullscreen

  // Pre-warm CSRF cookie once when widget opens so first Send never hits a 419 retry roundtrip
  useEffect(() => {
    if (!isOpen) return
    void ensureCsrfCookie(false).catch(() => {
      // Non-blocking: askCropQuestion still retries on 419 if needed
    })
  }, [isOpen])

  // Load recent saved conversations once per open (separate from role options to avoid duplicate GET)
  useEffect(() => {
    if (!isOpen || !isAuthenticated || !user || user.status !== 'ACTIVE') return
    void refreshRecentConversations()
  }, [isOpen, isAuthenticated, user, refreshRecentConversations])

  // Load Farmer/Buyer context options lazily once per signed-in user
  useEffect(() => {
    if (!isOpen || !isAuthenticated || !user || user.status !== 'ACTIVE') return
    if (contextLoadedForUser === user.id) return
    let active = true

    async function loadRoleOptions() {
      try {
        if (user?.role === 'FARMER') {
          const [areasRes, seasonsRes] = await Promise.all([
            productionAreaService.getProductionAreas(1, 20),
            cropSeasonService.getSeasons({ per_page: 20 }),
          ])
          if (!active) return
          setFarmerAreas(areasRes.data || [])
          setFarmerSeasons(seasonsRes.data || [])
        } else if (user?.role === 'BUYER') {
          const demandsRes = await buyerDemandService.getMyDemands({ status: 'OPEN', per_page: 20 })
          if (!active) return
          setBuyerDemands(demandsRes.data || [])
        }
        if (active && user) {
          setContextLoadedForUser(user.id)
        }
      } catch {
        // Non-blocking: chat works even without preloaded dropdowns
      }
    }

    void loadRoleOptions()
    return () => {
      active = false
    }
  }, [isOpen, isAuthenticated, user, contextLoadedForUser])

  // Smart auto-scroll: only follow latest message if user is near bottom or just sent a message
  // (never yank scroll down while user is reading older messages)
  useEffect(() => {
    if (!isOpen) return
    if (forceScrollToBottomRef.current || isNearBottomRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
      forceScrollToBottomRef.current = false
      isNearBottomRef.current = true
    }
  }, [isOpen, messages.length, isSending])

  // Lock background page scroll while Fullscreen Chat is active
  useEffect(() => {
    if (!effectiveFullscreen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [effectiveFullscreen])

  // Auto-resize composer textarea cleanly when typing or receiving prefilled prompts
  useEffect(() => {
    const el = textareaRef.current
    if (!el || !isOpen) return
    el.style.height = 'auto'
    const maxHeight = effectiveFullscreen ? 180 : 144
    const nextHeight = Math.min(el.scrollHeight, maxHeight)
    el.style.height = `${Math.max(46, nextHeight)}px`
    el.style.overflowY = el.scrollHeight > maxHeight ? 'auto' : 'hidden'
  }, [draft, isOpen, effectiveFullscreen])

  // Progressive loading status so users never think Meka AI froze during longer RAG/image turns
  useEffect(() => {
    if (!isSending) return
    const timer = window.setInterval(() => {
      setSendingElapsedSec((prev) => prev + 1)
    }, 1000)
    return () => {
      window.clearInterval(timer)
      setSendingElapsedSec(0)
    }
  }, [isSending])

  // Escape key priority: Lightbox FIRST -> Fullscreen -> Floating Widget
  useEffect(() => {
    if (!isOpen && !lightboxImage) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxImage) {
          e.preventDefault()
          setLightboxImage(null)
          window.requestAnimationFrame(() => {
            lightboxTriggerRef.current?.focus()
          })
          return
        }
        if (isFullscreen) {
          setIsFullscreen(false)
        } else {
          closeChat()
        }
      } else if (e.key === 'Tab' && lightboxImage) {
        // Basic focus trap: keep keyboard focus on Lightbox close button while open
        e.preventDefault()
        lightboxCloseBtnRef.current?.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [isOpen, isFullscreen, lightboxImage, closeChat])

  // Move focus into Lightbox when opened
  useEffect(() => {
    if (!lightboxImage) return
    lightboxCloseBtnRef.current?.focus()
  }, [lightboxImage])

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current)
      }
    }
  }, [])

  // Do not render floating widget in Admin portal
  if (isAdminRoute) {
    return null
  }

  const activeUserRole =
    isAuthenticated && user?.role === 'FARMER'
      ? 'FARMER'
      : isAuthenticated && user?.role === 'BUYER'
        ? 'BUYER'
        : 'GUEST'

  const roleSubtitle =
    activeUserRole === 'FARMER'
      ? 'Chế độ Nông dân · Ngữ cảnh vườn trồng'
      : activeUserRole === 'BUYER'
        ? 'Chế độ Thương nhân · Hỗ trợ thu mua'
        : 'Trợ lý kỹ thuật canh tác Nam Bộ'

  const contextualCropName = resolveContextualPublishedCropName({
    selectedSeasonId,
    selectedAreaId,
    selectedDemandId,
    seasons: farmerSeasons,
    areas: farmerAreas,
    demands: buyerDemands,
    pageCropName: cropName,
  })

  const suggestions = buildSuggestedPrompts({
    role: activeUserRole,
    selectedCropName: contextualCropName,
  })

  const handleIncomingImageFile = async (file: File | null, isClipboardPaste = false) => {
    if (!isAuthenticated || !user) {
      promptAuthRequired(
        'Vui lòng đăng nhập tài khoản MEKAGREEN để sử dụng tính năng nhận diện dấu hiệu sâu bệnh bằng hình ảnh.'
      )
      return
    }
    const seq = ++imageLoadSeqRef.current
    setImageError(null)
    if (!file) return

    try {
      const dataUrl = await encodeCropImageToDataUrl(file)
      if (seq !== imageLoadSeqRef.current) return
      const displayName = isClipboardPaste ? resolvePastedImageName(file) : file.name
      setPendingImage(dataUrl, displayName)
    } catch (err) {
      if (seq !== imageLoadSeqRef.current) return
      setImageError(err instanceof Error ? err.message : 'Không thể đọc tệp ảnh đã chọn.')
    }
  }

  const handleImageChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null
    event.target.value = ''
    await handleIncomingImageFile(file, false)
  }

  const handleComposerPaste = (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const pastedImage = extractImageFileFromClipboardData(event.clipboardData)
    if (!pastedImage) return
    event.preventDefault()
    event.stopPropagation()
    if (!isAuthenticated || !user) {
      promptAuthRequired(
        'Vui lòng đăng nhập tài khoản MEKAGREEN để dán ảnh và nhận diện dấu hiệu sâu bệnh.'
      )
      return
    }
    if (isSending) return
    void handleIncomingImageFile(pastedImage, true)
  }

  const handleMessagesScroll = () => {
    const el = scrollContainerRef.current
    if (!el) return
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
    isNearBottomRef.current = distanceFromBottom <= 96
  }

  const handleCloseChat = () => {
    setIsFullscreen(false)
    closeChat()
  }

  const handleToggleChat = () => {
    if (isOpen) {
      setIsFullscreen(false)
    } else {
      forceScrollToBottomRef.current = true
    }
    toggleChat()
  }

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if ((!draft.trim() && !pendingImageDataUrl) || isSending) return

    const textToSend = draft
    const imgData = pendingImageDataUrl
    const imgName = pendingImageName

    setDraft('')
    setPendingImage(null, null)
    setImageError(null)
    setShowHistoryDrawer(false)
    setConfirmDeleteId(null)
    forceScrollToBottomRef.current = true

    await sendMessage(textToSend, imgData, imgName)
  }

  const handleCloseLightbox = () => {
    setLightboxImage(null)
    window.requestAnimationFrame(() => {
      lightboxTriggerRef.current?.focus()
    })
  }

  const handleOpenLightbox = (
    src: string,
    name: string,
    triggerEl: HTMLButtonElement | null
  ) => {
    lightboxTriggerRef.current = triggerEl
    setLightboxImage({ src, name })
  }

  const handleInternalRouteNavigate = () => {
    setLightboxImage(null)
    if (typeof window !== 'undefined' && window.innerWidth < 640) {
      // On Mobile, close widget so user immediately sees destination page (conversation stays in Context)
      setIsFullscreen(false)
      closeChat()
    } else if (isFullscreen) {
      // On Desktop Fullscreen, minimize to Floating so destination page is visible while chat stays open
      setIsFullscreen(false)
    }
  }

  const toggleSources = (msgId: string) => {
    setExpandedSourceIds((prev) => ({ ...prev, [msgId]: !prev[msgId] }))
  }

  const handleCitationClick = (msgId: string, sourceId: string) => {
    const itemKey = `${msgId}::${sourceId}`
    isNearBottomRef.current = false
    setExpandedSourceIds((prev) => ({ ...prev, [msgId]: true }))
    setHighlightedSourceKey(itemKey)

    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current)
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedSourceKey((current) => (current === itemKey ? null : current))
    }, 2400)

    window.setTimeout(() => {
      sourceItemRefs.current[itemKey]?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      })
    }, 60)
  }

  return (
    <aside
      aria-label="Trợ lý Meka AI"
      data-mode={effectiveFullscreen ? 'fullscreen' : 'floating'}
      className={
        effectiveFullscreen
          ? 'fixed inset-0 z-[70] w-screen h-[100dvh] flex flex-col'
          : 'fixed right-4 sm:right-6 bottom-4 sm:bottom-6 z-[45] flex flex-col items-end'
      }
    >
      {isOpen && (
        <section
          role="dialog"
          aria-modal={effectiveFullscreen ? 'true' : 'false'}
          aria-label="Cửa sổ trò chuyện Meka AI"
          data-testid="meka-ai-dialog"
          data-mode={effectiveFullscreen ? 'fullscreen' : 'floating'}
          className={
            effectiveFullscreen
              ? 'w-full h-full flex flex-col bg-white overflow-hidden rounded-none border-0 shadow-none'
              : 'fixed sm:static inset-x-2 bottom-2 top-[76px] sm:inset-auto sm:mb-3 sm:w-[min(520px,calc(100vw-32px))] lg:w-[min(640px,calc(100vw-48px))] sm:h-[min(720px,calc(100dvh-110px))] flex flex-col bg-white border border-[#DFE7E2] rounded-2xl shadow-[0_20px_32px_-8px_rgba(6,61,44,0.18),0_8px_12px_-6px_rgba(6,61,44,0.08)] overflow-hidden transition-[width,height,border-radius] duration-200'
          }
        >
          {/* Header (uses scoped --color-brand-dark: #1B5E20 on Public, #063D2C in Portals) */}
          <header
            className={`bg-[var(--color-brand-dark,#1B5E20)] text-white shrink-0 ${
              effectiveFullscreen ? 'pt-[env(safe-area-inset-top)]' : ''
            }`}
          >
            <div
              className={`h-[64px] w-full flex items-center justify-between gap-2 ${
                effectiveFullscreen ? 'max-w-4xl mx-auto px-4 sm:px-6' : 'px-4'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative w-10 h-10 rounded-full bg-white ring-2 ring-white/25 overflow-hidden flex items-center justify-center shrink-0">
                  <img
                    src="/images/farming/ai-mascot-left.webp"
                    alt=""
                    aria-hidden="true"
                    className="w-9 h-9 object-contain translate-y-0.5"
                  />
                </div>
                <div className="min-w-0">
                  <h2 className="font-heading font-bold text-[15.5px] !text-white leading-tight truncate">
                    Meka AI
                  </h2>
                  <p className="text-[11.5px] !text-emerald-100 leading-tight truncate">
                    {roleSubtitle}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {isAuthenticated && user?.status === 'ACTIVE' && (
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDeleteId(null)
                      setShowHistoryDrawer((prev) => !prev)
                    }}
                    title="Lịch sử hội thoại đã lưu"
                    aria-label="Lịch sử hội thoại đã lưu"
                    className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                      showHistoryDrawer ? 'bg-white/25 text-white' : 'text-emerald-100 hover:bg-white/15 hover:text-white'
                    }`}
                  >
                    <History className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setShowHistoryDrawer(false)
                    setConfirmDeleteId(null)
                    forceScrollToBottomRef.current = true
                    startNewChat()
                  }}
                  title="Cuộc trò chuyện mới"
                  aria-label="Bắt đầu cuộc trò chuyện mới"
                  className="w-9 h-9 rounded-lg text-emerald-100 hover:bg-white/15 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  data-testid="meka-ai-fullscreen-toggle"
                  onClick={() => setIsFullscreen((prev) => !prev)}
                  title={effectiveFullscreen ? 'Thu nhỏ về khung nổi' : 'Mở rộng toàn màn hình'}
                  aria-label={effectiveFullscreen ? 'Thu nhỏ về khung nổi' : 'Mở rộng toàn màn hình'}
                  className="w-9 h-9 rounded-lg text-emerald-100 hover:bg-white/15 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  {effectiveFullscreen ? (
                    <Minimize2 className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Maximize2 className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleCloseChat}
                  title="Đóng Meka AI"
                  aria-label="Đóng Meka AI"
                  className="w-9 h-9 rounded-lg text-emerald-100 hover:bg-white/15 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </header>

          {/* Compact 1-line Role Context Bar (Farmer Area/Season or Buyer Demand) */}
          {isAuthenticated && user?.role === 'FARMER' && (farmerAreas.length > 0 || farmerSeasons.length > 0) && (
            <div className="bg-[#FAFAF7] border-b border-[#E2E8F0] shrink-0">
              <div
                className={`py-2 flex flex-wrap items-center gap-2 ${
                  effectiveFullscreen ? 'max-w-4xl mx-auto px-4 sm:px-6' : 'px-3'
                }`}
              >
                {farmerAreas.length > 0 && (
                  <select
                    aria-label="Chọn vùng trồng làm ngữ cảnh"
                    value={selectedAreaId ?? ''}
                    onChange={(e) => setSelectedAreaId(e.target.value ? Number(e.target.value) : null)}
                    className="flex-1 min-w-[140px] h-8 px-2.5 text-xs bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] focus:outline-none focus:border-[#2E7D32]"
                  >
                    <option value="">Tất cả vùng trồng</option>
                    {farmerAreas.map((area) => (
                      <option key={area.id} value={area.id}>
                        Vùng: {area.name}
                      </option>
                    ))}
                  </select>
                )}
                {farmerSeasons.length > 0 && (
                  <select
                    aria-label="Chọn mùa vụ làm ngữ cảnh"
                    value={selectedSeasonId ?? ''}
                    onChange={(e) => setSelectedSeasonId(e.target.value ? Number(e.target.value) : null)}
                    className="flex-1 min-w-[140px] h-8 px-2.5 text-xs bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] focus:outline-none focus:border-[#2E7D32]"
                  >
                    <option value="">Không gắn mùa vụ cụ thể</option>
                    {farmerSeasons.map((season) => (
                      <option key={season.id} value={season.id}>
                        Vụ: {season.season_name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          )}

          {isAuthenticated && user?.role === 'BUYER' && buyerDemands.length > 0 && (
            <div className="bg-[#FAFAF7] border-b border-[#E2E8F0] shrink-0">
              <div
                className={`py-2 flex items-center gap-2 ${
                  effectiveFullscreen ? 'max-w-4xl mx-auto px-4 sm:px-6' : 'px-3'
                }`}
              >
                <select
                  aria-label="Chọn nhu cầu thu mua làm ngữ cảnh"
                  value={selectedDemandId ?? ''}
                  onChange={(e) => setSelectedDemandId(e.target.value ? Number(e.target.value) : null)}
                  className="w-full h-8 px-2.5 text-xs bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] focus:outline-none focus:border-[#2E7D32]"
                >
                  <option value="">Tất cả nhu cầu đang mở</option>
                  {buyerDemands.map((demand) => (
                    <option key={demand.id} value={demand.id}>
                      Nhu cầu: {demand.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Optional Saved History Picker Panel */}
          {showHistoryDrawer && (
            <div className="bg-[#FAFAF7] border-b border-[#CBD5E1] max-h-56 overflow-y-auto shrink-0">
              <div
                className={`py-2.5 ${
                  effectiveFullscreen ? 'max-w-4xl mx-auto px-4 sm:px-6' : 'px-3'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-semibold text-[#334155]">
                    Hội thoại gần đây ({recentConversations.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowHistoryDrawer(false)}
                    className="text-xs text-[#2E7D32] hover:underline cursor-pointer"
                  >
                    Đóng
                  </button>
                </div>
                {recentConversations.length === 0 ? (
                  <p className="text-xs text-[#475569] py-2">
                    Chưa có hội thoại nào được lưu trên tài khoản này.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {recentConversations.map((conv) => {
                      const isConfirmingDelete = confirmDeleteId === conv.id
                      const isDeleting = deletingConversationId === conv.id

                      return (
                        <li
                          key={conv.id}
                          className={`rounded-lg border transition-colors ${
                            activeConversationId === conv.id
                              ? 'bg-[#E8F5E9] border-[#86EFAC]'
                              : 'bg-white border-[#E2E8F0]'
                          }`}
                        >
                          <div className="flex items-center gap-1 pr-1.5">
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => {
                                setConfirmDeleteId(null)
                                setShowHistoryDrawer(false)
                                forceScrollToBottomRef.current = true
                                void loadSavedConversation(conv.id)
                              }}
                              className={`flex-1 min-w-0 text-left px-2.5 py-2 text-xs cursor-pointer disabled:opacity-50 ${
                                activeConversationId === conv.id
                                  ? 'text-[#1B5E20] font-semibold'
                                  : 'text-[#0F172A] hover:text-[#063D2C]'
                              }`}
                            >
                              <div className="truncate">{conv.title || conv.cropName}</div>
                              <div className="text-[11px] text-[#475569] mt-0.5 truncate">
                                {conv.cropName} · {conv.messageCount} lượt
                              </div>
                            </button>

                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() =>
                                setConfirmDeleteId((prev) => (prev === conv.id ? null : conv.id))
                              }
                              title="Xóa hội thoại"
                              aria-label={`Xóa hội thoại ${conv.title || conv.cropName}`}
                              className="w-7 h-7 rounded-md text-[#64748B] hover:text-[#B91C1C] hover:bg-red-50 flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>

                          {isConfirmingDelete && (
                            <div className="px-2.5 py-1.5 border-t border-[#E2E8F0] bg-[#FEF2F2]/70 rounded-b-lg flex items-center justify-between gap-2 text-[11px]">
                              <span className="text-[#7F1D1D] font-medium">Xóa hội thoại này?</span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-0.5 rounded bg-white border border-[#CBD5E1] text-[#334155] hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                                >
                                  Hủy
                                </button>
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={async () => {
                                    const ok = await deleteSavedConversation(conv.id)
                                    if (ok) {
                                      setConfirmDeleteId(null)
                                    }
                                  }}
                                  className="px-2 py-0.5 rounded bg-[#DC2626] hover:bg-[#B91C1C] text-white font-semibold cursor-pointer disabled:opacity-50"
                                >
                                  {isDeleting ? 'Đang xóa...' : 'Xóa'}
                                </button>
                              </div>
                            </div>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            </div>
          )}

          {/* Message List (independent scroll area; centered max-w-4xl in Fullscreen) */}
          <div
            ref={scrollContainerRef}
            onScroll={handleMessagesScroll}
            aria-live="polite"
            aria-relevant="additions text"
            data-testid="meka-ai-messages-scroll"
            className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden bg-white"
          >
            <div
              className={`w-full ${
                effectiveFullscreen
                  ? 'max-w-4xl mx-auto px-4 sm:px-6 py-5 space-y-4'
                  : 'px-4 sm:px-5 py-4 space-y-3.5'
              }`}
            >
            {isLoadingHistory ? (
              <div className="py-10 text-center text-sm text-[#475569]">
                Đang tải hội thoại...
              </div>
            ) : messages.length === 0 ? (
              <div className="space-y-3.5 py-1">
                <div className="p-4 rounded-xl bg-[#F5F9F6] border border-[#DFE7E2] flex items-start gap-3.5 text-sm text-[#334155] leading-relaxed">
                  <div className="w-12 h-12 rounded-xl bg-white border border-[#DFE7E2] flex items-center justify-center shrink-0 overflow-hidden">
                    <img
                      src="/images/farming/ai-mascot-left.webp"
                      alt="Meka AI"
                      className="w-11 h-11 object-contain translate-y-0.5"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-[15px] text-[#063D2C] mb-1">
                      Xin chào, tôi là Meka AI
                    </p>
                    <p className="text-[13.5px] text-[#52645C] leading-relaxed">
                      {isAuthenticated && user
                        ? 'Hỏi nhanh về kỹ thuật canh tác, độ mặn, thu hoạch hoặc gửi ảnh cây trồng để tham khảo theo dữ liệu MEKAGREEN.'
                        : 'Bạn có thể chào hỏi hoặc tìm hiểu nhanh về Meka AI. Đăng nhập tài khoản khi cần hỏi đáp kỹ thuật canh tác và nhận diện ảnh sâu bệnh.'}
                    </p>
                  </div>
                </div>

                <div className="space-y-2" data-testid="meka-suggested-prompts">
                  <p className="text-[12.5px] font-semibold text-[#52645C]">Gợi ý câu hỏi nhanh:</p>
                  <div className="flex flex-wrap gap-2">
                    {suggestions.map((q) => (
                      <button
                        key={q}
                        type="button"
                        disabled={isSending}
                        data-testid="meka-suggestion-chip"
                        aria-label={`Gửi câu hỏi gợi ý: ${q}`}
                        onClick={() => {
                          forceScrollToBottomRef.current = true
                          void sendMessage(q)
                        }}
                        className="w-full sm:w-auto sm:max-w-full min-h-[44px] text-left px-3.5 py-2.5 rounded-xl border border-[#DFE7E2] bg-white hover:bg-[#F2FAF5] hover:border-[var(--color-brand-primary,#2E7D32)] text-[13.5px] sm:text-[14px] leading-snug text-[#172B24] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2E7D32]"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              messages.map((msg, msgIndex) => {
                const isUser = msg.role === 'user'
                const showBotAvatar = shouldShowBotAvatarAt(messages, msgIndex)
                const citationPlan = !isUser
                  ? buildMessageCitationPlan(
                      {
                        text: msg.text,
                        careRecommendations: msg.careRecommendations,
                        preventionMeasures: msg.preventionMeasures,
                        safetyDisclaimer: msg.safetyDisclaimer,
                      },
                      msg.sources
                    )
                  : null
                const displayedSources = citationPlan?.displayedSources ?? []
                const badgeNumberBySourceId = citationPlan?.badgeNumberBySourceId ?? {}
                const hasSources = displayedSources.length > 0
                const isSingleSource = displayedSources.length === 1
                const sourcesOpen = Boolean(expandedSourceIds[msg.id])

                const carePlan =
                  !isUser && msg.careRecommendations && msg.careRecommendations.length > 0
                    ? planListBlockCitations(
                        msg.careRecommendations,
                        msg.sources,
                        isSingleSource,
                        'heading'
                      )
                    : null
                const preventionPlan =
                  !isUser && msg.preventionMeasures && msg.preventionMeasures.length > 0
                    ? planListBlockCitations(
                        msg.preventionMeasures,
                        msg.sources,
                        isSingleSource,
                        'heading'
                      )
                    : null

                const hasUserText = isUser && Boolean(msg.text?.trim())
                const hasUserImagePreview = isUser && Boolean(msg.imagePreviewUrl)

                return (
                  <div
                    key={msg.id}
                    data-testid={isUser ? 'meka-user-row' : 'meka-bot-row'}
                    className={
                      isUser
                        ? 'flex flex-col items-end w-full min-w-0'
                        : 'flex items-start gap-2 sm:gap-2.5 w-full min-w-0'
                    }
                  >
                    {!isUser && (showBotAvatar ? <MekaAiAvatar /> : <MekaAiAvatarSpacer />)}

                    {hasUserImagePreview && (
                      <div
                        data-testid={hasUserText ? undefined : 'meka-user-bubble'}
                        className={`flex flex-col items-end max-w-full sm:max-w-[360px] min-w-0 ${
                          hasUserText ? 'mb-3' : ''
                        }`}
                      >
                        <button
                          type="button"
                          data-testid="meka-user-image-thumb"
                          onClick={(e) =>
                            handleOpenLightbox(
                              msg.imagePreviewUrl!,
                              msg.imageName || 'Ảnh đã gửi',
                              e.currentTarget
                            )
                          }
                          aria-label={`Xem phóng to ảnh: ${msg.imageName || 'Ảnh đã gửi'}`}
                          className="group relative inline-flex max-w-full rounded-[14px] overflow-hidden shadow-[0_4px_14px_rgba(6,61,44,0.12)] ring-1 ring-black/5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2E7D32]"
                        >
                          <img
                            src={msg.imagePreviewUrl!}
                            alt={msg.imageName || 'Ảnh cây trồng đã gửi'}
                            loading="lazy"
                            className="block w-auto h-auto max-w-full max-h-[320px] sm:max-h-[360px] object-contain"
                          />
                          <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/65 backdrop-blur-[2px] text-white text-[11.5px] font-medium opacity-90 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-visible:opacity-100 transition-opacity duration-150 pointer-events-none">
                            <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Phóng to</span>
                          </span>
                        </button>
                        {msg.imageName && (
                          <p
                            title={msg.imageName}
                            className="mt-1.5 text-[12px] text-[#52645C] font-medium truncate max-w-full text-right"
                          >
                            {msg.imageName}
                          </p>
                        )}
                      </div>
                    )}

                    {(!isUser || hasUserText || (!hasUserImagePreview && Boolean(msg.imageName)) || (msg.stopped && Boolean(msg.stoppedRetry))) && (
                    <div
                      data-testid={isUser ? 'meka-user-bubble' : 'meka-bot-bubble'}
                      className={`${
                        isUser ? 'max-w-[85%] sm:max-w-[80%] text-left' : 'flex-1 min-w-0'
                      } min-w-0 break-words rounded-xl px-4 py-3 text-[14.5px] sm:text-[15px] leading-[1.65] ${
                        isUser
                          ? 'bg-[#E8F5E9] text-[#0F172A] border border-[#BBF7D0]'
                          : 'bg-[#FAFAF7] text-[#0F172A] border border-[#E2E8F0]'
                      }`}
                    >
                      {!hasUserImagePreview && msg.imageName ? (
                        <div
                          data-testid="meka-db-image-badge"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 mb-2 rounded-lg bg-white/80 border border-[#BBF7D0] text-[12.5px] text-[#1B5E20] font-medium max-w-full"
                        >
                          <ImageIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span className="truncate">Ảnh đã gửi: {msg.imageName}</span>
                        </div>
                      ) : null}

                      {isUser ? (
                        <div>
                          {hasUserText && <p className="whitespace-pre-line text-left">{msg.text}</p>}
                          {msg.stopped && msg.stoppedRetry && (
                            <div
                              data-testid="meka-stopped-turn-bar"
                              className="mt-2 pt-2 border-t border-[#86EFAC]/80 flex items-center justify-between gap-2 text-[12px]"
                            >
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-white/90 border border-[#BBF7D0] text-[#475569] font-medium">
                                Đã dừng
                              </span>
                              <button
                                type="button"
                                disabled={isSending}
                                data-testid="meka-stopped-retry-btn"
                                aria-label="Thử lại câu hỏi đã dừng"
                                onClick={() => {
                                  forceScrollToBottomRef.current = true
                                  void retryStoppedMessage(msg.id)
                                }}
                                className="inline-flex items-center gap-1.5 min-h-[32px] px-2.5 py-1 rounded-lg bg-white border border-[#86EFAC] text-[#063D2C] font-semibold hover:bg-[#F2FAF5] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2E7D32]"
                              >
                                <RefreshCw className="w-3 h-3" aria-hidden="true" />
                                Thử lại
                              </button>
                            </div>
                          )}
                        </div>
                      ) : (
                        <MekaAiMarkdownText
                          text={msg.text}
                          sources={msg.sources}
                          badgeNumberBySourceId={badgeNumberBySourceId}
                          onCitationClick={(sourceId) => handleCitationClick(msg.id, sourceId)}
                          singleSourceMode={isSingleSource}
                          onInternalRouteNavigate={handleInternalRouteNavigate}
                        />
                      )}

                      {carePlan && (
                        <div className="mt-3 pt-2.5 border-t border-[#E2E8F0]">
                          <p className="text-[13px] font-semibold text-[#1B5E20] mb-1.5">
                            Hướng xử lý khuyến{' '}
                            <span className="whitespace-nowrap">
                              nghị:
                              {carePlan.allItemsCiteSingleSource && carePlan.sharedSourceId && (
                                <CitationBadgeGroup
                                  sourceIds={[carePlan.sharedSourceId]}
                                  sources={msg.sources}
                                  badgeNumberBySourceId={badgeNumberBySourceId}
                                  onCitationClick={(sourceId) => handleCitationClick(msg.id, sourceId)}
                                  keyPrefix={`care_h_${msg.id}`}
                                />
                              )}
                            </span>
                          </p>
                          <ul className="list-disc pl-5 space-y-1.5 text-[14px] leading-[1.6] text-[#334155]">
                            {carePlan.itemTexts.map((item, idx) => (
                              <li key={idx}>
                                <CitationInlineText
                                  text={item}
                                  sources={carePlan.allItemsCiteSingleSource ? undefined : msg.sources}
                                  badgeNumberBySourceId={badgeNumberBySourceId}
                                  onCitationClick={(sourceId) => handleCitationClick(msg.id, sourceId)}
                                  keyPrefix={`care_${msg.id}_${idx}`}
                                />
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {preventionPlan && (
                        <div className="mt-3 pt-2.5 border-t border-[#E2E8F0]">
                          <p className="text-[13px] font-semibold text-[#334155] mb-1.5">
                            Biện pháp phòng{' '}
                            <span className="whitespace-nowrap">
                              ngừa:
                              {preventionPlan.allItemsCiteSingleSource && preventionPlan.sharedSourceId && (
                                <CitationBadgeGroup
                                  sourceIds={[preventionPlan.sharedSourceId]}
                                  sources={msg.sources}
                                  badgeNumberBySourceId={badgeNumberBySourceId}
                                  onCitationClick={(sourceId) => handleCitationClick(msg.id, sourceId)}
                                  keyPrefix={`prev_h_${msg.id}`}
                                />
                              )}
                            </span>
                          </p>
                          <ul className="list-disc pl-5 space-y-1.5 text-[14px] leading-[1.6] text-[#334155]">
                            {preventionPlan.itemTexts.map((item, idx) => (
                              <li key={idx}>
                                <CitationInlineText
                                  text={item}
                                  sources={preventionPlan.allItemsCiteSingleSource ? undefined : msg.sources}
                                  badgeNumberBySourceId={badgeNumberBySourceId}
                                  onCitationClick={(sourceId) => handleCitationClick(msg.id, sourceId)}
                                  keyPrefix={`prev_${msg.id}_${idx}`}
                                />
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {!isUser && msg.safetyDisclaimer && (
                        <p className="mt-3 pt-2.5 border-t border-[#E2E8F0] text-[13px] leading-relaxed text-[#475569]">
                          <span className="font-semibold text-[#334155]">Lưu ý: </span>
                          <CitationInlineText
                            text={msg.safetyDisclaimer}
                            sources={msg.sources}
                            badgeNumberBySourceId={badgeNumberBySourceId}
                            onCitationClick={(sourceId) => handleCitationClick(msg.id, sourceId)}
                            keyPrefix={`safe_${msg.id}`}
                          />
                        </p>
                      )}

                      {!isUser && hasSources && (
                        <div className="mt-3 pt-2.5 border-t border-[#E2E8F0]" data-testid={`meka-sources-block-${msg.id}`}>
                          <button
                            type="button"
                            onClick={() => toggleSources(msg.id)}
                            aria-expanded={sourcesOpen}
                            data-testid={`meka-sources-toggle-${msg.id}`}
                            className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#2E7D32] hover:text-[#1B5E20] cursor-pointer"
                          >
                            <BookOpen className="w-4 h-4" aria-hidden="true" />
                            <span>Nguồn tài liệu ({displayedSources.length})</span>
                            {sourcesOpen ? (
                              <ChevronUp className="w-4 h-4" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="w-4 h-4" aria-hidden="true" />
                            )}
                          </button>

                          {sourcesOpen && (
                            <ul className="mt-2 space-y-2 text-[13px] text-[#334155]">
                              {displayedSources.map((src) => {
                                const badgeNumber = badgeNumberBySourceId[src.id]
                                const itemKey = `${msg.id}::${src.id}`
                                const isHighlighted = highlightedSourceKey === itemKey
                                const verificationMeta = resolveSourceVerificationMeta(src.contentVerificationStatus)
                                const verificationClassName =
                                  verificationMeta.tone === 'verified'
                                    ? 'text-[11px] leading-snug font-medium text-[#15803D]'
                                    : verificationMeta.tone === 'partial'
                                      ? 'text-[11px] leading-snug text-[#475569]'
                                      : 'text-[11px] leading-snug text-[#64748B]'

                                return (
                                  <li
                                    key={src.id}
                                    ref={(el) => {
                                      sourceItemRefs.current[itemKey] = el
                                    }}
                                    data-testid={badgeNumber ? `meka-source-item-${badgeNumber}` : undefined}
                                    data-source-id={src.id}
                                    className={`p-2.5 rounded-lg bg-white border transition-colors duration-300 space-y-0.5 ${
                                      isHighlighted
                                        ? 'border-[#2E7D32] ring-2 ring-[#2E7D32]/25 bg-[#F2FAF5]'
                                        : 'border-[#DCE5DF]'
                                    }`}
                                  >
                                    <div className="flex items-start gap-2">
                                      {badgeNumber && (
                                        <span className="mt-0.5 inline-flex items-center justify-center min-w-[20px] h-[20px] px-1 rounded-full bg-[#E8F5E9] text-[#1B5E20] border border-[#81C784] text-[11px] font-bold tabular-nums shrink-0">
                                          {badgeNumber}
                                        </span>
                                      )}
                                      <div className="font-semibold text-[#0F172A] leading-snug">
                                        {src.title}
                                      </div>
                                    </div>
                                    <div className="text-[12px] text-[#475569]">
                                      {src.organization}
                                      {src.legalDecisionNo ? ` · ${src.legalDecisionNo}` : ''}
                                      {src.sectionRef ? ` · ${src.sectionRef}` : ''}
                                    </div>
                                    <p
                                      data-testid={`meka-source-verification-${src.id}`}
                                      data-verification-status={verificationMeta.status}
                                      className={verificationClassName}
                                    >
                                      {verificationMeta.label}
                                    </p>
                                    {src.url && (
                                      <a
                                        href={src.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 text-[12px] font-medium text-[#2E7D32] hover:underline pt-0.5"
                                      >
                                        Xem nguồn
                                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                                      </a>
                                    )}
                                  </li>
                                )
                              })}
                            </ul>
                          )}
                        </div>
                      )}
                    </div>
                    )}
                  </div>
                )
              })
            )}

            {isSending && (
              <div
                className="flex items-start gap-2 sm:gap-2.5 w-full min-w-0"
                data-testid="meka-ai-loading-bubble"
              >
                {shouldShowBotAvatarForTrailing(messages, false) ? (
                  <MekaAiAvatar />
                ) : (
                  <MekaAiAvatarSpacer />
                )}
                <div
                  role="status"
                  className="min-w-0 max-w-full rounded-xl px-4 py-3 bg-[#F5F9F6] border border-[#D5E2DB] text-[13.5px] leading-relaxed text-[#334155] flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="inline-flex items-center gap-2.5 min-w-0">
                    <span
                      className="inline-flex items-center gap-1 shrink-0"
                      aria-hidden="true"
                      data-testid="meka-loading-dots"
                    >
                      <span className="w-2 h-2 rounded-full bg-[#087F5B] animate-bounce motion-reduce:animate-none [animation-delay:0ms]" />
                      <span className="w-2 h-2 rounded-full bg-[#087F5B] animate-bounce motion-reduce:animate-none [animation-delay:150ms]" />
                      <span className="w-2 h-2 rounded-full bg-[#087F5B] animate-bounce motion-reduce:animate-none [animation-delay:300ms]" />
                    </span>
                    <span data-testid="meka-loading-text">
                      {sendingElapsedSec >= 8
                        ? 'Đang tra cứu tài liệu, vui lòng đợi thêm...'
                        : 'Meka AI đang trả lời'}
                    </span>
                  </div>
                  <button
                    type="button"
                    data-testid="meka-ai-stop-btn"
                    aria-label="Dừng phản hồi đang tạo"
                    onClick={stopSending}
                    className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 rounded-lg bg-white border border-[#CBD5E1] hover:border-[#94A3B8] hover:bg-[#F8FAFC] text-[12.5px] font-semibold text-[#334155] shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2E7D32]"
                  >
                    <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                    Dừng
                  </button>
                </div>
              </div>
            )}

            {error && (
              <div
                className="flex items-start gap-2 sm:gap-2.5 w-full min-w-0"
                data-testid="meka-ai-status-row"
              >
                {shouldShowBotAvatarForTrailing(messages, isSending) ? (
                  <MekaAiAvatar />
                ) : (
                  <MekaAiAvatarSpacer />
                )}
                <div
                  role={errorTone === 'notice' ? 'status' : 'alert'}
                  data-testid="meka-ai-status-notice"
                  data-tone={errorTone}
                  className={`flex-1 min-w-0 p-3.5 rounded-xl border text-[13.5px] leading-relaxed flex flex-col gap-2.5 ${
                    errorTone === 'notice'
                      ? 'bg-[#F5F9F6] border-[#D5E2DB] text-[#334155]'
                      : 'bg-[#FFFBEB] border-[#FDE68A] text-[#78350F]'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <Info
                      className={`w-4 h-4 shrink-0 mt-1 ${
                        errorTone === 'notice' ? 'text-[#087F5B]' : 'text-[#D97706]'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{error}</span>
                  </div>
                  {authRequired && (!isAuthenticated || !user) && (
                    <div className="flex flex-wrap items-center gap-2 pt-0.5" data-testid="meka-ai-auth-cta">
                      <Link
                        to="/login"
                        onClick={handleInternalRouteNavigate}
                        className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-lg bg-[#087F5B] hover:bg-[#063D2C] text-white text-[13px] font-semibold transition-colors"
                      >
                        <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Đăng nhập ngay</span>
                      </Link>
                      <Link
                        to="/register"
                        onClick={handleInternalRouteNavigate}
                        className="inline-flex items-center min-h-[36px] px-3 py-1.5 rounded-lg bg-white hover:bg-[#F8FAFC] border border-[#CBD5E1] text-[#063D2C] text-[13px] font-semibold transition-colors"
                      >
                        Đăng ký tài khoản
                      </Link>
                    </div>
                  )}
                  {retryAllowed && hasPendingRetry && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={isSending || !canRetry}
                        data-testid="meka-ai-retry-btn"
                        aria-label={
                          retryCooldownSeconds > 0
                            ? `Chờ ${retryCooldownSeconds} giây để thử lại câu hỏi vừa lỗi`
                            : 'Thử lại câu hỏi vừa lỗi'
                        }
                        onClick={() => {
                          forceScrollToBottomRef.current = true
                          void retryLastMessage()
                        }}
                        className="inline-flex items-center gap-1.5 min-h-[38px] text-[13px] font-semibold text-[#063D2C] bg-white border border-[#CBD5E1] hover:bg-[#F8FAFC] px-3.5 py-1.5 rounded-lg shrink-0 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2E7D32]"
                      >
                        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                        {retryCooldownSeconds > 0
                          ? `Thử lại (còn ${retryCooldownSeconds} giây)`
                          : 'Thử lại'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
            </div>
          </div>

          {/* Composer */}
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="bg-[#FAFAF7] border-t border-[#CBD5E1] pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] shrink-0"
          >
            <div
              className={`w-full space-y-2 ${
                effectiveFullscreen ? 'max-w-4xl mx-auto px-4 sm:px-6' : 'px-3.5'
              }`}
            >
            {pendingImageName && (
              <div
                data-testid="meka-composer-image-preview"
                className="flex items-center justify-between gap-2.5 p-2 rounded-xl bg-[#E8F5E9] border border-[#86EFAC] text-[13px] text-[#166534]"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {pendingImageDataUrl ? (
                    <div className="w-12 h-12 rounded-lg overflow-hidden border border-[#86EFAC] bg-white shrink-0">
                      <img
                        src={pendingImageDataUrl}
                        alt={pendingImageName}
                        className="w-full h-full object-contain"
                      />
                    </div>
                  ) : (
                    <div className="w-10 h-10 rounded-lg bg-white border border-[#86EFAC] flex items-center justify-center shrink-0">
                      <ImageIcon className="w-4 h-4 text-[#166534]" aria-hidden="true" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-semibold text-[#166534] truncate">
                      {pendingImageName}
                    </p>
                    <p className="text-[11px] text-[#15803D]">Sẵn sàng gửi kèm câu hỏi</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPendingImage(null, null)
                  }}
                  aria-label="Xóa ảnh đính kèm"
                  className="w-8 h-8 rounded-lg hover:bg-white/70 text-[#166534] hover:text-[#0F172A] flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            )}

            {imageError && (
              <p className="text-[13px] text-[#991B1B]">{imageError}</p>
            )}

            <div className="flex items-end gap-2.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => void handleImageChange(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={isSending}
                onClick={() => {
                  if (!isAuthenticated || !user) {
                    promptAuthRequired(
                      'Vui lòng đăng nhập tài khoản MEKAGREEN để sử dụng tính năng nhận diện dấu hiệu sâu bệnh bằng hình ảnh.'
                    )
                    return
                  }
                  fileInputRef.current?.click()
                }}
                title="Đính kèm ảnh cây trồng (tối đa 4 MB)"
                aria-label="Đính kèm ảnh cây trồng"
                className="w-11 h-11 rounded-xl bg-white border border-[#CBD5E1] hover:border-[#2E7D32] text-[#334155] hover:text-[#2E7D32] flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-50"
              >
                <ImagePlus className="w-[18px] h-[18px]" aria-hidden="true" />
              </button>

              <textarea
                ref={textareaRef}
                rows={1}
                lang="vi"
                maxLength={MEKA_AI_MAX_QUESTION_CHARS}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onPaste={handleComposerPaste}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    void handleSubmit()
                  }
                }}
                placeholder={
                  isAuthenticated && user
                    ? 'Nhập câu hỏi cho Meka AI...'
                    : 'Chào Meka AI hoặc hỏi giới thiệu tính năng...'
                }
                aria-label="Nội dung câu hỏi cho Meka AI"
                className="flex-1 min-h-[46px] max-h-[144px] px-4 py-2.5 text-[14.5px] leading-[1.45] bg-white border border-[var(--color-border-control,#94A3B8)] rounded-xl text-[var(--color-text-primary,#0F172A)] placeholder:text-[#64748B] focus:outline-none focus:border-[var(--color-brand-primary,#2E7D32)] resize-none overflow-y-auto"
              />

              <button
                type="submit"
                disabled={isSending || (!draft.trim() && !pendingImageDataUrl)}
                aria-label="Gửi câu hỏi tới Meka AI"
                className="w-11 h-11 rounded-xl bg-[var(--color-brand-primary,#2E7D32)] hover:bg-[var(--color-brand-primary-hover,#1B5E20)] disabled:bg-[#94A3B8] text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <Send className="w-[18px] h-[18px]" aria-hidden="true" />
              </button>
            </div>
            </div>
          </form>
        </section>
      )}

      {/* Corner Meka AI Mascot Trigger (hidden in Fullscreen so nothing peeks behind; compact on Mobile, clean pill on Desktop) */}
      {!effectiveFullscreen && (
      <button
        type="button"
        onClick={handleToggleChat}
        aria-expanded={isOpen}
        aria-label={isOpen ? 'Thu gọn trợ lý Meka AI' : 'Mở trợ lý Meka AI'}
        className={`${
          isOpen
            ? 'hidden sm:inline-flex h-11 w-11 rounded-full bg-[var(--color-brand-dark,#1B5E20)] hover:bg-[var(--color-brand-primary,#2E7D32)] text-white shadow-[0_8px_20px_rgba(6,61,44,0.24)] border border-white/20'
            : `${
                hideClosedTriggerOnDesktop ? 'inline-flex md:hidden' : 'inline-flex'
              } h-14 w-14 sm:h-[52px] sm:w-auto sm:pl-1.5 sm:pr-4 rounded-full bg-white hover:bg-[#F2FAF5] text-[#063D2C] border-2 border-[var(--color-brand-primary,#2E7D32)] shadow-[0_10px_26px_rgba(6,61,44,0.18)]`
        } relative items-center justify-center gap-2.5 font-heading font-semibold text-sm transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--color-brand-primary,#2E7D32)] focus-visible:outline-offset-2`}
      >
        {isOpen ? (
          <X className="w-5 h-5" aria-hidden="true" />
        ) : (
          <>
            <span className="relative w-11 h-11 sm:w-9 sm:h-9 rounded-full bg-[#E6F3EB] flex items-center justify-center overflow-hidden shrink-0">
              <img
                src="/images/farming/ai-mascot-left.webp"
                alt=""
                aria-hidden="true"
                className="w-10 h-10 sm:w-8 sm:h-8 object-contain translate-y-0.5"
              />
            </span>
            <span className="hidden sm:flex flex-col items-start leading-tight">
              <span className="text-[13.5px] font-bold text-[#063D2C]">Meka AI</span>
              <span className="text-[11px] font-medium text-[#52645C]">Hỏi trợ lý</span>
            </span>
            <span
              aria-hidden="true"
              className="absolute top-0.5 right-0.5 sm:static sm:w-2 sm:h-2 w-3 h-3 rounded-full bg-[#10B981] ring-2 ring-white sm:ring-0"
            />
          </>
        )}
      </button>
      )}

      {/* Accessible Lightbox for user-uploaded image previews (Esc closes Lightbox before Fullscreen/Widget) */}
      {lightboxImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Xem phóng to ảnh: ${lightboxImage.name}`}
          data-testid="meka-image-lightbox"
          onClick={handleCloseLightbox}
          className="fixed inset-0 z-[90] bg-black/75 flex items-center justify-center p-4 sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-[min(92vw,960px)] max-h-[90dvh] flex flex-col items-center gap-2.5"
          >
            <button
              ref={lightboxCloseBtnRef}
              type="button"
              onClick={handleCloseLightbox}
              aria-label="Đóng xem phóng to ảnh"
              data-testid="meka-image-lightbox-close"
              className="self-end inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/95 hover:bg-white text-[#0F172A] text-[13px] font-semibold shadow cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2E7D32]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
              Đóng
            </button>
            <div className="bg-white/95 p-2 rounded-xl shadow-2xl max-w-full overflow-hidden">
              <img
                src={lightboxImage.src}
                alt={lightboxImage.name}
                className="max-w-full max-h-[76dvh] w-auto h-auto object-contain rounded-lg"
              />
            </div>
            {lightboxImage.name && (
              <p className="text-[13px] text-white/90 font-medium text-center max-w-full truncate px-2">
                {lightboxImage.name}
              </p>
            )}
          </div>
        </div>
      )}
    </aside>
  )
}

export default MekaAiFloatingWidget
