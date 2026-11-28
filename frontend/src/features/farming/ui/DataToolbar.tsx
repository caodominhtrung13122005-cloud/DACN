import { ArrowUpDown, Search, X } from 'lucide-react'
import type { DataToolbarProps } from './types'

export function DataToolbar({
  searchQuery = '',
  onSearchChange,
  searchPlaceholder = 'Tìm kiếm dữ liệu...',
  sortOptions,
  activeSort,
  onSortChange,
  activeFilters = [],
  onClearAllFilters,
  resultCount,
  resultLabel = 'kết quả',
  filterControls,
  actions,
  className = '',
}: DataToolbarProps) {
  const hasActiveFilters = activeFilters.length > 0 || searchQuery.trim().length > 0

  return (
    <div className={`space-y-3 ${className}`}>
      {/* Primary Toolbar Row */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        {/* Search Input */}
        <div className="relative flex-1 min-w-0 max-w-xl">
          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
            <Search className="w-4 h-4" aria-hidden="true" />
          </div>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange?.(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="w-full rounded-lg bg-white text-slate-900 placeholder:text-slate-400 border border-slate-300 pl-10 pr-9 py-2 text-sm focus:border-2 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100 min-h-[42px] transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange?.('')}
              aria-label="Xóa từ khóa tìm kiếm"
              className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 hover:text-slate-600 transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Controls: Filter & Sort & Actions */}
        <div className="flex flex-wrap items-center gap-2.5">
          {filterControls}

          {/* Sort Selector */}
          {sortOptions && sortOptions.length > 0 && (
            <div className="relative flex items-center">
              <label htmlFor="data-sort-select" className="sr-only">
                Sắp xếp theo
              </label>
              <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-2.5 text-slate-400">
                <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
              </div>
              <select
                id="data-sort-select"
                value={activeSort}
                onChange={(e) => onSortChange?.(e.target.value)}
                className="rounded-lg bg-white text-slate-700 border border-slate-300 pl-8 pr-8 py-2 text-xs sm:text-sm font-medium focus:border-2 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100 min-h-[42px] transition-colors cursor-pointer appearance-none"
              >
                {sortOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {actions}
        </div>
      </div>

      {/* Active Filters & Result Count Row */}
      {(hasActiveFilters || resultCount !== undefined) && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-1.5">
            {resultCount !== undefined && (
              <span className="font-medium text-slate-700 mr-1">
                {resultCount} {resultLabel}
              </span>
            )}

            {activeFilters.map((chip) => (
              <span
                key={chip.key}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-medium"
              >
                <span>{chip.label}</span>
                <button
                  type="button"
                  onClick={chip.onRemove}
                  aria-label={`Xóa bộ lọc ${chip.label}`}
                  className="hover:text-emerald-950 p-0.5 rounded hover:bg-emerald-100 transition-colors"
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              </span>
            ))}

            {hasActiveFilters && onClearAllFilters && (
              <button
                type="button"
                onClick={onClearAllFilters}
                className="text-xs text-emerald-700 hover:text-emerald-900 font-medium hover:underline px-1 py-0.5"
              >
                Xóa tất cả
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default DataToolbar

