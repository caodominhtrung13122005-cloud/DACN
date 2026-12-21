/**
 * Pure UI/UX helpers for Meka AI (GĐ8.5a):
 * 1. `buildSuggestedPrompts`: context-aware single-crop quick suggestions strictly limited to
 *    the 10 published MySQL crops and Dry-Run verified topics (salinity, harvest, soil/pH, personal farm profile).
 * 2. `classifyMekaAiError`: friendly Vietnamese 5-category error classifier with client cooldown rules
 *    and technical-detail redaction.
 */

export type MekaAiUserRole = 'GUEST' | 'FARMER' | 'BUYER'

export const PUBLISHED_CROP_NAMES = [
  'Bưởi da xanh',
  'Thanh long',
  'Sầu riêng',
  'Chôm chôm',
  'Lúa nước',
  'Cam sành',
  'Mít Thái',
  'Dừa xiêm',
  'Xoài',
  'Nhãn',
] as const

export type PublishedCropName = (typeof PUBLISHED_CROP_NAMES)[number]

function normalizeVietnameseAscii(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

const PUBLISHED_CROP_LOOKUP: Array<{ canonical: PublishedCropName; ascii: string }> =
  PUBLISHED_CROP_NAMES.map((canonical) => ({
    canonical,
    ascii: normalizeVietnameseAscii(canonical),
  }))

/**
 * Resolve a free-form crop or season label (e.g. "Bưởi da xanh", "Vụ Thanh Long Xuân 2027")
 * strictly to one of the 10 published MySQL crops; returns `null` for generic/unpublished names.
 */
export function resolvePublishedCropName(raw?: string | null): PublishedCropName | null {
  if (!raw) return null
  const normalized = normalizeVietnameseAscii(raw)
  if (!normalized || normalized === 'cay trong nam bo') {
    return null
  }

  for (const entry of PUBLISHED_CROP_LOOKUP) {
    if (normalized === entry.ascii) {
      return entry.canonical
    }
  }

  // Word-boundary match for season titles containing a published crop name (longest first)
  for (const entry of PUBLISHED_CROP_LOOKUP) {
    const escaped = entry.ascii.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const re = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`)
    if (re.test(normalized)) {
      return entry.canonical
    }
  }

  return null
}

export interface ContextualSeasonInput {
  id: number
  production_area_id: number
  status?: string | null
  crop_name?: string | null
  crop?: { common_name?: string | null } | null
}

export interface ContextualAreaInput {
  id: number
  crop_name?: string | null
  current_season?: { crop_name?: string | null } | null
}

export interface ContextualDemandInput {
  id: number
  crop_name?: string | null
}

export interface ResolveContextualCropOptions {
  selectedSeasonId?: number | null
  selectedAreaId?: number | null
  selectedDemandId?: number | null
  seasons?: readonly ContextualSeasonInput[]
  areas?: readonly ContextualAreaInput[]
  demands?: readonly ContextualDemandInput[]
  pageCropName?: string | null
}

function resolveUniquePublishedCropFromSeasons(
  candidates: readonly ContextualSeasonInput[]
): PublishedCropName | null {
  if (candidates.length === 0) return null
  const uniquePublished = new Set<PublishedCropName>()

  for (const season of candidates) {
    const structuredCrop = season.crop?.common_name?.trim() || season.crop_name?.trim() || ''
    const matched = resolvePublishedCropName(structuredCrop)
    if (!matched) {
      // An active/planning season in this area belongs to an unknown or unpublished crop -> do not auto-pick
      return null
    }
    uniquePublished.add(matched)
    if (uniquePublished.size > 1) {
      // Multiple distinct crops in the same area -> keep generic role defaults
      return null
    }
  }

  return uniquePublished.size === 1 ? Array.from(uniquePublished)[0] : null
}

/**
 * Resolve the single published crop for suggested prompts strictly from structured fields
 * (NEVER guesses from display names like `area.name`, `season.season_name`, or `demand.title`).
 * Priority: Selected Season > Selected Area (active/harvesting seasons first, then planning;
 * strictly 1 unique published crop) > Selected Demand > Page Crop Context > null (role defaults).
 */
export function resolveContextualPublishedCropName({
  selectedSeasonId = null,
  selectedAreaId = null,
  selectedDemandId = null,
  seasons = [],
  areas = [],
  demands = [],
  pageCropName = null,
}: ResolveContextualCropOptions): PublishedCropName | null {
  // 1. Selected Season (highest priority; never falls through to area if explicitly chosen)
  if (selectedSeasonId !== null) {
    const season = seasons.find((s) => s.id === selectedSeasonId)
    if (!season) return null
    const structuredCrop = season.crop?.common_name?.trim() || season.crop_name?.trim() || ''
    return resolvePublishedCropName(structuredCrop)
  }

  // 2. Selected Area (infer strictly from active/harvesting -> planning seasons linked to this area)
  if (selectedAreaId !== null) {
    const areaSeasons = seasons.filter((s) => s.production_area_id === selectedAreaId)
    const activeOrHarvesting = areaSeasons.filter((s) => {
      const st = (s.status ?? '').toUpperCase()
      return st === 'ACTIVE' || st === 'HARVESTING'
    })
    if (activeOrHarvesting.length > 0) {
      return resolveUniquePublishedCropFromSeasons(activeOrHarvesting)
    }

    const planning = areaSeasons.filter((s) => (s.status ?? '').toUpperCase() === 'PLANNING')
    if (planning.length > 0) {
      return resolveUniquePublishedCropFromSeasons(planning)
    }

    // Only if API explicitly provides structured crop fields on the area object itself (never area.name)
    const area = areas.find((a) => a.id === selectedAreaId)
    const structuredAreaCrop =
      area?.crop_name?.trim() || area?.current_season?.crop_name?.trim() || ''
    return resolvePublishedCropName(structuredAreaCrop)
  }

  // 3. Selected Buyer Demand (structured crop_name only, never demand.title)
  if (selectedDemandId !== null) {
    const demand = demands.find((d) => d.id === selectedDemandId)
    return resolvePublishedCropName(demand?.crop_name)
  }

  // 4. Active crop page context when no Farmer/Buyer entity is selected
  return resolvePublishedCropName(pageCropName)
}

export interface SuggestedPromptOptions {
  role: MekaAiUserRole
  /** Crop name from selected Farmer season / active crop page context (if any). */
  selectedCropName?: string | null
}

// Guest-safe zero-quota greeting & capability discovery prompts (0 RAG, 0 Gemini)
const GUEST_DEFAULT_PROMPTS: readonly string[] = [
  'Xin chào Meka AI',
  'Meka AI làm được những gì?',
  'Cách sử dụng nhận diện sâu bệnh bằng ảnh?',
]

const FARMER_DEFAULT_PROMPTS: readonly string[] = [
  'Tổng diện tích và danh sách các vùng trồng của tôi?',
  'Ngưỡng chịu mặn nước tưới của sầu riêng là bao nhiêu?',
  'Thanh long sau nở hoa bao nhiêu ngày thu hoạch và lưu ý gì khi cắt trái?',
  'Đất phèn và ngập úng mùa mưa ở ĐBSCL cần xử lý thoát nước thế nào?',
]

const BUYER_DEFAULT_PROMPTS: readonly string[] = [
  'Tiêu chuẩn thu hoạch và đóng gói thanh long cần lưu ý gì?',
  'Độ già thu hoạch xoài Cát Hòa Lộc và cách cắt cuống đóng gói ra sao?',
  'Thu hoạch sầu riêng cần lưu ý gì để giữ chất lượng trái?',
]

/**
 * Build 3–4 context-aware quick-question chips for an empty chat state.
 * - Each chip references AT MOST ONE crop (strictly within the 10 published crops).
 * - Avoids market prices, pesticide dosages, and deep pest protocols where RAG coverage is thin.
 */
export function buildSuggestedPrompts({
  role,
  selectedCropName,
}: SuggestedPromptOptions): string[] {
  // Guests only receive zero-quota greeting & feature discovery prompts (RAG & image analysis require login)
  if (role === 'GUEST') {
    return [...GUEST_DEFAULT_PROMPTS]
  }

  const matchedCrop = resolvePublishedCropName(selectedCropName)

  if (matchedCrop) {
    const cropPrompts: string[] = [
      `Ngưỡng chịu mặn nước tưới của ${matchedCrop} là bao nhiêu?`,
      matchedCrop === 'Lúa nước'
        ? 'Lúa nước ĐBSCL áp dụng tưới ướt khô xen kẽ AWD ở giai đoạn nào?'
        : `Khi nào thu hoạch ${matchedCrop} và cần lưu ý gì?`,
      `Điều kiện đất và độ pH phù hợp cho ${matchedCrop} tại Nam Bộ?`,
    ]

    if (role === 'FARMER') {
      cropPrompts.push('Tổng diện tích và danh sách các vùng trồng của tôi?')
    }

    return cropPrompts
  }

  if (role === 'FARMER') {
    return [...FARMER_DEFAULT_PROMPTS]
  }
  return [...BUYER_DEFAULT_PROMPTS]
}

export type ClassifiedErrorCategory =
  | 'AUTH_REQUIRED'
  | 'DAILY_LIMIT'
  | 'OVERLOADED'
  | 'RATE_LIMITED'
  | 'TIMEOUT'
  | 'NETWORK'
  | 'OTHER'

export interface ClassifyErrorInput {
  errorCode?: string | null
  statusCode?: number
  message?: string | null
  retryAllowed?: boolean
  retryAfterSeconds?: number | null
}

export interface ClassifiedMekaAiError {
  category: ClassifiedErrorCategory
  message: string
  tone: 'notice' | 'error'
  retryAllowed: boolean
  cooldownSeconds: number
}

const TECHNICAL_LEAK_REGEX =
  /HTTP\s*[45]\d\d|ECONNABORTED|ERR_NETWORK|ERR_CANCELED|AxiosError|SQLSTATE|stack|exception|OPENAI_API_KEY|gemini-|quota|\b50[0234]\b|\b429\b/i

function sanitizeClientMessage(raw: string | null | undefined, fallback: string): string {
  const trimmed = typeof raw === 'string' ? raw.trim() : ''
  if (!trimmed || TECHNICAL_LEAK_REGEX.test(trimmed)) {
    return fallback
  }
  return trimmed
}

function clampCooldown(seconds: number | null | undefined, fallbackSeconds: number): number {
  if (typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0) {
    return Math.min(Math.ceil(seconds), 60)
  }
  return fallbackSeconds
}

export const DAILY_LIMIT_FRONTEND_MESSAGE =
  'Meka AI hôm nay đã hết lượt hỏi. Bạn vui lòng quay lại vào ngày mai; trong lúc chờ vẫn có thể dùng Giải pháp canh tác và Công cụ nông vụ bình thường.'

/**
 * Classify Meka AI request failures into 5 clear user-friendly Vietnamese groups
 * with GĐ8.2.2b cooldown discipline (503/429 RPM -> retry_after or 10s fallback;
 * DAILY_LIMIT_REACHED -> locked with clear "hôm nay đã hết lượt hỏi"; NETWORK -> 0s).
 */
export function classifyMekaAiError(input: ClassifyErrorInput): ClassifiedMekaAiError {
  const code = (input.errorCode ?? '').toUpperCase().trim()
  const status = input.statusCode
  const rawMsg = input.message ?? ''

  // 0. Authentication required (Guest attempting image recognition or RAG/AI consultation)
  if (
    status === 401 ||
    code === 'AUTH_REQUIRED' ||
    code === 'AUTH_REQUIRED_IMAGE' ||
    code === 'AUTH_REQUIRED_AI'
  ) {
    return {
      category: 'AUTH_REQUIRED',
      message: sanitizeClientMessage(
        rawMsg,
        'Vui lòng đăng nhập tài khoản MEKAGREEN để sử dụng tư vấn kỹ thuật canh tác và nhận diện sâu bệnh bằng hình ảnh.'
      ),
      tone: 'notice',
      retryAllowed: false,
      cooldownSeconds: 0,
    }
  }

  // 1. Daily quota limit exhausted -> lock retry completely (never surface backend "miễn phí" wording)
  if (
    code === 'DAILY_LIMIT_REACHED' ||
    (status === 429 && input.retryAllowed === false)
  ) {
    const hasFreeTierWording = /miễn phí/i.test(rawMsg)
    const safeMsg = hasFreeTierWording
      ? DAILY_LIMIT_FRONTEND_MESSAGE
      : sanitizeClientMessage(rawMsg, DAILY_LIMIT_FRONTEND_MESSAGE)
    const finalMsg = /hết lượt/i.test(safeMsg)
      ? safeMsg
      : `Meka AI hôm nay đã hết lượt hỏi. ${safeMsg}`
    return {
      category: 'DAILY_LIMIT',
      message: finalMsg,
      tone: 'notice',
      retryAllowed: false,
      cooldownSeconds: 0,
    }
  }

  // 2. Service overloaded (503) -> bounded cooldown (retry_after or 10s fallback)
  if (code === 'OVERLOADED' || status === 503) {
    return {
      category: 'OVERLOADED',
      message: sanitizeClientMessage(
        rawMsg,
        'Meka AI hiện đang tạm bận do lượng truy cập tăng cao. Vui lòng chờ vài giây rồi bấm Thử lại.'
      ),
      tone: 'notice',
      retryAllowed: input.retryAllowed ?? true,
      cooldownSeconds: clampCooldown(input.retryAfterSeconds, 10),
    }
  }

  // 3. Per-minute rate limit (429 RPM) -> bounded cooldown (retry_after or 10s fallback)
  if (code === 'RATE_LIMITED' || status === 429) {
    return {
      category: 'RATE_LIMITED',
      message: sanitizeClientMessage(
        rawMsg,
        'Meka AI đang có nhiều lượt hỏi cùng lúc. Vui lòng chờ một lát rồi bấm Thử lại.'
      ),
      tone: 'notice',
      retryAllowed: input.retryAllowed ?? true,
      cooldownSeconds: clampCooldown(input.retryAfterSeconds, 10),
    }
  }

  // 4. Gateway / client timeout (504)
  if (code === 'TIMEOUT' || status === 504) {
    return {
      category: 'TIMEOUT',
      message: sanitizeClientMessage(
        rawMsg,
        'Meka AI phản hồi lâu hơn bình thường. Bạn có thể bấm Thử lại để hỏi lại ngay.'
      ),
      tone: 'notice',
      retryAllowed: input.retryAllowed ?? true,
      cooldownSeconds: clampCooldown(input.retryAfterSeconds, 0),
    }
  }

  // 5. Network / offline error -> 0s cooldown so user can retry immediately when back online
  if (code === 'NETWORK_ERROR' || /network error|failed to fetch|kết nối/i.test(rawMsg)) {
    return {
      category: 'NETWORK',
      message: sanitizeClientMessage(
        rawMsg,
        'Không thể kết nối tới Meka AI lúc này. Vui lòng kiểm tra đường truyền mạng rồi bấm Thử lại.'
      ),
      tone: 'error',
      retryAllowed: true,
      cooldownSeconds: 0,
    }
  }

  // 6. Other unexpected errors -> friendly Vietnamese without leaking technical codes
  return {
    category: 'OTHER',
    message: sanitizeClientMessage(
      rawMsg,
      'Meka AI hiện đang tạm gián đoạn. Vui lòng bấm Thử lại sau giây lát.'
    ),
    tone: 'error',
    retryAllowed: input.retryAllowed ?? true,
    cooldownSeconds: clampCooldown(input.retryAfterSeconds, 0),
  }
}

export interface AvatarGroupItem {
  role: 'user' | 'assistant'
}

/**
 * Decide whether the message at `index` should render the decorative MekaAiAvatar.
 * - User messages (including "Đã dừng" user bubbles) NEVER show a bot avatar.
 * - Assistant messages show the avatar ONLY when starting a bot-side group
 *   (first message or immediately preceded by a user message); consecutive assistant
 *   messages render an alignment spacer instead.
 */
export function shouldShowBotAvatarAt(
  messages: readonly AvatarGroupItem[],
  index: number
): boolean {
  const current = messages[index]
  if (!current || current.role !== 'assistant') return false
  if (index === 0) return true
  return messages[index - 1]?.role !== 'assistant'
}

/**
 * Decide whether a trailing bot-side item (loading 3-dot bubble or status/error notice)
 * should render the MekaAiAvatar or an alignment spacer.
 */
export function shouldShowBotAvatarForTrailing(
  messages: readonly AvatarGroupItem[],
  precedingBotItemVisible = false
): boolean {
  if (precedingBotItemVisible) return false
  const last = messages[messages.length - 1]
  if (!last) return true
  return last.role !== 'assistant'
}

export interface GuestHistoryMessageLike {
  role: 'user' | 'assistant'
  text: string
  stopped?: boolean
}

export interface GuestHistoryTurn {
  question: string
  summary: string
}

/**
 * Sequentially pair completed user/assistant turns for guest conversation history.
 * Unlike rigid `i += 2` indexing, a stopped or failed user bubble without a bot reply
 * will never misalign or drop subsequent completed turns.
 */
export function buildGuestConversationHistory(
  messages: readonly GuestHistoryMessageLike[],
  maxTurns = 6
): GuestHistoryTurn[] {
  const turns: GuestHistoryTurn[] = []
  let pendingUserText: string | null = null

  for (const msg of messages) {
    if (msg.role === 'user') {
      if (msg.stopped) {
        pendingUserText = null
        continue
      }
      const trimmed = msg.text.trim()
      pendingUserText = trimmed !== '' ? trimmed : null
      continue
    }

    if (msg.role === 'assistant' && pendingUserText !== null) {
      const trimmedSummary = msg.text.trim()
      if (trimmedSummary !== '') {
        turns.push({
          question: pendingUserText,
          summary: trimmedSummary,
        })
      }
      pendingUserText = null
    }
  }

  return maxTurns > 0 ? turns.slice(-maxTurns) : []
}
