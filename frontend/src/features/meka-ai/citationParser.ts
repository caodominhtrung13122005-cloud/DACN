/**
 * Pure, dependency-free inline citation parser & message-wide numbering engine for Meka AI (GĐ8.4).
 *
 * Design guarantees:
 * - Recognizes `[E1]`, `[E2]`, adjacent `[E1][E3]`, grouped `[E1, E3]` / `[E1, E2, E3]` (case-insensitive).
 * - Maps evidence tokens (`E1`, `E2`, ...) to verified `sources[]` via `source.evidenceIds` (preferred),
 *   direct `source.id` match, or safe legacy fallback for saved DB messages lacking `evidenceIds`.
 * - Strips invalid / unmapped `[E9]` tokens cleanly (no raw `[E#]` ever leaks into UI, no stray spaces).
 * - Strips dangling incomplete trailing tokens like `[E` or `[E1` during streaming so UI never flickers.
 * - Preserves all surrounding Markdown syntax (bold, lists, line breaks, inline/fenced code untouched).
 */

export type SourceContentVerificationStatus =
  | 'verified_original'
  | 'partially_verified'
  | 'unverified_reference'

export interface CitationSourceLike {
  id: string
  title: string
  organization?: string
  legalDecisionNo?: string
  url?: string
  sectionRef?: string
  evidenceIds?: string[]
  contentVerificationStatus?: SourceContentVerificationStatus
}

export interface SourceVerificationDisplayMeta {
  status: SourceContentVerificationStatus
  label: string
  tone: 'verified' | 'partial' | 'neutral'
}

/**
 * Resolve honest, user-facing verification status label for a reference source card (GĐ8.10-2a).
 * Legacy persisted messages without `contentVerificationStatus` (undefined) MUST NEVER default
 * to verified; they resolve safely to `unverified_reference`.
 */
export function resolveSourceVerificationMeta(
  status?: SourceContentVerificationStatus | string | null
): SourceVerificationDisplayMeta {
  if (status === 'verified_original') {
    return {
      status: 'verified_original',
      label: 'Đã đối chiếu văn bản gốc',
      tone: 'verified',
    }
  }
  if (status === 'partially_verified') {
    return {
      status: 'partially_verified',
      label: 'Mới đối chiếu một phần văn bản gốc',
      tone: 'partial',
    }
  }

  return {
    status: 'unverified_reference',
    label: 'Tài liệu tham khảo, chưa đối chiếu văn bản gốc',
    tone: 'neutral',
  }
}

export type CitationSegment =
  | { type: 'text'; value: string }
  | { type: 'cite'; ids: string[] }

export interface ParseCitationsResult {
  segments: CitationSegment[]
  citedIds: string[]
}

export interface MessageCitationPlan<T extends CitationSourceLike = CitationSourceLike> {
  /** Ordered list of sources to render in the "Nguồn tài liệu" block (empty => hide block). */
  displayedSources: T[]
  /** 1-based badge number for each source.id (e.g., "src-sofri-thanh-long-304" -> 1). */
  badgeNumberBySourceId: Record<string, number>
  /** True when at least one valid inline [E#] matched a source in this message. */
  hasInlineCitations: boolean
  /** Ordered unique source IDs explicitly cited inline across the whole message. */
  citedSourceIds: string[]
}

/**
 * Matches one or more consecutive citation brackets such as:
 *   `[E1]`, `[E1][E3]`, `[E1, E3]`, `[E1, E2, E3]`, `[e1; e2]`
 * Allows optional single whitespace between adjacent brackets (`[E1] [E2]`).
 */
