import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, Check, Copy } from 'lucide-react'
import {
  collapseSingleSourceParagraph,
  extractLeadingCitationGroup,
  planListBlockCitations,
  splitTrailingWord,
  type CitationSourceLike,
} from '../../features/meka-ai/citationParser'
import {
  resolveWhitelistedInlineCodeRoute,
  splitTextWithInternalRoutes,
} from '../../features/meka-ai/internalRouteWhitelist'
import { CitationBadgeGroup, CitationInlineText } from './CitationBadge'

interface MekaAiMarkdownTextProps {
  text: string
  className?: string
  sources?: readonly CitationSourceLike[]
  badgeNumberBySourceId?: Record<string, number>
  onCitationClick?: (sourceId: string) => void
  /** True when the message cites only 1 unique source (consolidates repeated badges per paragraph/list). */
  singleSourceMode?: boolean
  /** Callback fired when the user clicks a whitelisted internal MEKAGREEN route link. */
  onInternalRouteNavigate?: (path: string) => void
}

interface InlineCitationOptions {
  sources?: readonly CitationSourceLike[]
  badgeNumberBySourceId?: Record<string, number>
  onCitationClick?: (sourceId: string) => void
  singleSourceMode?: boolean
  onInternalRouteNavigate?: (path: string) => void
}

type Block =
  | { type: 'code'; lang: string; content: string }
  | { type: 'text'; content: string }

function splitCodeBlocks(input: string): Block[] {
  const blocks: Block[] = []
  const regex = /```([a-zA-Z0-9_+#.-]*)\r?\n([\s\S]*?)```/g
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      blocks.push({ type: 'text', content: input.slice(lastIndex, match.index) })
    }
    blocks.push({
      type: 'code',
      lang: (match[1] || '').trim(),
      content: match[2].replace(/\r?\n$/, ''),
    })
    lastIndex = regex.lastIndex
  }

  if (lastIndex < input.length) {
    blocks.push({ type: 'text', content: input.slice(lastIndex) })
  }

  return blocks
}

type InlineToken =
  | { type: 'plain'; value: string }
  | { type: 'code'; value: string }
  | { type: 'bold'; value: string }

