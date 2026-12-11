import {
  resolveCatalogSlug,
  SOUTHERN_CROP_CATALOG,
  type CropCatalogEntry,
} from '../../../data/farming/cropCatalog.ts'
import type { PublicMapProvinceEntry } from '../../../types/publicMap.ts'
import type { CropCategoryKey } from '../types/index.ts'
import { normalizeVietnameseSearch } from './searchUtils.ts'

export interface CropCategoryVisualTheme {
  key: CropCategoryKey
  label: string
  fallbackSlug: string
  bg: string
  border: string
  text: string
}

export const CROP_CATEGORY_VISUAL_THEMES: Record<CropCategoryKey, CropCategoryVisualTheme> = {
  fruit: {
    key: 'fruit',
    label: 'Cây ăn trái',
    fallbackSlug: 'xoai',
    bg: '#ECFDF3',
    border: '#CBEAD5',
    text: '#065F46',
  },
  food_crop: {
    key: 'food_crop',
    label: 'Cây lương thực',
    fallbackSlug: 'lua-nuoc',
    bg: '#FEF9E7',
    border: '#F3DF9B',
    text: '#854D0E',
  },
  vegetable: {
    key: 'vegetable',
    label: 'Rau màu',
    fallbackSlug: 'cai-xanh',
    bg: '#F0FDF4',
    border: '#BBF7D0',
    text: '#166534',
  },
  industrial: {
    key: 'industrial',
    label: 'Cây công nghiệp',
    fallbackSlug: 'dua-xiem',
    bg: '#F4F7EE',
    border: '#D5E1BE',
    text: '#3F6212',
  },
  legume: {
    key: 'legume',
    label: 'Cây họ đậu',
    fallbackSlug: 'dau-phong',
    bg: '#FBF6EB',
    border: '#E9D6B0',
    text: '#78350F',
  },
  flower_ornamental: {
    key: 'flower_ornamental',
    label: 'Hoa và cây cảnh',
    fallbackSlug: 'mai-vang',
    bg: '#FEF5F7',
    border: '#F6D0DA',
    text: '#9D174D',
  },
}

const CATEGORY_NORMALIZATION_MAP: Record<string, CropCategoryKey> = {
  fruit: 'fruit',
  'cay an trai': 'fruit',
  'trai cay': 'fruit',
  food_crop: 'food_crop',
  foodcrop: 'food_crop',
  grain: 'food_crop',
  'cay luong thuc': 'food_crop',
  'luong thuc': 'food_crop',
  vegetable: 'vegetable',
  'rau mau': 'vegetable',
  'rau an la': 'vegetable',
  'rau an qua': 'vegetable',
  industrial: 'industrial',
  'cay cong nghiep': 'industrial',
  legume: 'legume',
  'cay ho dau': 'legume',
  'ho dau': 'legume',
  flower_ornamental: 'flower_ornamental',
  flower: 'flower_ornamental',
  ornamental: 'flower_ornamental',
  'hoa va cay canh': 'flower_ornamental',
  'hoa cay canh': 'flower_ornamental',
}

export function normalizeCropCategoryKey(raw?: string | null): CropCategoryKey | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed) return null
  const lower = trimmed.toLowerCase()
  if (lower in CATEGORY_NORMALIZATION_MAP) {
    return CATEGORY_NORMALIZATION_MAP[lower]
  }
  const normalized = normalizeVietnameseSearch(trimmed).replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (normalized in CATEGORY_NORMALIZATION_MAP) {
    return CATEGORY_NORMALIZATION_MAP[normalized]
  }
  return null
}

// Precomputed lookup indexes from the single canonical 52-crop SOUTHERN_CROP_CATALOG
const CATALOG_BY_SLUG = new Map<string, CropCatalogEntry>()
const EXACT_TERM_INDEX = new Map<string, CropCatalogEntry>()
const SUBSTRING_TERMS: Array<{ term: string; entry: CropCatalogEntry }> = []

