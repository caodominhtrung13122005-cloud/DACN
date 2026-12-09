import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CROP_CATEGORIES } from '../../data/farming/categories'
import {
  findMergedCropBySlug,
  mergeCatalogWithPublishedCrops,
} from '../../data/farming/cropCatalog'
import type { CropCategory, CropCategoryKey, PublicCrop } from '../../features/farming/types'
import {
  FarmingAiAssistantSection,
  FarmingCoreModulesSection,
  FarmingGuideAndFaqSection,
  FarmingHubHeader,
  KnowledgePracticeBridgeSection,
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

function toCategoryKey(raw: string | null | undefined): CropCategoryKey | null {
  if (raw && VALID_CATEGORY_KEYS.has(raw.trim() as CropCategoryKey)) {
    return raw.trim() as CropCategoryKey
  }
  return null
}

export function FarmingSolutionsPage() {
  const { user, isAuthenticated } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const [searchQuery, setSearchQuery] = useState('')

  const [categories, setCategories] = useState<CropCategory[]>(CROP_CATEGORIES)
  const [publicCrops, setPublicCrops] = useState<PublicCrop[]>([])

  const searchInputRef = useRef<HTMLInputElement | null>(null)

  const mergedCatalog = useMemo(
    () => mergeCatalogWithPublishedCrops(publicCrops),
    [publicCrops]
  )

  const urlCropMatch = useMemo(
    () => findMergedCropBySlug(mergedCatalog, searchParams.get('crop')),
    [mergedCatalog, searchParams]
  )

  const urlCategory = toCategoryKey(searchParams.get('category'))
  const selectedCategory: CropCategoryKey =
    urlCategory ?? urlCropMatch?.categoryKey ?? 'fruit'
  const selectedCropSlug = urlCropMatch?.slug ?? null

  const updateUrlContext = (nextCategory: CropCategoryKey, nextCropSlug: string | null) => {
    const next = new URLSearchParams()
    if (nextCategory && nextCategory !== 'fruit') {
      next.set('category', nextCategory)
    }
    if (nextCropSlug) {
      next.set('crop', nextCropSlug)
    }
    setSearchParams(next, { replace: true })
  }

  const handleSelectCategory = (category: CropCategoryKey) => {
    updateUrlContext(category, null)
  }

  const handleSelectCropSlug = (slug: string | null) => {
    if (!slug) {
      updateUrlContext(selectedCategory, null)
      return
    }
    const matched = findMergedCropBySlug(mergedCatalog, slug)
    const nextCategory = matched ? selectedCategory : selectedCategory
    updateUrlContext(nextCategory, matched?.slug ?? slug)
  }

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
          categoryKey: toCategoryKey(crop.category?.key) ?? 'fruit',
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

  return (
    <div className="bg-[#FAFAF7] min-h-[calc(100vh-80px)] pt-5 pb-16 sm:pt-6 text-stone-900">
      <div className="max-w-7xl xl:max-w-[1260px] mx-auto px-4 sm:px-6 lg:px-8 space-y-6 sm:space-y-7">
        {/* 1. Hero Banner: 160–176px horizontal Mekong Delta landscape banner */}
        <FarmingHubHeader />

        {/* 2. Thư viện cây trồng Nam Bộ (52 cây chuẩn hóa, đồng bộ ?category=&crop=) */}
        <KnowledgeSearchSection
          categories={categories}
          publicCrops={publicCrops}
          mergedCatalog={mergedCatalog}
          publicIssues={[]}
          selectedCategory={selectedCategory}
          onSelectCategory={handleSelectCategory}
          selectedCropSlug={selectedCropSlug}
          onSelectCropSlug={handleSelectCropSlug}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchInputRef={searchInputRef}
        />

        {/* 3. Từ kiến thức đến thực hành (3 card trắng + icon tuyến tính, mang đúng ngữ cảnh cây đang chọn) */}
        <KnowledgePracticeBridgeSection selectedCrop={urlCropMatch} />

        {/* 4. Meka AI (robot mascot) & Cổng Nông dân / Thu mua (GPS 3D + phân quyền 3 vai trò) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5 items-stretch">
          <FarmingAiAssistantSection selectedCrop={urlCropMatch} />
          <FarmingCoreModulesSection user={user} isAuthenticated={isAuthenticated} />
        </div>

        {/* 5. Hỗ trợ & Câu hỏi thường gặp (2 cột cân đối) */}
        <FarmingGuideAndFaqSection />
      </div>
    </div>
  )
}

export default FarmingSolutionsPage
