import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { Check, Search, X } from 'lucide-react'
import { CropCatalogIcon } from '../../farming/components/CropCatalogIcon'
import type { CropCategoryKey } from '../../farming/types'
import {
  CROP_CATEGORIES,
  filterUnifiedCropDirectory,
  type UnifiedCropDirectoryItem,
} from '../cropDirectoryBridge'

interface CropVisualPickerModalProps {
  isOpen: boolean
  onClose: () => void
  directory: ReadonlyArray<UnifiedCropDirectoryItem>
  selectedCatalogSlug: string
  onSelectCrop: (item: UnifiedCropDirectoryItem) => void
}

/**
 * Farmer-First 52-Crop Visual Picker (GĐ7.3c):
 * - Friendly title: "Bạn đang trồng cây gì?"
 * - Wrapping category chips (ZERO ugly horizontal scrollbar)
 * - Larger CropCatalogIcon (44x44px) and generous touch targets
 * - Grouped naturally by the 6 Southern Vietnam crop categories
 * - Supports Vietnamese search with & without diacritics
 */
export function CropVisualPickerModal({
  isOpen,
  onClose,
  directory,
  selectedCatalogSlug,
  onSelectCrop,
}: CropVisualPickerModalProps) {
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const [categoryFilter, setCategoryFilter] = useState<CropCategoryKey | 'all'>('all')
  const [profileFilter, setProfileFilter] = useState<'all' | 'verified'>('all')
  const searchRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (!isOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const timer = window.setTimeout(() => {
      searchRef.current?.focus()
    }, 60)
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.clearTimeout(timer)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [isOpen, onClose])

  const verifiedCount = useMemo(
    () => directory.filter((item) => item.hasVerifiedProfile).length,
    [directory]
  )

  const filteredCrops = useMemo(
    () =>
      filterUnifiedCropDirectory(directory, {
        query: deferredQuery,
        categoryKey: categoryFilter,
        profileFilter,
      }),
    [directory, deferredQuery, categoryFilter, profileFilter]
  )

  const groupedCrops = useMemo(() => {
    const groups: Array<{ key: CropCategoryKey; name: string; items: UnifiedCropDirectoryItem[] }> = []
    for (const cat of CROP_CATEGORIES) {
      const items = filteredCrops.filter((c) => c.categoryKey === cat.key)
      if (items.length > 0) {
        groups.push({ key: cat.key, name: cat.name, items })
      }
    }
    return groups
  }, [filteredCrops])

  if (!isOpen) return null

  const handlePick = (item: UnifiedCropDirectoryItem) => {
    onSelectCrop(item)
    setQuery('')
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#062419]/55 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="crop-picker-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-4xl max-h-[90vh] bg-white rounded-t-2xl sm:rounded-2xl border border-[#CFE7D7] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-[#E6EFE9] flex items-center justify-between gap-3 bg-[#F6FBF8]">
          <div>
            <h2
              id="crop-picker-modal-title"
              className="font-heading font-extrabold text-xl sm:text-2xl text-[#063D2C]"
            >
              Bạn đang trồng cây gì?
            </h2>
            <p className="text-sm sm:text-[15px] text-[#475569] mt-0.5">
              Chọn 1 trong {directory.length} loại cây Nam Bộ bên dưới.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng chọn cây trồng"
            className="w-12 h-12 rounded-xl border border-[#DCEAE1] bg-white text-[#334155] hover:bg-[#ECF8F0] hover:text-[#063D2C] inline-flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-6 h-6" aria-hidden="true" />
          </button>
        </div>

        {/* Search & Wrapping Category Chips (NO horizontal scrollbar) */}
        <div className="px-5 py-4 border-b border-[#E6EFE9] space-y-3 bg-white">
          <div className="relative">
            <Search
              className="w-5 h-5 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              ref={searchRef}
              id="crop-picker-search-input"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm tên cây: xoài, bưởi, sầu riêng, lúa..."
              className="w-full h-12 pl-11 pr-10 text-base bg-[#FAFAF8] border border-[#94A3B8] rounded-xl text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:bg-white focus:border-[#15803D] focus:ring-2 focus:ring-[#15803D]/20"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setProfileFilter(profileFilter === 'verified' ? 'all' : 'verified')}
              aria-pressed={profileFilter === 'verified'}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-sm sm:text-[15px] font-bold border transition-colors cursor-pointer ${
                profileFilter === 'verified'
                  ? 'bg-[#ECF8F0] border-[#166534] text-[#063D2C]'
                  : 'bg-white border-[#CFE7D7] text-[#14532D] hover:bg-[#F4FAF6]'
              }`}
            >
              Chỉ {verifiedCount} cây chuẩn
            </button>
            <button
              type="button"
              onClick={() => {
                setCategoryFilter('all')
                setProfileFilter('all')
              }}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-sm sm:text-[15px] font-semibold transition-colors cursor-pointer ${
                categoryFilter === 'all' && profileFilter === 'all'
                  ? 'bg-[#166534] text-white'
                  : 'bg-[#F1F5F9] text-[#1E293B] hover:bg-[#ECF8F0]'
              }`}
            >
              Tất cả ({directory.length})
            </button>
            {CROP_CATEGORIES.map((cat) => (
              <button
                key={cat.key}
                type="button"
                onClick={() => setCategoryFilter(cat.key)}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-sm sm:text-[15px] font-semibold transition-colors cursor-pointer ${
                  categoryFilter === cat.key
                    ? 'bg-[#166534] text-white'
                    : 'bg-[#F1F5F9] text-[#1E293B] hover:bg-[#ECF8F0]'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        {/* Naturally Grouped 52-Crop Grid */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 space-y-6">
          {groupedCrops.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="font-heading font-bold text-lg text-[#0F172A]">
                Không tìm thấy cây &ldquo;{query}&rdquo;
              </p>
              <p className="text-[15px] text-[#475569]">
                Hãy thử gõ ngắn hơn (ví dụ: xoai, buoi, lua, dau) hoặc chọn Tất cả.
              </p>
            </div>
          ) : (
            groupedCrops.map((group) => (
              <section key={group.key} aria-labelledby={`crop-group-${group.key}`} className="space-y-3">
                <h3
                  id={`crop-group-${group.key}`}
                  className="font-heading font-bold text-base sm:text-lg text-[#063D2C]"
                >
                  {group.name} ({group.items.length})
                </h3>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {group.items.map((crop) => {
                    const isSelected = crop.catalogSlug === selectedCatalogSlug
                    const hasAnyHint =
                      crop.fieldAvailability.hasVerifiedSpacing ||
                      crop.fieldAvailability.hasVerifiedBedOrCanal ||
                      crop.fieldAvailability.hasVerifiedSalinity ||
                      crop.fieldAvailability.hasVerifiedSoilPh

                    return (
                      <button
                        key={crop.catalogSlug}
                        type="button"
                        onClick={() => handlePick(crop)}
                        className={`min-h-[76px] p-3.5 rounded-xl border text-left flex items-center gap-3 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#ECF8F0] border-[#15803D] ring-2 ring-[#15803D]/30'
                            : 'bg-white border-[#DCEAE1] hover:border-[#86C9A2] hover:bg-[#F7FCF9]'
                        }`}
                      >
                        <CropCatalogIcon slug={crop.catalogSlug} className="w-11 h-11 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-[15px] sm:text-base text-[#0F172A] leading-snug">
                            {crop.name}
                          </div>
                          <div className="text-xs sm:text-[13px] text-[#475569] mt-0.5">
                            {hasAnyHint ? 'Có thông số gợi ý' : 'Tự nhập thông số'}
                          </div>
                        </div>
                        {isSelected && (
                          <Check className="w-5 h-5 text-[#15803D] shrink-0" aria-hidden="true" />
                        )}
                      </button>
                    )
                  })}
                </div>
              </section>
            ))
          )}
        </div>
      </div>
    </div>
  )
}

export default CropVisualPickerModal
