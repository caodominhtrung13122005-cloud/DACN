/* oxlint-disable react/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../auth'
import {
  aiAssistantService,
  createClientRequestId,
  MEKA_AI_MAX_HISTORY_TURNS,
} from '../../services/api/aiAssistantService'
import type {
  AiCropQuestionResponse,
  AiReferenceSource,
  AiSavedConversationSummary,
} from '../../types/aiAssistant'

export interface FloatingChatMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  imageName?: string | null
  careRecommendations?: string[]
  preventionMeasures?: string[]
  observedContext?: string[]
  safetyDisclaimer?: string
  sources?: AiReferenceSource[]
  cropName?: string
  createdAt: string
}

export interface OpenChatPromptOptions {
  prompt?: string
  cropName?: string
  cropSlug?: string
  productionAreaId?: number | null
  cropSeasonId?: number | null
  buyerDemandId?: number | null
  autoSend?: boolean
}

interface PendingRetryPayload {
  question: string
  imageDataUrl?: string | null
  imageName?: string | null
  clientRequestId: string
}

interface MekaAiChatContextValue {
  isOpen: boolean
  isExpanded: boolean
  isSending: boolean
  error: string | null
  draft: string
  cropName: string
  cropSlug: string
  activeConversationId: number | null
  activeConversationTitle: string | null
  selectedAreaId: number | null
  selectedSeasonId: number | null
  selectedDemandId: number | null
  messages: FloatingChatMessage[]
  recentConversations: AiSavedConversationSummary[]
  isLoadingHistory: boolean
  setDraft: (value: string) => void
  setCropContext: (cropName: string, cropSlug?: string) => void
  setSelectedAreaId: (id: number | null) => void
  setSelectedSeasonId: (id: number | null) => void
  setSelectedDemandId: (id: number | null) => void
  openChat: () => void
  closeChat: () => void
  toggleChat: () => void
  toggleExpanded: () => void
  startNewChat: () => void
  openChatWithPrompt: (options: OpenChatPromptOptions) => void
  sendMessage: (
    questionText: string,
    imageDataUrl?: string | null,
    imageName?: string | null
  ) => Promise<void>
  retryLastMessage: () => Promise<void>
  loadSavedConversation: (conversationId: number) => Promise<void>
  refreshRecentConversations: () => Promise<void>
  canRetry: boolean
}

const DEFAULT_CROP_NAME = 'Cây trồng Nam Bộ'

const MekaAiChatContext = createContext<MekaAiChatContextValue | null>(null)

function mapResponseToMessage(response: AiCropQuestionResponse, idSuffix: string): FloatingChatMessage {
  return {
    id: `ai_${response.requestId || idSuffix}`,
    role: 'assistant',
    text: response.summary,
    observedContext: response.observedContext,
    careRecommendations: response.careRecommendations,
    preventionMeasures: response.preventionMeasures,
    safetyDisclaimer: response.safetyDisclaimer,
    sources: response.sources,
    cropName: response.cropName,
    createdAt: response.answeredAt || new Date().toISOString(),
  }
}

export function MekaAiChatProvider({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated } = useAuth()
  const activeUserId = isAuthenticated && user ? user.id : null

  const [isOpen, setIsOpen] = useState(false)
  const [isExpanded, setIsExpanded] = useState(false)
  const [isSending, setIsSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [cropName, setCropName] = useState(DEFAULT_CROP_NAME)
  const [cropSlug, setCropSlug] = useState('')
  const [activeConversationId, setActiveConversationId] = useState<number | null>(null)
  const [activeConversationTitle, setActiveConversationTitle] = useState<string | null>(null)
  const [selectedAreaId, setSelectedAreaId] = useState<number | null>(null)
  const [selectedSeasonId, setSelectedSeasonId] = useState<number | null>(null)
  const [selectedDemandId, setSelectedDemandId] = useState<number | null>(null)
  const [messages, setMessages] = useState<FloatingChatMessage[]>([])
  const [recentConversations, setRecentConversations] = useState<AiSavedConversationSummary[]>([])
  const [isLoadingHistory, setIsLoadingHistory] = useState(false)
  const [pendingRetry, setPendingRetry] = useState<PendingRetryPayload | null>(null)

  const previousUserIdRef = useRef<number | null>(activeUserId)
  const sendingRef = useRef(false)

  // Strictly reset conversation state whenever the signed-in account changes (zero cross-account leak)
  useEffect(() => {
    if (previousUserIdRef.current !== activeUserId) {
      previousUserIdRef.current = activeUserId
      setActiveConversationId(null)
      setActiveConversationTitle(null)
      setSelectedAreaId(null)
      setSelectedSeasonId(null)
      setSelectedDemandId(null)
      setMessages([])
      setRecentConversations([])
      setDraft('')
      setError(null)
      setPendingRetry(null)
      setCropName(DEFAULT_CROP_NAME)
      setCropSlug('')
    }
  }, [activeUserId])

  const refreshRecentConversations = useCallback(async () => {
    if (!isAuthenticated || !user || user.status !== 'ACTIVE') {
      setRecentConversations([])
      return
    }
    try {
      const list = await aiAssistantService.listConversations(1, 8)
      setRecentConversations(list.items)
    } catch {
      // Non-blocking: widget remains usable even if sidebar history fetch fails
    }
  }, [isAuthenticated, user])

  const loadSavedConversation = useCallback(
    async (conversationId: number) => {
      if (!isAuthenticated || !user) return
      setIsLoadingHistory(true)
      setError(null)
      try {
        const detail = await aiAssistantService.getConversation(conversationId, 1, 50)
        const hydrated: FloatingChatMessage[] = []
        for (const item of detail.messages) {
          hydrated.push({
            id: `u_${item.id}`,
            role: 'user',
            text: item.question,
            imageName: item.attachedImageName,
            createdAt: item.createdAt || new Date().toISOString(),
          })
          hydrated.push(mapResponseToMessage(item.response, String(item.id)))
        }
        setActiveConversationId(detail.conversation.id)
        setActiveConversationTitle(detail.conversation.title)
        setCropName(detail.conversation.cropName || DEFAULT_CROP_NAME)
        setCropSlug(detail.conversation.cropSlug || '')
        setMessages(hydrated)
        setPendingRetry(null)
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Không thể tải lịch sử hội thoại lúc này.'
        )
      } finally {
        setIsLoadingHistory(false)
      }
    },
    [isAuthenticated, user]
  )

  const executeSend = useCallback(
    async (
      questionText: string,
      imageDataUrl: string | null,
      imageName: string | null,
      existingRequestId?: string,
      overrides?: {
        cropName?: string
        cropSlug?: string
        productionAreaId?: number | null
        cropSeasonId?: number | null
        buyerDemandId?: number | null
      }
    ) => {
      const trimmed = questionText.trim()
      if ((!trimmed && !imageDataUrl) || sendingRef.current) return

      sendingRef.current = true
      setIsSending(true)
      setError(null)

      const clientRequestId = existingRequestId || createClientRequestId()
      const displayQuestion =
        trimmed || 'Phân tích hình ảnh cây trồng đính kèm và gợi ý hướng xử lý an toàn.'

      // Append user message only on initial send (avoid duplicate bubble on retry)
      if (!existingRequestId) {
        const userBubble: FloatingChatMessage = {
          id: `u_${clientRequestId}`,
          role: 'user',
          text: displayQuestion,
          imageName,
          createdAt: new Date().toISOString(),
        }
        setMessages((prev) => [...prev, userBubble])
      }

      setPendingRetry({
        question: displayQuestion,
        imageDataUrl,
        imageName,
        clientRequestId,
      })

      // Build bounded guest history from prior turns (ignored server-side for saved DB conversations)
      const guestHistory: Array<{ question: string; summary: string }> = []
      if (!activeConversationId && messages.length > 0) {
        for (let i = 0; i < messages.length; i += 2) {
          const u = messages[i]
          const a = messages[i + 1]
          if (u?.role === 'user' && a?.role === 'assistant') {
            guestHistory.push({ question: u.text, summary: a.text })
          }
        }
      }

      const effectiveCropName = overrides?.cropName ?? cropName
      const effectiveCropSlug = overrides?.cropSlug ?? cropSlug
      const effectiveAreaId =
        overrides?.productionAreaId !== undefined ? overrides.productionAreaId : selectedAreaId
      const effectiveSeasonId =
        overrides?.cropSeasonId !== undefined ? overrides.cropSeasonId : selectedSeasonId
      const effectiveDemandId =
        overrides?.buyerDemandId !== undefined ? overrides.buyerDemandId : selectedDemandId

      try {
        const response = await aiAssistantService.askCropQuestion({
          cropName: effectiveCropName || DEFAULT_CROP_NAME,
          cropSlug: effectiveCropSlug || undefined,
          question: displayQuestion,
          imageDataUrl: imageDataUrl || undefined,
          attachedImageName: imageName || undefined,
          conversationId: activeConversationId,
          clientRequestId,
          conversationHistory: guestHistory.slice(-MEKA_AI_MAX_HISTORY_TURNS),
          productionAreaId: user?.role === 'FARMER' ? effectiveAreaId : undefined,
          cropSeasonId: user?.role === 'FARMER' ? effectiveSeasonId : undefined,
          buyerDemandId: user?.role === 'BUYER' ? effectiveDemandId : undefined,
        })

        const aiBubble = mapResponseToMessage(response, clientRequestId)
        setMessages((prev) => [...prev, aiBubble])
        setPendingRetry(null)

        if (typeof response.conversationId === 'number' && response.conversationId > 0) {
          setActiveConversationId(response.conversationId)
          if (response.conversationTitle) {
            setActiveConversationTitle(response.conversationTitle)
          }
          void refreshRecentConversations()
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Không thể kết nối Meka AI lúc này. Vui lòng thử lại.'
        )
      } finally {
        sendingRef.current = false
        setIsSending(false)
      }
    },
    [
      activeConversationId,
      cropName,
      cropSlug,
      messages,
      refreshRecentConversations,
      selectedAreaId,
      selectedDemandId,
      selectedSeasonId,
      user,
    ]
  )

  const sendMessage = useCallback(
    async (questionText: string, imageDataUrl?: string | null, imageName?: string | null) => {
      await executeSend(questionText, imageDataUrl ?? null, imageName ?? null)
    },
    [executeSend]
  )

  const retryLastMessage = useCallback(async () => {
    if (!pendingRetry) return
    await executeSend(
      pendingRetry.question,
      pendingRetry.imageDataUrl ?? null,
      pendingRetry.imageName ?? null,
      pendingRetry.clientRequestId
    )
  }, [executeSend, pendingRetry])

  const openChat = useCallback(() => setIsOpen(true), [])
  const closeChat = useCallback(() => setIsOpen(false), [])
  const toggleChat = useCallback(() => setIsOpen((prev) => !prev), [])
  const toggleExpanded = useCallback(() => setIsExpanded((prev) => !prev), [])

  const setCropContext = useCallback((nextName: string, nextSlug = '') => {
    setCropName(nextName.trim() || DEFAULT_CROP_NAME)
    setCropSlug(nextSlug.trim())
  }, [])

  const startNewChat = useCallback(() => {
    setActiveConversationId(null)
    setActiveConversationTitle(null)
    setMessages([])
    setError(null)
    setPendingRetry(null)
    setDraft('')
  }, [])

  const openChatWithPrompt = useCallback(
    (options: OpenChatPromptOptions) => {
      if (options.cropName) setCropName(options.cropName)
      if (options.cropSlug !== undefined) setCropSlug(options.cropSlug)
      if (options.productionAreaId !== undefined) setSelectedAreaId(options.productionAreaId)
      if (options.cropSeasonId !== undefined) setSelectedSeasonId(options.cropSeasonId)
      if (options.buyerDemandId !== undefined) setSelectedDemandId(options.buyerDemandId)
      setIsOpen(true)

      if (options.prompt) {
        if (options.autoSend) {
          setDraft('')
          void executeSend(options.prompt, null, null, undefined, {
            cropName: options.cropName,
            cropSlug: options.cropSlug,
            productionAreaId: options.productionAreaId,
            cropSeasonId: options.cropSeasonId,
            buyerDemandId: options.buyerDemandId,
          })
        } else {
          setDraft(options.prompt)
        }
      }
    },
    [executeSend]
  )

  const value = useMemo<MekaAiChatContextValue>(
    () => ({
      isOpen,
      isExpanded,
      isSending,
      error,
      draft,
      cropName,
      cropSlug,
      activeConversationId,
      activeConversationTitle,
      selectedAreaId,
      selectedSeasonId,
      selectedDemandId,
      messages,
      recentConversations,
      isLoadingHistory,
      setDraft,
      setCropContext,
      setSelectedAreaId,
      setSelectedSeasonId,
      setSelectedDemandId,
      openChat,
      closeChat,
      toggleChat,
      toggleExpanded,
      startNewChat,
      openChatWithPrompt,
      sendMessage,
      retryLastMessage,
      loadSavedConversation,
      refreshRecentConversations,
      canRetry: pendingRetry !== null,
    }),
    [
      isOpen,
      isExpanded,
      isSending,
      error,
      draft,
      cropName,
      cropSlug,
      activeConversationId,
      activeConversationTitle,
      selectedAreaId,
      selectedSeasonId,
      selectedDemandId,
      messages,
      recentConversations,
      isLoadingHistory,
      setCropContext,
      openChat,
      closeChat,
      toggleChat,
      toggleExpanded,
      startNewChat,
      openChatWithPrompt,
      sendMessage,
      retryLastMessage,
      loadSavedConversation,
      refreshRecentConversations,
      pendingRetry,
    ]
  )

  return <MekaAiChatContext.Provider value={value}>{children}</MekaAiChatContext.Provider>
}

export function useMekaAiChat(): MekaAiChatContextValue {
  const ctx = useContext(MekaAiChatContext)
  if (!ctx) {
    throw new Error('useMekaAiChat phải được sử dụng bên trong MekaAiChatProvider.')
  }
  return ctx
}
