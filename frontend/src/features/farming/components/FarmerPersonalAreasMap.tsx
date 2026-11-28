import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import L from 'leaflet'
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Compass,
  Eye,
  Layers,
  Lock,
  MapPin,
  Minus,
  Plus,
  RotateCw,
  ShieldCheck,
  Sprout,
  Trees,
  X,
} from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
} from '../../../components/ui'
import type { ProductionArea } from '../../../types/productionArea'

const SOUTHERN_VN_CENTER: [number, number] = [10.45, 106.35]
const DEFAULT_ZOOM = 8

interface MappableProductionArea {
  area: ProductionArea
  coordinates: [number, number]
  coordinateSource: 'OWNER_PIN' | 'COMMUNE_CENTROID'
}

export interface FarmerPersonalAreasMapProps {
  areas: ProductionArea[]
  loading: boolean
  error: string | null
  onRetry: () => void
  selectedAreaId: number | null
  onSelectArea: (id: number | null) => void
  showSidebarList?: boolean
  onSwitchToPublicMap?: () => void
}

function formatAreaSize(area: ProductionArea): string {
  const val = Number(area.area_value)
  const formattedVal = Number.isNaN(val)
    ? area.area_value
    : val.toLocaleString('vi-VN', { maximumFractionDigits: 2 })
  return `${formattedVal} ${area.area_unit === 'ha' ? 'ha' : 'm²'}`
}

function formatAdministrativeLocation(area: ProductionArea): string {
  if (area.commune) {
    const communeName = area.commune.name
    const provinceName = area.commune.parent?.name
    if (provinceName) {
      return `${communeName}, ${provinceName}`
    }
    return communeName
  }
  return `Mã xã: ${area.commune_code}`
}

function resolveCropLabel(area: ProductionArea): {
  text: string
  hasData: boolean
} {
  if (area.crop_name && area.crop_name.trim()) {
    return { text: area.crop_name.trim(), hasData: true }
  }
  if (area.current_season?.crop_name && area.current_season.crop_name.trim()) {
    const variety = area.current_season.variety
      ? ` (${area.current_season.variety})`
      : ''
    return {
      text: `${area.current_season.crop_name.trim()}${variety}`,
      hasData: true,
    }
  }
  if (area.seasons && area.seasons.length > 0 && area.seasons[0].crop_name) {
    return { text: area.seasons[0].crop_name, hasData: true }
  }
  return {
    text: 'Chưa có dữ liệu cây trồng (Chờ liên kết mùa vụ)',
    hasData: false,
  }
}

function resolveSeasonSummary(area: ProductionArea): {
  text: string
  statusLabel?: string
  hasData: boolean
} {
  const activeSeason =
    area.current_season ||
    (area.seasons && area.seasons.length > 0 ? area.seasons[0] : null)

  if (activeSeason) {
    const harvestInfo = activeSeason.expected_harvest_start
      ? ` • Dự kiến thu hoạch: ${activeSeason.expected_harvest_start}`
      : ''
    return {
      text: `${activeSeason.name}${harvestInfo}`,
      statusLabel: activeSeason.status,
      hasData: true,
    }
  }

  return {
    text: 'Chưa có dữ liệu mùa vụ từ máy chủ (Chờ tích hợp API Mùa vụ)',
    hasData: false,
  }
}

/**
 * FarmerPersonalAreasMap (Task MAP-FE-001)
 * - Displays the logged-in farmer's real production areas from GET /api/farmer/production-areas on an interactive Leaflet map.
 * - Strictly separates the Farmer's Personal Production Area Map from the Public Supply Map.
 * - Never exposes raw exact GPS coordinate numbers or private personal info in the UI.
 * - Clicking a production area marker or list card opens the detailed info panel
 *   showing: Garden Name, Crop, Area Size, Administrative Location & Privacy Status, and Season Info.
 */