const CITATION_GROUP_REGEX = /(?:\[\s*[Ee]\d+(?:\s*[,;]\s*[Ee]\d+)*\s*\](?:\s*(?=\[\s*[Ee]\d+)))*\[\s*[Ee]\d+(?:\s*[,;]\s*[Ee]\d+)*\s*\]/g

/**
 * Matches an incomplete trailing streaming citation fragment at the very end of a string:
 *   `[`, `[E`, `[E1`, `[E1, `, `[E1, E`, `[E1, E2`
 */
const DANGLING_STREAM_TOKEN_REGEX = /\[\s*(?:[Ee](?:\d*(?:\s*[,;]\s*(?:[Ee]\d*)?)*)?)?$/

/**
 * Resolve an individual normalized evidence token (e.g. `"E2"`) to its backing source `id`.
 * Returns `null` if the token cannot be safely mapped to any provided source.
 */
export function resolveEvidenceTokenToSourceId(
  evidenceToken: string,
  sources: readonly CitationSourceLike[]
): string | null {
  if (sources.length === 0) {
    return null
  }

  const normalized = evidenceToken.trim().toUpperCase()
  if (!/^E\d+$/.test(normalized)) {
    return null
  }

  // 1. Primary path: explicit `evidenceIds` emitted by Backend CitationSupportVerifier (GĐ8.4+)
  let anyHasEvidenceIds = false
  for (const src of sources) {
    if (Array.isArray(src.evidenceIds) && src.evidenceIds.length > 0) {
      anyHasEvidenceIds = true
      if (src.evidenceIds.some((eid) => eid.trim().toUpperCase() === normalized)) {
        return src.id
      }
    }
  }

  // 2. Direct ID match (supports unit tests or callers passing sources with id === "E1")
  for (const src of sources) {
    if (src.id.trim().toUpperCase() === normalized) {
      return src.id
    }
  }

  // If Backend explicitly populated `evidenceIds` on sources, treat any unlisted [E#] as invalid
  if (anyHasEvidenceIds) {
    return null
  }

  // 3. Safe legacy fallback for older persisted DB messages saved before `evidenceIds` existed:
  //    - When exactly 1 verified source exists (e.g., all Thanh long chunks share QĐ 304), map valid E1..E8 to it.
  //    - When multiple sources exist without `evidenceIds`, map E1..En by 1-based position ONLY within bounds.
  const numericIndex = Number.parseInt(normalized.slice(1), 10)
  if (!Number.isFinite(numericIndex) || numericIndex < 1) {
    return null
  }
  if (sources.length === 1 && numericIndex <= 8) {
    return sources[0].id
  }
  if (numericIndex <= sources.length) {
    return sources[numericIndex - 1].id
  }

  return null
}

/**
 * Cleanly remove any dangling incomplete streaming token (`[E`, `[E1`, ...) from the end of text.
 */
function stripDanglingStreamingToken(input: string): string {
  // Only strip trailing `[` if it looks like an unfinished `[E...` citation token (never touch plain `[text]`)
  if (!input.includes('[')) {
    return input
  }
  const match = DANGLING_STREAM_TOKEN_REGEX.exec(input)
  if (!match) {
    return input
  }
  // If it's a bare trailing `[` with nothing after it, only strip if preceded by whitespace or end of word
  if (match[0] === '[') {
    return input
  }
  return input.slice(0, match.index).replace(/[ \t]+$/, '')
}

/**
 * Pure parser splitting text into plain text segments and resolved citation groups.
 *
 * - `segments`: alternating `{ type: 'text', value }` and `{ type: 'cite', ids }` where `ids` are unique
 *   resolved `source.id` values in order of appearance within that citation group.
 * - `citedIds`: deduplicated list of all resolved `source.id` values found in `text` in first-appearance order.
 * - Invalid / non-existent `[E9]` tokens are stripped cleanly without leaking raw text or awkward extra spaces.
 */
export function parseCitations(
  text: string,
  sources: readonly CitationSourceLike[]
): ParseCitationsResult {
  if (!text) {
    return { segments: [], citedIds: [] }
  }

  const sanitized = stripDanglingStreamingToken(text)
  const segments: CitationSegment[] = []
  const citedIds: string[] = []
  const citedSet = new Set<string>()

  const pushText = (chunk: string) => {
    if (!chunk) return
    const prev = segments[segments.length - 1]
    if (prev && prev.type === 'text') {
      prev.value += chunk
    } else {
      segments.push({ type: 'text', value: chunk })
    }
  }

  CITATION_GROUP_REGEX.lastIndex = 0
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = CITATION_GROUP_REGEX.exec(sanitized)) !== null) {
    const start = match.index
    const end = CITATION_GROUP_REGEX.lastIndex
    const rawGroup = match[0]

    // Extract individual E# tokens from the matched group (handles [E1], [E1][E3], [E1, E3])
    const rawTokens = rawGroup.match(/[Ee]\d+/g) ?? []
    const resolvedIds: string[] = []
    for (const tok of rawTokens) {
      const sourceId = resolveEvidenceTokenToSourceId(tok, sources)
      if (sourceId && !resolvedIds.includes(sourceId)) {
        resolvedIds.push(sourceId)
      }
    }

    const beforeText = sanitized.slice(lastIndex, start)
    const afterChar = sanitized[end] ?? ''

    if (resolvedIds.length === 0) {
      // Invalid/unmapped citation token: strip it cleanly and avoid double/trailing space left by the removed token
      const cleanedBefore =
        (afterChar && /^[.,;:!?)]/.test(afterChar)) || afterChar === ''
          ? beforeText.replace(/[ \t]+$/, '')
          : beforeText.endsWith(' ') && afterChar === ' '
            ? beforeText.slice(0, -1)
            : beforeText
      pushText(cleanedBefore)
    } else {
      pushText(beforeText)
      segments.push({ type: 'cite', ids: resolvedIds })
      for (const sid of resolvedIds) {
        if (!citedSet.has(sid)) {
          citedSet.add(sid)
          citedIds.push(sid)
        }
      }
    }

    lastIndex = end
  }

  if (lastIndex < sanitized.length) {
    pushText(sanitized.slice(lastIndex))
  }

  return { segments, citedIds }
}

