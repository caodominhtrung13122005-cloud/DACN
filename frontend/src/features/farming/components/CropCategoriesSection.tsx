import type { ComponentType, SVGProps } from 'react'
import { CROP_CATEGORIES } from '../../../data/farming/categories'
import type { CropCategory, CropCategoryKey } from '../types'
import {
  CabbageIllustration,
  CoffeeIllustration,
  MangoIllustration,
  OrchidIllustration,
  RiceIllustration,
  SoybeanIllustration,
} from './BotanicalIllustrations'

export interface CropCategoriesSectionProps {
  categories?: CropCategory[]
  publicCrops?: unknown[]
  selectedCategory?: CropCategoryKey
  isSearchingAll?: boolean
  onSelectCategory?: (category: CropCategoryKey) => void
}

const CATEGORY_ILLUSTRATIONS: Record<
  CropCategoryKey,
  ComponentType<SVGProps<SVGSVGElement>>
> = {
  fruit: MangoIllustration,
  food_crop: RiceIllustration,
  vegetable: CabbageIllustration,
  industrial: CoffeeIllustration,
  legume: SoybeanIllustration,
  flower_ornamental: OrchidIllustration,
}

const DISPLAY_ORDER: CropCategoryKey[] = [
  'fruit',
  'food_crop',
  'vegetable',
  'industrial',
  'legume',
  'flower_ornamental',
]

/**
 * Six Horizontal Crop Category Tabs (Icon + Label Inline)
 * Unified MEKAGREEN active state across all 6 tabs.
 */
export function CropCategoriesSection({
  categories = CROP_CATEGORIES,
  selectedCategory = 'fruit',
  isSearchingAll = false,
  onSelectCategory,
}: CropCategoriesSectionProps) {
  const safeCategories =
    Array.isArray(categories) && categories.length > 0 ? categories : CROP_CATEGORIES

  const orderedCategories = DISPLAY_ORDER.map((key) =>
    safeCategories.find((c) => c.key === key)
  ).filter((c): c is CropCategory => Boolean(c))

  return (
    <div id="crop-categories">
      <div
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3"
        role="tablist"
        aria-label="Chọn nhóm cây trồng Nam Bộ"
      >
        {orderedCategories.map((cat) => {
          const isSelected = !isSearchingAll && selectedCategory === cat.key
          const Illustration = CATEGORY_ILLUSTRATIONS[cat.key]

          return (
            <button
              key={cat.key}
              id={`category-tab-${cat.key}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-pressed={isSelected}
              onClick={() => onSelectCategory?.(cat.key)}
              className={`group min-h-[54px] flex items-center justify-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-left transition-all duration-150 border cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B] focus-visible:ring-offset-1 ${
                isSelected
                  ? 'bg-[#E8F5EC] border-[#087F5B] ring-1 ring-[#087F5B] shadow-[0_3px_10px_rgba(8,127,91,0.10)]'
                  : 'bg-white border-stone-200/90 hover:border-[#087F5B]/60 hover:bg-[#F5FBF7]'
              }`}
            >
              <div className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center shrink-0">
                <Illustration className="w-8 h-8 sm:w-9 sm:h-9 drop-shadow-2xs transition-transform duration-150 group-hover:scale-105" />
              </div>
              <span
                className={`font-heading font-semibold text-[13px] sm:text-sm leading-snug ${
                  isSelected
                    ? 'text-[#063D2C]'
                    : 'text-stone-700 group-hover:text-[#063D2C]'
                }`}
              >
                {cat.name}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

export default CropCategoriesSection
