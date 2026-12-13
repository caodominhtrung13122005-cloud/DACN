import type { AiCropQuestionResponse } from '../../types/aiAssistant'

const RAW_JSON_KEY_REGEX =
  /"(?:careRecommendations|preventionMeasures|safetyDisclaimer|observedContext|responseStyle|includeReferences)"\s*:/

export interface NormalizedAssistantPayload {
  summary: string
  observedContext: string[]
  careRecommendations: string[]
  preventionMeasures: string[]
  safetyDisclaimer: string
}

function cleanStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.map((item) => String(item ?? '').trim()).filter(Boolean)
}

function looksLikeStructuredJson(text: string): boolean {
  const t = text.trim()
  if (!t) return false
  if (RAW_JSON_KEY_REGEX.test(t)) return true
  return (t.startsWith('{') || t.startsWith('```json')) && /"(?:summary|domain)"\s*:/.test(t)
}

function stripMarkdownFences(raw: string): string {
  return raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim()
}

function extractLooseStringField(text: string, fieldName: string): string | null {
  const match = new RegExp(`"${fieldName}"\\s*:\\s*"`).exec(text)
  if (!match || match.index === undefined) return null
  const start = match.index + match[0].length
  let raw = ''
  let escaped = false
  for (let i = start; i < text.length; i++) {
    const ch = text[i]
    if (escaped) {
      raw += ch
      escaped = false
      continue
    }
    if (ch === '\\') {
      raw += ch
      escaped = true
      continue
    }
    if (ch === '"') {
      const rest = text.slice(i + 1).trimStart()
      if (rest === '' || rest.startsWith(',') || rest.startsWith('}') || rest.startsWith(']')) {
        break
      }
      raw += '\\"'
      continue
    }
    if (ch === '\n') {
      raw += '\\n'
      continue
    }
    if (ch === '\r') continue
    raw += ch
  }
  try {
    const decoded = JSON.parse(`"${raw}"`)
    return typeof decoded === 'string' ? decoded.trim() : null
  } catch {
    return raw.replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\\\/g, '\\').trim()
  }
}

function extractLooseArrayField(text: string, fieldName: string): string[] {
  const match = new RegExp(`"${fieldName}"\\s*:\\s*\\[`).exec(text)
  if (!match || match.index === undefined) return []
  const start = match.index + match[0].length
  const items: string[] = []
  let inString = false
  let escaped = false
  let buf = ''

  for (let i = start; i < text.length; i++) {
    const ch = text[i]
    if (!inString) {
      if (ch === ']') break
      if (ch === '"') {
        inString = true
        buf = ''
      }
      continue
    }
    if (escaped) {
      buf += ch
      escaped = false
      continue
    }
    if (ch === '\\') {
      buf += ch
      escaped = true
      continue
    }
    if (ch === '"') {
      const rest = text.slice(i + 1).trimStart()
      if (rest === '' || rest.startsWith(',') || rest.startsWith(']')) {
        inString = false
        try {
          const decoded = JSON.parse(`"${buf}"`)
          if (typeof decoded === 'string' && decoded.trim()) items.push(decoded.trim())
        } catch {
          const fallback = buf.replace(/\\n/g, '\n').replace(/\\"/g, '"').trim()
          if (fallback) items.push(fallback)
        }
        continue
      }
      buf += '\\"'
      continue
    }
    if (ch === '\n') {
      buf += '\\n'
      continue
    }
    if (ch === '\r') continue
    buf += ch
  }

  return items
}

function tryParseStructuredJson(raw: string): Partial<NormalizedAssistantPayload> | null {
  const cleaned = stripMarkdownFences(raw)
  const candidates = [cleaned]
  const firstBrace = cleaned.indexOf('{')
  const lastBrace = cleaned.lastIndexOf('}')
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    candidates.push(cleaned.slice(firstBrace, lastBrace + 1))
  }

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as Record<string, unknown>
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return {
          summary: typeof parsed.summary === 'string' ? parsed.summary.trim() : undefined,
          observedContext: cleanStringArray(parsed.observedContext),
          careRecommendations: cleanStringArray(parsed.careRecommendations),
          preventionMeasures: cleanStringArray(parsed.preventionMeasures),
          safetyDisclaimer:
            typeof parsed.safetyDisclaimer === 'string' ? parsed.safetyDisclaimer.trim() : undefined,
        }
      }
    } catch {
      // Fall through to tolerant extractor
    }
  }

  if (!looksLikeStructuredJson(cleaned)) return null

  const summary = extractLooseStringField(cleaned, 'summary') ?? undefined
  const safetyDisclaimer = extractLooseStringField(cleaned, 'safetyDisclaimer') ?? undefined
  const observedContext = extractLooseArrayField(cleaned, 'observedContext')
  const careRecommendations = extractLooseArrayField(cleaned, 'careRecommendations')
  const preventionMeasures = extractLooseArrayField(cleaned, 'preventionMeasures')

  if (!summary && careRecommendations.length === 0 && preventionMeasures.length === 0) {
    return null
  }

  return {
    summary,
    observedContext,
    careRecommendations,
    preventionMeasures,
    safetyDisclaimer,
  }
}

/**
 * Frontend defense-in-depth normalizer: guarantees raw JSON schema payloads
 * (including any previously saved DB messages or malformed partial responses)
 * NEVER render as raw JSON in the chat bubble.
 */
export function normalizeAssistantResponse(
  response: AiCropQuestionResponse
): NormalizedAssistantPayload {
  let summary = String(response.summary ?? '').trim()
  let observedContext = cleanStringArray(response.observedContext)
  let careRecommendations = cleanStringArray(response.careRecommendations)
  let preventionMeasures = cleanStringArray(response.preventionMeasures)
  let safetyDisclaimer = String(response.safetyDisclaimer ?? '').trim()

  if (looksLikeStructuredJson(summary)) {
    const recovered = tryParseStructuredJson(summary)
    if (recovered) {
      summary = recovered.summary ?? ''
      if (observedContext.length === 0 && recovered.observedContext?.length) {
        observedContext = recovered.observedContext
      }
      if (careRecommendations.length === 0 && recovered.careRecommendations?.length) {
        careRecommendations = recovered.careRecommendations
      }
      if (preventionMeasures.length === 0 && recovered.preventionMeasures?.length) {
        preventionMeasures = recovered.preventionMeasures
      }
      if (!safetyDisclaimer && recovered.safetyDisclaimer) {
        safetyDisclaimer = recovered.safetyDisclaimer
      }
    }
  }

  if (!summary || looksLikeStructuredJson(summary)) {
    summary =
      careRecommendations.length > 0 || preventionMeasures.length > 0
        ? 'Dưới đây là các gợi ý kỹ thuật tham khảo từ Meka AI:'
        : 'Meka AI đã tiếp nhận câu hỏi nhưng phản hồi chưa hoàn chỉnh định dạng hiển thị. Bạn vui lòng thử gửi lại.'
  }

  return {
    summary,
    observedContext,
    careRecommendations,
    preventionMeasures,
    safetyDisclaimer,
  }
}
