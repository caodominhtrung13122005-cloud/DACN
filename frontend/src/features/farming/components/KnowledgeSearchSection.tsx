import { useMemo, useState, type RefObject } from 'react'
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Layers,
  Leaf,
  RotateCcw,
  Search,
  X,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { CROP_CATEGORIES } from '../../../data/farming/categories'
import {
  SOUTHERN_CROP_CATALOG,
  type CropCatalogEntry,
  type FarmingAiNavigationContract,
  type FarmingAiTopicKey,
} from '../../../data/farming/cropCatalog'
import type {
  CropCategory,
  CropCategoryKey,
  PublicCrop,
  PublicPlantIssue,
} from '../types'
import { normalizeVietnameseSearch } from '../utils/searchUtils'
import { CropCatalogIcon } from './CropCatalogIcon'
import { CropCategoriesSection } from './CropCategoriesSection'
import { CropQuickViewPanel } from './CropQuickViewPanel'

export interface KnowledgeSearchSectionProps {
  categories?: CropCategory[]
  publicCrops?: PublicCrop[]
  publicIssues?: PublicPlantIssue[]
  selectedCategory: CropCategoryKey
  onSelectCategory: (category: CropCategoryKey) => void
  searchQuery: string
  onSearchChange: (query: string) => void
  searchInputRef?: RefObject<HTMLInputElement | null>
}

const INITIAL_VISIBLE_COUNT = 6
const LOAD_MORE_STEP = 6
const EMPTY_PUBLIC_CROPS: PublicCrop[] = []
const AI_NAVIGATION_STORAGE_KEY = 'mekagreen_ai_navigation_contract'

/**
 * Section 2: Thư viện cây trồng (Task FARMING-UI-REFINEMENT-011)
 * - Clean layout matching Owner's reference mockup:
 *   1) Header: "Thư viện cây trồng" on left + "6 nhóm cây trồng | 52 loại cây" on right
 *   2) Rounded Search Bar
 *   3) 6 Horizontal Category Tabs
 *   4) 3-Column Crop Cards with 52 custom SVG icons + Crop Name + "Đang cập nhật" + ChevronRight "›"
 *   5) Inline CropQuickViewPanel on click + single "Xem thêm / Thu gọn" control
 */
