import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  ChevronRight,
  MapPin,
  Package,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sprout,
  Trees,
  X,
} from 'lucide-react'
import { Alert, Button, Select, Skeleton, VietnameseMonthPicker } from '../../../components/ui'
import type { UserRole } from '../../../types/auth'
import type {
  PublicMapCategoryOption,
  PublicMapCropOption,
  PublicMapProvinceEntry,
  PublicMapSupplyCropOption,
  PublicMapSupplyPresenceItem,
} from '../../../types/publicMap'
import type { PublicMapErrorInfo } from '../../../services/api/publicMapService'
import { formatKgValue } from '../../../utils/apiError'
import { normalizeVietnameseSearchText } from '../utils/southernVietnamGeo'
import { CropIconBadge, CropIconStack } from './CropIconVisual'
import { getProvinceCropIconInputs, selectDistinctCropIcons } from '../utils/cropIconResolver'
import {
  formatHaValue,
  formatHarvestMonthLabel,
  getProvinceMetricSummaryForMode,
  isProvinceDisclosedForMode,
  type NormalizedProvinceItem,
  type PublicMapViewMode,
} from '../utils/publicMapUtils'

// ---------------------------------------------------------------------------
// 1. Search-First Autocomplete Bar + Filter Trigger
// ---------------------------------------------------------------------------

type SearchSuggestion =
  | {
      kind: 'province'
      id: string
      code: string
      label: string
      subtitle?: string
    }
  | {
      kind: 'crop'
      id: string
      cropId: number
      label: string
      subtitle?: string
      categoryKey: string | null
    }
  | {
      kind: 'supply_crop'
      id: string
      cropName: string
      label: string
      subtitle?: string
      categoryKey: string | null
      publishedCropId: number | null
    }

export interface PublicMapSearchBarProps {
  provinces: NormalizedProvinceItem[]
  crops: PublicMapCropOption[]
  supplyCrops?: PublicMapSupplyCropOption[]
  activeFiltersCount: number
  isFilterOpen: boolean
  onToggleFilter: () => void
  onSelectProvince: (provinceCode: string) => void
  onSelectCrop: (crop: PublicMapCropOption) => void
  onSelectSupplyCrop?: (crop: PublicMapSupplyCropOption) => void
  filterButtonRef?: React.RefObject<HTMLButtonElement | null>
}

