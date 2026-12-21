/* oxlint-disable react/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../auth'
import {
  aiAssistantService,
  AiRequestAbortedError,
  AiServiceUnavailableError,
  createClientRequestId,
  MEKA_AI_MAX_HISTORY_TURNS,
} from '../../services/api/aiAssistantService'
import type {
  AiCropQuestionResponse,
  AiReferenceSource,
  AiSavedConversationSummary,
} from '../../types/aiAssistant'
import { normalizeAssistantResponse } from './mekaAiResponseNormalizer'
import {
  buildGuestConversationHistory,
  classifyMekaAiError,
} from './mekaAiUxHelpers'

export interface FloatingChatMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  imageName?: string | null
  /** Ephemeral in-memory image preview URL for user uploads in the active session (never persisted to storage). */
  imagePreviewUrl?: string | null
  /** Marked true when user clicked "Dừng" while already drafting a new message in the composer. */
  stopped?: boolean
  stoppedRetry?: PendingRetryPayload | null
  careRecommendations?: string[]
  preventionMeasures?: string[]
  observedContext?: string[]
  safetyDisclaimer?: string
  sources?: AiReferenceSource[]
  cropName?: string
  createdAt: string
}

function revokeBlobUrlIfNeeded(url?: string | null): void {
  if (typeof url === 'string' && url.startsWith('blob:') && typeof URL !== 'undefined') {
    URL.revokeObjectURL(url)
  }
}

function revokeMessageBlobUrls(list: readonly FloatingChatMessage[]): void {
  for (const msg of list) {
    revokeBlobUrlIfNeeded(msg.imagePreviewUrl)
  }
}

export interface OpenChatPromptOptions {
  prompt?: string
  cropName?: string
  cropSlug?: string
  productionAreaId?: number | null
  cropSeasonId?: number | null
  buyerDemandId?: number | null
  conversationId?: number | null
}

interface PendingRetryPayload {
  question: string
  imageDataUrl?: string | null
  imageName?: string | null
  clientRequestId: string
}

interface MekaAiChatContextValue {
  isOpen: boolean
  isSending: boolean
  error: string | null
  errorTone: 'notice' | 'error'
  authRequired: boolean
  retryCooldownSeconds: number
  draft: string
  pendingImageDataUrl: string | null
  pendingImageName: string | null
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
  deletingConversationId: number | null
  setDraft: (value: string) => void
  setPendingImage: (dataUrl: string | null, name: string | null) => void
  setCropContext: (cropName: string, cropSlug?: string) => void
  setSelectedAreaId: (id: number | null) => void
  setSelectedSeasonId: (id: number | null) => void
  setSelectedDemandId: (id: number | null) => void
  openChat: () => void
  closeChat: () => void
  toggleChat: () => void
  startNewChat: () => void
  openChatWithPrompt: (options: OpenChatPromptOptions) => void
  sendMessage: (
    questionText: string,
    imageDataUrl?: string | null,
    imageName?: string | null
  ) => Promise<void>
  stopSending: () => void
  retryLastMessage: () => Promise<void>
  retryStoppedMessage: (messageId: string) => Promise<void>
  loadSavedConversation: (conversationId: number) => Promise<void>
  deleteSavedConversation: (conversationId: number) => Promise<boolean>
  refreshRecentConversations: () => Promise<void>
  promptAuthRequired: (message: string) => void
  canRetry: boolean
  retryAllowed: boolean
  hasPendingRetry: boolean
}

const DEFAULT_CROP_NAME = 'Cây trồng Nam Bộ'

const MekaAiChatContext = createContext<MekaAiChatContextValue | null>(null)

function mapResponseToMessage(response: AiCropQuestionResponse, idSuffix: string): FloatingChatMessage {
  const normalized = normalizeAssistantResponse(response)
  return {
    id: `ai_${response.requestId || idSuffix}`,
    role: 'assistant',
    text: normalized.summary,
    observedContext: normalized.observedContext,
    careRecommendations: normalized.careRecommendations,
    preventionMeasures: normalized.preventionMeasures,
    safetyDisclaimer: normalized.safetyDisclaimer,
    sources: response.sources,
    cropName: response.cropName,
    createdAt: response.answeredAt || new Date().toISOString(),
  }
}