/**
 * Strip all `[E#]` tokens cleanly from text (used for plain strings like safetyDisclaimer
 * where inline badges are not rendered, ensuring raw `[E1]` never leaks).
 */
export function stripRawCitationTokens(text: string): string {
  if (!text) return ''
  const { segments } = parseCitations(text, [])
  return segments
    .filter((s): s is { type: 'text'; value: string } => s.type === 'text')
    .map((s) => s.value)
    .join('')
}

/**
 * Build a unified citation numbering plan across ALL rendered text parts of a single assistant message
 * (`summary`, `careRecommendations[]`, `preventionMeasures[]`, `safetyDisclaimer`).
 *
 * Source display policy (GĐ8.4 Owner-approved):
 * 1. If at least one inline `[E#]` maps to a source -> display ONLY those cited sources,
 *    ordered 1, 2, ... matching first appearance across the message.
 * 2. If `sources.length > 0` but NO inline `[E#]` appeared in text (legacy saved DB messages or
 *    responses where model only filled JSON `usedEvidenceIds`) -> keep all backend-verified sources
 *    numbered 1..n so genuine RAG references are never falsely hidden.
 * 3. If `sources.length === 0` (greetings, personal profile lookups, general chat) -> empty list (hide block).
 */
export function buildMessageCitationPlan<T extends CitationSourceLike>(
  parts: {
    text?: string
    careRecommendations?: readonly string[]
    preventionMeasures?: readonly string[]
    safetyDisclaimer?: string
  },
  sources: readonly T[] | undefined
): MessageCitationPlan<T> {
  const safeSources = Array.isArray(sources) ? sources : []
  if (safeSources.length === 0) {
    return {
      displayedSources: [],
      badgeNumberBySourceId: {},
      hasInlineCitations: false,
      citedSourceIds: [],
    }
  }

  const orderedCitedIds: string[] = []
  const seen = new Set<string>()

  const collect = (raw?: string) => {
    if (!raw) return
    const { citedIds } = parseCitations(raw, safeSources)
    for (const sid of citedIds) {
      if (!seen.has(sid)) {
        seen.add(sid)
        orderedCitedIds.push(sid)
      }
    }
  }

  collect(parts.text)
  if (Array.isArray(parts.careRecommendations)) {
    for (const item of parts.careRecommendations) collect(item)
  }
  if (Array.isArray(parts.preventionMeasures)) {
    for (const item of parts.preventionMeasures) collect(item)
  }
  collect(parts.safetyDisclaimer)

  const byId = new Map<string, T>()
  for (const s of safeSources) {
    byId.set(s.id, s)
  }

  if (orderedCitedIds.length > 0) {
    const displayedSources: T[] = []
    const badgeNumberBySourceId: Record<string, number> = {}
    for (const sid of orderedCitedIds) {
      const found = byId.get(sid)
      if (found) {
        displayedSources.push(found)
        badgeNumberBySourceId[sid] = displayedSources.length
      }
    }
    return {
      displayedSources,
      badgeNumberBySourceId,
      hasInlineCitations: true,
      citedSourceIds: orderedCitedIds,
    }
  }

  // GĐ8.4b: modern backend responses attach `evidenceIds` to verified sources.
  // If `evidenceIds` metadata exists yet ZERO inline [E#] mapped anywhere in the message,
  // hide the source block so unrelated sources never appear on non-cited answers.
  const hasModernEvidenceMetadata = safeSources.some(
    (s) => Array.isArray(s.evidenceIds) && s.evidenceIds.length > 0
  )
  if (hasModernEvidenceMetadata) {
    return {
      displayedSources: [],
      badgeNumberBySourceId: {},
      hasInlineCitations: false,
      citedSourceIds: [],
    }
  }

  // Fallback for legacy persisted DB responses (pre-GĐ8.4 without `evidenceIds`) that lack inline [E#]
  const badgeNumberBySourceId: Record<string, number> = {}
  safeSources.forEach((s, idx) => {
    badgeNumberBySourceId[s.id] = idx + 1
  })

  return {
    displayedSources: [...safeSources],
    badgeNumberBySourceId,
    hasInlineCitations: false,
    citedSourceIds: [],
  }
}

