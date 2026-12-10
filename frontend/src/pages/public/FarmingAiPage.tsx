import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react'
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Bot,
  Bug,
  CalendarCheck,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Droplets,
  Home,
  ImagePlus,
  Layers,
  Leaf,
  Loader2,
  MessageSquareText,
  Plus,
  RotateCcw,
  Send,
  SlidersHorizontal,
  Sprout,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { CROP_CATEGORIES } from '../../data/farming/categories'
import {
  FARMING_AI_TOPICS,
  findMergedCropBySlug,
  mergeCatalogWithPublishedCrops,
  type CropCatalogEntry,
  type FarmingAiTopicKey,
  type MergedCropCatalogEntry,
} from '../../data/farming/cropCatalog'
import { CropCatalogIcon } from '../../features/farming/components/CropCatalogIcon'
import { useAuth } from '../../features/auth'
import type { ApiBuyerDemand, ApiCropSeason } from '../../features/farming/types/apiContract'
import { buyerDemandService } from '../../services/api/buyerDemandService'
import { cropLibraryService } from '../../services/api/cropLibraryService'
import { cropSeasonService } from '../../services/api/cropSeasonService'
import { productionAreaService } from '../../services/api/productionAreaService'
import type { ProductionArea } from '../../types/productionArea'
import {
  aiAssistantService,
  AiServiceUnavailableError,
  createClientRequestId,
  encodeCropImageToDataUrl,
  MEKA_AI_MAX_HISTORY_TURNS,
  MEKA_AI_MAX_QUESTION_CHARS,
  validateCropImageFile,
} from '../../services/api/aiAssistantService'
import type {
  AiConversationTurnSummary,
  AiCropQuestionRequest,
  AiCropQuestionResponse,
  AiSavedConversationSummary,
  AiSavedMessageItem,
} from '../../types/aiAssistant'

interface ChatConversationTurn {
  id: string
  question: string
  cropSlug: string
  cropName: string
  topicKey: FarmingAiTopicKey | null
  topicLabel: string
  attachedImageName?: string
  requestPayload: AiCropQuestionRequest
  status: 'loading' | 'success' | 'unavailable' | 'error'
  response?: AiCropQuestionResponse
  errorMessage?: string
  createdAt: string
}

interface AiSessionConversation {
  id: string
  serverId?: number
  title: string
  cropSlug: string
  cropName: string
  topicKey: FarmingAiTopicKey | null
  updatedAtLabel: string
  turns: ChatConversationTurn[]
  messagesLoaded?: boolean
  messagesPage?: number
  hasMoreMessages?: boolean
}

interface AttachedImagePreview {
  name: string
  sizeLabel: string
  previewUrl: string
  dataUrl: string
}

interface WelcomeSuggestionCard {
  id: string
  topicKey: FarmingAiTopicKey
  title: string
  description: string
  icon: typeof Sprout
  buildPrompt: (crop: CropCatalogEntry | null) => string
}

const LEGACY_SESSION_HISTORY_KEY = 'mekagreen_ai_session_conversations_v1'
const SCOPED_SESSION_HISTORY_PREFIX = 'mekagreen_ai_session_conversations_v2'
const DEFAULT_GENERAL_CROP_NAME = 'Cây trồng Nam Bộ'
const IMAGE_UNCERTAINTY_FALLBACK_NOTE =
  'Nhận định từ hình ảnh chỉ mang tính gợi ý sơ bộ dựa trên dấu hiệu quan sát được, không khẳng định chắc chắn bệnh hại và không thay thế kiểm tra trực tiếp tại vườn hoặc cán bộ bảo vệ thực vật địa phương.'

const WELCOME_SUGGESTION_CARDS: WelcomeSuggestionCard[] = [
  {
    id: 'pests_diseases',
    topicKey: 'pests_diseases',
    title: 'Sâu bệnh',
    description: 'Nhận biết dấu hiệu và cách phòng ngừa',
    icon: Bug,
    buildPrompt: (crop) =>
      crop
        ? `Những sâu bệnh hại thường gặp trên cây ${crop.name} và dấu hiệu nhận biết, phòng ngừa?`
        : 'Những sâu bệnh hại thường gặp trên cây trồng Nam Bộ và cách phòng ngừa?',
  },
  {
    id: 'planting_care',
    topicKey: 'planting_care',
    title: 'Chăm sóc',
    description: 'Kỹ thuật trồng và chăm sóc hiệu quả',
    icon: Sprout,
    buildPrompt: (crop) =>
      crop
        ? `Kỹ thuật trồng, tỉa cành và chăm sóc định kỳ cho cây ${crop.name} tại Nam Bộ?`
        : 'Kỹ thuật chuẩn bị đất trồng và chăm sóc cây trồng định kỳ tại Nam Bộ?',
  },
  {
    id: 'water_nutrition',
    topicKey: 'water_nutrition',
    title: 'Tưới & dinh dưỡng',
    description: 'Lịch tưới, phân bón phù hợp',
    icon: Droplets,
    buildPrompt: (crop) =>
      crop
        ? `Lịch tưới nước và nguyên tắc bón phân cân đối dinh dưỡng cho cây ${crop.name}?`
        : 'Chế độ tưới nước và bón phân cân đối dinh dưỡng cho cây trồng theo mùa vụ?',
  },
  {
    id: 'harvest',
    topicKey: 'harvest',
    title: 'Thu hoạch',
    description: 'Dấu hiệu và thời gian thu hoạch',
    icon: CalendarCheck,
    buildPrompt: (crop) =>
      crop
        ? `Dấu hiệu nhận biết thời điểm thu hoạch và cách bảo quản sau thu hoạch cho cây ${crop.name}?`
        : 'Dấu hiệu nhận biết thời điểm thu hoạch hợp lý và bảo quản nông sản sau thu hoạch?',
  },
]

function formatCurrentTime(): string {
  const now = new Date()
  return now.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  })
}

function createLocalId(prefix: 'turn' | 'conv'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
}

function formatSessionTimestamp(): string {
  return `Hôm nay, ${formatCurrentTime()}`
}

function formatIsoTime(iso?: string | null): string {
  if (!iso) return formatCurrentTime()
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return formatCurrentTime()
  return parsed.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatIsoTimestampLabel(iso?: string | null): string {
  if (!iso) return formatSessionTimestamp()
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return formatSessionTimestamp()
  const now = new Date()
  const isSameDay =
    parsed.getFullYear() === now.getFullYear() &&
    parsed.getMonth() === now.getMonth() &&
    parsed.getDate() === now.getDate()
  const timeStr = parsed.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  })
  if (isSameDay) {
    return `Hôm nay, ${timeStr}`
  }
  const dateStr = parsed.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
  })
  return `${dateStr}, ${timeStr}`
}

function resolveValidTopicKey(raw?: string | null): FarmingAiTopicKey | null {
  const found = FARMING_AI_TOPICS.find((t) => t.key === raw)
  return found ? found.key : null
}

function mapSavedConversationToSession(
  item: AiSavedConversationSummary
): AiSessionConversation {
  return {
    id: `srv-${item.id}`,
    serverId: item.id,
    title: item.title,
    cropSlug: item.cropSlug || '',
    cropName: item.cropName || DEFAULT_GENERAL_CROP_NAME,
    topicKey: resolveValidTopicKey(item.topicKey),
    updatedAtLabel: formatIsoTimestampLabel(item.lastMessageAt || item.updatedAt || item.createdAt),
    turns: [],
    messagesLoaded: false,
    messagesPage: 0,
    hasMoreMessages: false,
  }
}

