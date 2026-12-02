import { useEffect, useRef, useState } from 'react'
import { CROP_CATEGORIES } from '../../data/farming/categories'
import type { CropCategory, CropCategoryKey, PublicCrop } from '../../features/farming/types'
import {
  FarmingAiAssistantSection,
  FarmingCoreModulesSection,
  FarmingGuideAndFaqSection,
  FarmingHubHeader,
  KnowledgeSearchSection,
} from '../../features/farming/components'
import { useAuth } from '../../features/auth/AuthContext'
import { cropLibraryService } from '../../services/api/cropLibraryService'

const VALID_CATEGORY_KEYS = new Set<CropCategoryKey>([
  'fruit',
  'vegetable',
  'food_crop',
  'industrial',
  'legume',
  'flower_ornamental',
])

function toCategoryKey(raw: string | undefined): CropCategoryKey {
  if (raw && VALID_CATEGORY_KEYS.has(raw as CropCategoryKey)) {
    return raw as CropCategoryKey
  }
  return 'fruit'
}

export function FarmingSolutionsPage() {
  const { user, isAuthenticated } = useAuth()
  const [selectedCategory, setSelectedCategory] = useState<CropCategoryKey>('fruit')
  const [searchQuery, setSearchQuery] = useState('')

  const [categories, setCategories] = useState<CropCategory[]>(CROP_CATEGORIES)
  const [publicCrops, setPublicCrops] = useState<PublicCrop[]>([])

  const searchInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    let active = true

    async function loadLibraryFromApi() {
      try {
        const [apiCategories, apiCrops] = await Promise.all([
          cropLibraryService.getPublicCategories(),
          cropLibraryService.getPublicCrops({ per_page: 50 }),
        ])

        if (!active) return

        if (apiCategories.length > 0) {
          const mappedCategories: CropCategory[] = apiCategories
            .filter((cat) => VALID_CATEGORY_KEYS.has(cat.key as CropCategoryKey))
            .map((cat) => ({
              key: cat.key as CropCategoryKey,
              name: cat.name,
              slug: cat.slug,
              description: cat.description || '',
              iconName: cat.icon_name || undefined,
              displayOrder: cat.display_order,
            }))

          if (mappedCategories.length > 0) {
            setCategories(mappedCategories)
          }
        }

        const mappedCrops: PublicCrop[] = apiCrops.map((crop) => ({
          id: String(crop.id),
          slug: crop.slug,
          commonName: crop.common_name,
          scientificName: crop.scientific_name || '',
          categoryKey: toCategoryKey(crop.category?.key),
          shortDescription: crop.short_description,
          status: 'verified',
          reviewedBy: '',
          reviewedAt: '',
          publishedAt: '',
        }))

        setPublicCrops(mappedCrops)
      } catch {
        // Keep safe empty published state on network failure (never expose unverified drafts)
        if (active) {
          setPublicCrops([])
        }
      }
    }

    void loadLibraryFromApi()

    return () => {
      active = false
    }
  }, [])

  const handleFocusLibrarySearch = () => {
    const searchEl = searchInputRef.current
    if (searchEl) {
      searchEl.scrollIntoView({ behavior: 'smooth', block: 'center' })
      window.setTimeout(() => {
        searchEl.focus({ preventScroll: true })
      }, 220)
    } else if (typeof document !== 'undefined') {
      document
        .getElementById('knowledge-search')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  return (
    <div className="bg-[#FAFAF7] min-h-[calc(100vh-80px)] py-5 sm:py-6 text-stone-900">
      <div className="max-w-7xl xl:max-w-[1380px] 2xl:max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 2xl:px-10 space-y-6 sm:space-y-7">
        {/* 1. Hero Banner: 160–180px horizontal Mekong Delta landscape banner */}
        <FarmingHubHeader />

        {/* 2. Thư viện cây trồng Nam Bộ: MySQL published crops synced with 52-crop Southern reference catalog (58 SVG icons preserved) */}
        <KnowledgeSearchSection
          categories={categories}
          publicCrops={publicCrops}
          publicIssues={[]}
          selectedCategory={selectedCategory}
          onSelectCategory={setSelectedCategory}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchInputRef={searchInputRef}
        />

        {/* 3 & 4. Side-by-Side Differentiated Action Cards: Meka AI vs. Cổng Nông dân */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5 items-stretch">
          <FarmingAiAssistantSection />
          <FarmingCoreModulesSection user={user} isAuthenticated={isAuthenticated} />
        </div>

        {/* 5. Balanced Bottom 3-Column Row with real actions only */}
        <FarmingGuideAndFaqSection onFocusLibrarySearch={handleFocusLibrarySearch} />
      </div>
    </div>
  )
}

export default FarmingSolutionsPage
