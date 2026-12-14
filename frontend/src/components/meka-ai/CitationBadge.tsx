import { Fragment } from 'react'
import {
  parseCitations,
  splitTrailingWord,
  stripRawCitationTokens,
  type CitationSourceLike,
} from '../../features/meka-ai/citationParser'

export interface CitationBadgeProps {
  badgeNumber: number
  source: CitationSourceLike
  onClick?: (sourceId: string) => void
  /** Tighter horizontal hit area when multiple badges sit side by side ([E1][E2]) to prevent touch overlap. */
  inGroup?: boolean
}

function truncateSourceTitle(title: string, maxChars = 72): string {
  const clean = title.trim()
  if (clean.length <= maxChars) return clean
  return `${clean.slice(0, maxChars - 1).trimEnd()}…`
}

export function CitationBadge({
  badgeNumber,
  source,
  onClick,
  inGroup = false,
}: CitationBadgeProps) {
  const shortTitle = truncateSourceTitle(source.title)
  const label = `Xem nguồn ${badgeNumber}: ${shortTitle}`
  // Mobile hit area: ~24x30px when grouped with gap-1.5 (6px) so adjacent chips never overlap;
  // ~32x32px when standalone so tapping nearby text never misfires.
  const touchExpansion = inGroup
    ? "after:-inset-y-[6px] after:-inset-x-[3px] sm:after:-inset-1"
    : "after:-inset-y-[7px] after:-inset-x-[7px] sm:after:-inset-1"

  return (
    <button
      type="button"
      onClick={() => onClick?.(source.id)}
      aria-label={label}
      title={shortTitle}
      data-testid={`meka-citation-badge-${badgeNumber}`}
      data-source-id={source.id}
      className={`relative -top-[1px] inline-flex items-center justify-center min-w-[17px] h-[17px] sm:min-w-[18px] sm:h-[18px] px-1 rounded-full bg-[#E8F5E9] hover:bg-[#C8E6C9] active:bg-[#A5D6A7] text-[#1B5E20] border border-[#81C784] text-[10.5px] font-bold leading-none tabular-nums align-baseline transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2E7D32] cursor-pointer after:content-[''] after:absolute ${touchExpansion}`}
    >
      {badgeNumber}
    </button>
  )
}

export interface CitationBadgeGroupProps {
  sourceIds: readonly string[]
  sources?: readonly CitationSourceLike[]
  badgeNumberBySourceId?: Record<string, number>
  onCitationClick?: (sourceId: string) => void
  keyPrefix?: string
}

export function CitationBadgeGroup({
  sourceIds,
  sources,
  badgeNumberBySourceId,
  onCitationClick,
  keyPrefix = 'cg',
}: CitationBadgeGroupProps) {
  if (!sources || sources.length === 0 || sourceIds.length === 0) {
    return null
  }

  const sourceById = new Map<string, CitationSourceLike>()
  for (const src of sources) {
    sourceById.set(src.id, src)
  }

  const resolved: Array<{ source: CitationSourceLike; badgeNumber: number }> = []
  for (const sid of sourceIds) {
    const src = sourceById.get(sid)
    const num = badgeNumberBySourceId?.[sid]
    if (src && num) {
      resolved.push({ source: src, badgeNumber: num })
    }
  }

  if (resolved.length === 0) {
    return null
  }

  const isGroup = resolved.length > 1

  return (
    <span className="inline-flex items-center gap-1.5 ml-[3px] align-baseline">
      {resolved.map(({ source, badgeNumber }) => (
        <CitationBadge
          key={`${keyPrefix}_${source.id}`}
          badgeNumber={badgeNumber}
          source={source}
          onClick={onCitationClick}
          inGroup={isGroup}
        />
      ))}
    </span>
  )
}

export interface CitationInlineTextProps {
  text: string
  sources?: readonly CitationSourceLike[]
  badgeNumberBySourceId?: Record<string, number>
  onCitationClick?: (sourceId: string) => void
  keyPrefix?: string
}

type RenderAtom =
  | { type: 'text'; value: string }
  | { type: 'glued'; lastWord: string; ids: string[]; trailingPunctuation: string }

export function CitationInlineText({
  text,
  sources,
  badgeNumberBySourceId,
  onCitationClick,
  keyPrefix = 'cit',
}: CitationInlineTextProps) {
  if (!text) return null

  if (!sources || sources.length === 0) {
    const cleaned = stripRawCitationTokens(text)
    return cleaned ? <>{cleaned}</> : null
  }

  const { segments } = parseCitations(text, sources)
  const atoms: RenderAtom[] = []

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i]
    if (seg.type === 'text') {
      if (seg.value) {
        atoms.push({ type: 'text', value: seg.value })
      }
      continue
    }

    // Filter only IDs that actually have a badge number assigned in this message
    const validIds = seg.ids.filter((id) => Boolean(badgeNumberBySourceId?.[id]))
    if (validIds.length === 0) {
      continue
    }

    // Pull the final word from the preceding text atom so badge never wraps alone onto a new line
    let lastWord = ''
    const prev = atoms[atoms.length - 1]
    if (prev && prev.type === 'text') {
      const split = splitTrailingWord(prev.value)
      if (split.lastWord) {
        lastWord = split.lastWord
        if (split.prefix) {
          prev.value = split.prefix
        } else {
          atoms.pop()
        }
      }
    }

    // Pull immediate closing punctuation from the following text segment so "." / "," stays with the badge
    let trailingPunctuation = ''
    const next = segments[i + 1]
    if (next && next.type === 'text') {
      const punctMatch = /^([.,;:!?)\]]+)([\s\S]*)$/.exec(next.value)
      if (punctMatch) {
        trailingPunctuation = punctMatch[1]
        segments[i + 1] = { type: 'text', value: punctMatch[2] }
      }
    }

    atoms.push({
      type: 'glued',
      lastWord,
      ids: validIds,
      trailingPunctuation,
    })
  }

  return (
    <>
      {atoms.map((atom, idx) => {
        if (atom.type === 'text') {
          return <Fragment key={`${keyPrefix}_t_${idx}`}>{atom.value}</Fragment>
        }

        return (
          <span
            key={`${keyPrefix}_g_${idx}`}
            data-testid="meka-citation-nowrap"
            className="whitespace-nowrap"
          >
            {atom.lastWord}
            <CitationBadgeGroup
              sourceIds={atom.ids}
              sources={sources}
              badgeNumberBySourceId={badgeNumberBySourceId}
              onCitationClick={onCitationClick}
              keyPrefix={`${keyPrefix}_b_${idx}`}
            />
            {atom.trailingPunctuation}
          </span>
        )
      })}
    </>
  )
}