export function MekaAiChatProvider({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated } = useAuth()
  const activeUserId = isAuthenticated && user ? user.id : null

  const [isOpen, setIsOpen] = useState(false)
  const [isSending, setIsSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [errorTone, setErrorTone] = useState<'notice' | 'error'>('notice')
  const [authRequired, setAuthRequired] = useState(false)
  const [retryAllowed, setRetryAllowed] = useState(true)
  const [retryCooldownSeconds, setRetryCooldownSeconds] = useState(0)
  const [draft, setDraft] = useState('')
  const [pendingImageDataUrl, setPendingImageDataUrl] = useState<string | null>(null)
  const [pendingImageName, setPendingImageName] = useState<string | null>(null)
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
  const [deletingConversationId, setDeletingConversationId] = useState<number | null>(null)
  const [pendingRetry, setPendingRetry] = useState<PendingRetryPayload | null>(null)

  const previousUserIdRef = useRef<number | null>(activeUserId)
  const sendingRef = useRef(false)
  const activeAbortControllerRef = useRef<AbortController | null>(null)
  const activePendingMetaRef = useRef<{
    userMsgId: string
    payload: PendingRetryPayload
  } | null>(null)
  const draftRef = useRef(draft)
  const pendingImageDataUrlRef = useRef(pendingImageDataUrl)

  useEffect(() => {
    draftRef.current = draft
  }, [draft])

  useEffect(() => {
    pendingImageDataUrlRef.current = pendingImageDataUrl
  }, [pendingImageDataUrl])

  // Abort any in-flight request if provider unmounts
  useEffect(() => {
    return () => {
      activeAbortControllerRef.current?.abort()
      activeAbortControllerRef.current = null
      activePendingMetaRef.current = null
    }
  }, [])

  // Strictly reset conversation state whenever the signed-in account changes (zero cross-account leak)
  useEffect(() => {
    if (previousUserIdRef.current !== activeUserId) {
      previousUserIdRef.current = activeUserId
      activeAbortControllerRef.current?.abort()
      activeAbortControllerRef.current = null
      activePendingMetaRef.current = null
      sendingRef.current = false
      setIsSending(false)
      setActiveConversationId(null)
      setActiveConversationTitle(null)
      setSelectedAreaId(null)
      setSelectedSeasonId(null)
      setSelectedDemandId(null)
      setMessages((prev) => {
        revokeMessageBlobUrls(prev)
        return []
      })
      setRecentConversations([])
      setDraft('')
      setPendingImageDataUrl((prev) => {
        revokeBlobUrlIfNeeded(prev)
        return null
      })
      setPendingImageName(null)
      setDeletingConversationId(null)
      setError(null)
      setErrorTone('notice')
      setAuthRequired(false)
      setRetryAllowed(true)
      setRetryCooldownSeconds(0)
      setPendingRetry(null)
      setCropName(DEFAULT_CROP_NAME)
      setCropSlug('')
    }
  }, [activeUserId])

  // Countdown timer to prevent spamming Retry while Backend cooldown is active
  useEffect(() => {
    if (retryCooldownSeconds <= 0) return
    const timer = window.setInterval(() => {
      setRetryCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [retryCooldownSeconds])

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
        setMessages((prev) => {
          revokeMessageBlobUrls(prev)
          return hydrated
        })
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

  const deleteSavedConversation = useCallback(
    async (conversationId: number): Promise<boolean> => {
      if (!isAuthenticated || !user || user.status !== 'ACTIVE' || deletingConversationId !== null) {
        return false
      }
      setDeletingConversationId(conversationId)
      try {
        await aiAssistantService.deleteConversation(conversationId)
        setRecentConversations((prev) => prev.filter((item) => item.id !== conversationId))
        if (activeConversationId === conversationId) {
          setActiveConversationId(null)
          setActiveConversationTitle(null)
          setMessages((prev) => {
            revokeMessageBlobUrls(prev)
            return []
          })
          setPendingRetry(null)
          setError(null)
          setErrorTone('notice')
          setAuthRequired(false)
          setRetryAllowed(true)
          setRetryCooldownSeconds(0)
        }
        return true
      } catch (err) {
        setErrorTone('error')
        setError(
          err instanceof Error
            ? err.message
            : 'Không thể xóa hội thoại lúc này. Vui lòng thử lại.'
        )
        return false
      } finally {
        setDeletingConversationId(null)
      }
    },
    [isAuthenticated, user, deletingConversationId, activeConversationId]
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
      setErrorTone('notice')
      setAuthRequired(false)
      setRetryAllowed(true)
      setRetryCooldownSeconds(0)

      const controller = new AbortController()
      activeAbortControllerRef.current = controller

      const clientRequestId = existingRequestId || createClientRequestId()
      const userMsgId = `u_${clientRequestId}`
      const displayQuestion =
        trimmed || 'Phân tích hình ảnh cây trồng đính kèm và gợi ý hướng xử lý an toàn.'

      const retryPayload: PendingRetryPayload = {
        question: displayQuestion,
        imageDataUrl,
        imageName,
        clientRequestId,
      }
      activePendingMetaRef.current = {
        userMsgId,
        payload: retryPayload,
      }

      // Append user message only on initial send (avoid duplicate bubble on retry)
      if (!existingRequestId) {
        const userBubble: FloatingChatMessage = {
          id: userMsgId,
          role: 'user',
          text: displayQuestion,
          imageName,
          imagePreviewUrl: imageDataUrl || undefined,
          createdAt: new Date().toISOString(),
        }
        setMessages((prev) => [...prev, userBubble])
      } else {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === userMsgId ? { ...m, stopped: false, stoppedRetry: null } : m
          )
        )
      }

      setPendingRetry(retryPayload)

      // Build bounded guest history sequentially so stopped/failed turns never misalign later pairs
      const guestHistory =
        !activeConversationId && messages.length > 0
          ? buildGuestConversationHistory(messages, MEKA_AI_MAX_HISTORY_TURNS)
          : []

      const effectiveCropName = overrides?.cropName ?? cropName
      const effectiveCropSlug = overrides?.cropSlug ?? cropSlug
      const effectiveAreaId =
        overrides?.productionAreaId !== undefined ? overrides.productionAreaId : selectedAreaId
      const effectiveSeasonId =
        overrides?.cropSeasonId !== undefined ? overrides.cropSeasonId : selectedSeasonId
      const effectiveDemandId =
        overrides?.buyerDemandId !== undefined ? overrides.buyerDemandId : selectedDemandId

      try {
        const response = await aiAssistantService.askCropQuestion(
          {
            cropName: effectiveCropName || DEFAULT_CROP_NAME,
            cropSlug: effectiveCropSlug || undefined,
            question: displayQuestion,
            imageDataUrl: imageDataUrl || undefined,
            attachedImageName: imageName || undefined,
            conversationId: activeConversationId,
            clientRequestId,
            conversationHistory: guestHistory,
            productionAreaId: user?.role === 'FARMER' ? effectiveAreaId : undefined,
            cropSeasonId: user?.role === 'FARMER' ? effectiveSeasonId : undefined,
            buyerDemandId: user?.role === 'BUYER' ? effectiveDemandId : undefined,
          },
          { signal: controller.signal }
        )

        if (controller.signal.aborted) {
          return
        }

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
        // User-initiated Abort ("Dừng") must NOT show an error or trigger any cooldown
        if (err instanceof AiRequestAbortedError || controller.signal.aborted) {
          return
        }

        const classified =
          err instanceof AiServiceUnavailableError
            ? classifyMekaAiError({
                errorCode: err.errorCode,
                statusCode: err.statusCode,
                message: err.message,
                retryAllowed: err.retryAllowed,
                retryAfterSeconds: err.retryAfterSeconds,
              })
            : classifyMekaAiError({
                message: err instanceof Error ? err.message : null,
              })

        setErrorTone(classified.tone)
        setAuthRequired(classified.category === 'AUTH_REQUIRED')
        setRetryAllowed(classified.retryAllowed)
        setRetryCooldownSeconds(classified.retryAllowed ? classified.cooldownSeconds : 0)
        setError(classified.message)
      } finally {
        if (activeAbortControllerRef.current === controller) {
          activeAbortControllerRef.current = null
          activePendingMetaRef.current = null
          sendingRef.current = false
          setIsSending(false)
        }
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

  const stopSending = useCallback(() => {
    const controller = activeAbortControllerRef.current
    const pendingMeta = activePendingMetaRef.current
    activeAbortControllerRef.current = null
    activePendingMetaRef.current = null

    if (controller) {
      controller.abort()
    }

    sendingRef.current = false
    setIsSending(false)
    setError(null)
    setErrorTone('notice')
    setAuthRequired(false)
    setRetryAllowed(true)
    setRetryCooldownSeconds(0)
    setPendingRetry(null)

    if (!pendingMeta) return

    const composerHasContent =
      draftRef.current.trim() !== '' || Boolean(pendingImageDataUrlRef.current)

    if (!composerHasContent) {
      // Composer is empty -> remove pending user bubble and restore question + image into composer
      setMessages((prev) => prev.filter((m) => m.id !== pendingMeta.userMsgId))
      setDraft(pendingMeta.payload.question)
      if (pendingMeta.payload.imageDataUrl) {
        setPendingImageDataUrl(pendingMeta.payload.imageDataUrl)
        setPendingImageName(pendingMeta.payload.imageName ?? null)
      }
    } else {
      // User already typed new draft -> preserve new draft and mark the stopped bubble with retry action
      setMessages((prev) =>
        prev.map((m) =>
          m.id === pendingMeta.userMsgId
            ? { ...m, stopped: true, stoppedRetry: pendingMeta.payload }
            : m
        )
      )
    }
  }, [])

  const retryLastMessage = useCallback(async () => {
    if (!pendingRetry || !retryAllowed || retryCooldownSeconds > 0 || sendingRef.current) return
    await executeSend(
      pendingRetry.question,
      pendingRetry.imageDataUrl ?? null,
      pendingRetry.imageName ?? null,
      pendingRetry.clientRequestId
    )
  }, [executeSend, pendingRetry, retryAllowed, retryCooldownSeconds])

  const retryStoppedMessage = useCallback(
    async (messageId: string) => {
      if (sendingRef.current) return
      const target = messages.find((m) => m.id === messageId && m.stopped && m.stoppedRetry)
      if (!target?.stoppedRetry) return
      await executeSend(
        target.stoppedRetry.question,
        target.stoppedRetry.imageDataUrl ?? null,
        target.stoppedRetry.imageName ?? null,
        target.stoppedRetry.clientRequestId
      )
    },
    [executeSend, messages]
  )

  const openChat = useCallback(() => setIsOpen(true), [])
  const closeChat = useCallback(() => setIsOpen(false), [])
  const toggleChat = useCallback(() => setIsOpen((prev) => !prev), [])

  const promptAuthRequired = useCallback((message: string) => {
    setErrorTone('notice')
    setAuthRequired(true)
    setRetryAllowed(false)
    setRetryCooldownSeconds(0)
    setPendingRetry(null)
    setError(message)
  }, [])

  const setPendingImage = useCallback(
    (dataUrl: string | null, name: string | null) => {
      if (dataUrl && (!isAuthenticated || !user)) {
        promptAuthRequired(
          'Vui lòng đăng nhập tài khoản MEKAGREEN để sử dụng tính năng nhận diện dấu hiệu sâu bệnh bằng hình ảnh.'
        )
        return
      }
      setPendingImageDataUrl((prev) => {
        if (prev && prev !== dataUrl) {
          revokeBlobUrlIfNeeded(prev)
        }
        return dataUrl
      })
      setPendingImageName(name)
    },
    [isAuthenticated, promptAuthRequired, user]
  )

  const setCropContext = useCallback((nextName: string, nextSlug = '') => {
    setCropName(nextName.trim() || DEFAULT_CROP_NAME)
    setCropSlug(nextSlug.trim())
  }, [])

  const startNewChat = useCallback(() => {
    activeAbortControllerRef.current?.abort()
    activeAbortControllerRef.current = null
    activePendingMetaRef.current = null
    sendingRef.current = false
    setIsSending(false)
    setActiveConversationId(null)
    setActiveConversationTitle(null)
    setMessages((prev) => {
      revokeMessageBlobUrls(prev)
      return []
    })
    setError(null)
    setErrorTone('notice')
    setAuthRequired(false)
    setRetryAllowed(true)
    setRetryCooldownSeconds(0)
    setPendingRetry(null)
    setDraft('')
    setPendingImageDataUrl((prev) => {
      revokeBlobUrlIfNeeded(prev)
      return null
    })
    setPendingImageName(null)
  }, [])

  const openChatWithPrompt = useCallback(
    (options: OpenChatPromptOptions) => {
      if (options.cropName) setCropName(options.cropName)
      if (options.cropSlug !== undefined) setCropSlug(options.cropSlug)
      if (options.productionAreaId !== undefined) setSelectedAreaId(options.productionAreaId)
      if (options.cropSeasonId !== undefined) setSelectedSeasonId(options.cropSeasonId)
      if (options.buyerDemandId !== undefined) setSelectedDemandId(options.buyerDemandId)
      setIsOpen(true)

      if (typeof options.conversationId === 'number' && options.conversationId > 0) {
        void loadSavedConversation(options.conversationId)
        return
      }

      if (!isAuthenticated || !user) {
        if (typeof options.prompt === 'string' && options.prompt.trim() !== '') {
          promptAuthRequired(
            'Vui lòng đăng nhập tài khoản MEKAGREEN để đặt câu hỏi kỹ thuật nông vụ (RAG) và sử dụng trợ lý Meka AI chuyên sâu.'
          )
        }
        return
      }

      // Strictly prefill draft only — never auto-send when opening widget from a CTA
      if (typeof options.prompt === 'string' && options.prompt.trim() !== '') {
        setDraft(options.prompt.trim())
      }
    },
    [isAuthenticated, loadSavedConversation, promptAuthRequired, user]
  )

  const value = useMemo<MekaAiChatContextValue>(
    () => ({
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
      cropSlug,
      activeConversationId,
      activeConversationTitle,
      selectedAreaId,
      selectedSeasonId,
      selectedDemandId,
      messages,
      recentConversations,
      isLoadingHistory,
      deletingConversationId,
      setDraft,
      setPendingImage,
      setCropContext,
      setSelectedAreaId,
      setSelectedSeasonId,
      setSelectedDemandId,
      openChat,
      closeChat,
      toggleChat,
      startNewChat,
      openChatWithPrompt,
      sendMessage,
      stopSending,
      retryLastMessage,
      retryStoppedMessage,
      loadSavedConversation,
      deleteSavedConversation,
      refreshRecentConversations,
      promptAuthRequired,
      canRetry: pendingRetry !== null && retryAllowed && retryCooldownSeconds === 0,
      retryAllowed,
      hasPendingRetry: pendingRetry !== null,
    }),
    [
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
      cropSlug,
      activeConversationId,
      activeConversationTitle,
      selectedAreaId,
      selectedSeasonId,
      selectedDemandId,
      messages,
      recentConversations,
      isLoadingHistory,
      deletingConversationId,
      setPendingImage,
      setCropContext,
      openChat,
      closeChat,
      toggleChat,
      startNewChat,
      openChatWithPrompt,
      sendMessage,
      stopSending,
      retryLastMessage,
      retryStoppedMessage,
      loadSavedConversation,
      deleteSavedConversation,
      refreshRecentConversations,
      promptAuthRequired,
      pendingRetry,
      retryAllowed,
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