function mapSavedMessageToTurn(msg: AiSavedMessageItem): ChatConversationTurn {
  const topicKey = resolveValidTopicKey(msg.topicKey)
  const topicObj = topicKey
    ? FARMING_AI_TOPICS.find((t) => t.key === topicKey) || null
    : null
  const topicLabel = msg.topicLabel || topicObj?.label || 'Tổng quát'
  return {
    id: `msg-${msg.id}`,
    question: msg.question,
    cropSlug: msg.cropSlug || '',
    cropName: msg.cropName || DEFAULT_GENERAL_CROP_NAME,
    topicKey,
    topicLabel,
    attachedImageName: msg.attachedImageName || undefined,
    requestPayload: {
      cropSlug: msg.cropSlug || undefined,
      cropName: msg.cropName || DEFAULT_GENERAL_CROP_NAME,
      categoryKey: (msg.categoryKey || 'other') as AiCropQuestionRequest['categoryKey'],
      topicKey: topicKey ?? 'general',
      growthStage: topicLabel,
      question: msg.question,
      attachedImageName: msg.attachedImageName || undefined,
      conversationId: msg.conversationId,
      clientRequestId: msg.clientRequestId || undefined,
    },
    status: 'success',
    response: msg.response,
    createdAt: formatIsoTime(msg.createdAt),
  }
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const kb = Math.round(bytes / 1024)
  if (kb < 1024) return `${kb} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function buildHistoryStorageKey(userId: number | null): string {
  return userId
    ? `${SCOPED_SESSION_HISTORY_PREFIX}:user:${userId}`
    : `${SCOPED_SESSION_HISTORY_PREFIX}:guest`
}

function loadSessionConversations(storageKey: string): AiSessionConversation[] {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return []
    // Purge legacy unscoped key so history never leaks across accounts
    window.sessionStorage.removeItem(LEGACY_SESSION_HISTORY_KEY)
    const raw = window.sessionStorage.getItem(storageKey)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function saveSessionConversations(
  storageKey: string,
  list: AiSessionConversation[]
): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return
    // Strip large base64 image payloads before persisting to sessionStorage
    const sanitized = list.slice(0, 15).map((conv) => ({
      ...conv,
      turns: conv.turns.map((turn) => ({
        ...turn,
        requestPayload: {
          cropName: turn.requestPayload.cropName,
          categoryKey: turn.requestPayload.categoryKey,
          growthStage: turn.requestPayload.growthStage,
          question: turn.requestPayload.question,
        },
      })),
    }))
    window.sessionStorage.setItem(storageKey, JSON.stringify(sanitized))
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Meka AI – Trợ lý canh tác thông minh (/farming-solutions/ai)
 */
export function FarmingAiPage() {
  const { user, isAuthenticated, isLoading: authLoading } = useAuth()
  const activeUserId =
    isAuthenticated && user && user.status === 'ACTIVE' ? user.id : null
  const isPersistentUser = activeUserId !== null
  const guestStorageKey = useMemo(
    () => (authLoading || isPersistentUser ? null : buildHistoryStorageKey(null)),
    [authLoading, isPersistentUser]
  )

  const [searchParams, setSearchParams] = useSearchParams()

  // Live published crops from MySQL synced with 52-crop Southern reference catalog
  const [publishedCropEntries, setPublishedCropEntries] = useState<
    Array<{
      id: number
      slug: string
      commonName: string
      scientificName: string | null
      categoryKey: CropCatalogEntry['categoryKey']
    }>
  >([])

  useEffect(() => {
    let active = true
    void cropLibraryService
      .getPublicCrops({ per_page: 50 })
      .then((apiCrops) => {
        if (!active) return
        const mapped = apiCrops.map((crop) => ({
          id: crop.id,
          slug: crop.slug,
          commonName: crop.common_name,
          scientificName: crop.scientific_name || null,
          categoryKey: (CROP_CATEGORIES.some((cat) => cat.key === crop.category?.key)
            ? crop.category?.key
            : 'fruit') as CropCatalogEntry['categoryKey'],
        }))
        setPublishedCropEntries(mapped)
      })
      .catch(() => {
        // Non-blocking fallback to reference catalog
      })
    return () => {
      active = false
    }
  }, [])

  const combinedCropCatalog = useMemo<MergedCropCatalogEntry[]>(
    () => mergeCatalogWithPublishedCrops(publishedCropEntries),
    [publishedCropEntries]
  )

  const publishedCropSlugs = useMemo(
    () => new Set(combinedCropCatalog.filter((c) => c.isPublished).map((c) => c.slug)),
    [combinedCropCatalog]
  )

  // Validate incoming URL query params against unified 52-crop catalog (`buoi` <-> `buoi-da-xanh`)
  const validatedInitialCrop = useMemo(() => {
    const rawSlug = searchParams.get('cropSlug')?.trim() || ''
    if (!rawSlug) return ''
    const found = findMergedCropBySlug(combinedCropCatalog, rawSlug)
    return found ? found.slug : ''
  }, [searchParams, combinedCropCatalog])

  const validatedInitialTopic = useMemo<FarmingAiTopicKey | null>(() => {
    const rawTopic = searchParams.get('selectedTopic')?.trim() || ''
    const found = FARMING_AI_TOPICS.find((t) => t.key === rawTopic)
    return found ? found.key : null
  }, [searchParams])

  const [selectedCropSlug, setSelectedCropSlug] =
    useState<string>(validatedInitialCrop)
  const [selectedTopic, setSelectedTopic] =
    useState<FarmingAiTopicKey | null>(validatedInitialTopic)
  const [selectedFarmerAreaId, setSelectedFarmerAreaId] = useState<string>(
    () => searchParams.get('productionAreaId')?.trim() || ''
  )
  const [selectedFarmerSeasonId, setSelectedFarmerSeasonId] = useState<string>(
    () => searchParams.get('cropSeasonId')?.trim() || ''
  )
  const [farmerAreas, setFarmerAreas] = useState<ProductionArea[]>([])
  const [farmerSeasons, setFarmerSeasons] = useState<ApiCropSeason[]>([])
  const [selectedBuyerDemandId, setSelectedBuyerDemandId] = useState<string>(
    () => searchParams.get('buyerDemandId')?.trim() || ''
  )
  const [buyerDemands, setBuyerDemands] = useState<ApiBuyerDemand[]>([])
  const isFarmerUser = isAuthenticated && user?.role === 'FARMER' && user?.status === 'ACTIVE'
  const isBuyerUser = isAuthenticated && user?.role === 'BUYER' && user?.status === 'ACTIVE'

  useEffect(() => {
    if (!isBuyerUser) {
      void Promise.resolve().then(() => {
        setBuyerDemands([])
      })
      return
    }
    let active = true
    void buyerDemandService
      .getMyDemands({ status: 'OPEN', per_page: 50 })
      .then((res) => {
        if (!active) return
        const loaded = res.data || []
        setBuyerDemands(loaded)
        setSelectedBuyerDemandId((prev) =>
          prev && loaded.some((d) => String(d.id) === prev) ? prev : ''
        )
      })
      .catch(() => {
        // Non-blocking optional buyer context
      })
    return () => {
      active = false
    }
  }, [isBuyerUser])

  useEffect(() => {
    if (!isFarmerUser) {
      void Promise.resolve().then(() => {
        setFarmerAreas([])
        setFarmerSeasons([])
      })
      return
    }
    let active = true
    void Promise.all([
      productionAreaService.getProductionAreas(1, 100),
      cropSeasonService.getSeasons({ per_page: 100 }),
    ])
      .then(([areasRes, seasonsRes]) => {
        if (!active) return
        const loadedAreas = areasRes.data || []
        const loadedSeasons = (seasonsRes.data || []).filter((s) => s.status !== 'CANCELLED')
        setFarmerAreas(loadedAreas)
        setFarmerSeasons(loadedSeasons)

        // Validate URL-provided IDs strictly against owned items
        setSelectedFarmerAreaId((prev) =>
          prev && loadedAreas.some((a) => String(a.id) === prev) ? prev : ''
        )
        setSelectedFarmerSeasonId((prev) =>
          prev && loadedSeasons.some((s) => String(s.id) === prev) ? prev : ''
        )
      })
      .catch(() => {
        // Non-blocking optional farmer context
      })
    return () => {
      active = false
    }
  }, [isFarmerUser])

  const filteredFarmerSeasons = useMemo(() => {
    if (!selectedFarmerAreaId) return farmerSeasons
    return farmerSeasons.filter((s) => String(s.production_area_id) === selectedFarmerAreaId)
  }, [farmerSeasons, selectedFarmerAreaId])

  const [questionInput, setQuestionInput] = useState('')
  const [validationError, setValidationError] = useState<string | null>(null)

  // Per-user MySQL conversations (active authenticated accounts) OR guest sessionStorage conversations
  const [conversations, setConversations] = useState<AiSessionConversation[]>([])
  const [activeConversationId, setActiveConversationId] = useState<
    string | null
  >(null)
  const [isLoadingConversations, setIsLoadingConversations] = useState(false)
  const [isLoadingMoreConversations, setIsLoadingMoreConversations] =
    useState(false)
  const [conversationsPage, setConversationsPage] = useState(1)
  const [hasMoreConversations, setHasMoreConversations] = useState(false)
  const [conversationsTotal, setConversationsTotal] = useState(0)
  const [conversationsError, setConversationsError] = useState<string | null>(
    null
  )
  const [isLoadingMessages, setIsLoadingMessages] = useState(false)
  const [isLoadingMoreMessages, setIsLoadingMoreMessages] = useState(false)
  const [deletingConvId, setDeletingConvId] = useState<string | null>(null)

  const loadedScopeRef = useRef<string | null>(null)
  const scopeSeqRef = useRef(0)
  const detailSeqRef = useRef(0)

  const [attachedImage, setAttachedImage] =
    useState<AttachedImagePreview | null>(null)
  const [isReadingImage, setIsReadingImage] = useState(false)
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false)

  const inputRef = useRef<HTMLInputElement | null>(null)
  const cropSelectRef = useRef<HTMLSelectElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const chatEndRef = useRef<HTMLDivElement | null>(null)
  const imageReadSeqRef = useRef(0)

  // Load isolated conversations strictly for the active scope:
  // - ACTIVE authenticated user -> MySQL API (NEVER auto-syncs Guest sessionStorage)
  // - Guest -> sessionStorage scoped to guest only
  useEffect(() => {
    if (authLoading) return
    const nextScope = activeUserId !== null ? `user:${activeUserId}` : 'guest'
    if (loadedScopeRef.current === nextScope) return

    loadedScopeRef.current = nextScope
    const seq = ++scopeSeqRef.current
    detailSeqRef.current += 1
    imageReadSeqRef.current += 1

    // oxlint-disable-next-line react/set-state-in-effect
    setActiveConversationId(null)
    // oxlint-disable-next-line react/set-state-in-effect
    setValidationError(null)
    // oxlint-disable-next-line react/set-state-in-effect
    setConversationsError(null)
    // oxlint-disable-next-line react/set-state-in-effect
    setAttachedImage(null)
    // oxlint-disable-next-line react/set-state-in-effect
    setIsReadingImage(false)
    // oxlint-disable-next-line react/set-state-in-effect
    setIsLoadingMessages(false)
    // oxlint-disable-next-line react/set-state-in-effect
    setIsLoadingMoreMessages(false)
    // oxlint-disable-next-line react/set-state-in-effect
    setDeletingConvId(null)

    if (activeUserId === null) {
      const guestKey = buildHistoryStorageKey(null)
      const guestList = loadSessionConversations(guestKey)
      // oxlint-disable-next-line react/set-state-in-effect
      setConversations(guestList)
      // oxlint-disable-next-line react/set-state-in-effect
      setConversationsPage(1)
      // oxlint-disable-next-line react/set-state-in-effect
      setHasMoreConversations(false)
      // oxlint-disable-next-line react/set-state-in-effect
      setConversationsTotal(guestList.length)
      // oxlint-disable-next-line react/set-state-in-effect
      setIsLoadingConversations(false)
      return
    }

    // Authenticated ACTIVE user: clear previous state and fetch from MySQL
    // oxlint-disable-next-line react/set-state-in-effect
    setConversations([])
    // oxlint-disable-next-line react/set-state-in-effect
    setConversationsPage(1)
    // oxlint-disable-next-line react/set-state-in-effect
    setHasMoreConversations(false)
    // oxlint-disable-next-line react/set-state-in-effect
    setConversationsTotal(0)
    // oxlint-disable-next-line react/set-state-in-effect
    setIsLoadingConversations(true)

    aiAssistantService
      .listConversations(1, 20)
      .then(({ items, meta }) => {
        if (seq !== scopeSeqRef.current) return
        setConversations(items.map(mapSavedConversationToSession))
        setConversationsPage(meta.currentPage)
        setHasMoreConversations(meta.hasMore)
        setConversationsTotal(meta.total)
        setConversationsError(null)
      })
      .catch(() => {
        if (seq !== scopeSeqRef.current) return
        setConversations([])
        setConversationsTotal(0)
        setHasMoreConversations(false)
        setConversationsError('Không tải được lịch sử hội thoại đã lưu.')
      })
      .finally(() => {
        if (seq === scopeSeqRef.current) {
          setIsLoadingConversations(false)
        }
      })
  }, [authLoading, activeUserId])

  // Persist conversations ONLY for Guest scope in sessionStorage
  useEffect(() => {
    if (!guestStorageKey || loadedScopeRef.current !== 'guest') {
      return
    }
    saveSessionConversations(guestStorageKey, conversations)
  }, [guestStorageKey, conversations])

  // Synchronize crop & topic when navigating from Header or Task 007A Quick View
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    setSelectedCropSlug(validatedInitialCrop)
    // oxlint-disable-next-line react/set-state-in-effect
    setSelectedTopic(validatedInitialTopic)
    // oxlint-disable-next-line react/set-state-in-effect
    setValidationError(null)
  }, [validatedInitialCrop, validatedInitialTopic])

  // Revoke object URL on unmount or when preview changes
  useEffect(() => {
    return () => {
      if (attachedImage?.previewUrl) {
        URL.revokeObjectURL(attachedImage.previewUrl)
      }
    }
  }, [attachedImage])

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) || null,
    [conversations, activeConversationId]
  )

  const turns = useMemo(
    () => activeConversation?.turns || [],
    [activeConversation]
  )

  const selectedCrop = useMemo(
    () => findMergedCropBySlug(combinedCropCatalog, selectedCropSlug),
    [selectedCropSlug, combinedCropCatalog]
  )

  const activeTopicObj = useMemo(
    () =>
      selectedTopic
        ? FARMING_AI_TOPICS.find((t) => t.key === selectedTopic) || null
        : null,
    [selectedTopic]
  )

  const cropsByCategory = useMemo(() => {
    return CROP_CATEGORIES.map((category) => {
      const list = combinedCropCatalog.filter(
        (c) => c.categoryKey === category.key
      )
      // Prioritize published MySQL crops at the top of each category
      list.sort((a, b) => {
        const aPub = publishedCropSlugs.has(a.slug) ? 0 : 1
        const bPub = publishedCropSlugs.has(b.slug) ? 0 : 1
        return aPub - bPub
      })
      return { category, crops: list }
    })
  }, [combinedCropCatalog, publishedCropSlugs])

  const isAnyTurnLoading = useMemo(
    () => turns.some((t) => t.status === 'loading'),
    [turns]
  )

  const syncUrlParams = (
    nextCropSlug: string,
    nextTopic: FarmingAiTopicKey | null
  ) => {
    const nextParams = new URLSearchParams()
    if (nextCropSlug) {
      const cropObj = combinedCropCatalog.find((c) => c.slug === nextCropSlug)
      if (cropObj) {
        nextParams.set('cropSlug', cropObj.slug)
        nextParams.set('cropName', cropObj.name)
      }
    }
    if (nextTopic) {
      nextParams.set('selectedTopic', nextTopic)
    }
    setSearchParams(nextParams, { replace: true })
  }

  const handleCropChange = (newSlug: string) => {
    const validCrop = combinedCropCatalog.find((c) => c.slug === newSlug)
    const cleanSlug = validCrop ? validCrop.slug : ''
    setSelectedCropSlug(cleanSlug)
    setValidationError(null)
    syncUrlParams(cleanSlug, selectedTopic)
  }

  const handleSelectSuggestionCard = (card: WelcomeSuggestionCard) => {
    if (selectedTopic === card.topicKey) {
      setSelectedTopic(null)
      syncUrlParams(selectedCropSlug, null)
      setValidationError(null)
      return
    }
    setSelectedTopic(card.topicKey)
    syncUrlParams(selectedCropSlug, card.topicKey)
    const promptText = card.buildPrompt(selectedCrop)
    setQuestionInput(promptText)
    setValidationError(null)
    inputRef.current?.focus()
  }

  const handleImageChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    const fileError = validateCropImageFile(file)
    if (fileError) {
      setValidationError(fileError)
      event.target.value = ''
      return
    }

    const readSeq = ++imageReadSeqRef.current
    setValidationError(null)
    setIsReadingImage(true)

    try {
      const dataUrl = await encodeCropImageToDataUrl(file)
      if (readSeq !== imageReadSeqRef.current) return

      if (attachedImage?.previewUrl) {
        URL.revokeObjectURL(attachedImage.previewUrl)
      }

      const previewUrl = URL.createObjectURL(file)
      setAttachedImage({
        name: file.name,
        sizeLabel: formatFileSize(file.size),
        previewUrl,
        dataUrl,
      })
    } catch (err: unknown) {
      if (readSeq !== imageReadSeqRef.current) return
      setValidationError(
        err instanceof Error
          ? err.message
          : 'Không thể đọc tệp ảnh đã chọn. Vui lòng thử lại.'
      )
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    } finally {
      if (readSeq === imageReadSeqRef.current) {
        setIsReadingImage(false)
      }
    }
  }

  const handleRemoveImage = () => {
    imageReadSeqRef.current += 1
    setIsReadingImage(false)
    if (attachedImage?.previewUrl) {
      URL.revokeObjectURL(attachedImage.previewUrl)
    }
    setAttachedImage(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  // Start a fresh conversation (keeps saved session conversations in "Hội thoại gần đây")
  const handleStartNewConversation = () => {
    setActiveConversationId(null)
    setSelectedTopic(null)
    syncUrlParams(selectedCropSlug, null)
    setValidationError(null)
    setQuestionInput('')
    handleRemoveImage()
  }

  // Switch to an existing conversation from "Hội thoại gần đây"
  const handleSelectConversation = async (conv: AiSessionConversation) => {
    setActiveConversationId(conv.id)
    setSelectedCropSlug(conv.cropSlug)
    setSelectedTopic(conv.topicKey)
    syncUrlParams(conv.cropSlug, conv.topicKey)
    setValidationError(null)
    setIsMobileSidebarOpen(false)

    if (!isPersistentUser || !conv.serverId || conv.messagesLoaded) {
      return
    }

    const detailSeq = ++detailSeqRef.current
    const scopeAtStart = loadedScopeRef.current
    setIsLoadingMessages(true)

    try {
      const { conversation, messages, meta } =
        await aiAssistantService.getConversation(conv.serverId, 1, 50)
      if (
        detailSeq !== detailSeqRef.current ||
        loadedScopeRef.current !== scopeAtStart
      ) {
        return
      }

      const mappedTurns = messages.map(mapSavedMessageToTurn)
      setConversations((prev) =>
        prev.map((item) =>
          item.id === conv.id
            ? {
                ...item,
                title: conversation.title || item.title,
                cropSlug: conversation.cropSlug || item.cropSlug,
                cropName: conversation.cropName || item.cropName,
                topicKey: resolveValidTopicKey(conversation.topicKey),
                updatedAtLabel: formatIsoTimestampLabel(
                  conversation.lastMessageAt ||
                    conversation.updatedAt ||
                    conversation.createdAt
                ),
                turns: mappedTurns,
                messagesLoaded: true,
                messagesPage: meta.currentPage,
                hasMoreMessages: meta.hasMore,
              }
            : item
        )
      )
    } catch {
      if (
        detailSeq === detailSeqRef.current &&
        loadedScopeRef.current === scopeAtStart
      ) {
        setValidationError(
          'Không thể tải nội dung hội thoại đã lưu. Vui lòng thử lại.'
        )
      }
    } finally {
      if (detailSeq === detailSeqRef.current) {
        setIsLoadingMessages(false)
      }
    }
  }

  // Load next page of saved conversations in sidebar
  const handleLoadMoreConversations = async () => {
    if (!isPersistentUser || isLoadingMoreConversations || !hasMoreConversations) {
      return
    }
    const seq = scopeSeqRef.current
    const nextPage = conversationsPage + 1
    setIsLoadingMoreConversations(true)

    try {
      const { items, meta } = await aiAssistantService.listConversations(
        nextPage,
        20
      )
      if (seq !== scopeSeqRef.current) return

      setConversations((prev) => {
        const existingServerIds = new Set(
          prev.map((c) => c.serverId).filter((id): id is number => Boolean(id))
        )
        const appended = items
          .filter((item) => !existingServerIds.has(item.id))
          .map(mapSavedConversationToSession)
        return [...prev, ...appended]
      })
      setConversationsPage(meta.currentPage)
      setHasMoreConversations(meta.hasMore)
      setConversationsTotal(meta.total)
    } catch {
      if (seq === scopeSeqRef.current) {
        setConversationsError('Không tải thêm được danh sách hội thoại.')
      }
    } finally {
      if (seq === scopeSeqRef.current) {
        setIsLoadingMoreConversations(false)
      }
    }
  }

  // Load next page of messages inside the active saved conversation
  const handleLoadMoreMessages = async () => {
    if (
      !isPersistentUser ||
      !activeConversation?.serverId ||
      !activeConversation.hasMoreMessages ||
      isLoadingMoreMessages
    ) {
      return
    }

    const convId = activeConversation.id
    const serverId = activeConversation.serverId
    const nextPage = (activeConversation.messagesPage || 1) + 1
    const scopeAtStart = loadedScopeRef.current
    setIsLoadingMoreMessages(true)

    try {
      const { messages, meta } = await aiAssistantService.getConversation(
        serverId,
        nextPage,
        50
      )
      if (loadedScopeRef.current !== scopeAtStart) return

      const appendedTurns = messages.map(mapSavedMessageToTurn)
      setConversations((prev) =>
        prev.map((item) => {
          if (item.id !== convId) return item
          const existingIds = new Set(item.turns.map((t) => t.id))
          const fresh = appendedTurns.filter((t) => !existingIds.has(t.id))
          return {
            ...item,
            turns: [...item.turns, ...fresh],
            messagesPage: meta.currentPage,
            hasMoreMessages: meta.hasMore,
          }
        })
      )
    } catch {
      if (loadedScopeRef.current === scopeAtStart) {
        setValidationError('Không thể tải thêm tin nhắn của hội thoại này.')
      }
    } finally {
      setIsLoadingMoreMessages(false)
    }
  }

  // Delete a specific conversation from "Hội thoại gần đây"
  const handleDeleteConversation = async (convId: string) => {
    if (deletingConvId) return
    const targetConv = conversations.find((c) => c.id === convId)
    if (!targetConv) return

    if (isPersistentUser && targetConv.serverId) {
      setDeletingConvId(convId)
      try {
        await aiAssistantService.deleteConversation(targetConv.serverId)
      } catch {
        setValidationError(
          'Không thể xóa hội thoại trên máy chủ lúc này. Vui lòng thử lại.'
        )
        setDeletingConvId(null)
        return
      }
      setDeletingConvId(null)
    }

    setConversations((prev) => prev.filter((c) => c.id !== convId))
    if (isPersistentUser && targetConv.serverId) {
      setConversationsTotal((prev) => Math.max(0, prev - 1))
    }
    if (activeConversationId === convId) {
      setActiveConversationId(null)
      setValidationError(null)
      setQuestionInput('')
      handleRemoveImage()
    }
  }

  const updateTurnInConversation = (
    convId: string,
    turnId: string,
    updater: (turn: ChatConversationTurn) => ChatConversationTurn
  ) => {
    setConversations((prev) =>
      prev.map((conv) =>
        conv.id === convId
          ? {
              ...conv,
              updatedAtLabel: formatSessionTimestamp(),
              turns: conv.turns.map((t) => (t.id === turnId ? updater(t) : t)),
            }
          : conv
      )
    )
  }

  const executeAskQuestion = async (
    convId: string,
    turnId: string,
    payload: AiCropQuestionRequest,
    scopeAtRequest: string | null
  ) => {
    try {
      const response = await aiAssistantService.askCropQuestion(payload)
      if (loadedScopeRef.current !== scopeAtRequest) return

      let createdNewServerConversation = false
      setConversations((prev) => {
        const updatedList = prev.map((conv) => {
          if (conv.id !== convId) return conv
          const hadServerId = Boolean(conv.serverId)
          const nextServerId = response.conversationId ?? conv.serverId
          if (!hadServerId && Boolean(nextServerId)) {
            createdNewServerConversation = true
          }
          return {
            ...conv,
            serverId: nextServerId,
            title: response.conversationTitle || conv.title,
            messagesLoaded: true,
            updatedAtLabel: formatIsoTimestampLabel(response.answeredAt),
            turns: conv.turns.map((t) =>
              t.id === turnId
                ? {
                    ...t,
                    status: 'success' as const,
                    response,
                    errorMessage: undefined,
                    requestPayload: {
                      ...t.requestPayload,
                      conversationId: nextServerId ?? t.requestPayload.conversationId,
                    },
                  }
                : t
            ),
          }
        })

        // Keep the most recently updated conversation at the top of the sidebar list
        const idx = updatedList.findIndex((c) => c.id === convId)
        if (idx > 0) {
          const [moved] = updatedList.splice(idx, 1)
          updatedList.unshift(moved)
        }
        return updatedList
      })

      if (createdNewServerConversation) {
        setConversationsTotal((prev) => prev + 1)
      }
    } catch (err: unknown) {
      if (loadedScopeRef.current !== scopeAtRequest) return

      const isUnavailable = err instanceof AiServiceUnavailableError
      const fallbackMessage =
        err instanceof Error && !isUnavailable
          ? err.message
          : 'Meka AI hiện chưa thể trả lời. Vui lòng thử lại sau.'

      updateTurnInConversation(convId, turnId, (t) => ({
        ...t,
        status: isUnavailable ? 'unavailable' : 'error',
        errorMessage: isUnavailable
          ? 'Meka AI hiện chưa thể trả lời. Vui lòng thử lại sau.'
          : fallbackMessage,
      }))
    }
  }

  const handleSubmitQuestion = async (event: FormEvent) => {
    event.preventDefault()
    if (authLoading || isAnyTurnLoading || isReadingImage || isLoadingMessages) return

    const trimmedQuestion = questionInput.trim()
    const attachedImageDataUrl = attachedImage?.dataUrl || null
    const attachedImageName = attachedImage?.name

    if (!trimmedQuestion && !attachedImageDataUrl) {
      setValidationError(
        'Vui lòng nhập nội dung câu hỏi, chọn thẻ gợi ý hoặc đính kèm ảnh lá/trái cây trồng.'
      )
      inputRef.current?.focus()
      return
    }

    if (trimmedQuestion.length > MEKA_AI_MAX_QUESTION_CHARS) {
      setValidationError(
        `Nội dung câu hỏi không được vượt quá ${MEKA_AI_MAX_QUESTION_CHARS} ký tự.`
      )
      inputRef.current?.focus()
      return
    }

    // For Guest: build bounded follow-up history from completed turns in the active conversation.
    // For ACTIVE authenticated users: Backend loads authoritative history directly from MySQL.
    const priorHistory: AiConversationTurnSummary[] =
      !isPersistentUser && activeConversation
        ? activeConversation.turns
            .filter((t) => t.status === 'success' && Boolean(t.response?.summary))
            .slice(-MEKA_AI_MAX_HISTORY_TURNS)
            .map((t) => ({
              question: t.question,
              summary: t.response?.summary || '',
            }))
        : []

    const resolvedCropSlug = selectedCrop ? selectedCrop.slug : ''
    const resolvedCropName = selectedCrop
      ? selectedCrop.name
      : DEFAULT_GENERAL_CROP_NAME
    const resolvedCategoryKey = selectedCrop ? selectedCrop.categoryKey : 'other'
    const displayQuestion =
      trimmedQuestion ||
      'Quan sát sơ bộ hình ảnh cây trồng đính kèm và gợi ý hướng kiểm tra an toàn.'

    setValidationError(null)
    setQuestionInput('')
    handleRemoveImage()

    const turnId = createLocalId('turn')
    const clientRequestId = createClientRequestId()
    const serverConversationId =
      isPersistentUser && activeConversation?.serverId
        ? activeConversation.serverId
        : null

    const resolvedTopicLabel = activeTopicObj?.label ?? 'Tổng quát'

    const payload: AiCropQuestionRequest = {
      cropSlug: resolvedCropSlug || undefined,
      cropName: resolvedCropName,
      categoryKey: resolvedCategoryKey,
      topicKey: selectedTopic ?? 'general',
      growthStage: resolvedTopicLabel,
      question: trimmedQuestion,
      imageDataUrl: attachedImageDataUrl,
      attachedImageName,
      conversationId: serverConversationId,
      clientRequestId,
      conversationHistory: priorHistory.length > 0 ? priorHistory : undefined,
      productionAreaId:
        isFarmerUser && selectedFarmerAreaId ? Number(selectedFarmerAreaId) : undefined,
      cropSeasonId:
        isFarmerUser && selectedFarmerSeasonId ? Number(selectedFarmerSeasonId) : undefined,
      buyerDemandId:
        isBuyerUser && selectedBuyerDemandId ? Number(selectedBuyerDemandId) : undefined,
    }

    const newTurn: ChatConversationTurn = {
      id: turnId,
      question: displayQuestion,
      cropSlug: resolvedCropSlug,
      cropName: resolvedCropName,
      topicKey: selectedTopic,
      topicLabel: resolvedTopicLabel,
      attachedImageName,
      requestPayload: payload,
      status: 'loading',
      createdAt: formatCurrentTime(),
    }

    let targetConvId = activeConversationId
    if (!targetConvId) {
      targetConvId = createLocalId('conv')
      const newConv: AiSessionConversation = {
        id: targetConvId,
        title: displayQuestion,
        cropSlug: resolvedCropSlug,
        cropName: resolvedCropName,
        topicKey: selectedTopic,
        updatedAtLabel: formatSessionTimestamp(),
        turns: [newTurn],
        messagesLoaded: true,
      }
      setConversations((prev) => [newConv, ...prev])
      setActiveConversationId(targetConvId)
    } else {
      setConversations((prev) =>
        prev.map((conv) =>
          conv.id === targetConvId
            ? {
                ...conv,
                cropSlug: resolvedCropSlug,
                cropName: resolvedCropName,
                topicKey: selectedTopic,
                updatedAtLabel: formatSessionTimestamp(),
                turns: [...conv.turns, newTurn],
              }
            : conv
        )
      )
    }

    await executeAskQuestion(targetConvId, turnId, payload, loadedScopeRef.current)
  }

  const handleRetryTurn = async (turn: ChatConversationTurn) => {
    if (isAnyTurnLoading || isReadingImage || !activeConversationId) return
    const hasQuestion = Boolean(turn.requestPayload.question?.trim())
    const hasImage = Boolean(turn.requestPayload.imageDataUrl)
    if (!hasQuestion && !hasImage) {
      setValidationError(
        'Ảnh đính kèm của lượt trước không còn lưu trong phiên hiện tại. Vui lòng chọn lại ảnh để gửi lại.'
      )
      return
    }

    const retryPayload: AiCropQuestionRequest = {
      ...turn.requestPayload,
      conversationId:
        isPersistentUser && activeConversation?.serverId
          ? activeConversation.serverId
          : turn.requestPayload.conversationId,
      clientRequestId:
        turn.requestPayload.clientRequestId || createClientRequestId(),
    }

    updateTurnInConversation(activeConversationId, turn.id, (t) => ({
      ...t,
      status: 'loading',
      errorMessage: undefined,
      requestPayload: retryPayload,
    }))
    await executeAskQuestion(
      activeConversationId,
      turn.id,
      retryPayload,
      loadedScopeRef.current
    )
  }

  const hasConversation = Boolean(
    activeConversation &&
      (turns.length > 0 || isLoadingMessages || activeConversation.serverId)
  )

  return (
    <div
      id="ai-assistant-page"
      className="bg-[#F4FAF6] lg:min-h-[calc(100dvh-75px)] 2xl:min-h-[calc(100dvh-83px)] py-3 sm:py-3.5 text-stone-900 flex flex-col"
    >
      <div className="w-full max-w-7xl xl:max-w-[1380px] 2xl:max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 flex-1 flex flex-col gap-3">
        {/* 1. Breadcrumb Navigation: Trang chủ > Giải pháp canh tác > Meka AI */}
        <nav
          aria-label="Breadcrumb"
          className="text-xs sm:text-sm text-stone-600 flex items-center flex-wrap gap-1.5"
        >
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-stone-600 hover:text-[#087F5B] transition-colors focus-visible:outline-none focus-visible:underline"
          >
            <Home className="w-3.5 h-3.5 text-[#087F5B]" aria-hidden="true" />
            <span>Trang chủ</span>
          </Link>
          <ChevronRight
            className="w-3.5 h-3.5 text-stone-400"
            aria-hidden="true"
          />
          <Link
            to="/farming-solutions"
            className="text-stone-600 hover:text-[#087F5B] transition-colors focus-visible:outline-none focus-visible:underline"
          >
            Giải pháp canh tác
          </Link>
          <ChevronRight
            className="w-3.5 h-3.5 text-stone-400"
            aria-hidden="true"
          />
          <span className="text-stone-900 font-bold" aria-current="page">
            Meka AI
          </span>
        </nav>

        {/* Mobile / Tablet Compact Header Bar (< lg) */}
        <div className="lg:hidden rounded-2xl border border-stone-200/90 bg-white p-3.5 shadow-2xs">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src="/images/farming/ai-mascot-left.webp"
                alt=""
                className="w-11 h-10 object-contain shrink-0"
              />
              <div className="min-w-0">
                <p className="font-heading font-extrabold text-sm text-[#063D2C] leading-snug">
                  Meka AI – Trợ lý canh tác thông minh
                </p>
                <div className="flex items-center gap-1.5 text-xs text-stone-600 leading-snug truncate">
                  {selectedCrop && (
                    <CropCatalogIcon
                      slug={selectedCrop.slug}
                      className="w-4 h-4 shrink-0"
                    />
                  )}
                  <span className="truncate">
                    {selectedCrop
                      ? `Cây: ${selectedCrop.name}`
                      : 'Chưa chọn cây'}
                    {activeTopicObj ? ` • ${activeTopicObj.label}` : ''}
                  </span>
                </div>
              </div>
            </div>

            <button
              id="mobile-toggle-ai-controls-btn"
              type="button"
              aria-expanded={isMobileSidebarOpen}
              onClick={() => setIsMobileSidebarOpen((prev) => !prev)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-[#087F5B] bg-[#E9F7EE] border border-[#CBEAD5] cursor-pointer shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {isMobileSidebarOpen
                  ? 'Thu gọn bảng điều khiển'
                  : 'Chọn cây & Hội thoại gần đây'}
              </span>
              {isMobileSidebarOpen ? (
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* 2. Balanced Two-Column Main Workspace (Sidebar: 280px | Chat: Remaining Width, equal viewport-adaptive min-height on Desktop) */}
        <div
          id="ai-workspace-grid"
          className="flex-1 flex flex-col lg:flex-row lg:items-stretch gap-4 sm:gap-5 lg:min-h-[calc(100dvh-136px)] 2xl:min-h-[calc(100dvh-144px)]"
        >
          {/* =================================================================
              LEFT SIDEBAR (280px wide on Desktop)
              1. Small Meka AI mascot + Meka AI title
              2. "+ Hội thoại mới" button
              3. 52-Crop Dropdown with CropCatalogIcon
              4. "Hội thoại gần đây" (Real session conversations only)
              5. "Về Thư viện cây trồng" button at bottom
              ================================================================= */}
          <aside
            id="ai-assistant-sidebar"
            aria-label="Bảng điều khiển Meka AI"
            className={`w-full lg:w-[280px] xl:w-[288px] shrink-0 rounded-2xl border border-stone-200/90 bg-white p-4 sm:p-5 shadow-2xs flex-col justify-between gap-4 ${
              isMobileSidebarOpen ? 'flex' : 'hidden lg:flex'
            }`}
          >
            <div className="space-y-4 flex-1 flex flex-col min-h-0">
              {/* 1. Small Mascot + Meka AI Brand Title */}
              <div className="flex items-center gap-2.5 pb-3 border-b border-stone-200/80 shrink-0">
                <div className="w-14 h-12 flex items-center justify-center shrink-0">
                  <img
                    src="/images/farming/ai-mascot-left.webp"
                    alt="Linh vật Meka AI"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="min-w-0">
                  <h1
                    id="ai-page-title"
                    className="font-heading font-extrabold text-base sm:text-lg text-[#063D2C] tracking-tight leading-snug"
                  >
                    Meka AI
                  </h1>
                  <p className="text-xs font-medium text-stone-600 leading-snug">
                    Trợ lý canh tác thông minh
                  </p>
                </div>
              </div>

              {/* Farmer Personal Orchard & Season Context Selector (read-only, zero GPS/PII) */}
              {isFarmerUser && (farmerAreas.length > 0 || farmerSeasons.length > 0) && (
                <div className="rounded-xl bg-[#E6F3EB]/75 border border-[#DFE7E2] p-3 space-y-2 shrink-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-[#063D2C]">
                      Ngữ cảnh vườn của bạn
                    </span>
                    {(selectedFarmerAreaId || selectedFarmerSeasonId) && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedFarmerAreaId('')
                          setSelectedFarmerSeasonId('')
                        }}
                        className="text-[11px] font-semibold text-[#087F5B] hover:underline cursor-pointer"
                      >
                        Xóa chọn
                      </button>
                    )}
                  </div>
                  <select
                    aria-label="Chọn vùng trồng làm ngữ cảnh cho Meka AI"
                    value={selectedFarmerAreaId}
                    onChange={(e) => {
                      setSelectedFarmerAreaId(e.target.value)
                      setSelectedFarmerSeasonId('')
                    }}
                    className="w-full h-9 px-2.5 rounded-lg bg-white border border-[#DFE7E2] text-xs text-[#172B24]"
                  >
                    <option value="">Tất cả vùng trồng của tôi</option>
                    {farmerAreas.map((area) => (
                      <option key={area.id} value={String(area.id)}>
                        {area.name}
                      </option>
                    ))}
                  </select>
                  {filteredFarmerSeasons.length > 0 && (
                    <select
                      aria-label="Chọn mùa vụ làm ngữ cảnh cho Meka AI"
                      value={selectedFarmerSeasonId}
                      onChange={(e) => {
                        const seasonId = e.target.value
                        setSelectedFarmerSeasonId(seasonId)
                        const matched = farmerSeasons.find((s) => String(s.id) === seasonId)
                        if (matched) {
                          setSelectedFarmerAreaId(String(matched.production_area_id))
                          if (matched.crop?.slug) {
                            setSelectedCropSlug(matched.crop.slug)
                          }
                        }
                      }}
                      className="w-full h-9 px-2.5 rounded-lg bg-white border border-[#DFE7E2] text-xs text-[#172B24]"
                    >
                      <option value="">Chọn mùa vụ cụ thể (tùy chọn)</option>
                      {filteredFarmerSeasons.map((season) => (
                        <option key={season.id} value={String(season.id)}>
                          {season.season_name}
                        </option>
                      ))}
                    </select>
                  )}
                  <p className="text-[11px] text-[#52645C] leading-snug">
                    Chỉ đọc địa bàn xã/tỉnh &amp; nhật ký gần nhất; ẩn GPS, SĐT, Zalo.
                  </p>
                </div>
              )}

              {/* Buyer Personal Procurement Context Selector (read-only, zero Farmer GPS/PII) */}
              {isBuyerUser && (
                <div className="rounded-xl bg-[#E6F3EB]/75 border border-[#DFE7E2] p-3 space-y-2 shrink-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-[#063D2C]">
                      Ngữ cảnh thu mua của bạn
                    </span>
                    <div className="flex items-center gap-2.5 shrink-0">
                      {selectedBuyerDemandId && (
                        <button
                          type="button"
                          onClick={() => setSelectedBuyerDemandId('')}
                          className="text-[11px] font-semibold text-[#52645C] hover:text-[#063D2C] hover:underline cursor-pointer"
                        >
                          Xóa chọn
                        </button>
                      )}
                      <Link
                        to="/buyer"
                        className="text-[11px] font-semibold text-[#087F5B] hover:underline"
                      >
                        Về Cổng Thương nhân
                      </Link>
                    </div>
                  </div>
                  <select
                    aria-label="Chọn nhu cầu thu mua làm ngữ cảnh cho Meka AI"
                    value={selectedBuyerDemandId}
                    onChange={(e) => setSelectedBuyerDemandId(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg bg-white border border-[#DFE7E2] text-xs text-[#172B24]"
                  >
                    <option value="">
                      {buyerDemands.length > 0
                        ? `Tất cả nhu cầu đang mở (${buyerDemands.length})`
                        : 'Hồ sơ thương nhân & nguồn cung đã duyệt'}
                    </option>
                    {buyerDemands.map((d) => (
                      <option key={d.id} value={String(d.id)}>
                        {d.title} ({d.crop_name})
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-[#52645C] leading-snug">
                    Chỉ đọc nhu cầu của bạn &amp; nguồn cung đã duyệt; không bịa giá, không tự gửi đề nghị, ẩn GPS/SĐT/Zalo nhà vườn.
                  </p>
                </div>
              )}

              {/* 2. "+ Hội thoại mới" Button */}
              <button
                id="new-conversation-btn"
                type="button"
                onClick={handleStartNewConversation}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-[#087F5B] bg-white hover:bg-[#E9F7EE] border border-[#087F5B] transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B]"
              >
                <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Hội thoại mới</span>
              </button>

              {/* 3. Crop Dropdown with Integrated CropCatalogIcon (All 52 Crops) */}
              <div className="space-y-1.5 shrink-0">
                <label
                  htmlFor="ai-crop-select"
                  className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#063D2C]"
                >
                  <Leaf
                    className="w-4 h-4 text-[#087F5B] shrink-0"
                    aria-hidden="true"
                  />
                  <span>Cây trồng</span>
                  <span className="text-xs font-normal text-stone-500">
                    (tùy chọn)
                  </span>
                </label>

                <div className="relative flex items-center">
                  {/* Left Dynamic Crop Icon (52 crops) */}
                  <div className="pointer-events-none absolute left-3 flex items-center justify-center">
                    {selectedCrop ? (
                      <CropCatalogIcon
                        id="sidebar-selected-crop-icon"
                        slug={selectedCrop.slug}
                        className="w-6 h-6 shrink-0"
                      />
                    ) : (
                      <Sprout
                        className="w-4 h-4 text-[#087F5B]"
                        aria-hidden="true"
                      />
                    )}
                  </div>

                  <select
                    ref={cropSelectRef}
                    id="ai-crop-select"
                    value={selectedCrop?.slug ?? ''}
                    onChange={(e) => handleCropChange(e.target.value)}
                    className="w-full pl-11 pr-8 py-2.5 text-xs sm:text-sm font-bold text-stone-900 bg-[#F9FAF8] border border-stone-200/90 rounded-full focus:outline-none focus:ring-2 focus:ring-[#087F5B] focus:bg-white transition-colors cursor-pointer appearance-none"
                  >
                    <option value="">Chọn cây trồng ({combinedCropCatalog.length} cây)</option>
                    {cropsByCategory.map(({ category, crops }) => (
                      <optgroup key={category.key} label={category.name}>
                        {crops.map((crop) => (
                          <option key={crop.slug} value={crop.slug}>
                            {publishedCropSlugs.has(crop.slug)
                              ? `${crop.name} (Đã có hồ sơ)`
                              : crop.name}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>

                  <ChevronDown
                    className="pointer-events-none absolute right-3.5 w-4 h-4 text-stone-500"
                    aria-hidden="true"
                  />
                </div>

                {selectedCrop && publishedCropSlugs.has(selectedCrop.slug) && (
                  <Link
                    to={`/farming-solutions/crops/${selectedCrop.slug}`}
                    data-testid="ai-selected-crop-library-link"
                    className="inline-flex items-center justify-between gap-1.5 w-full px-3 py-1.5 rounded-xl bg-[#E9F7EE] hover:bg-[#DAF2E2] border border-[#CBEAD5] text-[11px] font-semibold text-[#063D2C] transition-colors"
                  >
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <BookOpen className="w-3.5 h-3.5 text-[#087F5B] shrink-0" aria-hidden="true" />
                      <span className="truncate">Xem hồ sơ kiến thức {selectedCrop.name}</span>
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#087F5B] shrink-0" aria-hidden="true" />
                  </Link>
                )}
              </div>

              {/* 4. "Hội thoại gần đây" (Real session conversations only — Requirement #1) */}
              <div
                id="ai-recent-conversations-section"
                className="flex-1 flex flex-col min-h-0 pt-2 border-t border-stone-100 space-y-2"
              >
                <div className="flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-1.5 text-xs sm:text-[13px] font-bold text-stone-800">
                    <Clock
                      className="w-3.5 h-3.5 text-stone-500 shrink-0"
                      aria-hidden="true"
                    />
                    <span>Hội thoại gần đây</span>
                  </div>
                  {(isPersistentUser ? conversationsTotal : conversations.length) > 0 && (
                    <span className="text-[11px] font-semibold text-[#087F5B] bg-[#E9F7EE] px-2 py-0.5 rounded-full">
                      {isPersistentUser ? conversationsTotal : conversations.length}
                    </span>
                  )}
                </div>

                {authLoading || isLoadingConversations ? (
                  <div
                    id="ai-recent-loading-state"
                    role="status"
                    className="rounded-xl border border-dashed border-stone-200/90 bg-[#FAFAF8] px-3 py-4 text-center flex flex-col items-center justify-center gap-1.5 my-auto"
                  >
                    <Loader2
                      className="w-4 h-4 text-[#087F5B] animate-spin shrink-0"
                      aria-hidden="true"
                    />
                    <p className="text-xs font-medium text-stone-500">
                      Đang tải hội thoại...
                    </p>
                  </div>
                ) : conversations.length === 0 ? (
                  <div
                    id="ai-recent-empty-state"
                    className="rounded-xl border border-dashed border-stone-200/90 bg-[#FAFAF8] px-3 py-4 text-center flex flex-col items-center justify-center gap-1.5 my-auto"
                  >
                    <MessageSquareText
                      className="w-4 h-4 text-stone-400 shrink-0"
                      aria-hidden="true"
                    />
                    <p className="text-xs font-medium text-stone-500">
                      {conversationsError || 'Chưa có hội thoại nào'}
                    </p>
                  </div>
                ) : (
                  <div
                    id="ai-recent-conversations-list"
                    className="flex-1 overflow-y-auto space-y-1.5 pr-0.5 max-h-[220px] lg:max-h-[calc(100dvh-430px)]"
                  >
                    {conversations.map((conv) => {
                      const isActive = conv.id === activeConversationId
                      return (
                        <div
                          key={conv.id}
                          id={`recent-conv-item-${conv.id}`}
                          className={`group flex items-start justify-between gap-1.5 p-2.5 rounded-xl border transition-colors ${
                            isActive
                              ? 'bg-[#E3F5EA] border-[#B2E2C4] text-[#063D2C]'
                              : 'bg-white border-stone-200/70 hover:bg-[#F5FBF7] hover:border-[#CBEAD5] text-stone-800'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => void handleSelectConversation(conv)}
                            className="flex-1 flex items-start gap-2 text-left min-w-0 cursor-pointer focus-visible:outline-none"
                          >
                            {conv.cropSlug ? (
                              <CropCatalogIcon
                                slug={conv.cropSlug}
                                className="w-5 h-5 shrink-0 mt-0.5"
                              />
                            ) : (
                              <Sprout
                                className="w-4 h-4 text-[#087F5B] shrink-0 mt-0.5"
                                aria-hidden="true"
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold leading-snug truncate">
                                {conv.title}
                              </p>
                              <p className="text-[11px] text-stone-500 truncate mt-0.5">
                                {conv.cropName} • {conv.updatedAtLabel}
                              </p>
                            </div>
                          </button>

                          <button
                            id={`delete-conv-btn-${conv.id}`}
                            type="button"
                            disabled={deletingConvId === conv.id}
                            onClick={() => void handleDeleteConversation(conv.id)}
                            aria-label={`Xóa hội thoại ${conv.title}`}
                            title="Xóa hội thoại này"
                            className="p-1 rounded-lg text-stone-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-50 transition-colors cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      )
                    })}

                    {isPersistentUser && hasMoreConversations && (
                      <button
                        id="load-more-conversations-btn"
                        type="button"
                        disabled={isLoadingMoreConversations}
                        onClick={() => void handleLoadMoreConversations()}
                        className="w-full py-1.5 px-2.5 rounded-lg text-xs font-semibold text-[#087F5B] bg-[#F4FAF6] hover:bg-[#E9F7EE] border border-[#CBEAD5] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {isLoadingMoreConversations
                          ? 'Đang tải thêm...'
                          : 'Tải thêm hội thoại'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* 5. Bottom Action: "Về Thư viện cây trồng" */}
            <div className="mt-auto pt-3 border-t border-stone-200/80 shrink-0">
              <Link
                id="back-to-library-link"
                to="/farming-solutions"
                className="w-full inline-flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-[#063D2C] bg-[#F9FAF8] hover:bg-[#E9F7EE] border border-stone-200/90 hover:border-[#CBEAD5] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B]"
              >
                <span className="inline-flex items-center gap-2">
                  <BookOpen
                    className="w-4 h-4 text-[#087F5B] shrink-0"
                    aria-hidden="true"
                  />
                  <span>Về Thư viện cây trồng</span>
                </span>
                <ArrowRight
                  className="w-4 h-4 text-stone-500 shrink-0"
                  aria-hidden="true"
                />
              </Link>
            </div>
          </aside>

          {/* =================================================================
              RIGHT CHAT WORKSPACE (Occupies all remaining space, pure #FFFFFF background)
              - Requirement #4: Top context header bar is HIDDEN on Welcome Screen (!hasConversation)
                and ONLY displayed once a conversation has messages (hasConversation).
              - Requirement #2: Welcome Screen Mascot has NO circular border and is centered with heading.
              ================================================================= */}
          <section
            id="ai-chat-workspace"
            aria-labelledby="chat-workspace-heading"
            className="flex-1 min-w-0 rounded-2xl border border-stone-200/90 bg-white shadow-2xs flex flex-col min-h-[480px] lg:min-h-[calc(100dvh-136px)] 2xl:min-h-[calc(100dvh-144px)]"
          >
            {/* Top Context Bar — ONLY rendered when hasConversation is true (Requirement #4) */}
            {hasConversation && (
              <div
                id="chat-active-context-bar"
                className="px-4 py-3 sm:px-6 border-b border-stone-100 flex items-center justify-between flex-wrap gap-2"
              >
                <div className="flex items-center flex-wrap gap-2">
                  <span
                    id="chat-chip-crop"
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#F4FAF6] text-[#063D2C] border border-[#CBEAD5]"
                  >
                    {selectedCrop ? (
                      <CropCatalogIcon
                        slug={selectedCrop.slug}
                        className="w-4 h-4 shrink-0"
                      />
                    ) : (
                      <Sprout
                        className="w-3.5 h-3.5 text-[#087F5B] shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    <span>
                      Cây:{' '}
                      <strong>
                        {selectedCrop
                          ? selectedCrop.name
                          : DEFAULT_GENERAL_CROP_NAME}
                      </strong>
                    </span>
                  </span>

                  {activeTopicObj && (
                    <span
                      id="chat-chip-topic"
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#F4FAF6] text-[#063D2C] border border-[#CBEAD5]"
                    >
                      <Layers
                        className="w-3.5 h-3.5 text-[#087F5B] shrink-0"
                        aria-hidden="true"
                      />
                      <span>
                        Chủ đề: <strong>{activeTopicObj.label}</strong>
                      </span>
                    </span>
                  )}
                </div>

                {activeConversationId && (
                  <button
                    id="clear-conversation-btn"
                    type="button"
                    onClick={() =>
                      handleDeleteConversation(activeConversationId)
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-stone-600 hover:text-red-700 bg-stone-100 hover:bg-red-50 border border-stone-200/90 hover:border-red-200 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B]"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Xóa hội thoại</span>
                  </button>
                )}
              </div>
            )}

            {/* Main Chat Body: Welcome Screen (when !hasConversation) OR Scrollable Conversation Stream */}
            {!hasConversation ? (
              <div
                id="ai-welcome-screen"
                className="flex-1 flex flex-col items-center justify-center px-4 sm:px-8 py-6"
              >
                <div
                  id="ai-welcome-greeting-block"
                  className="text-center max-w-[620px] mx-auto space-y-2.5"
                >
                  {/* Mascot WITHOUT circular border, +18-20% size, optically centered above heading (Task 018 Requirement #1) */}
                  <div
                    id="ai-welcome-mascot-box"
                    className="w-36 h-32 sm:w-44 sm:h-36 mx-auto flex items-center justify-center"
                  >
                    <img
                      src="/images/farming/ai-mascot-left.webp"
                      alt="Linh vật Meka AI"
                      className="w-full h-full object-contain translate-x-[6%]"
                    />
                  </div>

                  <h2
                    id="chat-workspace-heading"
                    className="font-heading font-extrabold text-xl sm:text-2xl md:text-[28px] text-stone-900 tracking-tight"
                  >
                    Hôm nay bạn muốn{' '}
                    <span className="text-[#087F5B]">tìm hiểu</span> điều gì?
                  </h2>

                  <p
                    id="ai-initial-greeting"
                    className="text-xs sm:text-sm text-stone-600 leading-relaxed"
                  >
                    Hỏi Meka AI về cây trồng, kỹ thuật canh tác, sâu bệnh, dinh
                    dưỡng hoặc thu hoạch.
                  </p>

                  {/* Subtle Context Pill inside Welcome Screen when a crop is selected */}
                  {selectedCrop && (
                    <div className="pt-1 flex items-center justify-center flex-wrap gap-2">
                      <span
                        id="welcome-context-crop-pill"
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#F2FAF5] text-[#063D2C] border border-[#CBEAD5]"
                      >
                        <CropCatalogIcon
                          slug={selectedCrop.slug}
                          className="w-4 h-4 shrink-0"
                        />
                        <span>
                          Đang chọn: <strong>{selectedCrop.name}</strong>
                          {activeTopicObj && (
                            <>
                              {' '}
                              • <strong>{activeTopicObj.label}</strong>
                            </>
                          )}
                        </span>
                      </span>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div
                id="ai-chat-stream"
                role="log"
                aria-live="polite"
                aria-label="Nội dung cuộc trò chuyện với Meka AI"
                className="flex-1 p-4 sm:p-6 space-y-4 overflow-y-auto max-h-[60vh] lg:max-h-[calc(100dvh-290px)]"
              >
                <h2 id="chat-workspace-heading" className="sr-only">
                  Trò chuyện với Meka AI
                </h2>

                {/* Session Greeting in Active Chat Stream */}
                <div className="flex items-start gap-2.5 max-w-2xl">
                  <div className="w-9 h-9 flex items-center justify-center shrink-0">
                    <img
                      src="/images/farming/ai-mascot-left.webp"
                      alt=""
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="rounded-2xl rounded-tl-xs border border-stone-200 bg-white px-3.5 py-2.5 text-xs sm:text-sm text-stone-700 leading-relaxed">
                    Xin chào! Tôi là <strong>Meka AI</strong>, trợ lý canh tác
                    của MEKAGREEN.
                  </div>
                </div>

                {isLoadingMessages && (
                  <div
                    id="ai-loading-messages-status"
                    role="status"
                    className="flex items-center gap-2 text-xs sm:text-sm text-stone-600 px-3 py-2"
                  >
                    <Loader2
                      className="w-4 h-4 text-[#087F5B] animate-spin shrink-0"
                      aria-hidden="true"
                    />
                    <span>Đang tải nội dung hội thoại đã lưu...</span>
                  </div>
                )}

                {/* Real Conversation Turns */}
                {turns.map((turn) => (
                  <div key={turn.id} className="space-y-3">
                    {/* User Message Bubble */}
                    <div className="flex items-start justify-end gap-2.5">
                      <div className="max-w-2xl rounded-2xl rounded-tr-xs bg-[#E9F7EE] border border-[#CBEAD5] px-4 py-3 text-xs sm:text-sm text-stone-900 space-y-1">
                        <div className="flex items-center flex-wrap gap-1.5 text-[11px] font-semibold text-[#087F5B]">
                          {turn.cropSlug ? (
                            <CropCatalogIcon
                              slug={turn.cropSlug}
                              className="w-4 h-4 shrink-0"
                            />
                          ) : (
                            <Sprout
                              className="w-3.5 h-3.5 text-[#087F5B] shrink-0"
                              aria-hidden="true"
                            />
                          )}
                          <span>{turn.cropName}</span>
                          <span>•</span>
                          <span>{turn.topicLabel}</span>
                          {turn.attachedImageName && (
                            <>
                              <span>•</span>
                              <span>Ảnh: {turn.attachedImageName}</span>
                            </>
                          )}
                        </div>
                        <p className="leading-relaxed">{turn.question}</p>
                        <div className="text-[10px] text-stone-500 text-right">
                          {turn.createdAt}
                        </div>
                      </div>

                      <div
                        className="w-8 h-8 rounded-full bg-[#13794B] text-white flex items-center justify-center shrink-0"
                        aria-hidden="true"
                      >
                        <UserIcon className="w-4 h-4" />
                      </div>
                    </div>

                    {/* Meka AI Response / Loading / Honest Unavailable Error */}
                    <div className="flex items-start gap-2.5 max-w-2xl">
                      <div className="w-8 h-8 rounded-full bg-[#E9F7EE] border border-[#CBEAD5] flex items-center justify-center shrink-0 p-1">
                        <Bot
                          className="w-4 h-4 text-[#087F5B]"
                          aria-hidden="true"
                        />
                      </div>

                      {turn.status === 'loading' && (
                        <div
                          role="status"
                          className="rounded-2xl rounded-tl-xs border border-stone-200 bg-white px-4 py-3 text-xs sm:text-sm text-stone-600 inline-flex items-center gap-2"
                        >
                          <Loader2
                            className="w-4 h-4 text-[#087F5B] animate-spin shrink-0"
                            aria-hidden="true"
                          />
                          <span>Đang gửi câu hỏi tới Meka AI...</span>
                        </div>
                      )}

                      {(turn.status === 'unavailable' ||
                        turn.status === 'error') && (
                        <div
                          role="alert"
                          className="rounded-2xl rounded-tl-xs border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs sm:text-sm text-amber-950 space-y-2.5"
                        >
                          <div className="flex items-start gap-2">
                            <AlertCircle
                              className="w-4 h-4 text-amber-700 shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                            <p className="font-semibold leading-relaxed">
                              {turn.errorMessage ||
                                'Meka AI hiện chưa thể trả lời. Vui lòng thử lại sau.'}
                            </p>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isAnyTurnLoading}
                              onClick={() => handleRetryTurn(turn)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-amber-900 bg-white hover:bg-amber-100/80 border border-amber-300 transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <RotateCcw
                                className="w-3.5 h-3.5"
                                aria-hidden="true"
                              />
                              <span>Thử lại</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {turn.status === 'success' && turn.response && (
                        <div className="rounded-2xl rounded-tl-xs border border-stone-200 bg-white px-4 py-3.5 text-xs sm:text-sm text-stone-800 space-y-3 leading-relaxed">
                          <p className="font-medium text-stone-900">
                            {turn.response.summary}
                          </p>

                          {turn.response.observedContext &&
                            turn.response.observedContext.length > 0 && (
                              <div className="space-y-1">
                                <p className="font-bold text-xs text-[#063D2C]">
                                  Dấu hiệu ghi nhận sơ bộ:
                                </p>
                                <ul className="list-disc pl-5 space-y-1">
                                  {turn.response.observedContext.map((item) => (
                                    <li key={item}>{item}</li>
                                  ))}
                                </ul>
                              </div>
                            )}

                          {turn.response.careRecommendations?.length > 0 && (
                            <div className="space-y-1">
                              <p className="font-bold text-xs text-[#063D2C]">
                                Hướng dẫn chăm sóc tham khảo:
                              </p>
                              <ul className="list-disc pl-5 space-y-1">
                                {turn.response.careRecommendations.map(
                                  (item) => (
                                    <li key={item}>{item}</li>
                                  )
                                )}
                              </ul>
                            </div>
                          )}

                          {turn.response.preventionMeasures &&
                            turn.response.preventionMeasures.length > 0 && (
                              <div className="space-y-1">
                                <p className="font-bold text-xs text-[#063D2C]">
                                  Biện pháp phòng ngừa:
                                </p>
                                <ul className="list-disc pl-5 space-y-1">
                                  {turn.response.preventionMeasures.map(
                                    (item) => (
                                      <li key={item}>{item}</li>
                                    )
                                  )}
                                </ul>
                              </div>
                            )}

                          {turn.response.sources &&
                            turn.response.sources.length > 0 && (
                              <div className="space-y-1 border-t border-stone-200 pt-2">
                                <p className="font-bold text-xs text-[#063D2C]">
                                  Tài liệu tham chiếu của hồ sơ cây (để đối chiếu):
                                </p>
                                <p className="text-[11px] text-stone-500">
                                  Câu trả lời do Meka AI tổng hợp tham khảo từ hồ sơ cây trồng; vui lòng đối chiếu trực tiếp tài liệu gốc khi áp dụng thực tế.
                                </p>
                                <ul className="space-y-1 text-xs text-stone-700">
                                  {turn.response.sources.map((src) => {
                                    const sourceUrl = (src as { url?: string }).url
                                    return (
                                      <li key={src.id}>
                                        {sourceUrl ? (
                                          <a
                                            href={sourceUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="font-semibold text-[#087F5B] hover:underline"
                                          >
                                            {src.title}
                                          </a>
                                        ) : (
                                          <span className="font-semibold">
                                            {src.title}
                                          </span>
                                        )}{' '}
                                        — {src.organization}
                                        {src.legalDecisionNo
                                          ? ` (${src.legalDecisionNo})`
                                          : ''}
                                      </li>
                                    )
                                  })}
                                </ul>
                              </div>
                            )}

                          {(turn.response.safetyDisclaimer ||
                            turn.attachedImageName) && (
                            <div
                              data-testid="ai-safety-disclaimer"
                              className="rounded-xl bg-[#E9F7EE] border border-[#CBEAD5] px-3.5 py-2.5 text-xs text-[#063D2C]"
                            >
                              <strong>Lưu ý:</strong>{' '}
                              {(
                                turn.response.safetyDisclaimer ||
                                IMAGE_UNCERTAINTY_FALLBACK_NOTE
                              )
                                .replace(/^(?:(?:lưu\s*ý|chú\s*ý)\s*[:：-]\s*)+/i, '')
                                .trim()}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {isPersistentUser && activeConversation?.hasMoreMessages && (
                  <div className="flex justify-center pt-1">
                    <button
                      id="load-more-messages-btn"
                      type="button"
                      disabled={isLoadingMoreMessages}
                      onClick={() => void handleLoadMoreMessages()}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-[#087F5B] bg-[#F4FAF6] hover:bg-[#E9F7EE] border border-[#CBEAD5] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {isLoadingMoreMessages
                        ? 'Đang tải thêm tin nhắn...'
                        : 'Tải thêm tin nhắn'}
                    </button>
                  </div>
                )}

                <div ref={chatEndRef} />
              </div>
            )}

            {/* Bottom Input Composer (Always anchored cleanly at bottom of Chat frame) */}
            <div
              id="ai-chat-composer-wrapper"
              className="mt-auto px-4 pt-2.5 pb-4 sm:px-6 sm:pt-3 sm:pb-5 bg-white rounded-b-2xl shrink-0"
            >
              <div className="max-w-[680px] mx-auto space-y-2.5">
                {/* Optional single row of 4 topic chips directly above input bar on Welcome Screen (none pre-selected) */}
                {!hasConversation && (
                  <div
                    id="ai-welcome-suggestions"
                    role="group"
                    aria-label="Gợi ý chủ đề tìm hiểu nhanh"
                    className="flex flex-wrap items-center justify-center gap-2 pb-0.5"
                  >
                    {WELCOME_SUGGESTION_CARDS.map((card) => {
                      const CardIcon = card.icon
                      const isSelected = selectedTopic === card.topicKey

                      return (
                        <button
                          key={card.id}
                          id={`ai-suggestion-card-${card.id}`}
                          type="button"
                          title={card.description}
                          onClick={() => handleSelectSuggestionCard(card)}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B] ${
                            isSelected
                              ? 'bg-[#E9F7EE] border-[#087F5B] text-[#063D2C]'
                              : 'bg-white border-stone-200/90 text-stone-700 hover:border-[#087F5B]/60 hover:bg-[#F7FBF8] hover:text-[#063D2C]'
                          }`}
                        >
                          <CardIcon
                            className="w-3.5 h-3.5 text-[#087F5B] shrink-0"
                            aria-hidden="true"
                          />
                          <span>{card.title}</span>
                        </button>
                      )
                    })}
                  </div>
                )}
                {/* Validation Error Alert */}
                {validationError && (
                  <div
                    id="ai-chat-validation-error"
                    role="alert"
                    className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs font-medium text-amber-900"
                  >
                    <AlertCircle
                      className="w-4 h-4 text-amber-700 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{validationError}</span>
                  </div>
                )}

                {/* Image Encoding Loading Indicator */}
                {isReadingImage && (
                  <div
                    id="ai-image-reading-status"
                    role="status"
                    className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#F7FBF8] border border-[#CBEAD5] text-xs text-[#063D2C]"
                  >
                    <Loader2
                      className="w-3.5 h-3.5 text-[#087F5B] animate-spin shrink-0"
                      aria-hidden="true"
                    />
                    <span>Đang xử lý ảnh đính kèm...</span>
                  </div>
                )}

                {/* Validated Crop Image Preview Box */}
                {attachedImage && !isReadingImage && (
                  <div
                    id="ai-image-preview-box"
                    className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[#F7FBF8] border border-[#CBEAD5]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={attachedImage.previewUrl}
                        alt={attachedImage.name}
                        className="w-11 h-11 rounded-lg object-cover border border-stone-200 shrink-0 bg-white"
                      />
                      <div className="min-w-0">
                        <p
                          id="ai-image-preview-name"
                          className="text-xs font-bold text-[#063D2C] truncate"
                        >
                          {attachedImage.name}
                        </p>
                        <p className="text-[11px] text-stone-500">
                          {attachedImage.sizeLabel} • Sẽ gửi kèm để Meka AI nhận
                          định sơ bộ (tối đa 4 MB)
                        </p>
                      </div>
                    </div>

                    <button
                      id="ai-remove-image-btn"
                      type="button"
                      onClick={handleRemoveImage}
                      aria-label="Xóa ảnh đã chọn"
                      className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-stone-500 hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B]"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                )}

                {/* Input Bar */}
                <form
                  onSubmit={handleSubmitQuestion}
                  className="flex items-center gap-2 p-1.5 pl-2.5 rounded-full bg-white border border-stone-300 shadow-2xs focus-within:border-[#087F5B] focus-within:ring-2 focus-within:ring-[#087F5B]/20 transition-all"
                >
                  <input
                    ref={fileInputRef}
                    id="ai-image-upload-input"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleImageChange}
                    className="hidden"
                  />

                  <button
                    id="ai-attach-image-btn"
                    type="button"
                    disabled={isReadingImage || isAnyTurnLoading}
                    onClick={() => fileInputRef.current?.click()}
                    aria-label="Đính kèm ảnh lá hoặc trái cây trồng (JPG, PNG, WebP, tối đa 4 MB)"
                    title="Đính kèm ảnh cây trồng (JPG, PNG, WebP, tối đa 4 MB)"
                    className="w-9 h-9 rounded-full inline-flex items-center justify-center text-[#087F5B] hover:bg-[#E9F7EE] disabled:opacity-50 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B]"
                  >
                    <ImagePlus className="w-4 h-4" aria-hidden="true" />
                  </button>

                  <label htmlFor="ai-chat-input" className="sr-only">
                    Nhập câu hỏi kỹ thuật canh tác
                  </label>
                  <input
                    ref={inputRef}
                    id="ai-chat-input"
                    type="text"
                    value={questionInput}
                    onChange={(e) => {
                      setQuestionInput(e.target.value)
                      if (validationError) setValidationError(null)
                    }}
                    placeholder={
                      selectedCrop
                        ? `Nhập câu hỏi của bạn về cây ${selectedCrop.name}, ví dụ: Lá bị vàng là do đâu?`
                        : 'Nhập câu hỏi chung về cây trồng Nam Bộ hoặc đính kèm ảnh lá/trái...'
                    }
                    className="flex-1 min-w-0 py-1.5 px-1 text-xs sm:text-sm text-stone-900 bg-transparent placeholder:text-stone-400 focus:outline-none"
                  />

                  <button
                    id="ai-chat-send-btn"
                    type="submit"
                    disabled={authLoading || isAnyTurnLoading || isReadingImage || isLoadingMessages}
                    aria-label="Gửi câu hỏi"
                    className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#13794B] hover:bg-[#0E623C] disabled:opacity-50 text-white inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B] focus-visible:ring-offset-1"
                  >
                    <Send className="w-4 h-4" aria-hidden="true" />
                  </button>
                </form>

                <p className="text-[11px] text-stone-500 text-center px-2">
                  Thông tin tư vấn mang tính tham khảo. Với vấn đề nghiêm trọng,
                  bạn nên tham khảo thêm cán bộ kỹ thuật nông nghiệp tại địa
                  phương.
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}

export default FarmingAiPage