/**
 * Split the final non-whitespace word off a text fragment so it can be wrapped together
 * with inline citation badge(s) in a `whitespace-nowrap` span (preventing orphan badges).
 * Preserves all leading and internal whitespace faithfully.
 */
export function splitTrailingWord(text: string): { prefix: string; lastWord: string } {
  if (!text) {
    return { prefix: '', lastWord: '' }
  }

  // Strip trailing horizontal spaces only when finding the final word; if text is whitespace-only, return no word.
  const withoutTrailingSpaces = text.replace(/[ \t]+$/, '')
  if (!withoutTrailingSpaces) {
    return { prefix: text, lastWord: '' }
  }

  const match = /^(.*?)(\S+)$/s.exec(withoutTrailingSpaces)
  if (!match) {
    return { prefix: text, lastWord: '' }
  }

  return {
    prefix: match[1],
    lastWord: match[2],
  }
}

export interface LeadingCitationExtraction {
  ids: string[]
  trailingPunctuation: string
  rest: string
}

const LEADING_CITATION_GROUP_REGEX =
  /^[ \t]*((?:\[\s*[Ee]\d+(?:\s*[,;]\s*[Ee]\d+)*\s*\](?:\s*(?=\[\s*[Ee]\d+)))*\[\s*[Ee]\d+(?:\s*[,;]\s*[Ee]\d+)*\s*\])([.,;:!?)\]]*)([\s\S]*)$/

/**
 * Check if a text slice immediately following `**bold**` or `` `code` `` begins with a citation group
 * (e.g. `" [E1]. Next..."` or `"[E1][E2], next..."`).
 * Returns resolved source IDs, immediate trailing punctuation, and the untouched remainder (preserving spaces).
 */
export function extractLeadingCitationGroup(
  text: string,
  sources: readonly CitationSourceLike[]
): LeadingCitationExtraction | null {
  if (!text || sources.length === 0) {
    return null
  }

  const match = LEADING_CITATION_GROUP_REGEX.exec(text)
  if (!match) {
    return null
  }

  const rawGroup = match[1]
  const trailingPunctuation = match[2] ?? ''
  const rest = match[3] ?? ''

  const rawTokens = rawGroup.match(/[Ee]\d+/g) ?? []
  const ids: string[] = []
  for (const tok of rawTokens) {
    const sid = resolveEvidenceTokenToSourceId(tok, sources)
    if (sid && !ids.includes(sid)) {
      ids.push(sid)
    }
  }

  if (ids.length === 0) {
    return null
  }

  return { ids, trailingPunctuation, rest }
}

/**
 * Pick a canonical `[E#]` token that resolves back to `targetSourceId` for single-source consolidation.
 */
function pickCanonicalTokenForSource(
  targetSourceId: string,
  sources: readonly CitationSourceLike[]
): string {
  const src = sources.find((s) => s.id === targetSourceId)
  if (src?.evidenceIds && src.evidenceIds.length > 0) {
    return `[${src.evidenceIds[0].trim().toUpperCase()}]`
  }
  const idx = sources.findIndex((s) => s.id === targetSourceId)
  return `[E${idx >= 0 ? idx + 1 : 1}]`
}

/**
 * Strip `[E#]` tokens from plain text while leaving inline backticked `` `code` `` untouched.
 */
function stripCitationsPreservingInlineCode(text: string): string {
  if (!text.includes('`')) {
    return stripRawCitationTokens(text)
  }

  const parts: string[] = []
  const codeRegex = /`[^`\n]+`/g
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = codeRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(stripRawCitationTokens(text.slice(lastIndex, match.index)))
    }
    parts.push(match[0])
    lastIndex = codeRegex.lastIndex
  }
  if (lastIndex < text.length) {
    parts.push(stripRawCitationTokens(text.slice(lastIndex)))
  }

  return parts.join('')
}

/**
 * Extract resolved cited source IDs from text while ignoring inline backticked `` `code` ``.
 */
function collectCitedIdsOutsideInlineCode(
  text: string,
  sources: readonly CitationSourceLike[]
): string[] {
  if (!text || sources.length === 0) return []
  const nonCodeText = text.includes('`') ? text.replace(/`[^`\n]+`/g, ' ') : text
  return parseCitations(nonCodeText, sources).citedIds
}

/**
 * Append a canonical `[E#]` token cleanly right before any final sentence punctuation (`.,;:!?)`).
 */
