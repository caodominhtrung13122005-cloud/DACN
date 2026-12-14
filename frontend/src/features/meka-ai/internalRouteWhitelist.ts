/**
 * Whitelist of verified public internal routes in MEKAGREEN (`frontend/src/app/router.tsx`)
 * mapped to their exact official navigation menu labels (`MobileNavDrawer.tsx` & `PublicFooter.tsx`).
 *
 * Security & rendering rules (GĐ8.3b):
 * - External URLs (`https://...`) and non-whitelisted paths are NEVER turned into links.
 * - Bare routes in prose only match on strict standalone boundaries (never inside URLs like
 *   `https://abc.com/map`, compound tokens like `api/map` or `/map-test`, or nested subpaths `/map/123`).
 * - Inline code tokens match ONLY when the full token equals an exact whitelisted route.
 * - Fenced code blocks (` ```...``` `) are never passed through this parser.
 */

export interface InternalRouteMatch {
  path: string
  label: string
}

export const MEKA_AI_INTERNAL_ROUTE_WHITELIST: Readonly<Record<string, string>> = {
  '/output-support': 'Hỗ trợ đầu ra',
  '/farming-tools': 'Công cụ nông vụ',
  '/farming-solutions': 'Giải pháp canh tác',
  '/map': 'Bản đồ nông nghiệp',
  '/guide': 'Hướng dẫn sử dụng',
  '/about': 'Về chúng tôi',
}

// Sort longest first so longer paths match cleanly before shorter prefixes
const SORTED_ROUTE_PATHS = Object.keys(MEKA_AI_INTERNAL_ROUTE_WHITELIST).sort(
  (a, b) => b.length - a.length
)

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Resolve an inline code string (e.g. `` `/output-support` ``) ONLY when its trimmed content
 * equals an exact whitelisted internal route.
 */
export function resolveWhitelistedInlineCodeRoute(codeContent: string): InternalRouteMatch | null {
  const trimmed = codeContent.trim()
  const label = MEKA_AI_INTERNAL_ROUTE_WHITELIST[trimmed]
  if (!label) {
    return null
  }
  return { path: trimmed, label }
}

export type InternalRouteSegment =
  | { type: 'text'; value: string }
  | { type: 'route'; path: string; label: string }

// Valid character immediately preceding a standalone bare internal route:
// start of string, whitespace, or opening delimiter (NEVER `/`, `:`, `.`, `-`, `_`, or alphanumeric)
const VALID_PRECEDING_CHAR = /^[\s(["'“‘]$/

// Valid character immediately following a standalone bare internal route:
// end of string, whitespace, or closing punctuation (NEVER `/`, `-`, `_`, `?`, `#`, or alphanumeric)
const VALID_FOLLOWING_CHAR = /^[\s)\]}.,;!?:"'”’]$/

const ROUTE_ALTERNATION_REGEX = new RegExp(
  `(${SORTED_ROUTE_PATHS.map(escapeRegex).join('|')})`,
  'g'
)

/**
 * Split plain prose text into plain text and strictly-bounded whitelisted internal route links.
 */
export function splitTextWithInternalRoutes(text: string): InternalRouteSegment[] {
  if (!text || !text.includes('/')) {
    return text ? [{ type: 'text', value: text }] : []
  }

  const segments: InternalRouteSegment[] = []
  const pushText = (chunk: string) => {
    if (!chunk) return
    const prev = segments[segments.length - 1]
    if (prev && prev.type === 'text') {
      prev.value += chunk
    } else {
      segments.push({ type: 'text', value: chunk })
    }
  }

  ROUTE_ALTERNATION_REGEX.lastIndex = 0
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = ROUTE_ALTERNATION_REGEX.exec(text)) !== null) {
    const start = match.index
    const matchedPath = match[1]
    const end = start + matchedPath.length

    const prevChar = start > 0 ? text[start - 1] : ''
    const nextChar = end < text.length ? text[end] : ''

    const validBefore = start === 0 || VALID_PRECEDING_CHAR.test(prevChar)
    const validAfter = end === text.length || VALID_FOLLOWING_CHAR.test(nextChar)

    if (validBefore && validAfter) {
      const label = MEKA_AI_INTERNAL_ROUTE_WHITELIST[matchedPath]
      if (label) {
        if (start > lastIndex) {
          pushText(text.slice(lastIndex, start))
        }
        segments.push({ type: 'route', path: matchedPath, label })
        lastIndex = end
        continue
      }
    }
  }

  if (lastIndex < text.length) {
    pushText(text.slice(lastIndex))
  }

  return segments
}
