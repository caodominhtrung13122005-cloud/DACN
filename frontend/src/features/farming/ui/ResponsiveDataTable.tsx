import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import type { ResponsiveDataTableProps } from './types'

export function ResponsiveDataTable<T>({
  data,
  columns,
  keyExtractor,
  sortColumn,
  sortDirection = 'asc',
  onSort,
  onRowClick,
  isLoading = false,
  loadingRows = 4,
  emptyState,
  mobileCardRender,
  className = '',
  tableClassName = '',
}: ResponsiveDataTableProps<T>) {
  if (isLoading) {
    return (
      <div className={`w-full space-y-3 ${className}`}>
        {/* Desktop Skeleton Table */}
        <div className="hidden md:block border border-slate-200 rounded-lg overflow-hidden bg-white shadow-xs">
          <div className="h-11 bg-slate-50 border-b border-slate-200" />
          <div className="divide-y divide-slate-100">
            {Array.from({ length: loadingRows }).map((_, i) => (
              <div key={i} className="h-14 px-4 flex items-center gap-4 animate-pulse">
                <div className="h-4 bg-slate-200 rounded w-1/4" />
                <div className="h-4 bg-slate-200 rounded w-1/3" />
                <div className="h-4 bg-slate-200 rounded w-1/5" />
                <div className="h-4 bg-slate-200 rounded w-1/6 ml-auto" />
              </div>
            ))}
          </div>
        </div>

        {/* Mobile Skeleton Cards */}
        <div className="block md:hidden space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="p-4 border border-slate-200 rounded-lg bg-white space-y-2.5 animate-pulse">
              <div className="h-5 bg-slate-200 rounded w-1/2" />
              <div className="h-4 bg-slate-200 rounded w-3/4" />
              <div className="h-4 bg-slate-200 rounded w-2/3" />
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (data.length === 0) {
    return emptyState ? (
      <div className={className}>{emptyState}</div>
    ) : (
      <div className={`p-8 text-center text-slate-500 border border-dashed border-slate-200 rounded-lg bg-slate-50/50 ${className}`}>
        Không có dữ liệu hiển thị.
      </div>
    )
  }

  return (
    <div className={`w-full ${className}`}>
      {/* ==================================================================== */}
      {/* DESKTOP VIEW (>= 768px): Semantic HTML Table                         */}
      {/* ==================================================================== */}
      <div className="hidden md:block border border-slate-200/90 rounded-xl overflow-hidden bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className={`w-full text-left text-sm border-collapse ${tableClassName}`}>
            <thead className="bg-slate-50/90 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider select-none">
              <tr>
                {columns.map((col) => {
                  const isSorted = sortColumn === col.key
                  const alignClass =
                    col.align === 'center'
                      ? 'text-center'
                      : col.align === 'right'
                      ? 'text-right'
                      : 'text-left'

                  return (
                    <th
                      key={col.key}
                      scope="col"
                      style={col.width ? { width: col.width } : undefined}
                      className={`px-4 py-3.5 ${alignClass}`}
                    >
                      {col.sortable && onSort ? (
                        <button
                          type="button"
                          onClick={() => onSort(col.key)}
                          className="inline-flex items-center gap-1.5 hover:text-emerald-800 transition-colors focus-visible:outline-2 focus-visible:outline-emerald-600 rounded px-1 py-0.5"
                        >
                          <span>{col.header}</span>
                          {isSorted ? (
                            sortDirection === 'asc' ? (
                              <ArrowUp className="w-3.5 h-3.5 text-emerald-700" aria-label="Sắp xếp tăng dần" />
                            ) : (
                              <ArrowDown className="w-3.5 h-3.5 text-emerald-700" aria-label="Sắp xếp giảm dần" />
                            )
                          ) : (
                            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" aria-label="Nhấn để sắp xếp" />
                          )}
                        </button>
                      ) : (
                        <span>{col.header}</span>
                      )}
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {data.map((item, rowIndex) => {
                const key = keyExtractor(item)
                const isClickable = Boolean(onRowClick)

                return (
                  <tr
                    key={key}
                    tabIndex={isClickable ? 0 : undefined}
                    onClick={() => onRowClick?.(item)}
                    onKeyDown={(e) => {
                      if (isClickable && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault()
                        onRowClick?.(item)
                      }
                    }}
                    className={`transition-colors ${
                      isClickable
                        ? 'cursor-pointer hover:bg-emerald-50/40 focus:bg-emerald-50/60 focus:outline-none'
                        : 'hover:bg-slate-50/60'
                    }`}
                  >
                    {columns.map((col) => {
                      const alignClass =
                        col.align === 'center'
                          ? 'text-center'
                          : col.align === 'right'
                          ? 'text-right'
                          : 'text-left'

                      return (
                        <td key={col.key} className={`px-4 py-3.5 ${alignClass}`}>
                          {col.render(item, rowIndex)}
                        </td>
                      )
                    })}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* ==================================================================== */}
      {/* MOBILE VIEW (< 768px): Card Stack Presentation                      */}
      {/* ==================================================================== */}
      <div className="block md:hidden space-y-3">
        {data.map((item, index) => {
          const key = keyExtractor(item)
          const isClickable = Boolean(onRowClick)

          if (mobileCardRender) {
            return (
              <div
                key={key}
                onClick={() => onRowClick?.(item)}
                className={isClickable ? 'cursor-pointer' : undefined}
              >
                {mobileCardRender(item, index)}
              </div>
            )
          }

          return (
            <div
              key={key}
              tabIndex={isClickable ? 0 : undefined}
              onClick={() => onRowClick?.(item)}
              onKeyDown={(e) => {
                if (isClickable && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault()
                  onRowClick?.(item)
                }
              }}
              className={`p-4 border border-slate-200 rounded-xl bg-white shadow-xs space-y-2.5 transition-all ${
                isClickable
                  ? 'cursor-pointer active:scale-[0.99] active:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500'
                  : ''
              }`}
            >
              {columns
                .filter((col) => !col.hideOnMobile)
                .map((col) => (
                  <div key={col.key} className="flex items-start justify-between gap-2 text-xs">
                    <span className="text-slate-500 font-medium shrink-0">{col.header}:</span>
                    <span className="text-slate-900 text-right">{col.render(item, index)}</span>
                  </div>
                ))}
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default ResponsiveDataTable