for (const entry of SOUTHERN_CROP_CATALOG) {
  CATALOG_BY_SLUG.set(entry.slug, entry)

  const terms = [entry.name, ...entry.aliases, entry.slug.replace(/-/g, ' ')]
  for (const rawTerm of terms) {
    const norm = normalizeVietnameseSearch(rawTerm)
    if (!norm) continue
    if (!EXACT_TERM_INDEX.has(norm)) {
      EXACT_TERM_INDEX.set(norm, entry)
    }
    SUBSTRING_TERMS.push({ term: norm, entry })
  }
}

// Sort longest term first so "dua hau" matches before "dua", "buoi da xanh" before "buoi", etc.
SUBSTRING_TERMS.sort((a, b) => b.term.length - a.term.length)

function containsWholeWords(haystack: string, needle: string): boolean {
  if (!haystack || !needle) return false
  if (haystack === needle) return true
  const paddedHaystack = ` ${haystack} `
  return paddedHaystack.includes(` ${needle} `)
}

// Diacritic-preserving single-word crop nouns that would be ambiguous if accents were stripped
// (e.g. "dừa" coconut vs "dưa" melon).
const ACCENTED_WORD_SLUG_MAP: ReadonlyArray<{ word: string; slug: string }> = [
  { word: 'dừa', slug: 'dua-xiem' },
]