function appendCitationBeforeFinalPunctuation(text: string, token: string): string {
  const trimmedEnd = text.replace(/[ \t]+$/, '')
  if (!trimmedEnd) return trimmedEnd

  const punctMatch = /^(.*?)([.,;:!?)\]]+)$/s.exec(trimmedEnd)
  if (punctMatch && punctMatch[1].trim() !== '') {
    return `${punctMatch[1]} ${token}${punctMatch[2]}`
  }

  return `${trimmedEnd} ${token}`
}

/**
 * GĐ8.4c single-source paragraph consolidation:
 * When the entire message cites only 1 source (`singleSourceMode === true`), collapse repeated
 * inline `[E#]` tokens inside a paragraph into ONE badge at the end of that paragraph.
 * Preserves inline backticked code and leaves multi-source paragraphs untouched.
 */
export function collapseSingleSourceParagraph(
  text: string,
  sources: readonly CitationSourceLike[] | undefined,
  singleSourceMode: boolean
): string {
  if (!text || !singleSourceMode || !sources || sources.length === 0) {
    return text
  }

  const citedIds = collectCitedIdsOutsideInlineCode(text, sources)
  if (citedIds.length !== 1) {
    return text
  }

  const cleaned = stripCitationsPreservingInlineCode(text)
  const token = pickCanonicalTokenForSource(citedIds[0], sources)
  return appendCitationBeforeFinalPunctuation(cleaned, token)
}

export interface ListBlockCitationPlan {
  /**
   * True ONLY when `singleSourceMode === true`, `items.length > 0`, AND EVERY item in this list
   * explicitly cites the exact same single source.
   */
  allItemsCiteSingleSource: boolean
  /** The shared source.id when `allItemsCiteSingleSource === true`, otherwise null. */
  sharedSourceId: string | null
  /**
   * Item strings ready to render:
   * - If `allItemsCiteSingleSource` and `placement === 'heading'`: every item has `[E#]` stripped
   *   so the caller places 1 single badge on the section heading.
   * - If `allItemsCiteSingleSource` and `placement === 'last-item'`: items 0..n-2 have `[E#]` stripped,
   *   and item n-1 carries 1 canonical `[E#]` at its end.
   * - Otherwise: original items preserved (only items that cited keep their badges).
   */
  itemTexts: string[]
}

/**
 * GĐ8.4c single-source list consolidation (pure, per-list):
 * - For `careRecommendations[]` / `preventionMeasures[]`: use `placement = 'heading'`
 *   (places 1 badge beside the block title ONLY when ALL items cite that single source).
 * - For Markdown `<ul>` / `<ol>` in `msg.text`: use `placement = 'last-item'`
 *   (places 1 badge at the end of the final `<li>` ONLY when ALL `<li>` in that list cite that single source).
 * - When only a subset of items cite, or when the message has >= 2 sources: preserves per-item citations.
 */
export function planListBlockCitations(
  items: readonly string[],
  sources: readonly CitationSourceLike[] | undefined,
  singleSourceMode: boolean,
  placement: 'heading' | 'last-item' = 'heading'
): ListBlockCitationPlan {
  if (items.length === 0 || !singleSourceMode || !sources || sources.length === 0) {
    return {
      allItemsCiteSingleSource: false,
      sharedSourceId: null,
      itemTexts: [...items],
    }
  }

  let sharedSourceId: string | null = null
  for (const item of items) {
    const citedIds = collectCitedIdsOutsideInlineCode(item, sources)
    if (citedIds.length !== 1) {
      return {
        allItemsCiteSingleSource: false,
        sharedSourceId: null,
        itemTexts: [...items],
      }
    }
    if (sharedSourceId === null) {
      sharedSourceId = citedIds[0]
    } else if (sharedSourceId !== citedIds[0]) {
      return {
        allItemsCiteSingleSource: false,
        sharedSourceId: null,
        itemTexts: [...items],
      }
    }
  }

  if (!sharedSourceId) {
    return {
      allItemsCiteSingleSource: false,
      sharedSourceId: null,
      itemTexts: [...items],
    }
  }

  const strippedItems = items.map((item) => stripCitationsPreservingInlineCode(item))

  if (placement === 'last-item') {
    const token = pickCanonicalTokenForSource(sharedSourceId, sources)
    const lastIdx = strippedItems.length - 1
    strippedItems[lastIdx] = appendCitationBeforeFinalPunctuation(strippedItems[lastIdx], token)
  }

  return {
    allItemsCiteSingleSource: true,
    sharedSourceId,
    itemTexts: strippedItems,
  }
}
