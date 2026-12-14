import { Fragment } from 'react'
import {
  parseCitations,
  stripRawCitationTokens,
  type CitationSourceLike,
} from '../../features/meka-ai/citationParser'

export interface CitationBadgeProps {
  badgeNumber: number
  source: CitationSourceLike
  onClick?: (sourceId: string) => void
}

function truncateSourceTitle(title: string, maxChars = 72): string {
  const clean = title.trim()
  if (clean.length <= maxChars) return clean
  return `${clean.slice(0, maxChars - 1).trimEnd()}…`
}

export function CitationBadge({ badgeNumber, source, onClick }: CitationBadgeProps) {
  const shortTitle = truncateSourceTitle(source.title)
  const label = `Xem nguồn ${badgeNumber}: ${shortTitle}`

  return (
    <button
      type="button"
      onClick={() => onClick?.(source.id)}
      aria-label={label}
      title={shortTitle}
      data-testid={`meka-citation-badge-${badgeNumber}`}
      data-source-id={source.id}
      className="relative -top-[1px] inline-flex items-center justify-center min-w-[19px] h-[19px] px-1 mx-[2px] rounded-full bg-[#E8F5E9] hover:bg-[#C8E6C9] active:bg-[#A5D6A7] text-[#1B5E20] border border-[#81C784] text-[11px] font-bold leading-none tabular-nums align-baseline transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2E7D32] cursor-pointer after:content-[''] after:absolute after:-inset-2 sm:after:-inset-1"
    >
      {badgeNumber}
    </button>
  )
}

export interface CitationInlineTextProps {
  text: string
  sources?: readonly CitationSourceLike[]
  badgeNumberBySourceId?: Record<string, number>
  onCitationClick?: (sourceId: string) => void
  keyPrefix?: string
}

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

  const sourceById = new Map<string, CitationSourceLike>()
  for (const src of sources) {
    sourceById.set(src.id, src)
  }

  const { segments } = parseCitations(text, sources)

  return (
    <>
      {segments.map((segment, idx) => {
        if (segment.type === 'text') {
          return <Fragment key={`${keyPrefix}_t_${idx}`}>{segment.value}</Fragment>
        }

        const badges = segment.ids
          .map((sourceId) => {
            const src = sourceById.get(sourceId)
            const badgeNumber = badgeNumberBySourceId?.[sourceId]
            if (!src || !badgeNumber) return null
            return (
              <CitationBadge
                key={`${keyPrefix}_b_${idx}_${sourceId}`}
                badgeNumber={badgeNumber}
                source={src}
                onClick={onCitationClick}
              />
            )
          })
          .filter(Boolean)

        if (badges.length === 0) return null

        return (
          <span key={`${keyPrefix}_c_${idx}`} className="inline-flex items-center whitespace-nowrap">
            {badges}
          </span>
        )
      })}
    </>
  )
}