export function KnowledgeSearchSection({
  categories = CROP_CATEGORIES,
  publicCrops = EMPTY_PUBLIC_CROPS,
  selectedCategory = 'fruit',
  onSelectCategory,
  searchQuery = '',
  onSearchChange,
  searchInputRef,
}: KnowledgeSearchSectionProps) {
  const navigate = useNavigate()
  const [visibleCount, setVisibleCount] = useState<number>(INITIAL_VISIBLE_COUNT)
  const [selectedCrop, setSelectedCrop] = useState<CropCatalogEntry | null>(null)
  const [selectedTopic, setSelectedTopic] =
    useState<FarmingAiTopicKey>('planting_care')
  const [showAiComingSoonNotice, setShowAiComingSoonNotice] = useState(false)

  const safeCategories = useMemo(
    () =>
      Array.isArray(categories) && categories.length > 0
        ? categories
        : CROP_CATEGORIES,
    [categories]
  )
  const safePublicCrops = useMemo(
    () => (Array.isArray(publicCrops) ? publicCrops : EMPTY_PUBLIC_CROPS),
    [publicCrops]
  )

  // Publication Gate check: ONLY slugs present in MySQL publicCrops are treated as published
  const publishedCropSlugs = useMemo(
    () => new Set(safePublicCrops.map((c) => c.slug)),
    [safePublicCrops]
  )

  // Merge 52-crop Southern reference catalog with any newly published DB crops not yet in static catalog
  const combinedCatalog = useMemo<CropCatalogEntry[]>(() => {
    const existingSlugs = new Set(SOUTHERN_CROP_CATALOG.map((c) => c.slug))
    const extraPublishedEntries: CropCatalogEntry[] = []

    for (const pub of safePublicCrops) {
      if (!existingSlugs.has(pub.slug)) {
        extraPublishedEntries.push({
          slug: pub.slug,
          name: pub.commonName,
          categoryKey: pub.categoryKey,
          aliases: pub.scientificName ? [pub.scientificName] : [],
        })
      }
    }

    return [...extraPublishedEntries, ...SOUTHERN_CROP_CATALOG]
  }, [safePublicCrops])

  const categoryNameMap = useMemo(() => {
    const map = new Map<CropCategoryKey, string>()
    for (const cat of safeCategories) {
      map.set(cat.key, cat.name)
    }
    return map
  }, [safeCategories])

  const normalizedQuery = useMemo(
    () => normalizeVietnameseSearch(searchQuery),
    [searchQuery]
  )
  const hasSearchQuery = normalizedQuery.length > 0

  const handleCategorySelect = (category: CropCategoryKey) => {
    onSelectCategory(category)
    setVisibleCount(INITIAL_VISIBLE_COUNT)
    setSelectedCrop(null)
    setShowAiComingSoonNotice(false)
    if (hasSearchQuery) {
      onSearchChange('')
    }
  }

  const handleSearchQueryChange = (nextQuery: string) => {
    onSearchChange(nextQuery)
    if (!selectedCrop) return

    const nextNormalized = normalizeVietnameseSearch(nextQuery)
    const nextHasQuery = nextNormalized.length > 0
    const nextMatching = nextHasQuery
      ? combinedCatalog.filter((crop) => {
          const tokens = nextNormalized.split(' ').filter(Boolean)
          const searchableText = [
            normalizeVietnameseSearch(crop.name),
            ...crop.aliases.map((a) => normalizeVietnameseSearch(a)),
            normalizeVietnameseSearch(categoryNameMap.get(crop.categoryKey) || ''),
          ].join(' ')
          return tokens.every((token) => searchableText.includes(token))
        })
      : combinedCatalog
          .filter((crop) => crop.categoryKey === selectedCategory)
          .slice(0, visibleCount)

    if (!nextMatching.some((c) => c.slug === selectedCrop.slug)) {
      setSelectedCrop(null)
      setShowAiComingSoonNotice(false)
    }
  }

  const handleSelectCrop = (crop: CropCatalogEntry) => {
    if (selectedCrop?.slug === crop.slug) {
      setSelectedCrop(null)
      setShowAiComingSoonNotice(false)
      return
    }
    setSelectedCrop(crop)
    setSelectedTopic('planting_care')
    setShowAiComingSoonNotice(false)
  }

  const handleSelectTopic = (topic: FarmingAiTopicKey) => {
    setSelectedTopic(topic)
    setShowAiComingSoonNotice(false)
  }

  const handleAskAiClick = (contract: FarmingAiNavigationContract) => {
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        window.sessionStorage.setItem(
          AI_NAVIGATION_STORAGE_KEY,
          JSON.stringify(contract)
        )
      }
    } catch {
      // Ignore storage quota errors
    }
    navigate(contract.targetUrl)
  }

  const matchingCrops = useMemo(() => {
    const filtered = hasSearchQuery
      ? combinedCatalog.filter((crop) => {
          const tokens = normalizedQuery.split(' ').filter(Boolean)
          const searchableText = [
            normalizeVietnameseSearch(crop.name),
            ...crop.aliases.map((a) => normalizeVietnameseSearch(a)),
            normalizeVietnameseSearch(categoryNameMap.get(crop.categoryKey) || ''),
          ].join(' ')
          return tokens.every((token) => searchableText.includes(token))
        })
      : combinedCatalog.filter((crop) => crop.categoryKey === selectedCategory)

    // Surface published MySQL crops first within the matching set
    return [...filtered].sort((a, b) => {
      const aPub = publishedCropSlugs.has(a.slug) ? 0 : 1
      const bPub = publishedCropSlugs.has(b.slug) ? 0 : 1
      return aPub - bPub
    })
  }, [hasSearchQuery, normalizedQuery, selectedCategory, categoryNameMap, combinedCatalog, publishedCropSlugs])

  const totalMatchingCount = matchingCrops.length

  const displayedCrops = useMemo(() => {
    if (hasSearchQuery) {
      return matchingCrops
    }
    return matchingCrops.slice(0, visibleCount)
  }, [matchingCrops, hasSearchQuery, visibleCount])

  // Ensure QuickView only displays if selectedCrop is currently visible in displayedCrops
  const activeVisibleSelectedCrop = useMemo(() => {
    if (!selectedCrop) return null
    return displayedCrops.some((c) => c.slug === selectedCrop.slug)
      ? selectedCrop
      : null
  }, [selectedCrop, displayedCrops])

  const activeCategoryObj = useMemo(
    () =>
      safeCategories.find((c) => c.key === selectedCategory) ||
      safeCategories[0],
    [safeCategories, selectedCategory]
  )

  const remainingCount = Math.max(0, totalMatchingCount - visibleCount)

  const handleExpandOrCollapse = () => {
    if (remainingCount > 0) {
      setVisibleCount((prev) =>
        Math.min(totalMatchingCount, prev + LOAD_MORE_STEP)
      )
    } else {
      const collapsedCrops = matchingCrops.slice(0, INITIAL_VISIBLE_COUNT)
      if (
        selectedCrop &&
        !collapsedCrops.some((c) => c.slug === selectedCrop.slug)
      ) {
        setSelectedCrop(null)
        setShowAiComingSoonNotice(false)
      }
      setVisibleCount(INITIAL_VISIBLE_COUNT)
    }
  }

  return (
    <section
      id="knowledge-search"
      aria-labelledby="library-section-heading"
      className="space-y-3.5"
    >
      {/* 1. Section Header + Dynamic Total Group & Crop Counts */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Leaf
            className="w-5 h-5 text-[#087F5B] shrink-0"
            aria-hidden="true"
          />
          <h2
            id="library-section-heading"
            className="font-heading font-extrabold text-xl sm:text-2xl text-[#063D2C] tracking-tight"
          >
            Thư viện cây trồng
          </h2>
        </div>

        <div
          id="library-total-stats"
          className="inline-flex items-center gap-2.5 text-xs sm:text-sm font-bold text-[#063D2C]"
        >
          <span className="inline-flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-[#087F5B]" aria-hidden="true" />
            <span>{safeCategories.length} nhóm cây trồng</span>
          </span>
          <span className="text-stone-300" aria-hidden="true">
            |
          </span>
          <span>{combinedCatalog.length} loại cây</span>
          {safePublicCrops.length > 0 && (
            <>
              <span className="text-stone-300" aria-hidden="true">
                |
              </span>
              <span className="text-[#087F5B]">
                {safePublicCrops.length} hồ sơ đã công bố
              </span>
            </>
          )}
        </div>
      </div>

      {/* 2. Search Bar Placed Immediately Below Library Heading */}
      <div className="relative flex items-center">
        <label htmlFor="library-crop-search-input" className="sr-only">
          Tìm cây trồng trong thư viện
        </label>
        <Search
          className="z-10 w-4 h-4 text-stone-400 absolute left-4 pointer-events-none"
          aria-hidden="true"
        />
        <input
          ref={searchInputRef}
          id="library-crop-search-input"
          type="search"
          value={searchQuery}
          onChange={(e) => handleSearchQueryChange(e.target.value)}
          placeholder="Tìm cây trồng (ví dụ: xoài, sầu riêng, lúa...)"
          className="w-full pl-10 pr-10 py-2.5 sm:py-3 text-xs sm:text-sm text-stone-900 bg-white border border-stone-200/90 rounded-full shadow-2xs placeholder:text-stone-400 focus:outline-none focus:ring-1 focus:ring-[#087F5B] focus:border-[#087F5B] transition-colors"
        />
        {searchQuery.trim().length > 0 && (
          <button
            id="library-search-clear-btn"
            type="button"
            onClick={() => {
              handleSearchQueryChange('')
              searchInputRef?.current?.focus()
            }}
            aria-label="Xóa nội dung tìm kiếm"
            className="z-10 absolute right-3.5 p-1 rounded-full text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* 3. Six Horizontal Crop Category Tabs */}
      <CropCategoriesSection
        categories={safeCategories}
        selectedCategory={selectedCategory}
        isSearchingAll={hasSearchQuery}
        onSelectCategory={handleCategorySelect}
      />

      {/* 4. Clean 3-Column Crop Cards Grid (No outer wrapper clutter) */}
      {displayedCrops.length > 0 ? (
        <div className="space-y-3">
          <div
            id="crop-text-cards-grid"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3"
          >
            {displayedCrops.map((crop) => {
              const isPublished = publishedCropSlugs.has(crop.slug)
              const isSelected = activeVisibleSelectedCrop?.slug === crop.slug

              return (
                <button
                  key={crop.slug}
                  id={`crop-card-btn-${crop.slug}`}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleSelectCrop(crop)}
                  className={`group flex items-center justify-between gap-2.5 rounded-2xl border px-4 py-3 text-left transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B] ${
                    isSelected
                      ? 'bg-[#EAF8EF] border-[#087F5B] ring-1 ring-[#087F5B] shadow-2xs'
                      : 'bg-white border-stone-200/90 hover:border-[#087F5B]/65 hover:bg-[#F5FBF7] shadow-2xs'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <CropCatalogIcon
                      slug={crop.slug}
                      className="w-8 h-8 shrink-0 transition-transform duration-150 group-hover:scale-105"
                    />
                    <span
                      className={`font-heading font-bold text-sm sm:text-[15px] leading-snug ${
                        isSelected
                          ? 'text-[#063D2C]'
                          : 'text-stone-900 group-hover:text-[#063D2C]'
                      }`}
                    >
                      {crop.name}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isPublished ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#E3F5EA] text-[#087F5B] border border-[#B2E2C4]">
                        <CheckCircle2
                          className="w-3 h-3 shrink-0"
                          aria-hidden="true"
                        />
                        <span>Đã có hướng dẫn</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#FEF5DF] text-[#B4690E]">
                        Đang cập nhật
                      </span>
                    )}

                    <ChevronRight
                      className={`w-4 h-4 transition-transform ${
                        isSelected
                          ? 'text-[#087F5B] rotate-90'
                          : 'text-stone-400 group-hover:text-[#087F5B] group-hover:translate-x-0.5'
                      }`}
                      aria-hidden="true"
                    />
                  </div>
                </button>
              )
            })}
          </div>

          {/* Inline Quick View Panel (Rendered ONLY when selected crop is visible in current list) */}
          {activeVisibleSelectedCrop && (
            <CropQuickViewPanel
              key={activeVisibleSelectedCrop.slug}
              crop={activeVisibleSelectedCrop}
              categoryName={
                categoryNameMap.get(activeVisibleSelectedCrop.categoryKey) ||
                'Cây trồng Nam Bộ'
              }
              isPublished={publishedCropSlugs.has(
                activeVisibleSelectedCrop.slug
              )}
              selectedTopic={selectedTopic}
              onSelectTopic={handleSelectTopic}
              onClose={() => {
                setSelectedCrop(null)
                setShowAiComingSoonNotice(false)
              }}
              showAiComingSoonNotice={showAiComingSoonNotice}
              onAskAiClick={handleAskAiClick}
            />
          )}

          {/* Single Compact "Xem thêm / Thu gọn" Control */}
          {!hasSearchQuery && totalMatchingCount > INITIAL_VISIBLE_COUNT && (
            <button
              id="toggle-more-crops-btn"
              type="button"
              onClick={handleExpandOrCollapse}
              className="w-full py-2 px-4 rounded-xl border border-stone-200/90 bg-white hover:bg-[#F5FBF7] hover:border-[#087F5B]/50 text-xs sm:text-sm font-bold text-[#087F5B] flex items-center justify-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B]"
            >
              {remainingCount > 0 ? (
                <>
                  <span>
                    Xem thêm {Math.min(LOAD_MORE_STEP, remainingCount)} cây
                  </span>
                  <ChevronDown className="w-4 h-4" aria-hidden="true" />
                </>
              ) : (
                <>
                  <span>Thu gọn danh sách</span>
                  <ChevronUp className="w-4 h-4" aria-hidden="true" />
                </>
              )}
            </button>
          )}
        </div>
      ) : (
        /* Empty Search State */
        <div
          id="crop-search-empty-state"
          className="rounded-2xl border border-stone-200 bg-white p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
        >
          <div className="space-y-1">
            <p className="font-heading font-bold text-sm sm:text-base text-stone-900">
              Không tìm thấy cây trồng khớp với từ khóa &ldquo;
              {searchQuery.trim()}&rdquo;
            </p>
            <p className="text-xs sm:text-sm text-stone-600">
              Bạn hãy thử từ khóa khác (ví dụ: xoài, sầu riêng, lúa, dừa...)
              hoặc xóa tìm kiếm để xem danh sách theo nhóm.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSearchChange('')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs sm:text-sm font-bold text-[#087F5B] bg-[#E9F7EE] hover:bg-[#DAF2E2] border border-[#CBEAD5] transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Quay lại nhóm {activeCategoryObj?.name}</span>
          </button>
        </div>
      )}
    </section>
  )
}

export default KnowledgeSearchSection
