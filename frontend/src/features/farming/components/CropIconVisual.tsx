import { Sprout, Trees } from 'lucide-react'
import { CropCatalogIcon } from './CropCatalogIcon'
import {
  resolveCropIconVisual,
  selectDistinctCropIcons,
  type CropIconInput,
  type WeightedCropIconInput,
} from '../utils/cropIconResolver'

export interface CropIconBadgeProps {
  crop: CropIconInput
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  fallback?: 'trees' | 'sprout' | 'none'
  muted?: boolean
  className?: string
  title?: string
}

const BADGE_SIZE_MAP = {
  xs: { box: 'w-6 h-6 rounded-full', icon: 'w-4 h-4', fallback: 'w-3.5 h-3.5' },
  sm: { box: 'w-8 h-8 rounded-xl', icon: 'w-5 h-5', fallback: 'w-4 h-4' },
  md: { box: 'w-11 h-11 rounded-2xl', icon: 'w-7 h-7', fallback: 'w-5 h-5' },
  lg: { box: 'w-12 h-12 rounded-2xl', icon: 'w-8 h-8', fallback: 'w-6 h-6' },
  xl: { box: 'w-16 h-16 rounded-2xl', icon: 'w-10 h-10', fallback: 'w-7 h-7' },
} as const

export function CropIconBadge({
  crop,
  size = 'md',
  fallback = 'sprout',
  muted = false,
  className = '',
  title,
}: CropIconBadgeProps) {
  const resolved = resolveCropIconVisual(crop)
  if (!resolved.iconSlug && fallback === 'none') {
    return null
  }
  const dims = BADGE_SIZE_MAP[size]
  const FallbackIcon = fallback === 'trees' ? Trees : Sprout
  const bg = muted ? '#F1F5F9' : (resolved.theme?.bg ?? '#E8F5EC')
  const border = muted ? '#E2E8F0' : (resolved.theme?.border ?? '#CBEAD5')

  return (
    <span
      title={title ?? (resolved.label || undefined)}
      style={{ backgroundColor: bg, borderColor: border }}
      className={`${dims.box} border inline-flex items-center justify-center shrink-0 ${
        muted ? 'opacity-75 grayscale-[30%]' : ''
      } ${className}`}
    >
      {resolved.iconSlug ? (
        <CropCatalogIcon slug={resolved.iconSlug} className={dims.icon} />
      ) : (
        <FallbackIcon
          className={`${dims.fallback} ${muted ? 'text-slate-500' : 'text-[#087F5B]'}`}
          aria-hidden="true"
        />
      )}
    </span>
  )
}

export interface CropIconStackProps {
  items: ReadonlyArray<WeightedCropIconInput>
  maxIcons?: number
  size?: 'xs' | 'sm' | 'md' | 'lg'
  fallback?: 'trees' | 'sprout' | 'none'
  muted?: boolean
  className?: string
  titleOverride?: string
}

const STACK_SIZE_MAP = {
  xs: {
    chip: 'w-6 h-6',
    icon: 'w-4 h-4',
    overlap: '-ml-1.5',
    overflow: 'h-6 min-w-[24px] px-1 text-[10px]',
  },
  sm: {
    chip: 'w-7 h-7',
    icon: 'w-[18px] h-[18px]',
    overlap: '-ml-2',
    overflow: 'h-7 min-w-[26px] px-1.5 text-[10.5px]',
  },
  md: {
    chip: 'w-9 h-9',
    icon: 'w-6 h-6',
    overlap: '-ml-2.5',
    overflow: 'h-9 min-w-[30px] px-1.5 text-[11px]',
  },
  lg: {
    chip: 'w-11 h-11',
    icon: 'w-7 h-7',
    overlap: '-ml-3',
    overflow: 'h-11 min-w-[44px] px-2 text-xs',
  },
} as const

/**
 * Renders 1 distinct crop as a clean icon badge, 2..3 distinct crops as an overlapping circular cluster,
 * and >3 crops with a crisp `+N` indicator. Never fabricates icons when `items` has 0 resolvable crops.
 */
export function CropIconStack({
  items,
  maxIcons = 3,
  size = 'sm',
  fallback = 'trees',
  muted = false,
  className = '',
  titleOverride,
}: CropIconStackProps) {
  const selection = selectDistinctCropIcons(items, maxIcons)

  if (selection.visible.length === 0) {
    if (fallback === 'none') return null
    return (
      <CropIconBadge
        crop={{}}
        size={size === 'lg' ? 'xl' : size === 'md' ? 'md' : 'sm'}
        fallback={fallback}
        muted={muted}
        className={className}
        title={titleOverride}
      />
    )
  }

  if (selection.visible.length === 1 && selection.overflowCount === 0) {
    const only = selection.visible[0]
    return (
      <CropIconBadge
        crop={{ slug: only.iconSlug, name: only.label, category: only.categoryKey }}
        size={size === 'lg' ? 'xl' : size === 'md' ? 'md' : size === 'sm' ? 'sm' : 'xs'}
        muted={muted}
        className={className}
        title={titleOverride ?? only.label}
      />
    )
  }

  const dims = STACK_SIZE_MAP[size]
  const tooltipTitle = selection.all.map((c) => c.label).join(', ')

  return (
    <span
      title={tooltipTitle}
      className={`inline-flex items-center shrink-0 ${className}`}
    >
      {selection.visible.map((chip, idx) => (
        <span
          key={chip.iconSlug}
          style={{
            backgroundColor: muted ? '#F1F5F9' : (chip.theme?.bg ?? '#ECFDF3'),
            borderColor: '#FFFFFF',
          }}
          className={`${dims.chip} ${idx > 0 ? dims.overlap : ''} rounded-full border-2 ring-1 ring-[#DFE7E2] inline-flex items-center justify-center shrink-0 shadow-[0_1px_2px_rgba(6,61,44,0.10)] ${
            muted ? 'opacity-75 grayscale-[30%]' : ''
          }`}
        >
          <CropCatalogIcon slug={chip.iconSlug} className={dims.icon} />
        </span>
      ))}
      {selection.overflowCount > 0 && (
        <span
          className={`${dims.overflow} ${dims.overlap} rounded-full bg-[#063D2C] text-white font-bold border-2 border-white inline-flex items-center justify-center shrink-0 tabular-nums shadow-[0_1px_2px_rgba(6,61,44,0.15)]`}
        >
          +{selection.overflowCount}
        </span>
      )}
    </span>
  )
}