export function PublicMapSearchBar({
  provinces,
  crops,
  supplyCrops = [],
  activeFiltersCount,
  isFilterOpen,
  onToggleFilter,
  onSelectProvince,
  onSelectCrop,
  onSelectSupplyCrop,
  filterButtonRef,
}: PublicMapSearchBarProps) {
  const [query, setQuery] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const [highlightedIndex, setHighlightedIndex] = useState(-1)
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const listboxId = useId()

  const normalizedQuery = useMemo(() => normalizeVietnameseSearchText(query), [query])

  const { provinceMatches, cropMatches, flatSuggestions } = useMemo(() => {
    const provs: SearchSuggestion[] = []
    const cropItems: SearchSuggestion[] = []

    const coveredLibraryIds = new Set<number>()
    const coveredSupplyNormNames = new Set<string>()
    supplyCrops.forEach((sc) => {
      if (sc.published_crop_id !== null) coveredLibraryIds.add(sc.published_crop_id)
      coveredSupplyNormNames.add(normalizeVietnameseSearchText(sc.crop_name))
    })

    if (!normalizedQuery) {
      provinces.forEach((p) => {
        provs.push({
          kind: 'province',
          id: `province-${p.code}`,
          code: p.code,
          label: p.name,
        })
      })
      supplyCrops.slice(0, 6).forEach((sc) => {
        cropItems.push({
          kind: 'supply_crop',
          id: `supply-crop-${sc.crop_key}`,
          cropName: sc.crop_name,
          label: sc.crop_name,
          subtitle: `${sc.listings_count} tin công bố${sc.category_name ? ` · ${sc.category_name}` : ''}`,
          categoryKey: sc.category_key,
          publishedCropId: sc.published_crop_id,
        })
      })
      crops.slice(0, 6).forEach((c) => {
        if (
          coveredLibraryIds.has(c.id) ||
          coveredSupplyNormNames.has(normalizeVietnameseSearchText(c.common_name))
        ) {
          return
        }
        cropItems.push({
          kind: 'crop',
          id: `crop-${c.id}`,
          cropId: c.id,
          label: c.common_name,
          subtitle: c.category_name ?? undefined,
          categoryKey: c.category_key,
        })
      })
    } else {
      provinces.forEach((p) => {
        const normName = normalizeVietnameseSearchText(p.name)
        const shortName = normName.replace(/^(tinh|thanh pho)\s+/, '')
        const isHcmAlias = p.code === '79' && (normalizedQuery === 'hcm' || normalizedQuery === 'tphcm' || normalizedQuery === 'tp hcm')
        if (normName.includes(normalizedQuery) || shortName.includes(normalizedQuery) || isHcmAlias) {
          provs.push({
            kind: 'province',
            id: `province-${p.code}`,
            code: p.code,
            label: p.name,
          })
        }
      })

      supplyCrops.forEach((sc) => {
        const normCommon = normalizeVietnameseSearchText(sc.crop_name)
        const normCat = sc.category_name ? normalizeVietnameseSearchText(sc.category_name) : ''
        if (normCommon.includes(normalizedQuery) || normCat.includes(normalizedQuery)) {
          cropItems.push({
            kind: 'supply_crop',
            id: `supply-crop-${sc.crop_key}`,
            cropName: sc.crop_name,
            label: sc.crop_name,
            subtitle: `${sc.listings_count} tin công bố${sc.category_name ? ` · ${sc.category_name}` : ''}`,
            categoryKey: sc.category_key,
            publishedCropId: sc.published_crop_id,
          })
        }
      })

      crops.forEach((c) => {
        if (
          coveredLibraryIds.has(c.id) ||
          coveredSupplyNormNames.has(normalizeVietnameseSearchText(c.common_name))
        ) {
          return
        }
        const normCommon = normalizeVietnameseSearchText(c.common_name)
        const normCat = c.category_name ? normalizeVietnameseSearchText(c.category_name) : ''
        const normSci = c.scientific_name ? normalizeVietnameseSearchText(c.scientific_name) : ''
        if (
          normCommon.includes(normalizedQuery) ||
          normCat.includes(normalizedQuery) ||
          normSci.includes(normalizedQuery)
        ) {
          cropItems.push({
            kind: 'crop',
            id: `crop-${c.id}`,
            cropId: c.id,
            label: c.common_name,
            subtitle: c.category_name ?? undefined,
            categoryKey: c.category_key,
          })
        }
      })
    }

    const limitedCrops = cropItems.slice(0, 8)
    return {
      provinceMatches: provs,
      cropMatches: limitedCrops,
      flatSuggestions: [...provs, ...limitedCrops],
    }
  }, [provinces, crops, supplyCrops, normalizedQuery])

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
        setHighlightedIndex(-1)
      }
    }
    document.addEventListener('mousedown', handleOutsideClick)
    return () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [])

  const handleSelectSuggestion = (item: SearchSuggestion) => {
    if (item.kind === 'province') {
      onSelectProvince(item.code)
    } else if (item.kind === 'supply_crop') {
      const foundSupply = supplyCrops.find((sc) => sc.crop_name === item.cropName)
      if (foundSupply && onSelectSupplyCrop) {
        onSelectSupplyCrop(foundSupply)
      }
    } else {
      const found = crops.find((c) => c.id === item.cropId)
      if (found) {
        onSelectCrop(found)
      }
    }
    setQuery('')
    setIsOpen(false)
    setHighlightedIndex(-1)
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setIsOpen(false)
      setHighlightedIndex(-1)
      return
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (!isOpen) {
        setIsOpen(true)
        setHighlightedIndex(flatSuggestions.length > 0 ? 0 : -1)
        return
      }
      if (flatSuggestions.length === 0) return
      setHighlightedIndex((prev) => (prev + 1) % flatSuggestions.length)
      return
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (!isOpen || flatSuggestions.length === 0) return
      setHighlightedIndex((prev) => (prev <= 0 ? flatSuggestions.length - 1 : prev - 1))
      return
    }

    if (e.key === 'Enter') {
      if (!isOpen) return
      if (highlightedIndex >= 0 && highlightedIndex < flatSuggestions.length) {
        e.preventDefault()
        handleSelectSuggestion(flatSuggestions[highlightedIndex])
      } else if (normalizedQuery && flatSuggestions.length === 1) {
        e.preventDefault()
        handleSelectSuggestion(flatSuggestions[0])
      }
    }
  }

  const activeDescendantId =
    highlightedIndex >= 0 && highlightedIndex < flatSuggestions.length
      ? `${listboxId}-${flatSuggestions[highlightedIndex].id}`
      : undefined

  return (
    <div ref={containerRef} className="relative flex items-center gap-2 w-full">
      <div className="relative flex-1 min-w-0">
        <Search
          className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-activedescendant={activeDescendantId}
          aria-label="Tìm địa phương hoặc cây trồng"
          placeholder="Tìm địa phương, cây trồng..."
          value={query}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value)
            setIsOpen(true)
            setHighlightedIndex(-1)
          }}
          onKeyDown={handleKeyDown}
          className="w-full h-10 pl-9.5 pr-9 text-sm rounded-[var(--radius-md,8px)] border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-[var(--color-brand-primary)] focus:ring-2 focus:ring-[var(--color-brand-primary)]/15 focus:outline-none transition-shadow"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('')
              setHighlightedIndex(-1)
              inputRef.current?.focus()
            }}
            aria-label="Xóa từ khóa tìm kiếm"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}

        {isOpen && (
          <div
            id={listboxId}
            role="listbox"
            data-lenis-prevent
            aria-label="Gợi ý địa phương và cây trồng"
            className="absolute left-0 right-0 top-[calc(100%+6px)] z-40 rounded-[var(--radius-lg,12px)] border border-slate-200 bg-white shadow-lg max-h-80 overflow-y-auto py-1.5"
          >
            {flatSuggestions.length === 0 ? (
              <div className="px-3.5 py-4 text-center text-xs text-slate-500">
                Không tìm thấy địa phương hoặc cây trồng phù hợp
              </div>
            ) : (
              <>
                {provinceMatches.length > 0 && (
                  <div>
                    <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Địa phương
                    </div>
                    {provinceMatches.map((item) => {
                      const idx = flatSuggestions.findIndex((f) => f.id === item.id)
                      const isActive = idx === highlightedIndex
                      return (
                        <button
                          key={item.id}
                          id={`${listboxId}-${item.id}`}
                          type="button"
                          role="option"
                          aria-selected={isActive}
                          onMouseEnter={() => setHighlightedIndex(idx)}
                          onMouseDown={(e) => {
                            e.preventDefault()
                            handleSelectSuggestion(item)
                          }}
                          className={`w-full px-3 py-2 text-left text-sm flex items-center gap-2.5 cursor-pointer transition-colors ${
                            isActive ? 'bg-emerald-50 text-emerald-950' : 'text-slate-800 hover:bg-slate-50'
                          }`}
                        >
                          <MapPin className="w-4 h-4 text-[var(--color-brand-primary)] shrink-0" aria-hidden="true" />
                          <span className="truncate font-medium">{item.label}</span>
                        </button>
                      )
                    })}
                  </div>
                )}

                {cropMatches.length > 0 && (
                  <div className={provinceMatches.length > 0 ? 'mt-1 pt-1 border-t border-slate-100' : ''}>
                    <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Cây trồng
                    </div>
                    {cropMatches.map((item) => {
                      const idx = flatSuggestions.findIndex((f) => f.id === item.id)
                      const isActive = idx === highlightedIndex
                      return (
                        <button
                          key={item.id}
                          id={`${listboxId}-${item.id}`}
                          type="button"
                          role="option"
                          aria-selected={isActive}
                          onMouseEnter={() => setHighlightedIndex(idx)}
                          onMouseDown={(e) => {
                            e.preventDefault()
                            handleSelectSuggestion(item)
                          }}
                          className={`w-full px-3 py-2 text-left text-sm flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                            isActive ? 'bg-emerald-50 text-emerald-950' : 'text-slate-800 hover:bg-slate-50'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <CropIconBadge
                              crop={{
                                name: item.label,
                                category: item.kind !== 'province' ? item.categoryKey : null,
                              }}
                              size="xs"
                              fallback="sprout"
                            />
                            <span className="truncate font-medium">{item.label}</span>
                          </span>
                          {item.subtitle && (
                            <span className="text-xs text-slate-400 shrink-0">{item.subtitle}</span>
                          )}
                        </button>
                      )
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      <button
        ref={filterButtonRef}
        type="button"
        onClick={onToggleFilter}
        aria-expanded={isFilterOpen}
        aria-label="Mở bộ lọc nâng cao"
        className={`h-10 px-3.5 rounded-[var(--radius-md,8px)] border text-sm font-medium inline-flex items-center gap-2 shrink-0 transition-colors cursor-pointer ${
          isFilterOpen || activeFiltersCount > 0
            ? 'border-[var(--color-brand-primary)] bg-emerald-50/70 text-[var(--color-brand-dark)]'
            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
        }`}
      >
        <SlidersHorizontal className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>Bộ lọc</span>
        {activeFiltersCount > 0 && (
          <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-[var(--color-brand-primary)] text-white text-[11px] font-semibold">
            {activeFiltersCount}
          </span>
        )}
      </button>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 2. Active Filter Chips + Reset All
// ---------------------------------------------------------------------------

export interface PublicMapFilterChip {
  key: 'province' | 'category' | 'crop' | 'harvestMonth'
  label: string
}

export function PublicMapFilterChips({
  chips,
  onRemoveChip,
  onResetAll,
}: {
  chips: PublicMapFilterChip[]
  onRemoveChip: (key: PublicMapFilterChip['key']) => void
  onResetAll: () => void
}) {
  if (chips.length === 0) return null

  return (
    <div
      className="flex flex-wrap items-center gap-1.5 pt-2"
      aria-label="Bộ lọc đang áp dụng"
    >
      {chips.map((chip) => (
        <span
          key={chip.key}
          className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-950"
        >
          <span className="truncate max-w-[220px]">{chip.label}</span>
          <button
            type="button"
            onClick={() => onRemoveChip(chip.key)}
            aria-label={`Xóa bộ lọc ${chip.label}`}
            className="p-0.5 rounded-full text-emerald-700 hover:bg-emerald-200/70 hover:text-emerald-950 transition-colors cursor-pointer"
          >
            <X className="w-3 h-3" aria-hidden="true" />
          </button>
        </span>
      ))}

      <button
        type="button"
        onClick={onResetAll}
        className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-600 hover:text-[var(--color-brand-primary)] hover:underline cursor-pointer"
      >
        <RotateCcw className="w-3 h-3" aria-hidden="true" />
        <span>Đặt lại tất cả</span>
      </button>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 3. Canonical 4-Field Filter Form (Desktop Popover & Mobile Drawer)
// ---------------------------------------------------------------------------

export interface PublicMapFilterFieldsProps {
  idPrefix: string
  provinces: NormalizedProvinceItem[]
  categories: PublicMapCategoryOption[]
  crops: PublicMapCropOption[]
  supplyCrops?: PublicMapSupplyCropOption[]
  selectedProvince: string
  selectedCategory: string
  selectedCropId: string
  selectedCropName?: string
  selectedHarvestMonth: string
  loadingOptions: boolean
  onProvinceChange: (val: string) => void
  onCategoryChange: (val: string) => void
  onCropChange: (val: string) => void
  onSupplyCropNameChange?: (val: string) => void
  onHarvestMonthChange: (val: string) => void
}

export function PublicMapFilterFields({
  idPrefix,
  provinces,
  categories,
  crops,
  supplyCrops = [],
  selectedProvince,
  selectedCategory,
  selectedCropId,
  selectedCropName = '',
  selectedHarvestMonth,
  loadingOptions,
  onProvinceChange,
  onCategoryChange,
  onCropChange,
  onSupplyCropNameChange,
  onHarvestMonthChange,
}: PublicMapFilterFieldsProps) {
  const filteredSupplyCrops = selectedCategory
    ? supplyCrops.filter((sc) => !sc.category_key || sc.category_key === selectedCategory)
    : supplyCrops

  const coveredLibraryIds = new Set<number>()
  const coveredSupplyNormNames = new Set<string>()
  filteredSupplyCrops.forEach((sc) => {
    if (sc.published_crop_id !== null) coveredLibraryIds.add(sc.published_crop_id)
    coveredSupplyNormNames.add(normalizeVietnameseSearchText(sc.crop_name))
  })

  const filteredCrops = (
    selectedCategory
      ? crops.filter((c) => !c.category_key || c.category_key === selectedCategory)
      : crops
  ).filter(
    (c) =>
      !coveredLibraryIds.has(c.id) &&
      !coveredSupplyNormNames.has(normalizeVietnameseSearchText(c.common_name)),
  )

  const combinedCropSelectValue = selectedCropId
    ? `id:${selectedCropId}`
    : selectedCropName
      ? `name:${selectedCropName}`
      : ''

  const totalCropCount = filteredSupplyCrops.length + filteredCrops.length

  const handleUnifiedCropSelect = (rawVal: string) => {
    if (!rawVal) {
      onCropChange('')
      onSupplyCropNameChange?.('')
      return
    }
    if (rawVal.startsWith('id:')) {
      onCropChange(rawVal.slice(3))
      return
    }
    if (rawVal.startsWith('name:')) {
      onSupplyCropNameChange?.(rawVal.slice(5))
    }
  }

  return (
    <div className="space-y-3">
      <div>
        <label
          htmlFor={`${idPrefix}-province`}
          className="text-xs font-semibold text-slate-700 block mb-1"
        >
          Địa phương
        </label>
        <Select
          id={`${idPrefix}-province`}
          aria-label="Địa phương"
          value={selectedProvince}
          onChange={(e) => onProvinceChange(e.target.value)}
          disabled={loadingOptions && provinces.length === 0}
          className="w-full text-sm min-h-[38px] py-1.5"
        >
          <option value="">Tất cả 8 địa phương Nam Bộ</option>
          {provinces.map((prov) => (
            <option key={prov.code} value={prov.code}>
              {prov.name}
            </option>
          ))}
        </Select>
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-category`}
          className="text-xs font-semibold text-slate-700 block mb-1"
        >
          Nhóm cây trồng
        </label>
        <Select
          id={`${idPrefix}-category`}
          aria-label="Nhóm cây trồng"
          value={selectedCategory}
          onChange={(e) => onCategoryChange(e.target.value)}
          disabled={loadingOptions && categories.length === 0}
          className="w-full text-sm min-h-[38px] py-1.5"
        >
          <option value="">Tất cả nhóm cây trồng</option>
          {categories.map((cat) => (
            <option key={cat.key} value={cat.key}>
              {cat.name}
            </option>
          ))}
        </Select>
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-crop`}
          className="text-xs font-semibold text-slate-700 block mb-1"
        >
          Cây trồng
        </label>
        <Select
          id={`${idPrefix}-crop`}
          aria-label="Cây trồng"
          value={combinedCropSelectValue}
          onChange={(e) => handleUnifiedCropSelect(e.target.value)}
          disabled={totalCropCount === 0}
          className="w-full text-sm min-h-[38px] py-1.5"
        >
          {totalCropCount === 0 ? (
            <option value="">Chưa có danh mục cây trồng</option>
          ) : (
            <>
              <option value="">Tất cả cây trồng ({totalCropCount})</option>
              {filteredSupplyCrops.length > 0 && (
                <optgroup label="Nguồn cung đang công bố trên bản đồ">
                  {filteredSupplyCrops.map((sc) => (
                    <option
                      key={`supply-${sc.crop_key}`}
                      value={
                        sc.published_crop_id !== null
                          ? `id:${sc.published_crop_id}`
                          : `name:${sc.crop_name}`
                      }
                    >
                      {sc.crop_name} ({sc.listings_count} tin)
                    </option>
                  ))}
                </optgroup>
              )}
              {filteredCrops.length > 0 && (
                <optgroup label="Thư viện cây trồng">
                  {filteredCrops.map((crop) => (
                    <option key={`lib-${crop.id}`} value={`id:${crop.id}`}>
                      {crop.common_name}
                      {crop.category_name ? ` (${crop.category_name})` : ''}
                    </option>
                  ))}
                </optgroup>
              )}
            </>
          )}
        </Select>
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-harvest-month`}
          className="text-xs font-semibold text-slate-700 block mb-1"
        >
          Tháng thu hoạch
        </label>
        <VietnameseMonthPicker
          id={`${idPrefix}-harvest-month`}
          aria-label="Tháng thu hoạch"
          value={selectedHarvestMonth}
          onChange={onHarvestMonthChange}
          placeholder="Chọn tháng / năm"
          className="!min-h-[38px] !py-1.5"
        />
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 4. Segmented Control: 2 View Modes
// ---------------------------------------------------------------------------

export function PublicMapViewSwitch({
  viewMode,
  onChange,
  fullWidth = false,
}: {
  viewMode: PublicMapViewMode
  onChange: (mode: PublicMapViewMode) => void
  fullWidth?: boolean
}) {
  return (
    <div
      role="tablist"
      aria-label="Chế độ xem bản đồ"
      className={`inline-flex items-center p-1 rounded-[var(--radius-md,8px)] bg-white/95 border border-slate-200 shadow-sm ${
        fullWidth ? 'w-full' : ''
      }`}
    >
      <button
        type="button"
        role="tab"
        aria-selected={viewMode === 'supply'}
        onClick={() => onChange('supply')}
        className={`${
          fullWidth ? 'flex-1' : ''
        } px-2.5 sm:px-3 py-1.5 rounded-[6px] text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 ${
          viewMode === 'supply'
            ? 'bg-[var(--color-brand-primary)] text-white shadow-xs'
            : 'text-slate-700 hover:bg-slate-100'
        }`}
      >
        <Package className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Nguồn cung công bố</span>
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={viewMode === 'farming'}
        onClick={() => onChange('farming')}
        className={`${
          fullWidth ? 'flex-1' : ''
        } px-2.5 sm:px-3 py-1.5 rounded-[6px] text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 ${
          viewMode === 'farming'
            ? 'bg-[var(--color-brand-primary)] text-white shadow-xs'
            : 'text-slate-700 hover:bg-slate-100'
        }`}
      >
        <Sprout className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Mùa vụ &amp; vùng trồng</span>
      </button>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 5. 8-Province Interactive Directory List
// ---------------------------------------------------------------------------

export interface PublicProvinceListContentProps {
  provinces: NormalizedProvinceItem[]
  statsByCode: Map<string, PublicMapProvinceEntry>
  presenceByCode?: Map<string, PublicMapSupplyPresenceItem>
  viewMode: PublicMapViewMode
  selectedProvinceCode: string | null
  loadingStats: boolean
  hasError: boolean
  onSelectProvince: (code: string) => void
}

export function PublicProvinceListContent({
  provinces,
  statsByCode,
  presenceByCode,
  viewMode,
  selectedProvinceCode,
  loadingStats,
  hasError,
  onSelectProvince,
}: PublicProvinceListContentProps) {
  return (
    <div className="flex flex-col">
      <ul className="divide-y divide-slate-100" aria-label="Danh sách 8 địa phương Nam Bộ">
        {provinces.map((prov) => {
          const entry = statsByCode.get(prov.code)
          const disclosed = isProvinceDisclosedForMode(entry, viewMode)
          const metricSummary = getProvinceMetricSummaryForMode(entry, viewMode)
          const hasSupplyPresence =
            viewMode === 'supply' && !disclosed && Boolean(presenceByCode?.has(prov.code))
          const isSelected = selectedProvinceCode === prov.code
          const listCropInputs = getProvinceCropIconInputs(entry, viewMode)
          const listCropNames = selectDistinctCropIcons(listCropInputs, 3)
            .visible.map((c) => c.label)
            .join(', ')

          return (
            <li key={prov.code}>
              <button
                type="button"
                onClick={() => onSelectProvince(prov.code)}
                aria-current={isSelected ? 'true' : undefined}
                className={`w-full px-3.5 py-2.5 text-left flex flex-col gap-1.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--color-brand-primary)] border-l-2 ${
                  isSelected
                    ? 'bg-emerald-50/90 border-l-[var(--color-brand-primary)] text-emerald-950'
                    : 'bg-white border-l-transparent hover:bg-slate-50 text-slate-900'
                }`}
              >
                {/* Row 1: Full province name (never clipped) + Chevron */}
                <div className="w-full flex items-center justify-between gap-2 min-w-0">
                  <div className="min-w-0 flex-1 flex items-center gap-2">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        !loadingStats && !hasError && disclosed
                          ? 'bg-[var(--color-brand-primary)]'
                          : !loadingStats && !hasError && hasSupplyPresence
                            ? 'bg-teal-500'
                            : 'bg-slate-300'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="text-[13.5px] font-bold leading-snug text-slate-900">
                      {prov.name}
                    </span>
                  </div>

                  <ChevronRight
                    className={`w-4 h-4 shrink-0 ${
                      isSelected ? 'text-[var(--color-brand-primary)]' : 'text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                </div>

                {/* Row 2: Crop icons + readable crop names on left, clean metric summary on right */}
                <div className="w-full pl-4 flex items-center justify-between gap-2 min-w-0">
                  <div className="min-w-0 flex-1 flex items-center gap-1.5">
                    {!loadingStats &&
                    !hasError &&
                    disclosed &&
                    listCropInputs.length > 0 ? (
                      <>
                        <CropIconStack items={listCropInputs} size="xs" maxIcons={3} fallback="none" />
                        <span className="text-[11.5px] text-slate-500 truncate">
                          {listCropNames}
                        </span>
                      </>
                    ) : !loadingStats && !hasError && !disclosed && !hasSupplyPresence ? (
                      <span className="text-[11.5px] text-slate-400">
                        Chưa có tin công bố
                      </span>
                    ) : null}
                  </div>

                  <div className="shrink-0">
                    {loadingStats ? (
                      <Skeleton variant="text" width={64} height={12} />
                    ) : hasError ? (
                      <span className="text-xs text-slate-400">—</span>
                    ) : disclosed && metricSummary ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200/80 text-[11px] font-semibold text-[var(--color-brand-dark)] whitespace-nowrap tabular-nums">
                        {metricSummary}
                      </span>
                    ) : hasSupplyPresence ? (
                      <span
                        data-testid={`map-province-presence-${prov.code}`}
                        className="text-[10.5px] font-semibold text-teal-800 bg-teal-50 border border-teal-200/80 px-2 py-0.5 rounded-full whitespace-nowrap"
                      >
                        Có nguồn cung
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400" aria-label="Chưa có thống kê công khai">
                        —
                      </span>
                    )}
                  </div>
                </div>
              </button>
            </li>
          )
        })}
      </ul>

      <div className="px-3.5 py-2.5 border-t border-slate-100 bg-slate-50/70 text-[11px] text-slate-500 leading-relaxed">
        Hiển thị tổng hợp cấp tỉnh/thành từ nguồn cung đã qua kiểm duyệt; điểm đánh dấu đặt tại trung tâm hành chính, không hiển thị tọa độ GPS nhà vườn.
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 6. Selected Province Detail Panel (Desktop Floating & Mobile Bottom Sheet)
// ---------------------------------------------------------------------------

function buildOutputSupportUrl(
  provinceCode: string,
  filterQuery?: { category?: string; cropId?: string; harvestMonth?: string },
): string {
  const params = new URLSearchParams()
  if (provinceCode) params.set('province_code', provinceCode)
  if (filterQuery?.category) params.set('category', filterQuery.category)
  if (filterQuery?.cropId) params.set('crop_id', filterQuery.cropId)
  if (filterQuery?.harvestMonth) params.set('harvest_month', filterQuery.harvestMonth)
  const qs = params.toString()
  return qs ? `/output-support?${qs}` : '/output-support'
}

function buildBuyerSupplyUrl(
  provinceCode: string,
  filterQuery?: { category?: string; cropId?: string; cropName?: string; harvestMonth?: string },
): string {
  const params = new URLSearchParams()
  if (provinceCode) params.set('province_code', provinceCode)
  if (filterQuery?.category) params.set('category', filterQuery.category)
  if (filterQuery?.cropId) {
    params.set('crop_id', filterQuery.cropId)
  } else if (filterQuery?.cropName) {
    params.set('q', filterQuery.cropName)
  }
  if (filterQuery?.harvestMonth) params.set('harvest_month', filterQuery.harvestMonth)
  const qs = params.toString()
  return qs ? `/buyer/supply?${qs}` : '/buyer/supply'
}

function resolveRoleCta(
  role: UserRole | undefined,
  viewMode: PublicMapViewMode,
  provinceCode: string,
  filterQuery?: { category?: string; cropId?: string; cropName?: string; harvestMonth?: string },
): { to: string; label: string } | null {
  if (role === 'ADMIN') return null
  if (role === 'BUYER') {
    return viewMode === 'supply'
      ? {
          to: buildBuyerSupplyUrl(provinceCode, filterQuery),
          label: 'Xem nguồn cung tỉnh này',
        }
      : { to: '/buyer/demands', label: 'Đăng nhu cầu thu mua' }
  }
  if (role === 'FARMER') {
    return viewMode === 'farming'
      ? { to: '/farmer/seasons', label: 'Quản lý mùa vụ canh tác' }
      : { to: '/farmer/output-support', label: 'Đăng nguồn cung nông sản' }
  }
  return viewMode === 'supply'
    ? {
        to: buildOutputSupportUrl(provinceCode, filterQuery),
        label: 'Tìm hiểu hỗ trợ đầu ra',
      }
    : { to: '/login', label: 'Đăng nhập để kết nối' }
}

export interface PublicProvinceDetailContentProps {
  province: NormalizedProvinceItem
  statsEntry: PublicMapProvinceEntry | undefined
  supplyPresence?: PublicMapSupplyPresenceItem | undefined
  buyerCropNames?: string[]
  activeFilterQuery?: { category?: string; cropId?: string; cropName?: string; harvestMonth?: string }
  viewMode: PublicMapViewMode
  hasSeasonFilters: boolean
  isFilteredProvince: boolean
  loadingStats: boolean
  error: PublicMapErrorInfo | null
  userRole: UserRole | undefined
  highlightedCropKey?: string | null
  onFocusCropOnMap?: (cropKey: string, cropName: string) => void
  onBackToList: () => void
  onClose: () => void
  onToggleFilterProvince: (code: string) => void
  onRetry: () => void
}

export function PublicProvinceDetailContent({
  province,
  statsEntry,
  supplyPresence,
  buyerCropNames,
  activeFilterQuery,
  viewMode,
  hasSeasonFilters,
  isFilteredProvince,
  loadingStats,
  error,
  userRole,
  highlightedCropKey = null,
  onFocusCropOnMap,
  onBackToList,
  onClose,
  onToggleFilterProvince,
  onRetry,
}: PublicProvinceDetailContentProps) {
  const cta = resolveRoleCta(userRole, viewMode, province.code, activeFilterQuery)

  const supplyStats = statsEntry?.published_supply_stats
  const seasonStats = statsEntry?.season_stats
  const areaStats = statsEntry?.area_stats
  const hasCropBreakdown =
    viewMode === 'farming' &&
    Boolean(statsEntry?.breakdown_disclosure.crop_breakdown_disclosed) &&
    (statsEntry?.crop_breakdown.length ?? 0) > 0
  const hasHarvestBreakdown =
    viewMode === 'farming' &&
    Boolean(statsEntry?.breakdown_disclosure.harvest_breakdown_disclosed) &&
    (statsEntry?.harvest_month_breakdown.length ?? 0) > 0

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Header */}
      <div className="px-3.5 py-3 border-b border-slate-100 flex items-start justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <button
            type="button"
            onClick={onBackToList}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-[var(--color-brand-primary)] mb-1 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>8 địa phương</span>
          </button>
          <h3 className="font-heading font-bold text-base text-slate-900 leading-snug truncate">
            {province.name}
          </h3>
          <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-brand-dark)]">
            {viewMode === 'supply' ? (
              <>
                <Package className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Thông tin nguồn cung được phép công bố</span>
              </>
            ) : (
              <>
                <Sprout className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Hoạt động canh tác theo địa phương</span>
              </>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng chi tiết địa phương"
          className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Body — Distinct presentation for Mode A (Supply) vs Mode B (Farming) */}
      <div className="p-3.5 space-y-3.5 overflow-y-auto flex-1">
        {loadingStats ? (
          <div className="space-y-2.5" aria-label="Đang tải thống kê địa phương">
            <Skeleton variant="rectangular" height={60} />
            <Skeleton variant="rectangular" height={60} />
          </div>
        ) : error ? (
          <div className="space-y-2.5">
            <Alert
              variant={error.isRateLimited ? 'warning' : 'error'}
              title={
                error.isRateLimited
                  ? 'Thao tác quá nhanh'
                  : error.isNetworkError
                    ? 'Mất kết nối máy chủ'
                    : 'Không thể tải dữ liệu'
              }
            >
              <p className="text-xs">{error.message}</p>
            </Alert>
            <Button size="sm" variant="secondary" onClick={onRetry} className="w-full justify-center">
              Thử lại
            </Button>
          </div>
        ) : viewMode === 'supply' ? (
          /* Mode A: Commercial Supply Discovery (published_supply_stats ONLY) */
          <div className="space-y-3">
            <div className="grid grid-cols-2 divide-x divide-slate-200 rounded-[var(--radius-md,8px)] border border-slate-200 bg-slate-50/50">
              <div className="p-2.5">
                <span className="text-[11px] text-slate-500 block">Tin nguồn cung đã duyệt</span>
                <strong className="text-base font-bold text-slate-900 mt-1 block">
                  {supplyStats?.disclosed && supplyStats.approved_listings_count !== null
                    ? `${supplyStats.approved_listings_count} tin`
                    : '—'}
                </strong>
              </div>
              <div className="p-2.5">
                <span className="text-[11px] text-slate-500 block">Khối lượng khả dụng</span>
                <strong
                  className={`text-base font-bold mt-1 block ${
                    supplyStats?.disclosed ? 'text-[var(--color-brand-dark)]' : 'text-slate-900'
                  }`}
                >
                  {supplyStats?.disclosed && supplyStats.published_available_quantity_kg !== null
                    ? formatKgValue(supplyStats.published_available_quantity_kg)
                    : '—'}
                </strong>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 py-2.5 border-y border-slate-100 text-xs">
              <span className="text-slate-600 font-medium">Khối lượng dự kiến công bố</span>
              <strong className="text-slate-900 font-semibold">
                {supplyStats?.disclosed && supplyStats.published_expected_quantity_kg !== null
                  ? formatKgValue(supplyStats.published_expected_quantity_kg)
                  : '—'}
              </strong>
            </div>

            {supplyStats?.disclosed && (supplyStats.crops?.length ?? 0) > 0 ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-600 block">
                    Nông sản đang công bố tại địa phương
                  </span>
                  {onFocusCropOnMap && (
                    <span className="text-[10.5px] text-emerald-700 font-medium">
                      Nhấn để xem trên bản đồ
                    </span>
                  )}
                </div>
                <div className="divide-y divide-slate-100 border-y border-slate-100">
                  {supplyStats.crops!.slice(0, 6).map((crop) => {
                    const isFocused = highlightedCropKey === crop.crop_key
                    if (!onFocusCropOnMap) {
                      return (
                        <div
                          key={crop.crop_key}
                          className="py-1.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <CropIconBadge
                              crop={{ cropKey: crop.crop_key, name: crop.crop_name, category: crop.category }}
                              size="sm"
                              fallback="sprout"
                            />
                            <span className="font-semibold text-slate-800 truncate">{crop.crop_name}</span>
                          </span>
                          <span className="text-[var(--color-brand-dark)] font-semibold shrink-0 tabular-nums">
                            {crop.listings_count} tin • {formatKgValue(crop.available_quantity_kg)}
                          </span>
                        </div>
                      )
                    }
                    return (
                      <button
                        key={crop.crop_key}
                        type="button"
                        onClick={() => onFocusCropOnMap(crop.crop_key, crop.crop_name)}
                        title={`Xem vị trí ${crop.crop_name} trên bản đồ`}
                        className={`w-full py-2 px-1.5 -mx-1.5 rounded-lg flex items-center justify-between gap-2 text-xs text-left transition-colors cursor-pointer ${
                          isFocused
                            ? 'bg-emerald-50 text-emerald-950 ring-1 ring-emerald-200'
                            : 'hover:bg-emerald-50/70'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <CropIconBadge
                            crop={{ cropKey: crop.crop_key, name: crop.crop_name, category: crop.category }}
                            size="sm"
                            fallback="sprout"
                          />
                          <span className="font-semibold text-slate-800 truncate">{crop.crop_name}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 text-[var(--color-brand-dark)] font-semibold shrink-0 tabular-nums">
                          <span>
                            {crop.listings_count} tin • {formatKgValue(crop.available_quantity_kg)}
                          </span>
                          <MapPin className="w-3 h-3 text-emerald-600 shrink-0" aria-hidden="true" />
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : userRole === 'BUYER' && buyerCropNames && buyerCropNames.length > 0 ? (
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold text-slate-600 block">
                  Nông sản đã duyệt tại địa phương
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {buyerCropNames.slice(0, 6).map((cropName) => (
                    <span
                      key={cropName}
                      className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200/80 pl-1 pr-2 py-0.5 rounded-full"
                    >
                      <CropIconBadge crop={{ name: cropName }} size="xs" fallback="none" />
                      <span>{cropName}</span>
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            {supplyStats?.disclosed && (supplyStats.harvest_months?.length ?? 0) > 0 && (
              <div className="space-y-1">
                <p className="text-[11px] font-semibold text-slate-600 flex items-center gap-1">
                  <Calendar className="w-3 h-3 text-[var(--color-brand-primary)]" aria-hidden="true" />
                  <span>Thời gian thu hoạch dự kiến</span>
                </p>
                <div className="divide-y divide-slate-100 border-y border-slate-100">
                  {supplyStats.harvest_months!.slice(0, 4).map((m) => (
                    <div
                      key={m.harvest_month}
                      className="py-1.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="font-medium text-slate-800">
                        {formatHarvestMonthLabel(m.harvest_month)}
                      </span>
                      <span className="text-[var(--color-brand-dark)] font-semibold shrink-0 tabular-nums">
                        {m.listings_count} tin • {formatKgValue(m.available_quantity_kg)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {!supplyStats?.disclosed && supplyPresence ? (
              <div
                data-testid="map-detail-presence-notice"
                className="rounded-[var(--radius-md,8px)] bg-teal-50/80 border border-teal-200/90 px-3 py-2.5 space-y-1"
              >
                <p className="text-xs font-semibold text-teal-950">
                  Có nguồn cung
                </p>
                <p className="text-[11px] text-teal-900/90 leading-relaxed">
                  Địa phương đã có nguồn cung được kiểm duyệt và đồng ý chia sẻ. Thống kê nguồn cung tổng hợp sẽ hiển thị khi đủ điều kiện công bố.
                </p>
              </div>
            ) : !supplyStats?.disclosed ? (
              <div className="rounded-[var(--radius-md,8px)] bg-slate-50 border border-slate-200/80 px-3 py-2.5 space-y-0.5">
                <p className="text-xs font-semibold text-slate-800">Chưa có thông tin công khai</p>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  {hasSeasonFilters
                    ? 'Chưa có thống kê nguồn cung đủ điều kiện công bố theo bộ lọc chi tiết hiện tại.'
                    : 'Không đồng nghĩa địa phương không có nông sản. Chỉ hiển thị khi có nguồn cung được duyệt và đồng ý chia sẻ.'}
                </p>
              </div>
            ) : null}
          </div>
        ) : (
          /* Mode B: Cultivation Activity & Production Areas (season_stats & area_stats independently) */
          <div className="divide-y divide-slate-100">
            {/* Section 1: Hoạt động mùa vụ */}
            <div className="pb-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 uppercase tracking-wide">
                  <Sprout className="w-3.5 h-3.5 text-[var(--color-brand-primary)]" aria-hidden="true" />
                  <span>Hoạt động mùa vụ</span>
                </span>
              </div>

              <div className="grid grid-cols-2 divide-x divide-slate-200 rounded-[var(--radius-md,8px)] border border-slate-200 bg-slate-50/50">
                <div className="p-2.5">
                  <span className="text-[11px] text-slate-500 block">Mùa vụ đang hoạt động</span>
                  <strong className="text-base font-bold text-slate-900 mt-0.5 block">
                    {seasonStats?.disclosed && seasonStats.active_seasons_count !== null
                      ? `${seasonStats.active_seasons_count} vụ`
                      : '—'}
                  </strong>
                </div>
                <div className="p-2.5">
                  <span className="text-[11px] text-slate-500 block">Sản lượng dự kiến</span>
                  <strong
                    className={`text-base font-bold mt-0.5 block ${
                      seasonStats?.disclosed ? 'text-[var(--color-brand-dark)]' : 'text-slate-900'
                    }`}
                  >
                    {seasonStats?.disclosed && seasonStats.expected_yield_kg !== null
                      ? formatKgValue(seasonStats.expected_yield_kg)
                      : '—'}
                  </strong>
                </div>
              </div>

              {!seasonStats?.disclosed && (
                <p className="text-[11px] text-slate-500">
                  Chưa có thống kê công khai cho hoạt động mùa vụ với bộ lọc hiện tại.
                </p>
              )}

              {/* Disclosed Crop Breakdown (season grain only) */}
              {hasCropBreakdown && statsEntry && (
                <div className="pt-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold text-slate-600">Nhóm cây trồng theo mùa vụ</p>
                    {onFocusCropOnMap && (
                      <span className="text-[10.5px] text-emerald-700 font-medium">
                        Nhấn để xem trên bản đồ
                      </span>
                    )}
                  </div>
                  <div className="divide-y divide-slate-100 border-y border-slate-100">
                    {statsEntry.crop_breakdown.slice(0, 5).map((crop) => {
                      const isFocused = highlightedCropKey === crop.crop_key
                      if (!onFocusCropOnMap) {
                        return (
                          <div
                            key={crop.crop_key}
                            className="py-1.5 flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <CropIconBadge
                                crop={{ cropKey: crop.crop_key, name: crop.crop_name, category: crop.category }}
                                size="sm"
                                fallback="sprout"
                              />
                              <span className="font-medium text-slate-800 truncate">{crop.crop_name}</span>
                            </span>
                            <span className="text-[var(--color-brand-dark)] font-semibold shrink-0">
                              {crop.seasons_count} vụ • {formatKgValue(crop.expected_yield_kg)}
                            </span>
                          </div>
                        )
                      }
                      return (
                        <button
                          key={crop.crop_key}
                          type="button"
                          onClick={() => onFocusCropOnMap(crop.crop_key, crop.crop_name)}
                          title={`Xem vị trí ${crop.crop_name} trên bản đồ`}
                          className={`w-full py-2 px-1.5 -mx-1.5 rounded-lg flex items-center justify-between gap-2 text-xs text-left transition-colors cursor-pointer ${
                            isFocused
                              ? 'bg-emerald-50 text-emerald-950 ring-1 ring-emerald-200'
                              : 'hover:bg-emerald-50/70'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <CropIconBadge
                              crop={{ cropKey: crop.crop_key, name: crop.crop_name, category: crop.category }}
                              size="sm"
                              fallback="sprout"
                            />
                            <span className="font-medium text-slate-800 truncate">{crop.crop_name}</span>
                          </span>
                          <span className="inline-flex items-center gap-1 text-[var(--color-brand-dark)] font-semibold shrink-0">
                            <span>
                              {crop.seasons_count} vụ • {formatKgValue(crop.expected_yield_kg)}
                            </span>
                            <MapPin className="w-3 h-3 text-emerald-600 shrink-0" aria-hidden="true" />
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Disclosed Harvest Month Breakdown (season grain only) */}
              {hasHarvestBreakdown && statsEntry && (
                <div className="pt-1 space-y-1">
                  <p className="text-[11px] font-semibold text-slate-600 flex items-center gap-1">
                    <Calendar className="w-3 h-3 text-[var(--color-brand-primary)]" aria-hidden="true" />
                    <span>Thời gian thu hoạch dự kiến</span>
                  </p>
                  <div className="divide-y divide-slate-100 border-y border-slate-100">
                    {statsEntry.harvest_month_breakdown.slice(0, 4).map((m) => (
                      <div
                        key={m.harvest_month}
                        className="py-1.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="font-medium text-slate-800">
                          {formatHarvestMonthLabel(m.harvest_month)}
                        </span>
                        <span className="text-[var(--color-brand-dark)] font-semibold shrink-0">
                          {m.seasons_count} vụ • {formatKgValue(m.expected_yield_kg)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Section 2: Quy mô vùng trồng */}
            <div className="pt-3.5 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 uppercase tracking-wide">
                <Trees className="w-3.5 h-3.5 text-[var(--color-brand-primary)]" aria-hidden="true" />
                <span>Quy mô vùng trồng</span>
              </div>

              {hasSeasonFilters && !areaStats?.disclosed ? (
                <p className="text-xs text-slate-500 leading-relaxed">
                  Thống kê diện tích vùng trồng không áp dụng khi đang lọc theo cây trồng hoặc tháng thu hoạch.
                </p>
              ) : (
                <>
                  <div className="grid grid-cols-2 divide-x divide-slate-200 rounded-[var(--radius-md,8px)] border border-slate-200 bg-slate-50/50">
                    <div className="p-2.5">
                      <span className="text-[11px] text-slate-500 block">Số vùng trồng</span>
                      <strong className="text-base font-bold text-slate-900 mt-0.5 block">
                        {areaStats?.disclosed && areaStats.production_areas_count !== null
                          ? `${areaStats.production_areas_count} vùng`
                          : '—'}
                      </strong>
                    </div>
                    <div className="p-2.5">
                      <span className="text-[11px] text-slate-500 block">Tổng diện tích</span>
                      <strong className="text-base font-bold text-slate-900 mt-0.5 block">
                        {areaStats?.disclosed
                          ? formatHaValue(areaStats.total_planted_area_ha)
                          : '—'}
                      </strong>
                    </div>
                  </div>
                  {!areaStats?.disclosed && (
                    <p className="text-[11px] text-slate-500">
                      {supplyStats?.disclosed
                        ? 'Địa phương đang có nguồn cung công bố ở tab Nguồn cung công bố. Thống kê quy mô vùng trồng chỉ hiển thị khi nhà vườn chủ động bật chia sẻ vùng trồng.'
                        : 'Chưa có thống kê công khai cho quy mô vùng trồng tại địa phương này.'}
                    </p>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        <p className="text-[11px] text-slate-400 leading-relaxed">
          Số liệu tổng hợp và điểm đánh dấu đại diện trung tâm hành chính cấp tỉnh/thành; không hiển thị tọa độ GPS hay SĐT nhà vườn.
        </p>
      </div>

      {/* Footer Actions */}
      <div className="p-3.5 border-t border-slate-100 bg-slate-50/60 space-y-2 shrink-0">
        <button
          type="button"
          onClick={() => onToggleFilterProvince(province.code)}
          className="w-full py-1.5 px-3 rounded-[var(--radius-md,8px)] border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <MapPin className="w-3.5 h-3.5 text-[var(--color-brand-primary)]" aria-hidden="true" />
          <span>
            {isFilteredProvince ? 'Bỏ lọc theo địa phương này' : 'Lọc theo địa phương này'}
          </span>
        </button>

        {cta && (
          <Link
            to={cta.to}
            data-testid={`map-province-cta-${province.code}`}
            className="w-full py-2 px-3.5 rounded-[var(--radius-md,8px)] bg-[var(--color-brand-primary)] hover:bg-[var(--color-brand-primary-hover)] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <span>{cta.label}</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        )}
      </div>
    </div>
  )
}