function tokenizeInlineMarkdown(line: string): InlineToken[] {
  const tokens: InlineToken[] = []
  // Match inline code (`...`) or bold (**...**) safely without HTML injection
  const tokenRegex = /(`[^`\n]+`|\*\*[^*\n]+\*\*)/g
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'plain', value: line.slice(lastIndex, match.index) })
    }
    const raw = match[0]
    if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push({ type: 'code', value: raw.slice(1, -1) })
    } else if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push({ type: 'bold', value: raw.slice(2, -2) })
    } else {
      tokens.push({ type: 'plain', value: raw })
    }
    lastIndex = tokenRegex.lastIndex
  }

  if (lastIndex < line.length) {
    tokens.push({ type: 'plain', value: line.slice(lastIndex) })
  }

  return tokens
}

function renderInlineMarkdown(
  line: string,
  keyPrefix: string,
  citationOptions?: InlineCitationOptions
): ReactNode[] {
  const tokens = tokenizeInlineMarkdown(line)
  const nodes: ReactNode[] = []
  const sources = citationOptions?.sources ?? []
  const badgeMap = citationOptions?.badgeNumberBySourceId

  const renderInternalLink = (path: string, label: string, linkKey: string) => (
    <Link
      key={linkKey}
      to={path}
      onClick={() => citationOptions?.onInternalRouteNavigate?.(path)}
      data-testid={`meka-internal-link-${path.replace(/^\//, '')}`}
      className="inline-flex items-center gap-1 px-2 py-0.5 mx-0.5 rounded-md bg-[#E8F5E9] hover:bg-[#D1FAE5] text-[#1B5E20] border border-[#86EFAC] text-[0.9em] font-semibold no-underline transition-colors align-baseline"
    >
      <span>{label}</span>
      <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
    </Link>
  )

  const renderPlain = (raw: string, subKey: string): ReactNode => {
    const routeSegments = splitTextWithInternalRoutes(raw)
    if (routeSegments.length === 1 && routeSegments[0].type === 'text') {
      return (
        <CitationInlineText
          key={subKey}
          text={raw}
          sources={citationOptions?.sources}
          badgeNumberBySourceId={badgeMap}
          onCitationClick={citationOptions?.onCitationClick}
          keyPrefix={subKey}
        />
      )
    }

    return (
      <span key={subKey}>
        {routeSegments.map((seg, sIdx) =>
          seg.type === 'route' ? (
            renderInternalLink(seg.path, seg.label, `${subKey}_rt_${sIdx}`)
          ) : (
            <CitationInlineText
              key={`${subKey}_tx_${sIdx}`}
              text={seg.value}
              sources={citationOptions?.sources}
              badgeNumberBySourceId={badgeMap}
              onCitationClick={citationOptions?.onCitationClick}
              keyPrefix={`${subKey}_tx_${sIdx}`}
            />
          )
        )}
      </span>
    )
  }

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i]

    if (tok.type === 'plain') {
      if (tok.value) {
        nodes.push(renderPlain(tok.value, `${keyPrefix}_p_${i}`))
      }
      continue
    }

    // Check if the immediately following plain slice starts with a citation group (e.g. `**bold** [E1].` or `` `code` [E1] ``)
    const nextTok = tokens[i + 1]
    const leadingCite =
      nextTok && nextTok.type === 'plain' && sources.length > 0
        ? extractLeadingCitationGroup(nextTok.value, sources)
        : null
    const validLeadingIds = leadingCite
      ? leadingCite.ids.filter((id) => Boolean(badgeMap?.[id]))
      : []

    if (tok.type === 'code') {
      const whitelistedRoute = resolveWhitelistedInlineCodeRoute(tok.value)
      const inlineNode = whitelistedRoute ? (
        renderInternalLink(whitelistedRoute.path, whitelistedRoute.label, `${keyPrefix}_ic_${i}`)
      ) : (
        <code
          key={`${keyPrefix}_c_${i}`}
          className="px-1.5 py-0.5 rounded bg-[#EEF2F0] text-[#063D2C] font-mono text-[0.88em]"
        >
          {tok.value}
        </code>
      )

      // Short inline code (<= 24 chars) or whitelisted route pill + immediate badge(s) + punctuation stay together in nowrap
      if (leadingCite && validLeadingIds.length > 0 && (whitelistedRoute !== null || tok.value.length <= 24)) {
        tokens[i + 1] = { type: 'plain', value: leadingCite.rest }
        nodes.push(
          <span
            key={`${keyPrefix}_cg_${i}`}
            data-testid="meka-citation-nowrap"
            className="whitespace-nowrap"
          >
            {inlineNode}
            <CitationBadgeGroup
              sourceIds={validLeadingIds}
              sources={sources}
              badgeNumberBySourceId={badgeMap}
              onCitationClick={citationOptions?.onCitationClick}
              keyPrefix={`${keyPrefix}_cb_${i}`}
            />
            {leadingCite.trailingPunctuation}
          </span>
        )
      } else {
        nodes.push(inlineNode)
      }
      continue
    }

    // tok.type === 'bold': if followed directly by citation group, split ONLY the last word inside <strong>
    // into a whitespace-nowrap span with the badge(s) + punctuation so long bold phrases still wrap naturally!
    if (leadingCite && validLeadingIds.length > 0) {
      tokens[i + 1] = { type: 'plain', value: leadingCite.rest }
      const { prefix, lastWord } = splitTrailingWord(tok.value)
      if (prefix) {
        nodes.push(
          <strong key={`${keyPrefix}_bp_${i}`} className="font-semibold text-[#0F172A]">
            {renderPlain(prefix, `${keyPrefix}_bpi_${i}`)}
          </strong>
        )
      }
      nodes.push(
        <span
          key={`${keyPrefix}_bg_${i}`}
          data-testid="meka-citation-nowrap"
          className="whitespace-nowrap"
        >
          <strong className="font-semibold text-[#0F172A]">
            {renderPlain(lastWord || tok.value, `${keyPrefix}_blw_${i}`)}
          </strong>
          <CitationBadgeGroup
            sourceIds={validLeadingIds}
            sources={sources}
            badgeNumberBySourceId={badgeMap}
            onCitationClick={citationOptions?.onCitationClick}
            keyPrefix={`${keyPrefix}_bb_${i}`}
          />
          {leadingCite.trailingPunctuation}
        </span>
      )
    } else {
      nodes.push(
        <strong key={`${keyPrefix}_b_${i}`} className="font-semibold text-[#0F172A]">
          {renderPlain(tok.value, `${keyPrefix}_bi_${i}`)}
        </strong>
      )
    }
  }

  return nodes
}