function normalizeAccentedLowerWords(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export interface CropIconInput {
  slug?: string | null
  cropKey?: string | null
  name?: string | null
  category?: string | null
}

export type CropIconMatchKind = 'catalog' | 'category_fallback' | 'none'

export interface ResolvedCropIcon {
  iconSlug: string | null
  catalogEntry: CropCatalogEntry | null
  categoryKey: CropCategoryKey | null
  theme: CropCategoryVisualTheme | null
  matchKind: CropIconMatchKind
  label: string
}

/**
 * Canonical 3-layer crop icon resolver backed strictly by SOUTHERN_CROP_CATALOG (52 SVG icons):
 * 1. Exact catalog slug / published slug / normalized Vietnamese name & alias match.
 * 2. Category representative icon fallback for custom non-catalog crops.
 * 3. `none` (caller renders Trees / Sprout or neutral state without inventing fake crop icons).
 */
export function resolveCropIconVisual(input: CropIconInput): ResolvedCropIcon {
  const displayLabel = (input.name || input.slug || input.cropKey || '').trim()

  // Layer 1A: Explicit slug or cropKey lookup
  for (const rawCandidate of [input.slug, input.cropKey]) {
    if (!rawCandidate) continue
    const canonicalSlug = resolveCatalogSlug(rawCandidate.trim().toLowerCase())
    const direct = CATALOG_BY_SLUG.get(canonicalSlug)
    if (direct) {
      return {
        iconSlug: direct.slug,
        catalogEntry: direct,
        categoryKey: direct.categoryKey,
        theme: CROP_CATEGORY_VISUAL_THEMES[direct.categoryKey],
        matchKind: 'catalog',
        label: displayLabel || direct.name,
      }
    }
  }

  // Layer 1B: Normalized Vietnamese name & alias matching (exact -> whole-word containment)
  for (const rawText of [input.name, input.cropKey, input.slug]) {
    if (!rawText) continue
    const norm = normalizeVietnameseSearch(rawText.replace(/[_-]+/g, ' '))
    if (!norm) continue

    const exact = EXACT_TERM_INDEX.get(norm)
    if (exact) {
      return {
        iconSlug: exact.slug,
        catalogEntry: exact,
        categoryKey: exact.categoryKey,
        theme: CROP_CATEGORY_VISUAL_THEMES[exact.categoryKey],
        matchKind: 'catalog',
        label: displayLabel || exact.name,
      }
    }

    const wholeWord = SUBSTRING_TERMS.find(({ term }) => containsWholeWords(norm, term))
    if (wholeWord) {
      return {
        iconSlug: wholeWord.entry.slug,
        catalogEntry: wholeWord.entry,
        categoryKey: wholeWord.entry.categoryKey,
        theme: CROP_CATEGORY_VISUAL_THEMES[wholeWord.entry.categoryKey],
        matchKind: 'catalog',
        label: displayLabel || wholeWord.entry.name,
      }
    }

    const accentedNorm = normalizeAccentedLowerWords(rawText)
    for (const { word, slug } of ACCENTED_WORD_SLUG_MAP) {
      if (containsWholeWords(accentedNorm, word)) {
        const matched = CATALOG_BY_SLUG.get(slug)
        if (matched) {
          return {
            iconSlug: matched.slug,
            catalogEntry: matched,
            categoryKey: matched.categoryKey,
            theme: CROP_CATEGORY_VISUAL_THEMES[matched.categoryKey],
            matchKind: 'catalog',
            label: displayLabel || matched.name,
          }
        }
      }
    }
  }

  // Layer 2: Category representative fallback for custom crops not in the 52-crop catalog
  const catKey = normalizeCropCategoryKey(input.category)
  if (catKey) {
    const theme = CROP_CATEGORY_VISUAL_THEMES[catKey]
    return {
      iconSlug: theme.fallbackSlug,
      catalogEntry: CATALOG_BY_SLUG.get(theme.fallbackSlug) ?? null,
      categoryKey: catKey,
      theme,
      matchKind: 'category_fallback',
      label: displayLabel || theme.label,
    }
  }

  // Layer 3: Unresolved -> neutral/Trees fallback
  return {
    iconSlug: null,
    catalogEntry: null,
    categoryKey: null,
    theme: null,
    matchKind: 'none',
    label: displayLabel,
  }
}

export interface WeightedCropIconInput extends CropIconInput {
  /** Primary ranking metric (e.g., listings_count or active season priority). */
  weight?: number
  /** Secondary tie-breaker metric (e.g., available_quantity_kg). */
  secondaryWeight?: number
}

export interface AggregatedCropIconChip extends ResolvedCropIcon {
  iconSlug: string
  totalWeight: number
  totalSecondaryWeight: number
  sourceCount: number
}

export interface DistinctCropIconSelection {
  visible: AggregatedCropIconChip[]
  all: AggregatedCropIconChip[]
  overflowCount: number
  totalDistinct: number
}

/**
 * Deduplicate and rank real crop items into up to `maxIcons` distinct SVG icons + `+N` overflow.
 * Multiple listings/seasons of the same crop are merged into one icon with summed weights.
 */
export function selectDistinctCropIcons(
  items: ReadonlyArray<WeightedCropIconInput>,
  maxIcons = 3,
): DistinctCropIconSelection {
  const bySlug = new Map<string, AggregatedCropIconChip>()

  for (const item of items) {
    const resolved = resolveCropIconVisual(item)
    if (!resolved.iconSlug) continue

    const w = Number.isFinite(item.weight) ? Number(item.weight) : 1
    const sw = Number.isFinite(item.secondaryWeight) ? Number(item.secondaryWeight) : 0
    const existing = bySlug.get(resolved.iconSlug)

    if (existing) {
      existing.totalWeight += w
      existing.totalSecondaryWeight += sw
      existing.sourceCount += 1
      if (existing.matchKind === 'category_fallback' && resolved.matchKind === 'catalog') {
        existing.matchKind = 'catalog'
        existing.catalogEntry = resolved.catalogEntry
        existing.label = resolved.label
      }
    } else {
      bySlug.set(resolved.iconSlug, {
        ...resolved,
        iconSlug: resolved.iconSlug,
        totalWeight: w,
        totalSecondaryWeight: sw,
        sourceCount: 1,
      })
    }
  }

  const ranked = Array.from(bySlug.values()).sort((a, b) => {
    if (b.totalWeight !== a.totalWeight) return b.totalWeight - a.totalWeight
    if (b.totalSecondaryWeight !== a.totalSecondaryWeight) {
      return b.totalSecondaryWeight - a.totalSecondaryWeight
    }
    return a.label.localeCompare(b.label, 'vi')
  })

  const limit = Math.max(1, maxIcons)
  const visible = ranked.slice(0, limit)
  const overflowCount = Math.max(0, ranked.length - visible.length)

  return {
    visible,
    all: ranked,
    overflowCount,
    totalDistinct: ranked.length,
  }
}

/**
 * Build icon inputs strictly from REAL province stats returned by `/api/public/map/stats`:
 * - supply mode  -> `published_supply_stats.crops[]` (only when `disclosed`)
 * - farming mode -> `crop_breakdown[]` (only when `crop_breakdown_disclosed`)
 * Returns [] for undisclosed / empty provinces so no fake icon is ever rendered.
 */
export function getProvinceCropIconInputs(
  entry: PublicMapProvinceEntry | undefined | null,
  mode: 'supply' | 'farming',
): WeightedCropIconInput[] {
  if (!entry) return []

  if (mode === 'supply') {
    const stats = entry.published_supply_stats
    if (!stats?.disclosed || !Array.isArray(stats.crops)) return []
    return stats.crops.map((c) => ({
      cropKey: c.crop_key,
      name: c.crop_name,
      category: c.category,
      weight: Number(c.listings_count) || 0,
      secondaryWeight: Number(c.available_quantity_kg) || 0,
    }))
  }

  if (!entry.breakdown_disclosure?.crop_breakdown_disclosed || !Array.isArray(entry.crop_breakdown)) {
    return []
  }
  return entry.crop_breakdown.map((c) => ({
    cropKey: c.crop_key,
    name: c.crop_name,
    category: c.category,
    weight: Number(c.seasons_count) || 0,
    secondaryWeight: Number(c.expected_yield_kg) || 0,
  }))
}

export type ProductionAreaVisualSource = 'seasons' | 'area_name_hint' | 'none'

export interface ResolvedProductionAreaVisual {
  source: ProductionAreaVisualSource
  items: WeightedCropIconInput[]
  selection: DistinctCropIconSelection
  /** Display crop name ONLY when matched via area name fallback (visual-only, never a crop_id) */
  hintCropName: string | null
}

/**
 * Resolve visual crop icon(s) for a Production Area with strict priority:
 * 1. Real cultivated crop seasons (`source: 'seasons'`) — ALWAYS takes precedence.
 * 2. When 0 seasons exist, visual-only catalog match from `areaName` (`source: 'area_name_hint'`)
 *    STRICTLY when `matchKind === 'catalog'` (never invents crop_id or alters business data).
 * 3. `source: 'none'` -> caller renders neutral `Trees` icon.
 */
export function resolveProductionAreaVisual(
  areaName: string | null | undefined,
  seasonCropInputs: ReadonlyArray<WeightedCropIconInput>,
  maxIcons = 3,
): ResolvedProductionAreaVisual {
  const seasonSelection = selectDistinctCropIcons(seasonCropInputs, maxIcons)
  if (seasonSelection.visible.length > 0) {
    return {
      source: 'seasons',
      items: [...seasonCropInputs],
      selection: seasonSelection,
      hintCropName: null,
    }
  }

  const trimmedName = (areaName ?? '').trim()
  if (trimmedName) {
    const inferred = resolveCropIconVisual({ name: trimmedName })
    if (inferred.matchKind === 'catalog' && inferred.iconSlug) {
      const hintLabel = inferred.catalogEntry?.name ?? inferred.label
      const hintItems: WeightedCropIconInput[] = [
        { slug: inferred.iconSlug, name: hintLabel, weight: 1 },
      ]
      return {
        source: 'area_name_hint',
        items: hintItems,
        selection: selectDistinctCropIcons(hintItems, 1),
        hintCropName: hintLabel,
      }
    }
  }

  return {
    source: 'none',
    items: [],
    selection: seasonSelection,
    hintCropName: null,
  }
}
