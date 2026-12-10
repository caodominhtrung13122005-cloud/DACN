import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  History,
  ImagePlus,
  Maximize2,
  Minimize2,
  Plus,
  RefreshCw,
  Send,
  X,
} from 'lucide-react'
import { useAuth } from '../../features/auth'
import { useMekaAiChat } from '../../features/meka-ai/MekaAiChatContext'
import {
  encodeCropImageToDataUrl,
  MEKA_AI_MAX_QUESTION_CHARS,
} from '../../services/api/aiAssistantService'
import { productionAreaService } from '../../services/api/productionAreaService'
import { cropSeasonService } from '../../services/api/cropSeasonService'
import { buyerDemandService } from '../../services/api/buyerDemandService'
import type { ProductionArea } from '../../types/productionArea'
import type { ApiBuyerDemand, ApiCropSeason } from '../../features/farming/types/apiContract'

const GUEST_SUGGESTIONS = [
  'Xoài bị thán thư vào mùa mưa phòng trừ thế nào?',
  'Ngưỡng chịu mặn nước tưới của sầu riêng và bưởi da xanh là bao nhiêu?',
  'Lúa nước ĐBSCL áp dụng tưới ướt khô xen kẽ AWD ở giai đoạn nào?',
]

const FARMER_SUGGESTIONS = [
  'Kiểm tra lại kỹ thuật chăm sóc phù hợp với vùng trồng của tôi.',
  'Mùa mưa nên phòng thối rễ, xì mủ cho vườn cây ăn trái như thế nào?',
  'Cần chuẩn bị gì trước khi đăng tin nguồn cung 15–30 ngày?',
]

const BUYER_SUGGESTIONS = [
  'Đối chiếu các tin nguồn cung đã kiểm duyệt phù hợp với nhu cầu thu mua đang mở của tôi.',
  'Tiêu chuẩn độ già thu hoạch và đóng gói xoài, bưởi da xanh cần lưu ý gì?',
  'Mùa vụ thu hoạch cây ăn trái chủ lực Nam Bộ thường tập trung vào thời điểm nào?',
]

export interface MekaAiFloatingWidgetProps {
  /** In Farmer/Buyer Portals, Desktop uses the dedicated Sidebar Meka AI card instead of a floating pill. */
  hideClosedTriggerOnDesktop?: boolean
}

