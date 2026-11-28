import { useRef, useState } from 'react'
import {
  PUBLIC_CATEGORIES,
  PUBLIC_CROPS,
  PUBLIC_ISSUES,
} from '../../data/farming/publicDataset'
import type { CropCategoryKey } from '../../features/farming/types'
import {
  FarmingAiAssistantSection,
  FarmingCoreModulesSection,
  FarmingGuideAndFaqSection,
  FarmingHubHeader,
  KnowledgeSearchSection,
} from '../../features/farming/components'
import { useAuth } from '../../features/auth/AuthContext'

export function FarmingSolutionsPage() {
  const { user, isAuthenticated } = useAuth()
  const [selectedCategory, setSelectedCategory] =
    useState<CropCategoryKey>('fruit')
  const [searchQuery, setSearchQuery] = useState('')

  const searchInputRef = useRef<HTMLInputElement | null>(null)

  return (
    <div className="bg-[#FAFAF7] min-h-[calc(100vh-80px)] py-5 sm:py-6 text-stone-900">
      <div className="max-w-7xl xl:max-w-[1380px] 2xl:max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 2xl:px-10 space-y-5 sm:space-y-6">
        {/* 1. Hero Banner: Crisp landscape artwork on right, introductory breadcrumb/title/subtitle on left */}
        <FarmingHubHeader />

        {/* 2. Thư viện cây trồng Nam Bộ: Search bar + 6 category tabs + Interactive crop cards + Inline Quick View */}
        <KnowledgeSearchSection
          categories={PUBLIC_CATEGORIES}
          publicCrops={PUBLIC_CROPS}
          publicIssues={PUBLIC_ISSUES}
          selectedCategory={selectedCategory}
          onSelectCategory={setSelectedCategory}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchInputRef={searchInputRef}
        />

        {/* 3 & 4. Side-by-Side Differentiated Action Cards: Meka AI (Technical Q&A) vs. Farmer Portal (Orchard & Season Management) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5 items-stretch">
          <FarmingAiAssistantSection />
          <FarmingCoreModulesSection
            user={user}
            isAuthenticated={isAuthenticated}
          />
        </div>

        {/* 5. Streamlined Bottom 3-Column Row: Hướng dẫn sử dụng nhanh | Bạn có thể tìm hiểu | Câu hỏi thường gặp */}
        <FarmingGuideAndFaqSection />
      </div>
    </div>
  )
}

export default FarmingSolutionsPage
