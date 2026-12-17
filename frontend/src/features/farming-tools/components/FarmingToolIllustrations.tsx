export type FarmingToolIllustrationKind =
  | 'soil'
  | 'season'
  | 'water'
  | 'fertilizer'
  | 'harvest'
  | 'economics'
  | 'units'
  | 'market'

interface ToolIllustrationProps {
  kind: FarmingToolIllustrationKind
  className?: string
}

/**
 * Bespoke duotone vector SVG illustrations for the 8 V6 Farming Tools.
 * Gives each tool card distinct agricultural visual identity without emojis or stock templates.
 */
export function FarmingToolIllustration({
  kind,
  className = 'w-12 h-12 shrink-0',
}: ToolIllustrationProps) {
  switch (kind) {
    case 'soil':
      // Rich alluvial soil layers + water drop + sprouting green seedling
      return (
        <svg viewBox="0 0 56 56" fill="none" className={className} aria-hidden="true">
          <rect width="56" height="56" rx="14" fill="#EAF7EF" />
          <path d="M11 39c6-3 12-4 17-4s11 1 17 4v5a4 4 0 0 1-4 4H15a4 4 0 0 1-4-4v-5Z" fill="#A16207" fillOpacity="0.22" />
          <path d="M11 42c6-2.5 12-3 17-3s11 .5 17 3v2a4 4 0 0 1-4 4H15a4 4 0 0 1-4-4v-2Z" fill="#78350F" fillOpacity="0.35" />
          <path d="M25 36V24" stroke="#087A43" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M25 27c-6 0-10-4-10-9 5 0 10 3 10 9Z" fill="#16A34A" />
          <path d="M25 25c6 0 10-4.5 10-10-5.5 0-10 3.5-10 10Z" fill="#087A43" />
          <path d="M40 16c0 0 5 6.2 5 9.5a5 5 0 1 1-10 0c0-3.3 5-9.5 5-9.5Z" fill="#3182CE" />
          <path d="M38.5 26.5a2 2 0 0 0 2 1.8" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      )

    case 'season':
      // Calendar sheet + warm sun + sprouting shoot
      return (
        <svg viewBox="0 0 56 56" fill="none" className={className} aria-hidden="true">
          <rect width="56" height="56" rx="14" fill="#FFF4E6" />
          <rect x="11" y="16" width="28" height="28" rx="6" fill="#FFFFFF" stroke="#EA8A28" strokeWidth="2" />
          <path d="M11 23h28" stroke="#EA8A28" strokeWidth="2" />
          <path d="M18 12v6M32 12v6" stroke="#C2410C" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="42" cy="17" r="6" fill="#F59E0B" />
          <circle cx="42" cy="17" r="3" fill="#FEF3C7" />
          <path d="M25 39v-8" stroke="#087A43" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M25 34c-4.5 0-7-2.8-7-6.2 3.8 0 7 2 7 6.2Z" fill="#16A34A" />
          <path d="M25 32.5c4.5 0 7-3 7-6.5-3.8 0-7 2.2-7 6.5Z" fill="#087A43" />
        </svg>
      )

    case 'water':
      // Irrigation pipe & sprinkler arc + dual water droplets
      return (
        <svg viewBox="0 0 56 56" fill="none" className={className} aria-hidden="true">
          <rect width="56" height="56" rx="14" fill="#EBF5FF" />
          <path d="M12 41c4-2 8-2 12 0s8 2 12 0 6-1.5 8-0.5" stroke="#3182CE" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M22 14c0 0 7.5 9.2 7.5 14a7.5 7.5 0 1 1-15 0c0-4.8 7.5-14 7.5-14Z" fill="#3182CE" />
          <path d="M19.5 29.5a3 3 0 0 0 3 2.5" stroke="#E0F2FE" strokeWidth="2" strokeLinecap="round" />
          <path d="M38 20c0 0 5 6.2 5 9.5a5 5 0 1 1-10 0c0-3.3 5-9.5 5-9.5Z" fill="#0EA5E9" fillOpacity="0.85" />
          <circle cx="38" cy="14" r="2" fill="#38BDF8" />
        </svg>
      )

    case 'fertilizer':
      // Tied agricultural fertilizer sack + leaf nutrition badge + granules
      return (
        <svg viewBox="0 0 56 56" fill="none" className={className} aria-hidden="true">
          <rect width="56" height="56" rx="14" fill="#E6F8F4" />
          <path d="M22 13h12l-2 5h-8l-2-5Z" fill="#089981" />
          <path d="M18 20c0-1.5 1.2-2.5 2.8-2.5h14.4c1.6 0 2.8 1 2.8 2.5l3 18.5a5.5 5.5 0 0 1-5.4 6.5H20.4A5.5 5.5 0 0 1 15 38.5L18 20Z" fill="#FFFFFF" stroke="#089981" strokeWidth="2.2" />
          <path d="M20 18h16" stroke="#065F46" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M28 36v-8" stroke="#089981" strokeWidth="2" strokeLinecap="round" />
          <path d="M28 31c-4 0-6.5-2.6-6.5-5.8 3.6 0 6.5 2 6.5 5.8Z" fill="#14B8A6" />
          <path d="M28 29.5c4 0 6.5-2.6 6.5-5.8-3.6 0-6.5 2-6.5 5.8Z" fill="#089981" />
          <circle cx="43" cy="39" r="2" fill="#089981" />
          <circle cx="45" cy="43" r="1.5" fill="#14B8A6" />
        </svg>
      )

    case 'harvest':
      // Woven harvest basket filled with ripe tropical fruits & foliage
      return (
        <svg viewBox="0 0 56 56" fill="none" className={className} aria-hidden="true">
          <rect width="56" height="56" rx="14" fill="#FEF8E7" />
          <circle cx="22" cy="23" r="6.5" fill="#EA8A28" />
          <circle cx="33" cy="22" r="7" fill="#D99A17" />
          <path d="M29 14c4-2 7-1 8 2-3 2-6 1.5-8-2Z" fill="#16A34A" />
          <path d="M12 27h32l-3.5 14a4.5 4.5 0 0 1-4.4 3.5H19.9a4.5 4.5 0 0 1-4.4-3.5L12 27Z" fill="#D97706" fillOpacity="0.18" stroke="#B45309" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M14 33h28M16 39h24M23 27l1.5 17M33 27l-1.5 17" stroke="#B45309" strokeWidth="1.6" strokeLinecap="round" opacity="0.65" />
        </svg>
      )

    case 'economics':
      // Growth bar chart + upward trend arrow + golden coin
      return (
        <svg viewBox="0 0 56 56" fill="none" className={className} aria-hidden="true">
          <rect width="56" height="56" rx="14" fill="#E8F6EE" />
          <rect x="13" y="33" width="6.5" height="11" rx="2.5" fill="#86EFAC" />
          <rect x="23" y="27" width="6.5" height="17" rx="2.5" fill="#16A34A" />
          <rect x="33" y="21" width="6.5" height="23" rx="2.5" fill="#064E3B" />
          <path d="M14 26l9-6 7 3 10-9" stroke="#087A43" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M35 14h5v5" stroke="#087A43" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="43" cy="39" r="6" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="1.8" />
          <path d="M43 36.2v5.6M41 39h4" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      )

    case 'units':
      // Calibrated measurement ruler + bidirectional swap arrows
      return (
        <svg viewBox="0 0 56 56" fill="none" className={className} aria-hidden="true">
          <rect width="56" height="56" rx="14" fill="#F3EEFF" />
          <rect x="11" y="29" width="34" height="12" rx="3.5" fill="#FFFFFF" stroke="#805AD5" strokeWidth="2" />
          <path d="M17 29v5M23 29v3.5M29 29v5M35 29v3.5M41 29v5" stroke="#805AD5" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M16 17h20M31 12.5L36 17l-5 4.5" stroke="#6B46C1" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M40 23H20M25 18.5L20 23l5 4.5" stroke="#805AD5" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )

    case 'market':
      // Agricultural market awning + price tag & trend indicator
      return (
        <svg viewBox="0 0 56 56" fill="none" className={className} aria-hidden="true">
          <rect width="56" height="56" rx="14" fill="#EEF2FF" />
          <path d="M13 24h30v17a3 3 0 0 1-3 3H16a3 3 0 0 1-3-3V24Z" fill="#FFFFFF" stroke="#4338CA" strokeWidth="2" />
          <path d="M11 23l3.5-9h27l3.5 9a4 4 0 0 1-7.5 1.8 4 4 0 0 1-6.5 0 4 4 0 0 1-6 0 4 4 0 0 1-6.5 0A4 4 0 0 1 11 23Z" fill="#6366F1" fillOpacity="0.2" stroke="#4338CA" strokeWidth="2" strokeLinejoin="round" />
          <path d="M19 37l5.5-5 4.5 3.5 7.5-7" stroke="#087A43" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M32.5 28.5h4v4" stroke="#087A43" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )
  }
}

/**
 * Compact warm agricultural produce basket illustration for Market Empty State.
 */
export function MarketEmptyBasketIllustration({ className = 'w-24 h-20 shrink-0' }: { className?: string }) {
  return (
    <svg viewBox="0 0 112 96" fill="none" className={className} aria-hidden="true">
      <ellipse cx="56" cy="82" rx="38" ry="7" fill="#DCEAE1" fillOpacity="0.7" />
      <circle cx="43" cy="37" r="11" fill="#F59E0B" fillOpacity="0.9" />
      <circle cx="62" cy="34" r="12" fill="#16A34A" fillOpacity="0.88" />
      <circle cx="74" cy="41" r="9" fill="#EA8A28" fillOpacity="0.9" />
      <path d="M58 19c7-4 13-2 15 4-6 3-11 2-15-4Z" fill="#087A43" />
      <path d="M22 44h68l-7 28a8 8 0 0 1-7.8 6H36.8a8 8 0 0 1-7.8-6L22 44Z" fill="#FFFFFF" stroke="#087A43" strokeWidth="2.6" strokeLinejoin="round" />
      <path d="M18 44h76" stroke="#064E3B" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M28 55h56M31 66h50M42 44l3 34M56 44v34M70 44l-3 34" stroke="#087A43" strokeWidth="1.8" strokeLinecap="round" opacity="0.35" />
      <rect x="73" y="16" width="22" height="14" rx="5" fill="#EAF7EF" stroke="#087A43" strokeWidth="1.8" />
      <path d="M78 23h12" stroke="#087A43" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}