export function MekaAiFloatingWidget({
  hideClosedTriggerOnDesktop = false,
}: MekaAiFloatingWidgetProps = {}) {
  const location = useLocation()
  const navigate = useNavigate()
  const { user, isAuthenticated } = useAuth()
  const {
    isOpen,
    isExpanded,
    isSending,
    error,
    draft,
    activeConversationId,
    selectedAreaId,
    selectedSeasonId,
    selectedDemandId,
    messages,
    recentConversations,
    isLoadingHistory,
    setDraft,
    setSelectedAreaId,
    setSelectedSeasonId,
    setSelectedDemandId,
    closeChat,
    toggleChat,
    toggleExpanded,
    startNewChat,
    sendMessage,
    retryLastMessage,
    loadSavedConversation,
    refreshRecentConversations,
    canRetry,
  } = useMekaAiChat()

  const [pendingImageDataUrl, setPendingImageDataUrl] = useState<string | null>(null)
  const [pendingImageName, setPendingImageName] = useState<string | null>(null)
  const [imageError, setImageError] = useState<string | null>(null)
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false)
  const [expandedSourceIds, setExpandedSourceIds] = useState<Record<string, boolean>>({})

  // Lazy role context lists (loaded only when widget opens for Farmer / Buyer)
  const [farmerAreas, setFarmerAreas] = useState<ProductionArea[]>([])
  const [farmerSeasons, setFarmerSeasons] = useState<ApiCropSeason[]>([])
  const [buyerDemands, setBuyerDemands] = useState<ApiBuyerDemand[]>([])
  const [contextLoadedForUser, setContextLoadedForUser] = useState<number | null>(null)

  const messagesEndRef = useRef<HTMLDivElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)

  const isFullscreenAiRoute = location.pathname === '/farming-solutions/ai'
  const isAdminRoute = location.pathname.startsWith('/admin')

  // Load Farmer/Buyer context options and recent saved conversations lazily on open
  useEffect(() => {
    if (!isOpen || !isAuthenticated || !user || user.status !== 'ACTIVE') return
    void refreshRecentConversations()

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
  }, [isOpen, isAuthenticated, user, contextLoadedForUser, refreshRecentConversations])

  // Auto-scroll to latest message
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [isOpen, messages.length, isSending])

  // Escape key collapses open chat widget
  useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeChat()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [isOpen, closeChat])

  // Do not render floating widget on fullscreen AI page or Admin portal
  if (isFullscreenAiRoute || isAdminRoute) {
    return null
  }

  const roleSubtitle =
    isAuthenticated && user?.role === 'FARMER'
      ? 'Chế độ Nông dân · Ngữ cảnh vườn trồng'
      : isAuthenticated && user?.role === 'BUYER'
        ? 'Chế độ Thương nhân · Hỗ trợ thu mua'
        : 'Trợ lý kỹ thuật canh tác Nam Bộ'

  const suggestions =
    isAuthenticated && user?.role === 'FARMER'
      ? FARMER_SUGGESTIONS
      : isAuthenticated && user?.role === 'BUYER'
        ? BUYER_SUGGESTIONS
        : GUEST_SUGGESTIONS

  const handleImageChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setImageError(null)
    try {
      const dataUrl = await encodeCropImageToDataUrl(file)
      setPendingImageDataUrl(dataUrl)
      setPendingImageName(file.name)
    } catch (err) {
      setImageError(err instanceof Error ? err.message : 'Không thể đọc tệp ảnh đã chọn.')
    }
  }

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if ((!draft.trim() && !pendingImageDataUrl) || isSending) return

    const textToSend = draft
    const imgData = pendingImageDataUrl
    const imgName = pendingImageName

    setDraft('')
    setPendingImageDataUrl(null)
    setPendingImageName(null)
    setImageError(null)
    setShowHistoryDrawer(false)

    await sendMessage(textToSend, imgData, imgName)
  }

  const handleOpenFullscreen = () => {
    closeChat()
    const target = activeConversationId
      ? `/farming-solutions/ai?conversation_id=${activeConversationId}`
      : '/farming-solutions/ai'
    navigate(target)
  }

  const toggleSources = (msgId: string) => {
    setExpandedSourceIds((prev) => ({ ...prev, [msgId]: !prev[msgId] }))
  }

  return (
    <aside
      aria-label="Trợ lý Meka AI"
      className="fixed right-4 sm:right-6 bottom-4 sm:bottom-6 z-[45] flex flex-col items-end"
    >
      {isOpen && (
        <section
          role="dialog"
          aria-modal="false"
          aria-label="Cửa sổ trò chuyện Meka AI"
          className={`fixed sm:static inset-x-2 bottom-2 top-16 sm:inset-auto sm:mb-3 flex flex-col bg-white border border-[#DFE7E2] rounded-2xl shadow-[0_20px_32px_-8px_rgba(6,61,44,0.18),0_8px_12px_-6px_rgba(6,61,44,0.08)] overflow-hidden transition-[width] duration-200 ${
            isExpanded
              ? 'sm:w-[520px] sm:h-[min(640px,calc(100vh-110px))]'
              : 'sm:w-[388px] sm:h-[min(570px,calc(100vh-110px))]'
          }`}
        >
          {/* Header (uses scoped --color-brand-dark: #1B5E20 on Public, #063D2C in Portals) */}
          <header className="h-[60px] px-3.5 bg-[var(--color-brand-dark,#1B5E20)] text-white flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative w-9 h-9 rounded-full bg-white ring-2 ring-white/25 overflow-hidden flex items-center justify-center shrink-0">
                <img
                  src="/images/farming/ai-mascot-left.webp"
                  alt=""
                  aria-hidden="true"
                  className="w-8 h-8 object-contain translate-y-0.5"
                />
              </div>
              <div className="min-w-0">
                <h2 className="font-heading font-bold text-[15px] !text-white leading-tight truncate">
                  Meka AI
                </h2>
                <p className="text-[11px] !text-emerald-100 leading-tight truncate">
                  {roleSubtitle}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {isAuthenticated && user?.status === 'ACTIVE' && (
                <button
                  type="button"
                  onClick={() => setShowHistoryDrawer((prev) => !prev)}
                  title="Lịch sử hội thoại đã lưu"
                  aria-label="Lịch sử hội thoại đã lưu"
                  className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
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
                  startNewChat()
                }}
                title="Cuộc trò chuyện mới"
                aria-label="Bắt đầu cuộc trò chuyện mới"
                className="w-8 h-8 rounded-lg text-emerald-100 hover:bg-white/15 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={toggleExpanded}
                title={isExpanded ? 'Thu nhỏ chiều rộng' : 'Mở rộng khung chat'}
                aria-label={isExpanded ? 'Thu nhỏ chiều rộng' : 'Mở rộng khung chat'}
                className="hidden sm:flex w-8 h-8 rounded-lg text-emerald-100 hover:bg-white/15 hover:text-white items-center justify-center transition-colors cursor-pointer"
              >
                {isExpanded ? (
                  <Minimize2 className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Maximize2 className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={handleOpenFullscreen}
                title="Mở chế độ toàn màn hình"
                aria-label="Mở Meka AI toàn màn hình"
                className="w-8 h-8 rounded-lg text-emerald-100 hover:bg-white/15 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={closeChat}
                title="Thu gọn Meka AI"
                aria-label="Thu gọn Meka AI"
                className="w-8 h-8 rounded-lg text-emerald-100 hover:bg-white/15 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </header>

          {/* Compact 1-line Role Context Bar (Farmer Area/Season or Buyer Demand) */}
          {isAuthenticated && user?.role === 'FARMER' && (farmerAreas.length > 0 || farmerSeasons.length > 0) && (
            <div className="px-3 py-2 bg-[#FAFAF7] border-b border-[#E2E8F0] flex flex-wrap items-center gap-2 shrink-0">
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
          )}

          {isAuthenticated && user?.role === 'BUYER' && buyerDemands.length > 0 && (
            <div className="px-3 py-2 bg-[#FAFAF7] border-b border-[#E2E8F0] flex items-center gap-2 shrink-0">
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
          )}

          {/* Optional Saved History Picker Panel */}
          {showHistoryDrawer && (
            <div className="px-3 py-2.5 bg-[#FAFAF7] border-b border-[#CBD5E1] max-h-48 overflow-y-auto shrink-0">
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
                <ul className="space-y-1">
                  {recentConversations.map((conv) => (
                    <li key={conv.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setShowHistoryDrawer(false)
                          void loadSavedConversation(conv.id)
                        }}
                        className={`w-full text-left px-2.5 py-2 rounded-lg text-xs transition-colors cursor-pointer border ${
                          activeConversationId === conv.id
                            ? 'bg-[#E8F5E9] border-[#86EFAC] text-[#1B5E20] font-semibold'
                            : 'bg-white border-[#E2E8F0] text-[#0F172A] hover:bg-slate-50'
                        }`}
                      >
                        <div className="truncate">{conv.title || conv.cropName}</div>
                        <div className="text-[11px] text-[#475569] mt-0.5">
                          {conv.cropName} · {conv.messageCount} lượt
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Message List */}
          <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3 bg-white">
            {isLoadingHistory ? (
              <div className="py-10 text-center text-sm text-[#475569]">
                Đang tải hội thoại...
              </div>
            ) : messages.length === 0 ? (
              <div className="space-y-3 py-1">
                <div className="p-3.5 rounded-xl bg-[#F5F9F6] border border-[#DFE7E2] flex items-start gap-3 text-sm text-[#334155] leading-relaxed">
                  <div className="w-11 h-11 rounded-xl bg-white border border-[#DFE7E2] flex items-center justify-center shrink-0 overflow-hidden">
                    <img
                      src="/images/farming/ai-mascot-left.webp"
                      alt="Meka AI"
                      className="w-10 h-10 object-contain translate-y-0.5"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-[#063D2C] mb-0.5">
                      Xin chào, tôi là Meka AI
                    </p>
                    <p className="text-[12.5px] text-[#52645C] leading-snug">
                      Hỏi nhanh kỹ thuật canh tác, độ mặn, sâu bệnh hoặc gửi ảnh cây trồng để tra cứu theo dữ liệu MEKAGREEN.
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-[#52645C]">Gợi ý câu hỏi nhanh:</p>
                  {suggestions.map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={isSending}
                      onClick={() => void sendMessage(q)}
                      className="w-full text-left px-3 py-2.5 rounded-xl border border-[#DFE7E2] bg-white hover:bg-[#F2FAF5] hover:border-[var(--color-brand-primary,#2E7D32)] text-[13px] text-[#172B24] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => {
                const isUser = msg.role === 'user'
                const hasSources = Boolean(msg.sources && msg.sources.length > 0)
                const sourcesOpen = Boolean(expandedSourceIds[msg.id])

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[90%] rounded-xl px-3.5 py-2.5 text-[14px] leading-relaxed ${
                        isUser
                          ? 'bg-[#E8F5E9] text-[#0F172A] border border-[#BBF7D0]'
                          : 'bg-[#FAFAF7] text-[#0F172A] border border-[#E2E8F0]'
                      }`}
                    >
                      {msg.imageName && (
                        <div className="text-xs text-[#1B5E20] font-medium mb-1">
                          Ảnh đính kèm: {msg.imageName}
                        </div>
                      )}

                      <p className="whitespace-pre-line">{msg.text}</p>

                      {!isUser && msg.careRecommendations && msg.careRecommendations.length > 0 && (
                        <div className="mt-2 pt-2 border-t border-[#E2E8F0]">
                          <p className="text-xs font-semibold text-[#1B5E20] mb-1">
                            Hướng xử lý khuyến nghị:
                          </p>
                          <ul className="list-disc pl-4 space-y-1 text-[13px] text-[#334155]">
                            {msg.careRecommendations.map((item, idx) => (
                              <li key={idx}>{item}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {!isUser && msg.preventionMeasures && msg.preventionMeasures.length > 0 && (
                        <div className="mt-2 pt-2 border-t border-[#E2E8F0]">
                          <p className="text-xs font-semibold text-[#334155] mb-1">
                            Biện pháp phòng ngừa:
                          </p>
                          <ul className="list-disc pl-4 space-y-1 text-[13px] text-[#334155]">
                            {msg.preventionMeasures.map((item, idx) => (
                              <li key={idx}>{item}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {!isUser && msg.safetyDisclaimer && (
                        <p className="mt-2 pt-2 border-t border-[#E2E8F0] text-xs text-[#475569]">
                          <span className="font-semibold text-[#334155]">Lưu ý: </span>
                          {msg.safetyDisclaimer}
                        </p>
                      )}

                      {!isUser && hasSources && msg.sources && (
                        <div className="mt-2 pt-2 border-t border-[#E2E8F0]">
                          <button
                            type="button"
                            onClick={() => toggleSources(msg.id)}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2E7D32] hover:text-[#1B5E20] cursor-pointer"
                          >
                            <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Nguồn tài liệu ({msg.sources.length})</span>
                            {sourcesOpen ? (
                              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                          </button>

                          {sourcesOpen && (
                            <ul className="mt-1.5 space-y-1.5 text-xs text-[#334155]">
                              {msg.sources.map((src) => (
                                <li
                                  key={src.id}
                                  className="p-2 rounded-lg bg-white border border-[#E2E8F0]"
                                >
                                  <div className="font-semibold text-[#0F172A]">{src.title}</div>
                                  <div className="text-[11px] text-[#475569] mt-0.5">
                                    {src.organization}
                                    {src.legalDecisionNo ? ` · ${src.legalDecisionNo}` : ''}
                                  </div>
                                  {src.url && (
                                    <a
                                      href={src.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-[11px] text-[#2E7D32] hover:underline mt-0.5"
                                    >
                                      Xem nguồn
                                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                                    </a>
                                  )}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })
            )}

            {isSending && (
              <div className="flex items-start">
                <div className="rounded-xl px-3.5 py-2.5 bg-[#FAFAF7] border border-[#E2E8F0] text-[13px] text-[#475569]">
                  Meka AI đang tra cứu tài liệu nông học...
                </div>
              </div>
            )}

            {error && (
              <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FCA5A5] text-xs text-[#991B1B] flex items-start justify-between gap-2">
                <span>{error}</span>
                {canRetry && (
                  <button
                    type="button"
                    disabled={isSending}
                    onClick={() => void retryLastMessage()}
                    className="inline-flex items-center gap-1 font-semibold text-[#991B1B] hover:underline shrink-0 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    Thử lại
                  </button>
                )}
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Composer */}
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="p-3 bg-[#FAFAF7] border-t border-[#CBD5E1] space-y-2 shrink-0"
          >
            {pendingImageName && (
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#E8F5E9] border border-[#86EFAC] text-xs text-[#166534]">
                <span className="truncate">Ảnh đính kèm: {pendingImageName}</span>
                <button
                  type="button"
                  onClick={() => {
                    setPendingImageDataUrl(null)
                    setPendingImageName(null)
                  }}
                  aria-label="Xóa ảnh đính kèm"
                  className="text-[#166534] hover:text-[#0F172A] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            {imageError && (
              <p className="text-xs text-[#991B1B]">{imageError}</p>
            )}

            <div className="flex items-end gap-2">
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
                onClick={() => fileInputRef.current?.click()}
                title="Đính kèm ảnh cây trồng (tối đa 4 MB)"
                aria-label="Đính kèm ảnh cây trồng"
                className="w-10 h-10 rounded-lg bg-white border border-[#CBD5E1] hover:border-[#2E7D32] text-[#334155] hover:text-[#2E7D32] flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-50"
              >
                <ImagePlus className="w-4 h-4" aria-hidden="true" />
              </button>

              <textarea
                ref={textareaRef}
                rows={1}
                maxLength={MEKA_AI_MAX_QUESTION_CHARS}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    void handleSubmit()
                  }
                }}
                placeholder="Nhập câu hỏi cho Meka AI..."
                aria-label="Nội dung câu hỏi cho Meka AI"
                className="flex-1 min-h-[40px] max-h-[96px] px-3 py-2 text-sm bg-white border border-[var(--color-border-control,#94A3B8)] rounded-lg text-[var(--color-text-primary,#0F172A)] placeholder:text-[#64748B] focus:outline-none focus:border-[var(--color-brand-primary,#2E7D32)] resize-none overflow-hidden"
              />

              <button
                type="submit"
                disabled={isSending || (!draft.trim() && !pendingImageDataUrl)}
                aria-label="Gửi câu hỏi tới Meka AI"
                className="w-10 h-10 rounded-lg bg-[var(--color-brand-primary,#2E7D32)] hover:bg-[var(--color-brand-primary-hover,#1B5E20)] disabled:bg-[#94A3B8] text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Corner Meka AI Mascot Trigger (compact circular avatar on Mobile, clean mascot pill on Desktop; hidden on md+ when closed inside portals) */}
      <button
        type="button"
        onClick={toggleChat}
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
    </aside>
  )
}

export default MekaAiFloatingWidget
