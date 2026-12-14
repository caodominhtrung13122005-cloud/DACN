import { useState, type ReactNode } from 'react'
import { Check, Copy } from 'lucide-react'
import type { CitationSourceLike } from '../../features/meka-ai/citationParser'
import { CitationInlineText } from './CitationBadge'

interface MekaAiMarkdownTextProps {
  text: string
  className?: string
  sources?: readonly CitationSourceLike[]
  badgeNumberBySourceId?: Record<string, number>
  onCitationClick?: (sourceId: string) => void
}

interface InlineCitationOptions {
  sources?: readonly CitationSourceLike[]
  badgeNumberBySourceId?: Record<string, number>
  onCitationClick?: (sourceId: string) => void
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

function renderInlineMarkdown(
  line: string,
  keyPrefix: string,
  citationOptions?: InlineCitationOptions
): ReactNode[] {
  const nodes: ReactNode[] = []
  // Match inline code (`...`) or bold (**...**) safely without HTML injection
  const tokenRegex = /(`[^`\n]+`|\*\*[^*\n]+\*\*)/g
  let lastIndex = 0
  let match: RegExpExecArray | null
  let idx = 0

  const renderPlain = (raw: string, subKey: string) => (
    <CitationInlineText
      key={subKey}
      text={raw}
      sources={citationOptions?.sources}
      badgeNumberBySourceId={citationOptions?.badgeNumberBySourceId}
      onCitationClick={citationOptions?.onCitationClick}
      keyPrefix={subKey}
    />
  )

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(renderPlain(line.slice(lastIndex, match.index), `${keyPrefix}_p_${idx++}`))
    }
    const token = match[0]
    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={`${keyPrefix}_c_${idx++}`}
          className="px-1.5 py-0.5 rounded bg-[#EEF2F0] text-[#063D2C] font-mono text-[0.88em]"
        >
          {token.slice(1, -1)}
        </code>
      )
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={`${keyPrefix}_b_${idx++}`} className="font-semibold text-[#0F172A]">
          {renderPlain(token.slice(2, -2), `${keyPrefix}_bp_${idx++}`)}
        </strong>
      )
    } else {
      nodes.push(renderPlain(token, `${keyPrefix}_o_${idx++}`))
    }
    lastIndex = tokenRegex.lastIndex
  }

  if (lastIndex < line.length) {
    nodes.push(renderPlain(line.slice(lastIndex), `${keyPrefix}_e_${idx++}`))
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
  let listItems: ReactNode[] = []
  let paraLines: string[] = []

  const flushParagraph = (key: string) => {
    if (paraLines.length === 0) return
    const text = paraLines.join('\n').trim()
    paraLines = []
    if (!text) return
    const subLines = text.split('\n')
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
    if (!listType || listItems.length === 0) return
    if (listType === 'ul') {
      elements.push(
        <ul key={key} className="list-disc pl-5 space-y-1.5 leading-[1.65]">
          {listItems}
        </ul>
      )
    } else {
      elements.push(
        <ol key={key} className="list-decimal pl-5 space-y-1.5 leading-[1.65]">
          {listItems}
        </ol>
      )
    }
    listType = null
    listItems = []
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

    const bulletMatch = /^[-*•]\s+(.+)$/.exec(trimmed)
    if (bulletMatch) {
      flushParagraph(`${keyBase}_bp`)
      if (listType === 'ol') flushList(`${keyBase}_bol`)
      listType = 'ul'
      listItems.push(
        <li key={`${keyBase}_li`}>{renderInlineMarkdown(bulletMatch[1], `${keyBase}_bi`, citationOptions)}</li>
      )
      continue
    }

    const orderedMatch = /^\d+[.)]\s+(.+)$/.exec(trimmed)
    if (orderedMatch) {
      flushParagraph(`${keyBase}_op`)
      if (listType === 'ul') flushList(`${keyBase}_oul`)
      listType = 'ol'
      listItems.push(
        <li key={`${keyBase}_li`}>{renderInlineMarkdown(orderedMatch[1], `${keyBase}_oi`, citationOptions)}</li>
      )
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
}: MekaAiMarkdownTextProps) {
  const blocks = splitCodeBlocks(text)
  const citationOptions: InlineCitationOptions = {
    sources,
    badgeNumberBySourceId,
    onCitationClick,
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
