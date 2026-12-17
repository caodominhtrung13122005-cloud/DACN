import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudMoonRain,
  CloudOff,
  CloudRain,
  CloudSun,
  Crosshair,
  Droplets,
  MapPin,
  Moon,
  RefreshCw,
  Search,
  Sun,
  Wind,
  X,
} from 'lucide-react'
import { Skeleton } from '../../../components/ui'
import type { AdministrativeUnit } from '../../../types/auth'
import { normalizeVietnameseSearchText } from '../../farming/utils/southernVietnamGeo'
import { formatIsoToViDate, formatViNumber } from '../calculators'
import {
  CANONICAL_SOUTHERN_PROVINCES,
  buildCoordinateCacheKey,
  buildSelectedLocationFromProvince,
  fetchOpenMeteoForecast,
  searchCanonicalProvinces,
  type SelectedWeatherLocation,
  type WeatherForecastData,
  type WeatherIconKind,
} from '../openMeteoWeatherService'

interface WeatherForecastSectionProps {
  selectedLocation: SelectedWeatherLocation
  provincesWithCommunes: ReadonlyArray<AdministrativeUnit>
  onSelectLocation: (location: SelectedWeatherLocation) => void
}

function renderWeatherIcon(kind: WeatherIconKind, className = 'w-6 h-6') {
  switch (kind) {
    case 'sun':
      return <Sun className={`${className} text-[#EA8A28]`} aria-hidden="true" />
    case 'moon':
      return <Moon className={`${className} text-[#4338CA]`} aria-hidden="true" />
    case 'partly-cloudy':
      return <CloudSun className={`${className} text-[#EA8A28]`} aria-hidden="true" />
    case 'partly-cloudy-night':
      return <CloudMoon className={`${className} text-[#4338CA]`} aria-hidden="true" />
    case 'cloud':
      return <Cloud className={`${className} text-[#64748B]`} aria-hidden="true" />
    case 'rain':
      return <CloudRain className={`${className} text-[#3182CE]`} aria-hidden="true" />
    case 'rain-night':
      return <CloudMoonRain className={`${className} text-[#3730A3]`} aria-hidden="true" />
    case 'storm':
      return <CloudLightning className={`${className} text-[#B91C1C]`} aria-hidden="true" />
    case 'fog':
      return <CloudFog className={`${className} text-[#64748B]`} aria-hidden="true" />
  }
}

function formatUpdatedClock(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
}

function formatDayShortLabel(iso: string, index: number): string {
  if (index === 0) return 'Hôm nay'
  if (index === 1) return 'Ngày mai'
  const d = new Date(`${iso}T00:00:00`)
  if (Number.isNaN(d.getTime())) return formatIsoToViDate(iso) || iso
  const weekday = d.toLocaleDateString('vi-VN', { weekday: 'short' })
  return `${weekday}, ${formatIsoToViDate(iso).slice(0, 5)}`
}

function trapDialogFocus(container: HTMLElement | null, e: KeyboardEvent) {
  if (e.key !== 'Tab' || !container) return
  const focusables = container.querySelectorAll<HTMLElement>(
    'button:not([disabled]), input:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
  )
  if (focusables.length === 0) return
  const first = focusables[0]
  const last = focusables[focusables.length - 1]
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault()
    last.focus()
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault()
    first.focus()
  }
}

