import { useEffect, useMemo, useRef, useState } from 'react'
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react'

const VI_MONTHS_SHORT = [
  'Tháng 1',
  'Tháng 2',
  'Tháng 3',
  'Tháng 4',
  'Tháng 5',
  'Tháng 6',
  'Tháng 7',
  'Tháng 8',
  'Tháng 9',
  'Tháng 10',
  'Tháng 11',
  'Tháng 12',
] as const

const VI_WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function parseIsoDate(raw: string): { year: number; month: number; day: number } | null {
  const m = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return null
  const year = Number(m[1])
  const month = Number(m[2])
  const day = Number(m[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  return { year, month, day }
}

function parseIsoMonth(raw: string): { year: number; month: number } | null {
  const m = raw.trim().match(/^(\d{4})-(\d{2})$/)
  if (!m) return null
  const year = Number(m[1])
  const month = Number(m[2])
  if (month < 1 || month > 12) return null
  return { year, month }
}

function formatIsoDateVi(raw: string): string {
  const parsed = parseIsoDate(raw)
  if (!parsed) return ''
  return `${pad2(parsed.day)}/${pad2(parsed.month)}/${parsed.year}`
}

function formatIsoMonthVi(raw: string): string {
  const parsed = parseIsoMonth(raw)
  if (!parsed) return ''
  return `Tháng ${pad2(parsed.month)}/${parsed.year}`
}

function getTodayParts(): { year: number; month: number; day: number } {
  const d = new Date()
  return {
    year: d.getFullYear(),
    month: d.getMonth() + 1,
    day: d.getDate(),
  }
}

export interface VietnameseMonthPickerProps {
  id?: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  disabled?: boolean
  error?: boolean
  className?: string
  'aria-label'?: string
  'aria-describedby'?: string
  'data-testid'?: string
}

export function VietnameseMonthPicker({
  id,
  value,
  onChange,
  placeholder = 'Chọn tháng / năm',
  disabled = false,
  error = false,
  className = '',
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
  'data-testid': dataTestId,
}: VietnameseMonthPickerProps) {
  const [today] = useState(getTodayParts)
  const parsedValue = useMemo(() => parseIsoMonth(value), [value])
  const [open, setOpen] = useState(false)
  const [viewYear, setViewYear] = useState<number>(() => parsedValue?.year ?? today.year)
  const containerRef = useRef<HTMLDivElement>(null)

  const handleToggle = () => {
    if (disabled) return
    setOpen((prev) => {
      if (!prev) {
        setViewYear(parsedValue?.year ?? today.year)
      }
      return !prev
    })
  }

  useEffect(() => {
    if (!open) return
    const onMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onMouseDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onMouseDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const displayText = formatIsoMonthVi(value)
  const currentYear = today.year
  const currentMonth = today.month

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-describedby={ariaDescribedBy}
        aria-expanded={open}
        aria-haspopup="dialog"
        data-testid={dataTestId}
        onClick={handleToggle}
        className={`w-full flex items-center justify-between gap-2 rounded-[var(--radius-md,8px)] bg-white px-3.5 py-2 min-h-[44px] md:min-h-[40px] text-left text-base md:text-sm transition-all cursor-pointer ${
          error
            ? 'border-2 border-red-600 focus:border-red-600 focus:outline-none focus:ring-2 focus:ring-red-100'
            : 'border border-slate-300 hover:border-slate-400 focus:border-[var(--color-brand-primary)] focus:outline-none focus:ring-2 focus:ring-emerald-600/20'
        } disabled:bg-[var(--color-surface-muted)] disabled:border-[var(--color-border-default)] disabled:text-[var(--color-text-disabled)] disabled:cursor-not-allowed ${className}`}
      >
        <span
          className={`truncate tabular-nums ${
            displayText ? 'text-[var(--color-text-primary)] font-medium' : 'text-slate-400'
          }`}
        >
          {displayText || placeholder}
        </span>
        <span className="inline-flex items-center gap-1 shrink-0">
          {value && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              aria-label="Xóa tháng đã chọn"
              onClick={(e) => {
                e.stopPropagation()
                onChange('')
                setOpen(false)
              }}
              className="p-0.5 rounded hover:bg-slate-100 text-slate-400 hover:text-slate-700"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
          )}
          <Calendar className="w-4 h-4 text-slate-400" aria-hidden="true" />
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Chọn tháng và năm"
          className="absolute left-0 sm:right-0 sm:left-auto mt-1.5 w-[272px] rounded-xl bg-white border border-slate-200 shadow-[0_12px_32px_rgba(15,23,42,0.14)] p-3 z-[80]"
        >
          <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-slate-100">
            <button
              type="button"
              aria-label="Năm trước"
              onClick={() => setViewYear((y) => y - 1)}
              className="w-8 h-8 rounded-lg hover:bg-slate-100 inline-flex items-center justify-center text-slate-600 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-heading text-sm font-bold text-slate-900 tabular-nums">
              Năm {viewYear}
            </span>
            <button
              type="button"
              aria-label="Năm sau"
              onClick={() => setViewYear((y) => y + 1)}
              className="w-8 h-8 rounded-lg hover:bg-slate-100 inline-flex items-center justify-center text-slate-600 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {VI_MONTHS_SHORT.map((label, idx) => {
              const mNum = idx + 1
              const isSelected = parsedValue?.year === viewYear && parsedValue?.month === mNum
              const isCurrent = currentYear === viewYear && currentMonth === mNum
              return (
                <button
                  key={mNum}
                  type="button"
                  onClick={() => {
                    onChange(`${viewYear}-${pad2(mNum)}`)
                    setOpen(false)
                  }}
                  className={`py-2 px-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#087F5B] text-white shadow-2xs'
                      : isCurrent
                        ? 'bg-emerald-50 text-[#063D2C] ring-1 ring-emerald-300 hover:bg-emerald-100'
                        : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {label}
                </button>
              )
            })}
          </div>

          <div className="flex items-center justify-between gap-2 pt-2.5 mt-2.5 border-t border-slate-100 text-xs">
            <button
              type="button"
              onClick={() => {
                onChange('')
                setOpen(false)
              }}
              className="px-2 py-1 rounded-md font-semibold text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
            >
              Xóa
            </button>
            <button
              type="button"
              onClick={() => {
                onChange(`${currentYear}-${pad2(currentMonth)}`)
                setOpen(false)
              }}
              className="px-2 py-1 rounded-md font-semibold text-[#087F5B] hover:bg-emerald-50 cursor-pointer"
            >
              Tháng này
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export interface VietnameseDatePickerProps {
  id?: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  disabled?: boolean
  error?: boolean
  className?: string
  'aria-label'?: string
  'aria-describedby'?: string
  'data-testid'?: string
}

export function VietnameseDatePicker({
  id,
  value,
  onChange,
  placeholder = 'Ngày / Tháng / Năm',
  disabled = false,
  error = false,
  className = '',
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
  'data-testid': dataTestId,
}: VietnameseDatePickerProps) {
  const [today] = useState(getTodayParts)
  const parsedValue = useMemo(() => parseIsoDate(value), [value])
  const [open, setOpen] = useState(false)
  const [viewYear, setViewYear] = useState<number>(() => parsedValue?.year ?? today.year)
  const [viewMonth, setViewMonth] = useState<number>(() => parsedValue?.month ?? today.month)
  const containerRef = useRef<HTMLDivElement>(null)

  const handleToggle = () => {
    if (disabled) return
    setOpen((prev) => {
      if (!prev) {
        setViewYear(parsedValue?.year ?? today.year)
        setViewMonth(parsedValue?.month ?? today.month)
      }
      return !prev
    })
  }

  useEffect(() => {
    if (!open) return
    const onMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onMouseDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onMouseDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth - 1, 1)
    // Convert JS getDay (0=Sun..6=Sat) to Monday-first index (0=Mon..6=Sun)
    const startOffset = (firstDay.getDay() + 6) % 7
    const daysInMonth = new Date(viewYear, viewMonth, 0).getDate()
    const cells: Array<number | null> = []
    for (let i = 0; i < startOffset; i++) cells.push(null)
    for (let d = 1; d <= daysInMonth; d++) cells.push(d)
    return cells
  }, [viewYear, viewMonth])

  const goPrevMonth = () => {
    if (viewMonth === 1) {
      setViewMonth(12)
      setViewYear((y) => y - 1)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  const goNextMonth = () => {
    if (viewMonth === 12) {
      setViewMonth(1)
      setViewYear((y) => y + 1)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  const displayText = formatIsoDateVi(value)
  const todayYear = today.year
  const todayMonth = today.month
  const todayDay = today.day

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-describedby={ariaDescribedBy}
        aria-expanded={open}
        aria-haspopup="dialog"
        data-testid={dataTestId}
        onClick={handleToggle}
        className={`w-full flex items-center justify-between gap-2 rounded-[var(--radius-md,8px)] bg-white px-3.5 py-2 min-h-[44px] md:min-h-[40px] text-left text-base md:text-sm transition-all cursor-pointer ${
          error
            ? 'border-2 border-red-600 focus:border-red-600 focus:outline-none focus:ring-2 focus:ring-red-100'
            : 'border border-slate-300 hover:border-slate-400 focus:border-[var(--color-brand-primary)] focus:outline-none focus:ring-2 focus:ring-emerald-600/20'
        } disabled:bg-[var(--color-surface-muted)] disabled:border-[var(--color-border-default)] disabled:text-[var(--color-text-disabled)] disabled:cursor-not-allowed ${className}`}
      >
        <span
          className={`truncate tabular-nums ${
            displayText ? 'text-[var(--color-text-primary)] font-medium' : 'text-slate-400'
          }`}
        >
          {displayText || placeholder}
        </span>
        <span className="inline-flex items-center gap-1 shrink-0">
          {value && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              aria-label="Xóa ngày đã chọn"
              onClick={(e) => {
                e.stopPropagation()
                onChange('')
                setOpen(false)
              }}
              className="p-0.5 rounded hover:bg-slate-100 text-slate-400 hover:text-slate-700"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
          )}
          <Calendar className="w-4 h-4 text-slate-400" aria-hidden="true" />
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Chọn ngày, tháng, năm"
          className="absolute left-0 mt-1.5 w-[288px] rounded-xl bg-white border border-slate-200 shadow-[0_12px_32px_rgba(15,23,42,0.14)] p-3 z-[80]"
        >
          <div className="flex items-center justify-between gap-1.5 pb-2.5 mb-2 border-b border-slate-100">
            <button
              type="button"
              aria-label="Tháng trước"
              onClick={goPrevMonth}
              className="w-8 h-8 rounded-lg hover:bg-slate-100 inline-flex items-center justify-center text-slate-600 cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-1.5">
              <select
                aria-label="Chọn tháng"
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                className="text-xs font-bold text-slate-900 bg-slate-50 border border-slate-200 rounded-md px-1.5 py-1 focus:outline-none focus:border-[#087F5B]"
              >
                {VI_MONTHS_SHORT.map((mLabel, i) => (
                  <option key={i + 1} value={i + 1}>
                    {mLabel}
                  </option>
                ))}
              </select>
              <select
                aria-label="Chọn năm"
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
                className="text-xs font-bold text-slate-900 bg-slate-50 border border-slate-200 rounded-md px-1.5 py-1 tabular-nums focus:outline-none focus:border-[#087F5B]"
              >
                {Array.from({ length: 11 }, (_, idx) => todayYear - 3 + idx).map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              aria-label="Tháng sau"
              onClick={goNextMonth}
              className="w-8 h-8 rounded-lg hover:bg-slate-100 inline-flex items-center justify-center text-slate-600 cursor-pointer shrink-0"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-0.5 text-center mb-1">
            {VI_WEEKDAYS.map((wd) => (
              <div key={wd} className="text-[11px] font-semibold text-slate-400 py-1">
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-0.5 text-center">
            {calendarCells.map((day, idx) => {
              if (day === null) {
                return <div key={`empty-${idx}`} className="h-8" />
              }
              const isSelected =
                parsedValue?.year === viewYear &&
                parsedValue?.month === viewMonth &&
                parsedValue?.day === day
              const isToday =
                todayYear === viewYear && todayMonth === viewMonth && todayDay === day
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => {
                    onChange(`${viewYear}-${pad2(viewMonth)}-${pad2(day)}`)
                    setOpen(false)
                  }}
                  className={`h-8 w-full rounded-lg text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#087F5B] text-white font-bold shadow-2xs'
                      : isToday
                        ? 'bg-emerald-50 text-[#063D2C] font-bold ring-1 ring-emerald-300 hover:bg-emerald-100'
                        : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {day}
                </button>
              )
            })}
          </div>

          <div className="flex items-center justify-between gap-2 pt-2.5 mt-2 border-t border-slate-100 text-xs">
            <button
              type="button"
              onClick={() => {
                onChange('')
                setOpen(false)
              }}
              className="px-2 py-1 rounded-md font-semibold text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
            >
              Xóa
            </button>
            <button
              type="button"
              onClick={() => {
                onChange(`${todayYear}-${pad2(todayMonth)}-${pad2(todayDay)}`)
                setOpen(false)
              }}
              className="px-2 py-1 rounded-md font-semibold text-[#087F5B] hover:bg-emerald-50 cursor-pointer"
            >
              Hôm nay
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