function CodeBlockCard({ lang, content }: { lang: string; content: string }) {
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      // Clipboard unavailable in restricted browser context
    }
  }

  return (
    <div className="my-2 rounded-lg border border-[#CBD5E1] bg-[#0F172A] text-[#F8FAFC] overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-[#1E293B] border-b border-white/10 text-[11px] text-[#CBD5E1]">
        <span className="font-mono uppercase tracking-wide">{lang || 'code'}</span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1 text-[#E2E8F0] hover:text-white cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-3 h-3 text-[#4ADE80]" aria-hidden="true" />
              <span>Đã chép</span>
            </>
          ) : (
            <>
              <Copy className="w-3 h-3" aria-hidden="true" />
              <span>Sao chép</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-3.5 overflow-x-auto text-[13px] leading-relaxed font-mono m-0">
        <code>{content}</code>
      </pre>
    </div>
  )
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim()
  if (!trimmed.includes('|')) return false
  const cleaned = trimmed.replace(/^\|/, '').replace(/\|$/, '')
  const cells = cleaned.split('|').map((c) => c.trim())
  return cells.length >= 2 && cells.every((c) => /^:?-{3,}:?$/.test(c))
}

function parseTableRow(line: string): string[] {
  const cleaned = line.trim().replace(/^\|/, '').replace(/\|$/, '')
  return cleaned.split('|').map((cell) => cell.trim())
}