export function WeatherForecastSection({
  selectedLocation,
  provincesWithCommunes,
  onSelectLocation,
}: WeatherForecastSectionProps) {
  const activeCoordKey = buildCoordinateCacheKey(
    selectedLocation.latitude,
    selectedLocation.longitude
  )

  const [weatherState, setWeatherState] = useState<{
    coordKey: string | null
    data: WeatherForecastData | null
    error: boolean
  }>({ coordKey: null, data: null, error: false })
  const [refreshNonce, setRefreshNonce] = useState<number>(0)
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false)

  // Portal 2-Tier Location Modal state (single scroll container, zero double scrollbars)
  const [isPickerOpen, setIsPickerOpen] = useState<boolean>(false)
  const [pickerStep, setPickerStep] = useState<'provinces' | 'communes'>('provinces')
  const [drillProvinceCode, setDrillProvinceCode] = useState<string>(selectedLocation.provinceCode)
  const [locationSearch, setLocationSearch] = useState<string>('')
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'locating' | 'error'>('idle')
  const [gpsErrorText, setGpsErrorText] = useState<string | null>(null)

  // 7-day Forecast Portal Modal
  const [is7DayOpen, setIs7DayOpen] = useState<boolean>(false)

  const locationBtnRef = useRef<HTMLButtonElement | null>(null)
  const searchInputRef = useRef<HTMLInputElement | null>(null)
  const pickerDialogRef = useRef<HTMLDivElement | null>(null)
  const open7DayBtnRef = useRef<HTMLButtonElement | null>(null)
  const close7DayBtnRef = useRef<HTMLButtonElement | null>(null)
  const forecastDialogRef = useRef<HTMLDivElement | null>(null)

  const requestSeqRef = useRef<number>(0)
  const lastHandledRefreshRef = useRef<number>(0)

  const isCurrentCoordLoaded = weatherState.coordKey === activeCoordKey
  const forecast = isCurrentCoordLoaded ? weatherState.data : null
  const error = isCurrentCoordLoaded && weatherState.error
  const loading = !isCurrentCoordLoaded || isRefreshing

  useEffect(() => {
    const controller = new AbortController()
    const seq = ++requestSeqRef.current
    const shouldForceRefresh = refreshNonce !== lastHandledRefreshRef.current
    lastHandledRefreshRef.current = refreshNonce

    fetchOpenMeteoForecast(
      {
        displayLabel: selectedLocation.displayLabel,
        latitude: selectedLocation.latitude,
        longitude: selectedLocation.longitude,
      },
      {
        forceRefresh: shouldForceRefresh,
        signal: controller.signal,
      }
    )
      .then((data) => {
        if (controller.signal.aborted || seq !== requestSeqRef.current) return
        setWeatherState({
          coordKey: activeCoordKey,
          data: { ...data, locationLabel: selectedLocation.displayLabel },
          error: false,
        })
        setIsRefreshing(false)
      })
      .catch(() => {
        if (controller.signal.aborted || seq !== requestSeqRef.current) return
        setWeatherState({ coordKey: activeCoordKey, data: null, error: true })
        setIsRefreshing(false)
      })

    return () => controller.abort()
  }, [
    activeCoordKey,
    selectedLocation.latitude,
    selectedLocation.longitude,
    selectedLocation.displayLabel,
    refreshNonce,
  ])

  // Lock body scroll whenever either Portal modal is open & restore cleanly on close
  useEffect(() => {
    if (!isPickerOpen && !is7DayOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [isPickerOpen, is7DayOpen])

  // Escape + Focus Trap for Location Picker Modal
  useEffect(() => {
    if (!isPickerOpen) return
    const timer = window.setTimeout(() => searchInputRef.current?.focus(), 40)
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setIsPickerOpen(false)
        window.setTimeout(() => locationBtnRef.current?.focus(), 20)
        return
      }
      trapDialogFocus(pickerDialogRef.current, e)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [isPickerOpen])

  // Escape + Focus Trap for 7-day Forecast Modal
  useEffect(() => {
    if (!is7DayOpen) return
    const timer = window.setTimeout(() => close7DayBtnRef.current?.focus(), 40)
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setIs7DayOpen(false)
        window.setTimeout(() => open7DayBtnRef.current?.focus(), 20)
        return
      }
      trapDialogFocus(forecastDialogRef.current, e)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [is7DayOpen])

  const filteredProvinces = useMemo(
    () => searchCanonicalProvinces(locationSearch),
    [locationSearch]
  )

  const drillProvinceMeta = useMemo(
    () =>
      CANONICAL_SOUTHERN_PROVINCES.find((p) => p.code === drillProvinceCode) ??
      CANONICAL_SOUTHERN_PROVINCES[0],
    [drillProvinceCode]
  )

  const filteredCommunes = useMemo(() => {
    const apiProv = provincesWithCommunes.find((p) => p.code === drillProvinceCode)
    const communes = apiProv?.communes ?? []
    const norm = normalizeVietnameseSearchText(locationSearch)
    if (!norm) return communes
    return communes.filter((c) => {
      const hay = normalizeVietnameseSearchText(`${c.name} ${c.historical_names || ''}`)
      return hay.includes(norm)
    })
  }, [provincesWithCommunes, drillProvinceCode, locationSearch])

  const handleOpenLocationPicker = () => {
    setPickerStep('provinces')
    setDrillProvinceCode(selectedLocation.provinceCode)
    setLocationSearch('')
    setGpsErrorText(null)
    setGpsStatus('idle')
    setIsPickerOpen(true)
  }

  const handleCloseLocationPicker = () => {
    setIsPickerOpen(false)
    window.setTimeout(() => locationBtnRef.current?.focus(), 20)
  }

  const handleChooseProvince = (provinceCode: string) => {
    onSelectLocation(buildSelectedLocationFromProvince(provinceCode))
    handleCloseLocationPicker()
  }

  const handleOpenCommuneDrilldown = (provinceCode: string) => {
    setDrillProvinceCode(provinceCode)
    setLocationSearch('')
    setPickerStep('communes')
    window.setTimeout(() => searchInputRef.current?.focus(), 30)
  }

  const handleChooseCommune = (provinceCode: string, commune: AdministrativeUnit) => {
    onSelectLocation(buildSelectedLocationFromProvince(provinceCode, commune))
    handleCloseLocationPicker()
  }

  // Strictly user-initiated GPS (NEVER runs automatically on page load)
  const handleRequestCurrentGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('error')
      setGpsErrorText('Trình duyệt không hỗ trợ định vị. Bạn vui lòng chọn tỉnh/thành bên dưới.')
      return
    }
    setGpsStatus('locating')
    setGpsErrorText(null)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = Number(position.coords.latitude.toFixed(4))
        const lng = Number(position.coords.longitude.toFixed(4))
        onSelectLocation({
          mode: 'gps',
          provinceCode: selectedLocation.provinceCode,
          provinceName: 'Vị trí hiện tại',
          communeCode: null,
          communeName: null,
          displayLabel: `Vị trí hiện tại (${lat.toFixed(2)}, ${lng.toFixed(2)})`,
          latitude: lat,
          longitude: lng,
        })
        setGpsStatus('idle')
        handleCloseLocationPicker()
      },
      () => {
        setGpsStatus('error')
        setGpsErrorText('Chưa lấy được vị trí GPS. Bạn có thể chọn trực tiếp tỉnh/thành bên dưới.')
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
    )
  }

  const handleManualRefresh = () => {
    setIsRefreshing(true)
    setRefreshNonce((prev) => prev + 1)
  }

  const portalRoot = typeof document !== 'undefined' ? document.body : null

  return (
    <>
      {/* ==================================================================== */}
      {/* V6 COMPACT 3-COLUMN WEATHER DASHBOARD (~200-220px desktop)           */}
      {/* ==================================================================== */}
      <section
        aria-label="Thời tiết khu vực canh tác"
        data-testid="public-weather-widget"
        className="relative overflow-hidden rounded-[20px] bg-gradient-to-br from-[#EDF7FD] via-[#F4FBF8] to-[#EAF6EE] border border-[#D4E7DF] shadow-[0_2px_12px_rgba(16,42,33,0.04)] px-5 py-4 sm:px-6 sm:py-5 space-y-3"
      >
        {/* Subtle sky-cloud decorative vector */}
        <svg
          aria-hidden="true"
          viewBox="0 0 260 110"
          fill="none"
          className="pointer-events-none hidden lg:block absolute -top-2 right-6 w-60 h-28 text-[#3182CE]/[0.06]"
        >
          <path
            d="M44 82h148c19 0 34-14 34-31 0-16-12-29-28-31-6-15-21-25-39-25-20 0-37 13-42 32-4-2-9-3-14-3-18 0-33 14-35 31-14 2-24 12-24 27Z"
            fill="currentColor"
          />
        </svg>

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          {/* COLUMN 1 (Left, 4 cols): Location trigger + Icon + Large Temp + Min/Max */}
          <div className="lg:col-span-4 flex items-center gap-4 min-w-0">
            <div className="w-14 h-14 rounded-2xl bg-white/90 border border-[#D9EAE2] shadow-[0_2px_8px_rgba(16,42,33,0.05)] flex items-center justify-center shrink-0">
              {forecast ? (
                renderWeatherIcon(forecast.current.iconKind, 'w-8 h-8')
              ) : error ? (
                <CloudOff className="w-7 h-7 text-[#64748B]" aria-hidden="true" />
              ) : (
                <CloudSun className="w-8 h-8 text-[#EA8A28]" aria-hidden="true" />
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <button
                ref={locationBtnRef}
                type="button"
                id="weather-location-combobox-btn"
                data-testid="weather-location-trigger"
                onClick={handleOpenLocationPicker}
                className="min-h-[34px] px-2.5 py-1 -ml-1 rounded-full bg-white/90 hover:bg-white border border-[#CFE3DA] hover:border-[#087A43] text-[#102A21] text-[14px] font-bold inline-flex items-center gap-1.5 max-w-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087A43]"
              >
                <MapPin className="w-3.5 h-3.5 text-[#087A43] shrink-0" aria-hidden="true" />
                <span className="truncate">{selectedLocation.displayLabel}</span>
                <ChevronDown className="w-3.5 h-3.5 text-[#586B61] shrink-0" aria-hidden="true" />
              </button>

              {loading ? (
                <div className="flex items-center gap-2.5 pt-0.5">
                  <Skeleton className="h-9 w-20 rounded-lg" />
                  <Skeleton className="h-4 w-28 rounded" />
                </div>
              ) : error || !forecast ? (
                <div className="text-[18px] font-bold text-[#334155]">Chưa có dự báo</div>
              ) : (
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                  <span
                    data-testid="weather-current-temp"
                    className="font-heading font-extrabold text-[36px] sm:text-[40px] leading-none text-[#102A21] tabular-nums tracking-tight"
                  >
                    {forecast.current.temperatureC !== null
                      ? `${formatViNumber(forecast.current.temperatureC, 0)}°C`
                      : '--°C'}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[15px] font-bold text-[#102A21] leading-snug">
                      {forecast.current.conditionLabel}
                    </div>
                    {forecast.current.tempMinTodayC !== null &&
                      forecast.current.tempMaxTodayC !== null && (
                        <div className="text-[13px] font-semibold text-[#586B61] tabular-nums">
                          Thấp {formatViNumber(forecast.current.tempMinTodayC, 0)}° · Cao{' '}
                          {formatViNumber(forecast.current.tempMaxTodayC, 0)}°
                        </div>
                      )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* COLUMN 2 (Center, 3 cols): Unified Metrics (no nested card clutter) */}
          <div className="lg:col-span-3 lg:border-l lg:border-[#D4E7DF] lg:pl-5 grid grid-cols-3 lg:grid-cols-1 gap-2 lg:gap-2.5 text-[14.5px]">
            <div className="rounded-xl bg-white/65 border border-[#DCEAE1] px-2.5 py-2 lg:rounded-none lg:bg-transparent lg:border-0 lg:p-0 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-0.5 min-w-0">
              <span className="text-[#586B61] inline-flex items-center gap-1.5 text-[12.5px] sm:text-[13.5px] lg:text-[14.5px] whitespace-nowrap">
                <CloudRain className="w-4 h-4 text-[#3182CE] shrink-0" aria-hidden="true" />
                <span className="sm:hidden">Mưa</span>
                <span className="hidden sm:inline">Khả năng mưa</span>
              </span>
              <span className="font-bold text-[#102A21] tabular-nums">
                {loading ? (
                  <Skeleton className="h-4 w-10 rounded inline-block" />
                ) : forecast?.current.precipitationProbabilityPercent != null ? (
                  `${formatViNumber(forecast.current.precipitationProbabilityPercent, 0)}%`
                ) : (
                  '—'
                )}
              </span>
            </div>

            <div className="rounded-xl bg-white/65 border border-[#DCEAE1] px-2.5 py-2 lg:rounded-none lg:bg-transparent lg:border-0 lg:p-0 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-0.5 min-w-0">
              <span className="text-[#586B61] inline-flex items-center gap-1.5 text-[12.5px] sm:text-[13.5px] lg:text-[14.5px] whitespace-nowrap">
                <Droplets className="w-4 h-4 text-[#089981] shrink-0" aria-hidden="true" />
                <span>Độ ẩm</span>
              </span>
              <span className="font-bold text-[#102A21] tabular-nums">
                {loading ? (
                  <Skeleton className="h-4 w-10 rounded inline-block" />
                ) : forecast?.current.humidityPercent != null ? (
                  `${formatViNumber(forecast.current.humidityPercent, 0)}%`
                ) : (
                  '—'
                )}
              </span>
            </div>

            <div className="rounded-xl bg-white/65 border border-[#DCEAE1] px-2.5 py-2 lg:rounded-none lg:bg-transparent lg:border-0 lg:p-0 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-0.5 min-w-0">
              <span className="text-[#586B61] inline-flex items-center gap-1.5 text-[12.5px] sm:text-[13.5px] lg:text-[14.5px] whitespace-nowrap">
                <Wind className="w-4 h-4 text-[#586B61] shrink-0" aria-hidden="true" />
                <span className="sm:hidden">Gió</span>
                <span className="hidden sm:inline">Tốc độ gió</span>
              </span>
              <span className="font-bold text-[#102A21] tabular-nums">
                {loading ? (
                  <Skeleton className="h-4 w-14 rounded inline-block" />
                ) : forecast?.current.windSpeedKmh != null ? (
                  `${formatViNumber(forecast.current.windSpeedKmh, 0)} km/h`
                ) : (
                  '—'
                )}
              </span>
            </div>
          </div>

          {/* COLUMN 3 (Right, 5 cols): Hourly Forecast (day/night accurate) + 7-Day CTA */}
          <div className="lg:col-span-5 lg:border-l lg:border-[#D4E7DF] lg:pl-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13.5px] font-bold text-[#586B61]">Dự báo 12 giờ tới</span>
              {error ? (
                <button
                  type="button"
                  onClick={handleManualRefresh}
                  className="min-h-[36px] px-3 py-1 rounded-lg bg-white hover:bg-[#FAFAF7] border border-[#CBD5E1] text-[#102A21] text-[13.5px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Thử lại</span>
                </button>
              ) : (
                <button
                  ref={open7DayBtnRef}
                  type="button"
                  disabled={loading || !forecast}
                  onClick={() => setIs7DayOpen(true)}
                  className="min-h-[36px] px-3 py-1 rounded-lg bg-[#087A43] hover:bg-[#064E3B] disabled:opacity-45 text-white text-[13.5px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <span>Dự báo 7 ngày</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            {!error ? (
              <div
                data-testid="weather-hourly-strip"
                className="grid grid-cols-5 gap-1.5 sm:gap-2"
              >
                {loading
                  ? [0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-[74px] rounded-xl" />)
                  : (forecast?.hourlySlots ?? []).map((slot, index) => (
                      <div
                        key={`${slot.label}-${index}`}
                        data-is-day={slot.isDay ? 'true' : 'false'}
                        data-icon-kind={slot.iconKind}
                        className={`rounded-xl px-1.5 py-2 text-center flex flex-col items-center justify-between gap-1 ${
                          index === 0
                            ? 'bg-white border border-[#A6D8BE] shadow-[0_1px_4px_rgba(16,42,33,0.06)]'
                            : 'bg-white/65 border border-[#DCEAE1]'
                        }`}
                      >
                        <span className="text-[12px] font-bold text-[#586B61] leading-none">
                          {slot.label}
                        </span>
                        {renderWeatherIcon(slot.iconKind, 'w-5 h-5')}
                        <span className="text-[14.5px] font-extrabold text-[#102A21] tabular-nums leading-none">
                          {slot.temperatureC !== null
                            ? `${formatViNumber(slot.temperatureC, 0)}°`
                            : '—'}
                        </span>
                      </div>
                    ))}
              </div>
            ) : (
              <p className="text-[14px] text-[#586B61]">
                Không kết nối được nguồn thời tiết cho khu vực này.
              </p>
            )}
          </div>
        </div>

        {/* Compact Attribution Footer */}
        <div className="relative z-10 pt-2 border-t border-[#D4E7DF]/80 flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-[#586B61]">
          <span>
            {forecast ? (
              <>
                Nguồn:{' '}
                <a
                  href={forecast.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#087A43] hover:underline"
                >
                  {forecast.sourceName}
                </a>
                {' · '}Cập nhật lúc {formatUpdatedClock(forecast.fetchedAtIso)}
              </>
            ) : error ? (
              'Dịch vụ thời tiết tạm gián đoạn. Bấm "Thử lại" hoặc chọn khu vực khác.'
            ) : (
              'Đang cập nhật thời tiết khu vực đã chọn...'
            )}
          </span>
        </div>
      </section>

      {/* ==================================================================== */}
      {/* PORTAL MODAL 1 — 2-TIER LOCATION PICKER (SINGLE SCROLLBAR, NO CLIP)  */}
      {/* ==================================================================== */}
      {isPickerOpen &&
        portalRoot &&
        createPortal(
          <div
            data-testid="location-picker-overlay"
            className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-slate-900/55 backdrop-blur-[2px] sm:p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) handleCloseLocationPicker()
            }}
          >
            <div
              ref={pickerDialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="location-picker-dialog-title"
              data-testid="location-picker-dialog"
              className="w-full sm:max-w-[520px] max-h-[88dvh] sm:max-h-[82vh] bg-white rounded-t-[24px] sm:rounded-[20px] border border-[#E1EBE4] shadow-[0_20px_50px_rgba(16,42,33,0.22)] flex flex-col overflow-hidden"
            >
              {/* Fixed Modal Header */}
              <div className="px-5 py-4 border-b border-[#E1EBE4] flex items-center justify-between gap-3 shrink-0 bg-white">
                <div className="min-w-0">
                  <h2
                    id="location-picker-dialog-title"
                    className="font-heading font-bold text-[19px] text-[#102A21]"
                  >
                    Chọn khu vực
                  </h2>
                  <p className="text-[13.5px] text-[#586B61]">
                    8 tỉnh, thành phố Nam Bộ theo địa giới hành chính 2 cấp
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCloseLocationPicker}
                  aria-label="Đóng cửa sổ chọn khu vực"
                  className="min-w-[44px] min-h-[44px] rounded-xl border border-[#E1EBE4] bg-[#F8FAF7] hover:bg-[#EAF7EF] text-[#102A21] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              {/* Fixed Search & Manual GPS Bar (full readable placeholder + clear button) */}
              <div className="px-5 py-3.5 bg-[#F8FAF7] border-b border-[#E1EBE4] space-y-2.5 shrink-0">
                <div className="relative">
                  <Search
                    className="w-4 h-4 text-[#586B61] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={locationSearch}
                    onChange={(e) => setLocationSearch(e.target.value)}
                    placeholder={
                      pickerStep === 'provinces'
                        ? 'Tìm tỉnh, thành hoặc tên cũ...'
                        : `Tìm xã, phường thuộc ${drillProvinceMeta.shortName}...`
                    }
                    className="w-full min-h-[46px] pl-10 pr-10 py-2 rounded-xl border border-[#CBD5E1] bg-white text-[15px] text-[#102A21] placeholder:text-[#64748B] focus:outline-none focus:border-[#087A43] focus:ring-2 focus:ring-[#087A43]/20"
                  />
                  {locationSearch && (
                    <button
                      type="button"
                      onClick={() => {
                        setLocationSearch('')
                        searchInputRef.current?.focus()
                      }}
                      aria-label="Xóa từ khóa tìm kiếm"
                      className="w-8 h-8 rounded-lg hover:bg-[#F1F5F9] text-[#586B61] flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2">
                  {pickerStep === 'communes' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setPickerStep('provinces')
                        setLocationSearch('')
                      }}
                      className="min-h-[40px] px-2.5 py-1 rounded-lg text-[14px] font-bold text-[#087A43] hover:bg-[#EAF7EF] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                      <span>Quay lại 8 tỉnh/thành</span>
                    </button>
                  ) : (
                    <span className="text-[13px] font-semibold text-[#586B61]">
                      Gợi ý: gõ không dấu đều tìm được
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={handleRequestCurrentGps}
                    disabled={gpsStatus === 'locating'}
                    className="min-h-[40px] px-3 py-1 rounded-lg border border-[#C6E3D2] bg-white hover:bg-[#EAF7EF] text-[#087A43] text-[13.5px] font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                  >
                    <Crosshair className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{gpsStatus === 'locating' ? 'Đang định vị...' : 'Vị trí hiện tại'}</span>
                  </button>
                </div>

                {gpsErrorText && (
                  <div className="rounded-lg bg-[#FFFBEB] border border-[#FDE68A] px-3 py-2 text-[13.5px] text-[#92400E]">
                    {gpsErrorText}
                  </div>
                )}
              </div>

              {/* SINGLE SCROLLABLE LIST BODY (Zero nested scrollbars!) */}
              <div
                data-testid="location-picker-scroll-body"
                className="flex-1 min-h-0 overflow-y-auto px-5 py-3.5 pb-[max(16px,env(safe-area-inset-bottom))]"
              >
                {pickerStep === 'provinces' ? (
                  filteredProvinces.length === 0 ? (
                    <div className="py-10 text-center space-y-2.5">
                      <p className="text-[15px] font-semibold text-[#102A21]">
                        Không tìm thấy khu vực khớp với &ldquo;{locationSearch}&rdquo;
                      </p>
                      <button
                        type="button"
                        onClick={() => setLocationSearch('')}
                        className="min-h-[40px] px-4 py-1.5 rounded-lg bg-[#EAF7EF] text-[#087A43] text-[14px] font-bold cursor-pointer"
                      >
                        Xóa từ khóa
                      </button>
                    </div>
                  ) : (
                    <ul className="space-y-1.5">
                      {filteredProvinces.map((prov) => {
                        const isSelected =
                          selectedLocation.mode === 'admin' &&
                          selectedLocation.provinceCode === prov.code &&
                          !selectedLocation.communeCode
                        const hasCommunes = provincesWithCommunes.some(
                          (p) => p.code === prov.code && (p.communes?.length ?? 0) > 0
                        )
                        return (
                          <li
                            key={prov.code}
                            className={`rounded-xl border transition-colors flex items-center justify-between gap-2 ${
                              isSelected
                                ? 'border-[#087A43] bg-[#EAF7EF]'
                                : 'border-[#E1EBE4] bg-white hover:bg-[#F8FAF7] hover:border-[#A6D8BE]'
                            }`}
                          >
                            <button
                              type="button"
                              data-testid={`location-option-province-${prov.code}`}
                              onClick={() => handleChooseProvince(prov.code)}
                              className="flex-1 min-w-0 min-h-[54px] px-3.5 py-2.5 text-left cursor-pointer"
                            >
                              <div className="text-[15.5px] font-bold text-[#102A21] flex items-center gap-2">
                                <span>{prov.shortName}</span>
                                {isSelected && (
                                  <Check className="w-4 h-4 text-[#087A43] shrink-0" aria-hidden="true" />
                                )}
                              </div>
                              <div className="text-[13px] text-[#586B61] leading-snug mt-0.5">
                                {prov.historicalHint}
                              </div>
                            </button>

                            {hasCommunes && (
                              <button
                                type="button"
                                onClick={() => handleOpenCommuneDrilldown(prov.code)}
                                aria-label={`Chọn xã phường thuộc ${prov.shortName}`}
                                className="mr-2 min-h-[40px] px-2.5 py-1.5 rounded-lg text-[13px] font-bold text-[#087A43] hover:bg-[#DCFCE7] inline-flex items-center gap-0.5 shrink-0 cursor-pointer"
                              >
                                <span>Xã/Phường</span>
                                <ChevronRight className="w-4 h-4" aria-hidden="true" />
                              </button>
                            )}
                          </li>
                        )
                      })}
                    </ul>
                  )
                ) : (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => handleChooseProvince(drillProvinceMeta.code)}
                      className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[#A6D8BE] bg-[#EAF7EF] hover:bg-[#DCFCE7] text-[#102A21] text-[15px] font-bold flex items-center justify-between cursor-pointer"
                    >
                      <span>Toàn khu vực {drillProvinceMeta.shortName}</span>
                      <ArrowRight className="w-4 h-4 text-[#087A43]" aria-hidden="true" />
                    </button>

                    {filteredCommunes.length === 0 ? (
                      <div className="py-8 text-center text-[14.5px] text-[#586B61]">
                        Không tìm thấy xã/phường khớp với &ldquo;{locationSearch}&rdquo;.
                      </div>
                    ) : (
                      <ul className="space-y-1">
                        {filteredCommunes.map((commune) => {
                          const isSelected = selectedLocation.communeCode === commune.code
                          return (
                            <li key={commune.code}>
                              <button
                                type="button"
                                onClick={() => handleChooseCommune(drillProvinceMeta.code, commune)}
                                className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl border text-left text-[15px] font-semibold flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                  isSelected
                                    ? 'border-[#087A43] bg-[#EAF7EF] text-[#102A21]'
                                    : 'border-[#E1EBE4] bg-white hover:bg-[#F8FAF7] text-[#102A21]'
                                }`}
                              >
                                <span className="truncate">{commune.name}</span>
                                {isSelected && (
                                  <Check className="w-4 h-4 text-[#087A43] shrink-0" aria-hidden="true" />
                                )}
                              </button>
                            </li>
                          )
                        })}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>,
          portalRoot
        )}

      {/* ==================================================================== */}
      {/* PORTAL MODAL 2 — 7-DAY DETAILED FORECAST (SINGLE SCROLLBAR)          */}
      {/* ==================================================================== */}
      {is7DayOpen &&
        forecast &&
        portalRoot &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-slate-900/55 backdrop-blur-[2px] sm:p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setIs7DayOpen(false)
                window.setTimeout(() => open7DayBtnRef.current?.focus(), 20)
              }
            }}
          >
            <div
              ref={forecastDialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="weather-7day-dialog-title"
              data-testid="weather-7day-dialog"
              className="w-full sm:max-w-[680px] max-h-[88dvh] sm:max-h-[84vh] bg-white rounded-t-[24px] sm:rounded-[20px] border border-[#E1EBE4] shadow-[0_20px_50px_rgba(16,42,33,0.22)] flex flex-col overflow-hidden"
            >
              <div className="px-5 py-4 sm:px-6 bg-[#F8FAF7] border-b border-[#E1EBE4] flex items-start justify-between gap-3 shrink-0">
                <div>
                  <h2
                    id="weather-7day-dialog-title"
                    className="font-heading font-bold text-[19px] text-[#102A21]"
                  >
                    Dự báo 7 ngày — {selectedLocation.displayLabel}
                  </h2>
                  <p className="text-[13.5px] text-[#586B61] mt-0.5">
                    Nguồn:{' '}
                    <a
                      href={forecast.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-[#087A43] hover:underline"
                    >
                      {forecast.sourceName}
                    </a>{' '}
                    · Cập nhật lúc {formatUpdatedClock(forecast.fetchedAtIso)}
                  </p>
                </div>
                <button
                  ref={close7DayBtnRef}
                  type="button"
                  onClick={() => {
                    setIs7DayOpen(false)
                    window.setTimeout(() => open7DayBtnRef.current?.focus(), 20)
                  }}
                  aria-label="Đóng bảng dự báo 7 ngày"
                  className="min-w-[44px] min-h-[44px] rounded-xl border border-[#E1EBE4] bg-white hover:bg-[#EAF7EF] text-[#102A21] flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 sm:px-6">
                <ul className="divide-y divide-[#EDF4EF]">
                  {forecast.daily.map((day, idx) => (
                    <li
                      key={day.dateIso}
                      className="py-3 first:pt-0 last:pb-0 grid grid-cols-1 sm:grid-cols-12 gap-2 sm:items-center text-[15px]"
                    >
                      <div className="sm:col-span-3 font-bold text-[#102A21]">
                        {formatDayShortLabel(day.dateIso, idx)}
                      </div>
                      <div className="sm:col-span-4 flex items-center gap-2 text-[#334155]">
                        {renderWeatherIcon(day.iconKind, 'w-5 h-5 shrink-0')}
                        <span>{day.conditionLabel}</span>
                      </div>
                      <div className="sm:col-span-2 font-bold text-[#102A21] tabular-nums">
                        {day.tempMinC !== null ? `${formatViNumber(day.tempMinC, 0)}°` : '—'} –{' '}
                        {day.tempMaxC !== null ? `${formatViNumber(day.tempMaxC, 0)}°C` : '—'}
                      </div>
                      <div className="sm:col-span-3 text-[14px] text-[#586B61] tabular-nums flex flex-wrap sm:justify-end gap-x-2.5">
                        <span>
                          Mưa{' '}
                          {day.precipitationProbabilityMax !== null
                            ? `${formatViNumber(day.precipitationProbabilityMax, 0)}%`
                            : '—'}
                        </span>
                        {day.windSpeedMaxKmh !== null && (
                          <span>Gió {formatViNumber(day.windSpeedMaxKmh, 0)} km/h</span>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="px-5 py-3.5 sm:px-6 bg-[#F8FAF7] border-t border-[#E1EBE4] flex items-center justify-between gap-3 shrink-0 pb-[max(14px,env(safe-area-inset-bottom))]">
                <button
                  type="button"
                  onClick={handleManualRefresh}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:border-[#087A43] text-[#102A21] text-[14.5px] font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" aria-hidden="true" />
                  <span>Làm mới</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIs7DayOpen(false)
                    window.setTimeout(() => open7DayBtnRef.current?.focus(), 20)
                  }}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-[#087A43] hover:bg-[#064E3B] text-white text-[14.5px] font-bold cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>,
          portalRoot
        )}
    </>
  )
}

export default WeatherForecastSection