export function FarmerPersonalAreasMap({
  areas,
  loading,
  error,
  onRetry,
  selectedAreaId,
  onSelectArea,
  showSidebarList = true,
  onSwitchToPublicMap,
}: FarmerPersonalAreasMapProps) {
  const [hasTileError, setHasTileError] = useState(false)

  const mapContainerRef = useRef<HTMLDivElement | null>(null)
  const mapInstanceRef = useRef<L.Map | null>(null)
  const markersMapRef = useRef<Map<number, L.Marker>>(new Map())
  const listCardRefs = useRef<Map<number, HTMLButtonElement>>(new Map())

  // Split areas into mappable (with owner pin or commune centroid) vs unmappable
  const { mappableAreas, unmappableAreas } = useMemo(() => {
    const mappable: MappableProductionArea[] = []
    const unmappable: ProductionArea[] = []
    const seenCoordCounts = new Map<string, number>()

    areas.forEach((area) => {
      const exactLat =
        area.exact_latitude !== null &&
        area.exact_latitude !== undefined &&
        String(area.exact_latitude).trim() !== ''
          ? Number(area.exact_latitude)
          : Number.NaN
      const exactLng =
        area.exact_longitude !== null &&
        area.exact_longitude !== undefined &&
        String(area.exact_longitude).trim() !== ''
          ? Number(area.exact_longitude)
          : Number.NaN

      const centroidLat =
        area.commune?.centroid_latitude !== null &&
        area.commune?.centroid_latitude !== undefined
          ? Number(area.commune.centroid_latitude)
          : Number.NaN
      const centroidLng =
        area.commune?.centroid_longitude !== null &&
        area.commune?.centroid_longitude !== undefined
          ? Number(area.commune.centroid_longitude)
          : Number.NaN

      let baseLat = Number.NaN
      let baseLng = Number.NaN
      let source: 'OWNER_PIN' | 'COMMUNE_CENTROID' = 'OWNER_PIN'

      if (
        Number.isFinite(exactLat) &&
        Number.isFinite(exactLng) &&
        exactLat >= -90 &&
        exactLat <= 90 &&
        exactLng >= -180 &&
        exactLng <= 180
      ) {
        baseLat = exactLat
        baseLng = exactLng
        source = 'OWNER_PIN'
      } else if (
        Number.isFinite(centroidLat) &&
        Number.isFinite(centroidLng) &&
        centroidLat >= -90 &&
        centroidLat <= 90 &&
        centroidLng >= -180 &&
        centroidLng <= 180
      ) {
        baseLat = centroidLat
        baseLng = centroidLng
        source = 'COMMUNE_CENTROID'
      }

      if (Number.isFinite(baseLat) && Number.isFinite(baseLng)) {
        // Apply tiny visual spread if multiple gardens share identical coordinates so all pins are clickable
        const key = `${baseLat.toFixed(4)}_${baseLng.toFixed(4)}`
        const duplicateIdx = seenCoordCounts.get(key) || 0
        seenCoordCounts.set(key, duplicateIdx + 1)

        const angle = duplicateIdx * (Math.PI / 3)
        const offsetRadius = duplicateIdx === 0 ? 0 : 0.0012 * Math.ceil(duplicateIdx / 6)
        const displayLat = baseLat + offsetRadius * Math.cos(angle)
        const displayLng = baseLng + offsetRadius * Math.sin(angle)

        mappable.push({
          area,
          coordinates: [displayLat, displayLng],
          coordinateSource: source,
        })
      } else {
        unmappable.push(area)
      }
    })

    return { mappableAreas: mappable, unmappableAreas: unmappable }
  }, [areas])

  const selectedArea = useMemo(
    () => areas.find((a) => a.id === selectedAreaId) || null,
    [areas, selectedAreaId]
  )

  const selectedMappable = useMemo(
    () => mappableAreas.find((m) => m.area.id === selectedAreaId) || null,
    [mappableAreas, selectedAreaId]
  )

  const createAreaMarkerIcon = (area: ProductionArea, isSelected: boolean) => {
    const isActive = area.status === 'ACTIVE'
    const pinBg = isActive ? 'bg-[#087F5B]' : 'bg-stone-500'
    const ringEffect = isSelected
      ? 'ring-4 ring-[#F59E0B] ring-offset-2 scale-125 z-[1000]'
      : 'hover:scale-110 shadow-md'

    const html = `
      <div class="relative flex flex-col items-center cursor-pointer transition-transform duration-200 ${ringEffect}" style="width: 38px; height: 44px;">
        <div class="w-9 h-9 rounded-full ${pinBg} text-white flex items-center justify-center border-2 border-white shadow-lg">
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M7 20h10"/>
            <path d="M10 20c5.5-2.5.8-6.4 3-10"/>
            <path d="M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8z"/>
            <path d="M14.1 6a7 7 0 0 0-1.1 4c1.9-.1 3.3-.6 4.3-1.4 1-1 1.6-2.3 1.7-4.6-2.7.1-4 1-4.9 2z"/>
          </svg>
        </div>
        <div class="w-2.5 h-2.5 bg-stone-800 rotate-45 -mt-1.5 border-r border-b border-stone-700 shadow-xs"></div>
      </div>
    `

    return L.divIcon({
      html,
      className: 'mekagreen-farmer-area-marker',
      iconSize: [38, 44],
      iconAnchor: [19, 42],
      popupAnchor: [0, -38],
    })
  }

  // Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return

    const map = L.map(mapContainerRef.current, {
      center: SOUTHERN_VN_CENTER,
      zoom: DEFAULT_ZOOM,
      minZoom: 6,
      maxZoom: 16,
      zoomControl: false,
    })

    const tileLayer = L.tileLayer(
      'https://{s}.tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png',
      {
        attribution:
          '&copy; OpenStreetMap France | &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors',
        subdomains: 'abc',
        maxZoom: 19,
      }
    )

    let tileErrorCount = 0
    tileLayer.on('tileerror', () => {
      tileErrorCount++
      if (tileErrorCount >= 6) {
        setHasTileError(true)
      }
    })

    tileLayer.addTo(map)
    mapInstanceRef.current = map

    const timer = setTimeout(() => {
      map.invalidateSize()
    }, 120)

    return () => {
      clearTimeout(timer)
      map.remove()
      mapInstanceRef.current = null
    }
  }, [])

  const handleSelectAreaInternal = (areaId: number) => {
    onSelectArea(areaId)
    const foundMappable = mappableAreas.find((m) => m.area.id === areaId)
    if (foundMappable && mapInstanceRef.current) {
      mapInstanceRef.current.panTo(foundMappable.coordinates, {
        animate: true,
        duration: 0.5,
      })
    }
    const cardEl = listCardRefs.current.get(areaId)
    if (cardEl) {
      cardEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }
  }

  const handleSelectAreaRef = useRef(handleSelectAreaInternal)
  useEffect(() => {
    handleSelectAreaRef.current = handleSelectAreaInternal
  })

  // Render markers when mappableAreas change
  useEffect(() => {
    const map = mapInstanceRef.current
    if (!map) return

    markersMapRef.current.forEach((marker) => marker.remove())
    markersMapRef.current.clear()

    if (mappableAreas.length === 0) {
      map.setView(SOUTHERN_VN_CENTER, DEFAULT_ZOOM)
      return
    }

    const bounds = L.latLngBounds([])

    mappableAreas.forEach(({ area, coordinates }) => {
      bounds.extend(coordinates)
      const isSelected = area.id === selectedAreaId
      const icon = createAreaMarkerIcon(area, isSelected)
      const locationLabel = formatAdministrativeLocation(area)
      const areaSizeLabel = formatAreaSize(area)

      const marker = L.marker(coordinates, {
        icon,
        title: `${area.name} (${areaSizeLabel} • ${locationLabel})`,
        alt: `Vùng trồng ${area.name}`,
      }).addTo(map)

      // Privacy-safe tooltip: shows only garden name, area size, administrative location, and privacy badge (never raw GPS numbers)
      const privacyNote = area.is_gps_public
        ? '🌐 Cho phép hiển thị gần đúng'
        : '🔒 Bảo mật riêng tư (Chỉ mình bạn xem)'

      marker.bindTooltip(
        `<div class="text-xs font-bold px-1 py-0.5 text-stone-900">${area.name} • ${areaSizeLabel}</div><div class="text-[10px] text-stone-600 px-1">${locationLabel}</div><div class="text-[10px] text-emerald-800 font-semibold px-1">${privacyNote}</div>`,
        { direction: 'top', offset: [0, -38], opacity: 0.96 }
      )

      marker.on('click', () => {
        handleSelectAreaRef.current(area.id)
      })

      markersMapRef.current.set(area.id, marker)
    })

    if (mappableAreas.length > 0) {
      map.fitBounds(bounds, {
        padding: [50, 50],
        maxZoom: 15,
      })
    }
  }, [mappableAreas]) // eslint-disable-line react-hooks/exhaustive-deps

  // Update active marker style when selectedAreaId changes
  useEffect(() => {
    markersMapRef.current.forEach((marker, id) => {
      const entry = mappableAreas.find((m) => m.area.id === id)
      if (entry) {
        const isSelected = id === selectedAreaId
        marker.setIcon(createAreaMarkerIcon(entry.area, isSelected))
        marker.setZIndexOffset(isSelected ? 1000 : 0)
      }
    })
  }, [selectedAreaId, mappableAreas])

  const handleResetView = () => {
    const map = mapInstanceRef.current
    if (!map) return
    if (mappableAreas.length > 0) {
      const bounds = L.latLngBounds(mappableAreas.map((m) => m.coordinates))
      map.fitBounds(bounds, { padding: [50, 50], maxZoom: 15 })
    } else {
      map.setView(SOUTHERN_VN_CENTER, DEFAULT_ZOOM)
    }
  }

  return (
    <div
      id="farmer-personal-map-workspace"
      className="space-y-4"
      aria-label="Không gian bản đồ vùng trồng cá nhân của nông dân"
    >
      {/* 1. Privacy & Scope Distinction Banner (Requirement #4: Phân biệt bản đồ cá nhân vs bản đồ nguồn cung công khai) */}
      <div
        id="personal-map-privacy-banner"
        className="rounded-xl bg-[#EAF4EC] border border-emerald-300/80 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
      >
        <div className="flex items-start sm:items-center gap-2.5 text-xs text-stone-800">
          <div className="w-8 h-8 rounded-lg bg-[#087F5B] text-white flex items-center justify-center shrink-0">
            <Lock className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="space-y-0.5">
            <span className="font-heading font-extrabold text-xs sm:text-sm text-[#063D2C] block">
              Bản đồ vùng trồng của bạn
            </span>
            <p className="text-[11px] sm:text-xs text-stone-600 leading-snug">
              Hiển thị các vùng trồng thuộc tài khoản của bạn. Vị trí chi tiết chỉ hiển thị trong Cổng Nông dân.
            </p>
          </div>
        </div>

        {onSwitchToPublicMap ? (
          <button
            id="switch-to-public-supply-map-btn"
            type="button"
            onClick={onSwitchToPublicMap}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold text-[#063D2C] bg-white hover:bg-stone-50 border border-emerald-300 shadow-2xs transition-colors cursor-pointer shrink-0"
          >
            <Compass className="w-3.5 h-3.5 text-[#087F5B]" aria-hidden="true" />
            <span>Xem Bản đồ nông nghiệp</span>
          </button>
        ) : (
          <Link
            id="go-to-public-supply-map-link"
            to="/map"
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold text-[#063D2C] bg-white hover:bg-stone-50 border border-emerald-300 shadow-2xs transition-colors shrink-0"
          >
            <Compass className="w-3.5 h-3.5 text-[#087F5B]" aria-hidden="true" />
            <span>Bản đồ nông nghiệp</span>
          </Link>
        )}
      </div>

      {/* 2. API Error Alert (Requirement #5) */}
      {error && (
        <Alert
          variant="error"
          title="Không thể tải dữ liệu vùng trồng lên bản đồ"
          icon={<AlertCircle className="w-5 h-5" />}
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mt-1">
            <span>{error}</span>
            <Button
              id="personal-map-retry-btn"
              variant="secondary"
              size="sm"
              onClick={onRetry}
              icon={<RotateCw className="w-3.5 h-3.5" />}
            >
              Thử lại
            </Button>
          </div>
        </Alert>
      )}

      {/* 3. Tile Loading Notice */}
      {hasTileError && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-2 text-xs text-amber-900 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              Nền bản đồ OpenStreetMap đang tải chậm. Bạn vẫn có thể chọn từng vùng trồng để xem đầy đủ bảng thông tin.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setHasTileError(false)}
            className="p-1 text-amber-700 hover:bg-amber-100 rounded cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 4. Main Map + Sidebar / Info Panel Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left List of Farmer's Production Areas (when showSidebarList is true) */}
        {showSidebarList && (
          <aside
            id="personal-map-area-list"
            aria-label="Danh sách vùng trồng của tôi trên bản đồ"
            className="lg:col-span-4 flex flex-col space-y-2.5 max-h-[540px]"
          >
            <div className="flex items-center justify-between px-1 text-xs text-stone-600 shrink-0">
              <span className="font-semibold text-stone-800">
                Vùng trồng của bạn ({areas.length})
              </span>
              <span className="text-[11px] text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 font-medium">
                {mappableAreas.length} vùng có mốc bản đồ
              </span>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {loading ? (
                <div
                  id="personal-map-loading-skeleton"
                  className="space-y-2.5 p-3 bg-white rounded-xl border border-stone-200"
                >
                  {[1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-lg bg-stone-100 animate-pulse space-y-2"
                    >
                      <div className="h-4 w-2/3 bg-stone-200 rounded" />
                      <div className="h-3 w-1/2 bg-stone-200 rounded" />
                    </div>
                  ))}
                </div>
              ) : areas.length === 0 ? (
                <Card className="p-5 bg-white border-stone-200">
                  <EmptyState
                    icon={<Trees className="w-7 h-7 text-emerald-600" />}
                    title="Chưa có vùng trồng nào"
                    description="Bạn chưa khai báo vùng trồng nào trên hệ thống. Hãy thêm vùng trồng thực tế để hiển thị lên bản đồ."
                    action={
                      <Link to="/farmer/production-areas/new">
                        <Button
                          variant="primary"
                          size="sm"
                          icon={<Plus className="w-3.5 h-3.5" />}
                        >
                          Thêm vùng sản xuất
                        </Button>
                      </Link>
                    }
                  />
                </Card>
              ) : (
                areas.map((area) => {
                  const isSelected = area.id === selectedAreaId
                  const mappableEntry = mappableAreas.find(
                    (m) => m.area.id === area.id
                  )
                  const cropInfo = resolveCropLabel(area)

                  return (
                    <button
                      key={area.id}
                      id={`personal-map-area-card-${area.id}`}
                      ref={(el) => {
                        if (el) listCardRefs.current.set(area.id, el)
                      }}
                      type="button"
                      onClick={() => handleSelectAreaInternal(area.id)}
                      className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer bg-white ${
                        isSelected
                          ? 'border-[#087F5B] ring-2 ring-[#087F5B]/25 bg-emerald-50/40 shadow-xs'
                          : 'border-stone-200 hover:border-emerald-400 hover:bg-stone-50/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 mb-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Sprout className="w-4 h-4 text-[#087F5B] shrink-0" />
                          <span className="font-heading font-bold text-sm text-stone-900 truncate">
                            {area.name}
                          </span>
                        </div>
                        <Badge
                          variant={
                            area.status === 'ACTIVE' ? 'success' : 'neutral'
                          }
                          size="sm"
                        >
                          {area.status === 'ACTIVE' ? 'Hoạt động' : 'Tạm ngưng'}
                        </Badge>
                      </div>

                      <div className="space-y-1 text-xs text-stone-600">
                        <div className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                          <span className="truncate">
                            {formatAdministrativeLocation(area)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] pt-1 border-t border-stone-100">
                          <span className="font-semibold text-[#063D2C]">
                            Diện tích: {formatAreaSize(area)}
                          </span>
                          {mappableEntry ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                              {area.is_gps_public
                                ? 'Mốc vườn (Công khai)'
                                : 'Mốc vườn (Riêng tư)'}
                            </span>
                          ) : (
                            <span className="text-stone-400 italic">
                              Chưa có mốc bản đồ
                            </span>
                          )}
                        </div>
                        {cropInfo.hasData && (
                          <div className="text-[11px] text-emerald-800 font-medium">
                            Cây trồng: {cropInfo.text}
                          </div>
                        )}
                        {area.gps_mismatch_warning && (
                          <div className="mt-1 px-2 py-1 rounded bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-start gap-1">
                            <AlertCircle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                            <span>
                              Lệch địa bàn
                              {typeof area.gps_distance_from_commune_km === 'number'
                                ? ` (~${area.gps_distance_from_commune_km} km)`
                                : ''}
                            </span>
                          </div>
                        )}
                      </div>
                    </button>
                  )
                })
              )}
            </div>

            {unmappableAreas.length > 0 && (
              <div className="p-2.5 rounded-lg bg-stone-100 border border-stone-200 text-[11px] text-stone-600 flex items-center gap-2 shrink-0">
                <ShieldCheck className="w-4 h-4 text-stone-500 shrink-0" />
                <span>
                  Có <strong>{unmappableAreas.length}</strong> vùng trồng chưa cắm mốc vị trí trên bản đồ (chỉ hiển thị địa bàn hành chính, không tự tạo điểm ghim giả).
                </span>
              </div>
            )}
          </aside>
        )}

        {/* Right Interactive Leaflet Map + Selected Production Area Info Panel */}
        <section
          aria-label="Bản đồ Leaflet hiển thị vùng trồng thực tế của nông dân"
          className={`${
            showSidebarList ? 'lg:col-span-8' : 'lg:col-span-12'
          } flex flex-col relative h-[480px] sm:h-[540px] rounded-2xl overflow-hidden border border-stone-200/90 shadow-xs bg-stone-100`}
        >
          {/* Leaflet Container */}
          <div
            id="farmer-personal-leaflet-container"
            ref={mapContainerRef}
            className="w-full h-full z-10"
            style={{ minHeight: '100%' }}
          />

          {/* Top Left Floating Controls: Reset View & Legend */}
          <div className="absolute top-3 left-3 z-20 flex flex-wrap items-center gap-2 pointer-events-auto">
            <Button
              id="personal-map-reset-view-btn"
              variant="secondary"
              size="sm"
              onClick={handleResetView}
              icon={<Compass className="w-3.5 h-3.5 text-emerald-700" />}
              className="bg-white/95 text-xs font-semibold shadow-sm border-stone-300 text-stone-800 hover:bg-white h-8"
            >
              Bao quát vườn của tôi
            </Button>

            <div className="hidden sm:inline-flex items-center gap-3 px-3 py-1 bg-white/95 rounded-lg border border-stone-300 text-[11px] font-medium text-stone-700 shadow-sm">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#087F5B]" />
                <span>Vườn đang hoạt động</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-stone-500" />
                <span>Vườn tạm ngưng</span>
              </div>
            </div>
          </div>

          {/* Top Right Zoom Controls */}
          <div className="absolute top-3 right-3 z-20 flex flex-col gap-1.5 pointer-events-auto">
            <button
              type="button"
              onClick={() => mapInstanceRef.current?.zoomIn()}
              aria-label="Phóng to bản đồ vùng trồng"
              className="w-9 h-9 rounded-lg bg-white text-stone-800 shadow-sm border border-stone-300 flex items-center justify-center hover:bg-stone-50 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => mapInstanceRef.current?.zoomOut()}
              aria-label="Thu nhỏ bản đồ vùng trồng"
              className="w-9 h-9 rounded-lg bg-white text-stone-800 shadow-sm border border-stone-300 flex items-center justify-center hover:bg-stone-50 cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
          </div>

          {/* Loading Overlay on Map */}
          {loading && (
            <div
              id="personal-map-loading-overlay"
              role="status"
              className="absolute inset-0 z-25 bg-white/75 backdrop-blur-[1px] flex items-center justify-center p-4"
            >
              <div className="bg-white rounded-2xl border border-stone-200 shadow-md px-5 py-4 flex items-center gap-3">
                <div className="w-5 h-5 rounded-full border-2 border-[#087F5B] border-t-transparent animate-spin shrink-0" />
                <span className="text-xs sm:text-sm font-semibold text-stone-800">
                  Đang tải vùng trồng thực tế của bạn lên bản đồ...
                </span>
              </div>
            </div>
          )}

          {/* Empty State Overlay on Map (when farmer has 0 production areas) */}
          {!loading && !error && areas.length === 0 && (
            <div
              id="personal-map-empty-overlay"
              className="absolute inset-0 z-20 pointer-events-none flex items-center justify-center p-4"
            >
              <Card className="pointer-events-auto max-w-md p-6 text-center border-stone-300 shadow-lg bg-white/95">
                <EmptyState
                  title="Chưa có vùng trồng thực tế để hiển thị"
                  description="Bản đồ vùng trồng cá nhân chỉ hiển thị dữ liệu thật từ tài khoản của bạn. Hãy tạo vùng sản xuất đầu tiên để ghim vị trí vườn lên bản đồ."
                  action={
                    <Link to="/farmer/production-areas/new">
                      <Button
                        variant="primary"
                        size="sm"
                        icon={<Plus className="w-3.5 h-3.5" />}
                      >
                        Thêm vùng sản xuất mới
                      </Button>
                    </Link>
                  }
                />
              </Card>
            </div>
          )}

          {/* Selected Production Area Info Panel (Requirement #3: tên vườn, cây trồng, diện tích, vị trí và thông tin mùa vụ) */}
          {selectedArea && (
            <div
              id="selected-production-area-panel"
              role="region"
              aria-label={`Thông tin vùng trồng ${selectedArea.name}`}
              className="absolute bottom-3 left-3 right-3 sm:left-3 sm:right-3 md:left-auto md:right-3 md:w-[410px] z-30 pointer-events-auto"
            >
              <Card className="border-2 border-[#087F5B] shadow-xl bg-white overflow-hidden">
                <CardContent className="p-4 space-y-3">
                  {/* Header: Garden Name + Status Badge + Close Button */}
                  <div className="flex items-start justify-between gap-2 pb-2 border-b border-stone-100">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Sprout className="w-4 h-4 text-[#087F5B] shrink-0" />
                        <h3
                          id="area-info-name"
                          className="font-heading font-extrabold text-sm sm:text-base text-[#063D2C] truncate"
                        >
                          {selectedArea.name}
                        </h3>
                      </div>
                      <div className="flex items-center flex-wrap gap-1.5 mt-1">
                        <Badge
                          variant={
                            selectedArea.status === 'ACTIVE'
                              ? 'success'
                              : 'neutral'
                          }
                          size="sm"
                        >
                          {selectedArea.status === 'ACTIVE'
                            ? 'Đang hoạt động'
                            : 'Tạm ngưng'}
                        </Badge>
                        {selectedArea.farming_standard && (
                          <Badge variant="info" size="sm">
                            {selectedArea.farming_standard}
                          </Badge>
                        )}
                        {selectedArea.certified_area_code && (
                          <span className="text-[11px] font-mono font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                            MSVT: {selectedArea.certified_area_code}
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      id="close-selected-area-panel-btn"
                      type="button"
                      onClick={() => onSelectArea(null)}
                      aria-label="Đóng bảng thông tin vùng trồng"
                      className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Core Info Grid: Cây trồng, Diện tích, Vị trí, Mùa vụ */}
                  {(() => {
                    const cropInfo = resolveCropLabel(selectedArea)
                    const seasonInfo = resolveSeasonSummary(selectedArea)

                    return (
                      <div className="space-y-2 text-xs">
                        <div className="grid grid-cols-2 gap-2.5 bg-stone-50 p-2.5 rounded-xl border border-stone-200/80">
                          <div>
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 block">
                              Diện tích vườn
                            </span>
                            <strong
                              id="area-info-size"
                              className="text-xs sm:text-sm font-extrabold text-[#063D2C]"
                            >
                              {formatAreaSize(selectedArea)}
                            </strong>
                          </div>

                          <div>
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 block">
                              Cây trồng
                            </span>
                            <span
                              id="area-info-crop"
                              className={`font-semibold block leading-snug ${
                                cropInfo.hasData
                                  ? 'text-stone-900'
                                  : 'text-stone-500 italic text-[11px]'
                              }`}
                            >
                              {cropInfo.text}
                            </span>
                          </div>
                        </div>

                        {/* Vị trí hành chính & Bảo mật GPS */}
                        <div className="flex items-start gap-2 px-1">
                          <MapPin className="w-4 h-4 text-[#087F5B] shrink-0 mt-0.5" />
                          <div className="space-y-0.5 min-w-0">
                            <div
                              id="area-info-location"
                              className="font-semibold text-stone-800"
                            >
                              Vị trí: {formatAdministrativeLocation(selectedArea)}
                            </div>
                            <div className="text-[11px] text-emerald-800 flex items-center gap-1 font-medium">
                              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                              <span>
                                {selectedMappable
                                  ? selectedArea.is_gps_public
                                    ? 'Đã định vị trên bản đồ • Cho phép hiển thị gần đúng'
                                    : 'Đã định vị trên bản đồ • Tọa độ bảo mật riêng tư'
                                  : 'Chỉ hiển thị địa bàn hành chính (Chưa cắm mốc bản đồ)'}
                              </span>
                            </div>
                            {selectedArea.gps_mismatch_warning && (
                              <div
                                id="area-info-gps-mismatch-warning"
                                className="mt-1 p-2 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-start gap-1.5"
                              >
                                <AlertCircle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                                <span>{selectedArea.gps_mismatch_warning}</span>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Thông tin mùa vụ */}
                        <div className="flex items-start gap-2 px-1 pt-1 border-t border-stone-100">
                          <Calendar className="w-4 h-4 text-[#087F5B] shrink-0 mt-0.5" />
                          <div className="space-y-0.5 min-w-0">
                            <span className="text-[11px] font-bold text-stone-700 block">
                              Thông tin mùa vụ:
                            </span>
                            <p
                              id="area-info-season"
                              className={`leading-snug ${
                                seasonInfo.hasData
                                  ? 'text-stone-900 font-medium'
                                  : 'text-stone-500 italic text-[11px]'
                              }`}
                            >
                              {seasonInfo.text}
                            </p>
                          </div>
                        </div>
                      </div>
                    )
                  })()}

                  {/* Quick Actions: Detail & Season Management */}
                  <div className="pt-2 border-t border-stone-100 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Link
                      id="area-info-detail-link"
                      to={`/farmer/production-areas/${selectedArea.id}`}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold text-white bg-[#087F5B] hover:bg-[#063D2C] transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5 shrink-0" />
                      <span>Chi tiết vườn</span>
                    </Link>

                    <Link
                      id="area-info-season-link"
                      to={`/farmer/seasons?areaId=${selectedArea.id}`}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold text-[#063D2C] bg-[#EAF4EC] hover:bg-emerald-100 border border-emerald-300 transition-colors"
                    >
                      <Layers className="w-3.5 h-3.5 text-[#087F5B] shrink-0" />
                      <span>Mùa vụ của vườn</span>
                      <ArrowRight className="w-3 h-3 shrink-0" />
                    </Link>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

export default FarmerPersonalAreasMap