function renderTextSegment(
  segment: string,
  blockIdx: number,
  citationOptions?: InlineCitationOptions
): ReactNode[] {
  const lines = segment.replace(/\r\n/g, '\n').split('\n')
  const elements: ReactNode[] = []
  let listType: 'ul' | 'ol' | null = null
  let listIndent = 0
  let listRawItems: string[] = []
  let paraLines: string[] = []

  const flushParagraph = (key: string) => {
    if (paraLines.length === 0) return
    const rawText = paraLines.join('\n').trim()
    paraLines = []
    if (!rawText) return
    const normalizedText = collapseSingleSourceParagraph(
      rawText,
      citationOptions?.sources,
      Boolean(citationOptions?.singleSourceMode)
    )
    const subLines = normalizedText.split('\n')
    elements.push(
      <p key={key} className="leading-[1.68]">
        {subLines.map((ln, i) => (
          <span key={`${key}_l_${i}`}>
            {renderInlineMarkdown(ln, `${key}_i_${i}`, citationOptions)}
            {i < subLines.length - 1 && <br />}
          </span>
        ))}
      </p>
    )
  }

  const flushList = (key: string) => {
    if (!listType || listRawItems.length === 0) return
    const listPlan = planListBlockCitations(
      listRawItems,
      citationOptions?.sources,
      Boolean(citationOptions?.singleSourceMode),
      'last-item'
    )
    const renderedItems = listPlan.itemTexts.map((itemText, idx) => (
      <li key={`${key}_li_${idx}`}>
        {renderInlineMarkdown(itemText, `${key}_lii_${idx}`, citationOptions)}
      </li>
    ))
    const indentClass = listIndent >= 2 ? 'pl-9' : 'pl-5'
    if (listType === 'ul') {
      elements.push(
        <ul key={key} className={`list-disc ${indentClass} space-y-1.5 leading-[1.65]`}>
          {renderedItems}
        </ul>
      )
    } else {
      elements.push(
        <ol key={key} className={`list-decimal ${indentClass} space-y-1.5 leading-[1.65]`}>
          {renderedItems}
        </ol>
      )
    }
    listType = null
    listIndent = 0
    listRawItems = []
  }

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const rawLine = lines[lineIdx]
    const trimmed = rawLine.trim()
    const keyBase = `b${blockIdx}_l${lineIdx}`

    if (trimmed === '') {
      flushParagraph(`${keyBase}_p`)
      flushList(`${keyBase}_list`)
      continue
    }

    // Markdown pipe table: header row followed by | --- | --- | separator
    if (
      trimmed.includes('|') &&
      lineIdx + 1 < lines.length &&
      isTableSeparatorLine(lines[lineIdx + 1])
    ) {
      flushParagraph(`${keyBase}_tp`)
      flushList(`${keyBase}_tl`)
      const headers = parseTableRow(trimmed)
      const bodyRows: string[][] = []
      lineIdx += 2
      while (lineIdx < lines.length) {
        const rowTrimmed = lines[lineIdx].trim()
        if (rowTrimmed === '' || !rowTrimmed.includes('|')) {
          lineIdx -= 1
          break
        }
        bodyRows.push(parseTableRow(rowTrimmed))
        lineIdx += 1
      }

      elements.push(
        <div
          key={`${keyBase}_tbl`}
          className="my-2.5 overflow-x-auto rounded-lg border border-[#DCE5DF] bg-white"
        >
          <table className="min-w-full border-collapse text-left text-[13px] leading-snug">
            <thead>
              <tr className="bg-[#F2F8F4] border-b border-[#DCE5DF]">
                {headers.map((cell, cIdx) => (
                  <th
                    key={`${keyBase}_th_${cIdx}`}
                    className="px-2.5 py-2 font-semibold text-[#063D2C] align-bottom min-w-[78px]"
                  >
                    {renderInlineMarkdown(cell, `${keyBase}_thi_${cIdx}`, citationOptions)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2F0]">
              {bodyRows.map((row, rIdx) => (
                <tr key={`${keyBase}_tr_${rIdx}`} className="odd:bg-white even:bg-[#FAFCFB]">
                  {headers.map((_, cIdx) => (
                    <td
                      key={`${keyBase}_td_${rIdx}_${cIdx}`}
                      className="px-2.5 py-2 text-[#1E293B] align-top min-w-[78px]"
                    >
                      {renderInlineMarkdown(row[cIdx] ?? '', `${keyBase}_tdi_${rIdx}_${cIdx}`, citationOptions)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
      continue
    }

    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed)
    if (headingMatch) {
      flushParagraph(`${keyBase}_hp`)
      flushList(`${keyBase}_hl`)
      elements.push(
        <div key={`${keyBase}_h`} className="font-bold text-[15px] text-[#063D2C] pt-1.5 leading-snug">
          {renderInlineMarkdown(headingMatch[2], `${keyBase}_hi`, citationOptions)}
        </div>
      )
      continue
    }

    const bulletMatch = /^(\s*)[-*•]\s+(.+)$/.exec(rawLine)
    if (bulletMatch) {
      const nextIndent = bulletMatch[1].replace(/\t/g, '  ').length
      flushParagraph(`${keyBase}_bp`)
      if (listType === 'ol' || (listType === 'ul' && nextIndent !== listIndent)) {
        flushList(`${keyBase}_bol`)
      }
      listType = 'ul'
      listIndent = nextIndent
      listRawItems.push(bulletMatch[2].trim())
      continue
    }

    const orderedMatch = /^(\s*)\d+[.)]\s+(.+)$/.exec(rawLine)
    if (orderedMatch) {
      const nextIndent = orderedMatch[1].replace(/\t/g, '  ').length
      flushParagraph(`${keyBase}_op`)
      if (listType === 'ul' || (listType === 'ol' && nextIndent !== listIndent)) {
        flushList(`${keyBase}_oul`)
      }
      listType = 'ol'
      listIndent = nextIndent
      listRawItems.push(orderedMatch[2].trim())
      continue
    }

    flushList(`${keyBase}_pl`)
    paraLines.push(rawLine)
  }

  flushParagraph(`b${blockIdx}_end_p`)
  flushList(`b${blockIdx}_end_l`)

  return elements
}

/**
 * Lightweight, zero-dependency, XSS-safe Markdown renderer for Meka AI responses.
 * Supports fenced code blocks with copy button, inline code, bold, headings, bullet/numbered lists,
 * and preserves math formulas cleanly.
 */
export function MekaAiMarkdownText({
  text,
  className = '',
  sources,
  badgeNumberBySourceId,
  onCitationClick,
  singleSourceMode = false,
  onInternalRouteNavigate,
}: MekaAiMarkdownTextProps) {
  const blocks = splitCodeBlocks(text)
  const citationOptions: InlineCitationOptions = {
    sources,
    badgeNumberBySourceId,
    onCitationClick,
    singleSourceMode,
    onInternalRouteNavigate,
  }

  return (
    <div className={`space-y-2.5 break-words ${className}`}>
      {blocks.map((block, idx) =>
        block.type === 'code' ? (
          <CodeBlockCard key={`code_${idx}`} lang={block.lang} content={block.content} />
        ) : (
          <div key={`txt_${idx}`} className="space-y-2">
            {renderTextSegment(block.content, idx, citationOptions)}
          </div>
        )
      )}
    </div>
  )
}

export default MekaAiMarkdownText
