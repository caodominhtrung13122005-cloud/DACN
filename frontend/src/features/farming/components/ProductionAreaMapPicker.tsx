import { useEffect, useRef, useState, useCallback, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import L from 'leaflet'
import {
  AlertCircle,
  Compass,
  Layers,
  Loader2,
  LocateFixed,
  MapPin,
  Maximize2,
  Minimize2,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import {
  geocodeCommuneCameraTarget,
  parseCoordinatesOrGoogleMapsUrl,
  PROVINCE_CAMERA_BOUNDS,
  searchLandmarkInSouthernVietnam,
  type LandmarkSearchCandidate,
  type MapCameraTarget,
} from '../utils/southernVietnamGeo'
import { renderCropCatalogIconMarkup } from './cropIconMarkup'

// Default center: Southern Vietnam (ĐBSCL & Đông Nam Bộ)
const SOUTHERN_VN_CENTER: [number, number] = [10.45, 106.35]
const DEFAULT_ZOOM = 8

type BasemapMode = 'street' | 'satellite'

const OSM_STREET_TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
const OSM_STREET_ATTRIBUTION = '&copy; OpenStreetMap contributors'

// Esri World Imagery + Road & Place Labels overlay for clear city/town/road readability on satellite imagery.
// Requires visible Esri attribution; commercial high-volume production requires an ArcGIS license/key.
const ESRI_SATELLITE_TILE_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
const ESRI_SATELLITE_ATTRIBUTION = 'Tiles &copy; Esri &mdash; Maxar, Earthstar Geographics'
const ESRI_ROADS_OVERLAY_URL =
  'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}'
const ESRI_PLACES_LABELS_URL =
  'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}'

export interface ProductionAreaMapPickerProps {
  latitude?: string | number | null
  longitude?: string | number | null
  onChange?: (lat: string, lng: string) => void
  onClear?: () => void
  readOnly?: boolean
  centerCommune?: MapCameraTarget
  focusTrigger?: number
  title?: string
  height?: string
  fillHeight?: boolean
  /** Optional resolved 52-crop catalog slug for the area's primary crop marker badge */
  markerCropSlug?: string | null
  /** Optional readable cultivated crop label(s) displayed in the private marker popup */
  markerCropLabel?: string | null
}

function escapeMarkerHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function createEmeraldPinIcon(cropSlug?: string | null): L.DivIcon {
  const cropSvg = cropSlug ? renderCropCatalogIconMarkup(cropSlug, 21) : ''

  if (cropSvg) {
    // 38x38 square rotated -45deg has bottom tip at centerY + 19*sqrt(2) ~= 21 + 26.87 = 48px
    const html = `
      <div style="position: relative; width: 44px; height: 50px; cursor: pointer;">
        <div style="position: absolute; left: 14px; top: 45px; width: 16px; height: 5px; border-radius: 50%; background: rgba(0,0,0,0.28); filter: blur(1px);"></div>
        <div style="position: absolute; left: 3px; top: 2px; width: 38px; height: 38px; box-sizing: border-box; border-radius: 50% 50% 50% 0; background: #087F5B; transform: rotate(-45deg); display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 12px rgba(6,61,44,0.34); border: 2px solid #ffffff;">
          <div style="width: 28px; height: 28px; border-radius: 50%; background: #ffffff; transform: rotate(45deg); display: flex; align-items: center; justify-content: center; overflow: hidden;">
            ${cropSvg}
          </div>
        </div>
      </div>
    `
    return L.divIcon({
      html,
      className: 'mekagreen-custom-pin',
      iconSize: [44, 50],
      iconAnchor: [22, 48],
      popupAnchor: [0, -48],
    })
  }

  // 32x32 square rotated -45deg has bottom tip at centerY + 16*sqrt(2) ~= 18.5 + 22.63 = 41px
  const html = `
    <div style="position: relative; width: 38px; height: 44px; cursor: pointer;">
      <div style="position: absolute; left: 12px; top: 39px; width: 14px; height: 5px; border-radius: 50%; background: rgba(0,0,0,0.28); filter: blur(1px);"></div>
      <div style="position: absolute; left: 3px; top: 2.5px; width: 32px; height: 32px; box-sizing: border-box; border-radius: 50% 50% 50% 0; background: #087F5B; transform: rotate(-45deg); display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 10px rgba(0,0,0,0.35); border: 2px solid #ffffff;">
        <div style="width: 10px; height: 10px; border-radius: 50%; background: #ffffff; transform: rotate(45deg);"></div>
      </div>
    </div>
  `
  return L.divIcon({
    html,
    className: 'mekagreen-custom-pin',
    iconSize: [38, 44],
    iconAnchor: [19, 41],
    popupAnchor: [0, -41],
  })
}

export function ProductionAreaMapPicker({
  latitude,
  longitude,
  onChange,
  onClear,
  readOnly = false,
  centerCommune,
  focusTrigger = 0,
  title,
  height = '320px',
  fillHeight = false,
  markerCropSlug = null,
  markerCropLabel = null,
}: ProductionAreaMapPickerProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null)
  const mapInstanceRef = useRef<L.Map | null>(null)
  const markerRef = useRef<L.Marker | null>(null)
  const streetLayerRef = useRef<L.TileLayer | null>(null)
  const satelliteGroupRef = useRef<L.LayerGroup | null>(null)
  const satelliteErrorCountRef = useRef(0)
  const searchAbortRef = useRef<AbortController | null>(null)

  const [basemapMode, setBasemapMode] = useState<BasemapMode>('street')
  const [basemapNotice, setBasemapNotice] = useState<string | null>(null)
  const [isExpanded, setIsExpanded] = useState<boolean>(false)

  // Current GPS state
  const [locating, setLocating] = useState<boolean>(false)
  const [gpsAccuracyMeters, setGpsAccuracyMeters] = useState<number | null>(null)
  const [geoError, setGeoError] = useState<string | null>(null)

  // Camera status indicator (read-only area cue)
  const [cameraStatusLabel, setCameraStatusLabel] = useState<string | null>(null)

  // Coordinate / Google Maps URL / Explicit Landmark Search state (NO autocomplete)
  const [searchInput, setSearchInput] = useState<string>('')
  const [searching, setSearching] = useState<boolean>(false)
  const [searchFeedback, setSearchFeedback] = useState<{
    type: 'info' | 'warning' | 'error'
    text: string
  } | null>(null)
  const [searchResults, setSearchResults] = useState<LandmarkSearchCandidate[]>([])

  const numLat =
    latitude !== undefined && latitude !== null && latitude !== '' ? Number(latitude) : null
  const numLng =
    longitude !== undefined && longitude !== null && longitude !== '' ? Number(longitude) : null
  const hasCoordinates = numLat !== null && numLng !== null && !isNaN(numLat) && !isNaN(numLng)

  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange
  const readOnlyRef = useRef(readOnly)
  readOnlyRef.current = readOnly
  const hasCoordinatesRef = useRef(hasCoordinates)
  hasCoordinatesRef.current = hasCoordinates

  // Initialize single persistent Leaflet instance
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return

    let initialCenter = SOUTHERN_VN_CENTER
    let initialZoom = DEFAULT_ZOOM

    if (numLat !== null && numLng !== null && !isNaN(numLat) && !isNaN(numLng)) {
      initialCenter = [numLat, numLng]
      initialZoom = 15
    } else if (centerCommune?.lat && centerCommune?.lng) {
      initialCenter = [centerCommune.lat, centerCommune.lng]
      initialZoom = 12
    }

    const map = L.map(mapContainerRef.current, {
      center: initialCenter,
      zoom: initialZoom,
      zoomControl: true,
      attributionControl: true,
    })

    const streetLayer = L.tileLayer(OSM_STREET_TILE_URL, {
      maxZoom: 19,
      updateWhenIdle: true,
      updateWhenZooming: false,
      keepBuffer: 2,
      attribution: OSM_STREET_ATTRIBUTION,
    })

    const satelliteImagery = L.tileLayer(ESRI_SATELLITE_TILE_URL, {
      maxZoom: 19,
      updateWhenIdle: true,
      updateWhenZooming: false,
      keepBuffer: 2,
      attribution: ESRI_SATELLITE_ATTRIBUTION,
    })

    const satelliteRoads = L.tileLayer(ESRI_ROADS_OVERLAY_URL, {
      maxZoom: 19,
      opacity: 0.72,
      updateWhenIdle: true,
      updateWhenZooming: false,
      keepBuffer: 2,
    })

    const satellitePlaces = L.tileLayer(ESRI_PLACES_LABELS_URL, {
      maxZoom: 19,
      opacity: 0.92,
      updateWhenIdle: true,
      updateWhenZooming: false,
      keepBuffer: 2,
    })

    // Automatic fallback to OSM Street if Esri Satellite tiles fail repeatedly (offline / blocked)
    satelliteImagery.on('tileerror', () => {
      satelliteErrorCountRef.current += 1
      if (satelliteErrorCountRef.current >= 5 && mapInstanceRef.current) {
        satelliteErrorCountRef.current = 0
        setBasemapMode('street')
        setBasemapNotice(
          'Không tải được lớp ảnh vệ tinh lúc này (kiểm tra kết nối mạng). Đã tự động chuyển về bản đồ đường phố.',
        )
      }
    })

    const satelliteGroup = L.layerGroup([satelliteImagery, satelliteRoads, satellitePlaces])

    streetLayer.addTo(map)
    streetLayerRef.current = streetLayer
    satelliteGroupRef.current = satelliteGroup
    mapInstanceRef.current = map

    // Handle Map Clicks to place reference marker
    map.on('click', (e: L.LeafletMouseEvent) => {
      if (!readOnlyRef.current && onChangeRef.current) {
        const { lat, lng } = e.latlng
        setGpsAccuracyMeters(null)
        setGeoError(null)
        onChangeRef.current(lat.toFixed(7), lng.toFixed(7))
      }
    })

    const timer = window.setTimeout(() => {
      map.invalidateSize()
    }, 180)

    const containerEl = mapContainerRef.current
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' && containerEl
        ? new ResizeObserver(() => {
            map.invalidateSize({ animate: false })
          })
        : null
    if (resizeObserver && containerEl) {
      resizeObserver.observe(containerEl)
    }

    return () => {
      window.clearTimeout(timer)
      resizeObserver?.disconnect()
      searchAbortRef.current?.abort()
      map.remove()
      mapInstanceRef.current = null
      markerRef.current = null
      streetLayerRef.current = null
      satelliteGroupRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []) // Mount once

  // Switch between Street (OSM) and Satellite (Esri World Imagery + Labels) without losing marker/zoom
  useEffect(() => {
    const map = mapInstanceRef.current
    const streetLayer = streetLayerRef.current
    const satelliteGroup = satelliteGroupRef.current
    if (!map || !streetLayer || !satelliteGroup) return

    if (basemapMode === 'satellite') {
      satelliteErrorCountRef.current = 0
      if (map.hasLayer(streetLayer)) map.removeLayer(streetLayer)
      if (!map.hasLayer(satelliteGroup)) satelliteGroup.addTo(map)
    } else {
      if (map.hasLayer(satelliteGroup)) map.removeLayer(satelliteGroup)
      if (!map.hasLayer(streetLayer)) streetLayer.addTo(map)
    }
  }, [basemapMode])

  // Recalculate Leaflet container dimensions smoothly when expanding/collapsing fullscreen overlay
  useEffect(() => {
    const map = mapInstanceRef.current
    if (!map) return

    const timer = window.setTimeout(() => {
      map.invalidateSize({ animate: false })
    }, 60)

    if (!isExpanded) {
      return () => window.clearTimeout(timer)
    }

    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setIsExpanded(false)
      }
    }
    window.addEventListener('keydown', handleEsc)

    return () => {
      window.clearTimeout(timer)
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', handleEsc)
    }
  }, [isExpanded])

  // Sync Marker when coordinates or cultivated crop icon change
  useEffect(() => {
    const map = mapInstanceRef.current
    if (!map) return

    if (hasCoordinates) {
      const position: [number, number] = [numLat, numLng]
      const icon = createEmeraldPinIcon(markerCropSlug)
      const popupHtml = title
        ? `<div style="font-family: sans-serif; font-size: 13px; line-height: 1.4;">
            <strong>${escapeMarkerHtml(title)}</strong>${
              markerCropLabel
                ? `<div style="color: #087F5B; font-weight: 600; font-size: 12px; margin-top: 2px;">${escapeMarkerHtml(markerCropLabel)}</div>`
                : ''
            }
            <span style="color: #64748B; font-size: 11px;">${position[0].toFixed(5)}, ${position[1].toFixed(5)}</span>
          </div>`
        : null

      if (markerRef.current) {
        markerRef.current.setLatLng(position)
        markerRef.current.setIcon(icon)
        if (popupHtml) {
          markerRef.current.bindPopup(popupHtml)
        }
      } else {
        const marker = L.marker(position, {
          icon,
          draggable: !readOnly,
          title: markerCropLabel ? `${title || 'Vùng trồng'} — ${markerCropLabel}` : title || 'Vị trí tham chiếu vùng trồng',
        }).addTo(map)

        if (!readOnly) {
          marker.on('dragend', () => {
            const pos = marker.getLatLng()
            setGpsAccuracyMeters(null)
            onChangeRef.current?.(pos.lat.toFixed(7), pos.lng.toFixed(7))
          })
        }

        if (popupHtml) {
          marker.bindPopup(popupHtml)
        }

        markerRef.current = marker
      }
    } else {
      if (markerRef.current) {
        markerRef.current.remove()
        markerRef.current = null
      }
    }
  }, [hasCoordinates, numLat, numLng, readOnly, title, onChange, markerCropSlug, markerCropLabel])

  // Pan camera to selected commune/province (strictly read-only viewport pan; never writes farm GPS)
  useEffect(() => {
    const map = mapInstanceRef.current
    if (!map) return
    if (hasCoordinatesRef.current && focusTrigger === 0) return
    if (!centerCommune) return

    const controller = new AbortController()
    let active = true

    const frameProvince = () => {
      const provinceBounds = centerCommune.provinceCode
        ? PROVINCE_CAMERA_BOUNDS[centerCommune.provinceCode]
        : undefined
      if (provinceBounds) {
        map.fitBounds(provinceBounds, { padding: [18, 18], maxZoom: 10, animate: true, duration: 0.3 })
      } else if (centerCommune.lat && centerCommune.lng) {
        map.setView([centerCommune.lat, centerCommune.lng], 10, { animate: true, duration: 0.3 })
      }
    }

    const panToTarget = async () => {
      if (centerCommune.hasExactCommuneCentroid && centerCommune.lat && centerCommune.lng) {
        map.setView([centerCommune.lat, centerCommune.lng], 14, { animate: true, duration: 0.3 })
        if (active && centerCommune.communeName) {
          setCameraStatusLabel(centerCommune.communeName)
        }
        return
      }

      if (centerCommune.communeName) {
        if (active) {
          setCameraStatusLabel(`Đang chuyển đến ${centerCommune.communeName}...`)
        }
        const resolved = await geocodeCommuneCameraTarget(centerCommune, controller.signal)
        if (!active || controller.signal.aborted) return

        if (resolved) {
          map.setView([resolved.lat, resolved.lng], resolved.zoom, { animate: true, duration: 0.3 })
          setCameraStatusLabel(
            centerCommune.provinceName
              ? `${centerCommune.communeName}, ${centerCommune.provinceName}`
              : centerCommune.communeName,
          )
          return
        }

        frameProvince()
        setCameraStatusLabel(
          centerCommune.provinceName
            ? `${centerCommune.provinceName} (chưa định vị tự động được ${centerCommune.communeName} — hãy kéo bản đồ hoặc tìm địa điểm gần vườn)`
            : null,
        )
        return
      }

      frameProvince()
      if (active) {
        setCameraStatusLabel(centerCommune.provinceName || null)
      }
    }

    void panToTarget()

    return () => {
      active = false
      controller.abort()
    }
  }, [centerCommune, focusTrigger])

  // Geolocation Handler ("Lấy vị trí hiện tại")
  const handleGetMyLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setGeoError('Trình duyệt không hỗ trợ định vị GPS. Bạn có thể tự chấm trên bản đồ hoặc bỏ trống.')
      return
    }

    setLocating(true)
    setGeoError(null)

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false)
        const lat = pos.coords.latitude
        const lng = pos.coords.longitude
        const accuracy = Number.isFinite(pos.coords.accuracy)
          ? Math.round(pos.coords.accuracy)
          : null

        setGpsAccuracyMeters(accuracy)

        if (onChange) {
          onChange(lat.toFixed(7), lng.toFixed(7))
        }

        const map = mapInstanceRef.current
        if (map) {
          map.setView([lat, lng], 16, { animate: true, duration: 0.35 })
        }
      },
      (err) => {
        setLocating(false)
        setGpsAccuracyMeters(null)
        if (err.code === err.PERMISSION_DENIED) {
          setGeoError(
            'Bạn đã từ chối quyền truy cập GPS. Bạn vẫn có thể bật chế độ Vệ tinh để tự chấm vị trí hoặc bỏ trống (không bắt buộc).',
          )
        } else if (err.code === err.TIMEOUT) {
          setGeoError(
            'Lấy vị trí GPS quá thời gian chờ. Hãy thử lại ngoài trời thoáng hoặc tự chấm ghim trên bản đồ.',
          )
        } else {
          setGeoError('Không thể xác định tọa độ hiện tại. Vui lòng tự chấm ghim trên bản đồ hoặc bỏ trống.')
        }
      },
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }, [onChange])

  // Unified Clear Position Handler (removes marker, clears form lat/lng & field errors)
  const handleClearMarker = useCallback(() => {
    if (markerRef.current) {
      markerRef.current.remove()
      markerRef.current = null
    }
    setGpsAccuracyMeters(null)
    setGeoError(null)
    if (onClear) {
      onClear()
    }
  }, [onClear])

  // Explicit Submit Handler for Coordinates / Google Maps URL / Landmark Search (NO autocomplete)
  const handleExplicitSearch = useCallback(async () => {
    const parsed = parseCoordinatesOrGoogleMapsUrl(searchInput)
    setSearchResults([])

    if (parsed.kind === 'empty') {
      setSearchFeedback({
        type: 'warning',
        text: 'Hãy nhập tọa độ (VD: 10.5488, 106.4061), dán link Google Maps đầy đủ, hoặc nhập tên mốc gần vườn rồi bấm Tìm.',
      })
      return
    }

    if (parsed.kind === 'short_google_link' || parsed.kind === 'invalid_coords') {
      setSearchFeedback({
        type: 'error',
        text: parsed.message,
      })
      return
    }

    if (parsed.kind === 'coords') {
      setGpsAccuracyMeters(null)
      setGeoError(null)
      if (onChange) {
        onChange(parsed.lat.toFixed(7), parsed.lng.toFixed(7))
      }
      const map = mapInstanceRef.current
      if (map) {
        map.setView([parsed.lat, parsed.lng], 16, { animate: true, duration: 0.35 })
      }
      setSearchFeedback({
        type: 'info',
        text:
          parsed.source === 'google_maps_url'
            ? `Đã lấy tọa độ ${parsed.lat.toFixed(5)}, ${parsed.lng.toFixed(5)} từ đường dẫn Google Maps và cắm ghim tham chiếu.`
            : `Đã cắm ghim tại tọa độ ${parsed.lat.toFixed(5)}, ${parsed.lng.toFixed(5)}. Bạn có thể kéo ghim để chỉnh chính xác hơn.`,
      })
      return
    }

    // Explicit landmark search via Photon (strictly bounded, rate-limited, NO autocomplete)
    searchAbortRef.current?.abort()
    const controller = new AbortController()
    searchAbortRef.current = controller
    setSearching(true)
    setSearchFeedback(null)

    const res = await searchLandmarkInSouthernVietnam(
      parsed.query,
      centerCommune?.provinceCode,
      controller.signal,
    )

    if (controller.signal.aborted) return
    setSearching(false)

    if (res.status === 'ok') {
      setSearchResults(res.results)
      const first = res.results[0]
      if (first && mapInstanceRef.current) {
        mapInstanceRef.current.setView([first.lat, first.lng], 15, { animate: true, duration: 0.3 })
        setCameraStatusLabel(first.name)
      }
      setSearchFeedback({
        type: 'info',
        text: 'Đã chuyển khung nhìn tới khu vực gần mốc tìm thấy. Hãy chấm trực tiếp lên vườn của bạn trên bản đồ để cắm ghim.',
      })
      return
    }

    if (res.message) {
      setSearchFeedback({
        type: res.status === 'empty' ? 'warning' : 'error',
        text: res.message,
      })
    }
  }, [searchInput, onChange, centerCommune?.provinceCode])

  const handleSearchKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      e.stopPropagation()
      void handleExplicitSearch()
    }
  }

  const handleSelectSearchCandidate = (candidate: LandmarkSearchCandidate) => {
    const map = mapInstanceRef.current
    if (map) {
      map.setView([candidate.lat, candidate.lng], 16, { animate: true, duration: 0.3 })
    }
    setCameraStatusLabel(candidate.name)
    setSearchResults([])
    setSearchFeedback({
      type: 'info',
      text: `Đang xem gần "${candidate.name}". Bấm trực tiếp vào vị trí khu vườn trên bản đồ để cắm ghim.`,
    })
  }

  const handleToggleBasemap = (mode: BasemapMode) => {
    setBasemapNotice(null)
    setBasemapMode(mode)
  }

  return (
    <>
      {isExpanded && (
        <div
          className="fixed inset-0 z-[999] bg-slate-900/60"
          onClick={() => setIsExpanded(false)}
          aria-hidden="true"
        />
      )}

      <div
        data-testid="production-area-map-picker"
        className={
          isExpanded
            ? 'fixed inset-3 sm:inset-6 z-[1000] bg-white rounded-2xl border border-slate-200 shadow-2xl p-4 sm:p-5 flex flex-col gap-3'
            : fillHeight
              ? 'flex-1 flex flex-col gap-2.5'
              : 'space-y-2.5'
        }
      >
        {/* Fullscreen Header when Expanded */}
        {isExpanded && (
          <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-slate-200 shrink-0">
            <div className="min-w-0">
              <h3 className="font-heading text-base sm:text-lg font-bold text-[#063D2C] truncate">
                Chọn vị trí tham chiếu vùng trồng
              </h3>
              <p className="text-xs text-slate-500">
                Chuyển sang chế độ Vệ tinh để dễ nhận ra mái nhà, mương nước và khu vườn của bạn.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsExpanded(false)}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-[#063D2C] hover:bg-[#087F5B] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer shrink-0"
            >
              <Minimize2 className="w-4 h-4" aria-hidden="true" />
              <span>Thu gọn bản đồ</span>
            </button>
          </div>
        )}

        {/* Search / Coordinate / Google Maps URL Bar (Explicit submit ONLY — NO autocomplete) */}
        {!readOnly && (
          <div className="space-y-2 shrink-0">
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  id="map-location-search-input"
                  value={searchInput}
                  onChange={(e) => {
                    setSearchInput(e.target.value)
                    if (searchFeedback) setSearchFeedback(null)
                  }}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Dán tọa độ (10.5488, 106.4061), link Google Maps hoặc tên chợ/cầu gần vườn..."
                  aria-label="Tìm địa điểm, dán tọa độ hoặc đường dẫn Google Maps"
                  className="w-full min-h-[40px] pl-9 pr-8 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#087F5B]/25 focus:border-[#087F5B] transition-colors"
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput('')
                      setSearchResults([])
                      setSearchFeedback(null)
                    }}
                    aria-label="Xóa nội dung tìm kiếm bản đồ"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              <button
                type="button"
                id="map-location-search-btn"
                onClick={() => void handleExplicitSearch()}
                disabled={searching}
                className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 rounded-xl bg-[#087F5B] hover:bg-[#063D2C] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60 shrink-0"
              >
                {searching ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Search className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>Tìm</span>
              </button>
            </div>

            {/* Landmark Search Results (clickable list — only pans camera, never fakes farm GPS) */}
            {searchResults.length > 0 && (
              <div
                role="listbox"
                aria-label="Kết quả địa điểm gần vườn"
                className="rounded-xl border border-emerald-200 bg-white shadow-sm divide-y divide-slate-100 overflow-hidden"
              >
                {searchResults.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectSearchCandidate(item)}
                    className="w-full px-3 py-2 text-left hover:bg-[#F5FBF7] flex items-start justify-between gap-2 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-semibold text-[#063D2C] truncate">
                        {item.name}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">{item.subtitle}</div>
                    </div>
                    <span className="text-[11px] font-semibold text-[#087F5B] shrink-0 mt-0.5">
                      Xem trên bản đồ →
                    </span>
                  </button>
                ))}
              </div>
            )}

            {/* Search / Parse Feedback */}
            {searchFeedback && (
              <div
                role={searchFeedback.type === 'error' ? 'alert' : 'status'}
                className={`flex items-start gap-2 px-3 py-2 rounded-xl text-xs border leading-relaxed ${
                  searchFeedback.type === 'error'
                    ? 'bg-red-50 border-red-200 text-red-800'
                    : searchFeedback.type === 'warning'
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-[#E8F5EC]/70 border-[#CBEAD5] text-[#063D2C]'
                }`}
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{searchFeedback.text}</span>
              </div>
            )}
          </div>
        )}

        {/* Map Action Toolbar: Guidance + Current GPS + Single Clear Button + Expand */}
        {!readOnly && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
            <div className="flex items-start gap-1.5 text-slate-600 max-w-md">
              <Compass className="w-4 h-4 text-[#087F5B] shrink-0 mt-0.5" aria-hidden="true" />
              <span className="leading-snug">
                {hasCoordinates
                  ? 'Nhấp bản đồ hoặc kéo ghim để điều chỉnh vị trí tham chiếu.'
                  : 'Nếu đang ở vườn, bấm Lấy vị trí hiện tại để xác định vị trí gần đúng.'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                id="map-get-current-gps-btn"
                onClick={handleGetMyLocation}
                disabled={locating}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E8F5EC] hover:bg-[#D7EEDF] text-[#063D2C] border border-[#B7DFC4] font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                {locating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#087F5B]" aria-hidden="true" />
                ) : (
                  <LocateFixed className="w-3.5 h-3.5 text-[#087F5B]" aria-hidden="true" />
                )}
                <span>{locating ? 'Đang lấy GPS...' : 'Lấy vị trí hiện tại'}</span>
              </button>

              {hasCoordinates && onClear && (
                <button
                  type="button"
                  id="map-clear-position-btn"
                  onClick={handleClearMarker}
                  className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Xóa vị trí đã chọn</span>
                </button>
              )}

              {!isExpanded && (
                <button
                  type="button"
                  id="map-expand-btn"
                  onClick={() => setIsExpanded(true)}
                  className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-semibold transition-colors cursor-pointer"
                  title="Phóng to bản đồ để dễ chấm ghim"
                >
                  <Maximize2 className="w-3.5 h-3.5 text-[#087F5B]" aria-hidden="true" />
                  <span>Phóng to</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Map Viewport Container */}
        <div
          className={`relative rounded-xl border border-slate-300 overflow-hidden shadow-inner bg-slate-100 z-0 ${
            isExpanded ? 'flex-1 min-h-[300px]' : fillHeight ? 'flex-1' : ''
          }`}
          style={isExpanded ? undefined : fillHeight ? { minHeight: height } : { height }}
        >
          <div ref={mapContainerRef} className="w-full h-full" />

          {/* Top-Right Basemap Switcher: Bản đồ | Vệ tinh */}
          <div
            role="group"
            aria-label="Chuyển chế độ hiển thị bản đồ"
            className="absolute top-2.5 right-2.5 z-[400] inline-flex items-center p-0.5 rounded-xl bg-white/95 border border-slate-200 shadow-sm"
          >
            <button
              type="button"
              id="map-layer-street-btn"
              aria-pressed={basemapMode === 'street'}
              onClick={() => handleToggleBasemap('street')}
              className={`min-h-[30px] px-2.5 rounded-lg text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                basemapMode === 'street'
                  ? 'bg-[#087F5B] text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span>Bản đồ</span>
            </button>
            <button
              type="button"
              id="map-layer-satellite-btn"
              aria-pressed={basemapMode === 'satellite'}
              onClick={() => handleToggleBasemap('satellite')}
              className={`min-h-[30px] px-2.5 rounded-lg text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                basemapMode === 'satellite'
                  ? 'bg-[#087F5B] text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Layers className="w-3 h-3" aria-hidden="true" />
              <span>Vệ tinh</span>
            </button>
          </div>

          {/* Floating camera area indicator (read-only viewport cue, never farm GPS) */}
          {!hasCoordinates && cameraStatusLabel && (
            <div className="absolute bottom-7 left-2 z-[400] bg-white/95 px-2.5 py-1 rounded-lg border border-emerald-200 shadow-xs text-[11px] font-medium text-[#063D2C] flex items-center gap-1.5 max-w-[85%] truncate">
              <Compass className="w-3.5 h-3.5 text-[#087F5B] shrink-0" aria-hidden="true" />
              <span className="truncate">Khu vực xem: {cameraStatusLabel}</span>
            </div>
          )}

          {/* Floating coordinates + GPS accuracy indicator badge */}
          {hasCoordinates && (
            <div className="absolute bottom-7 left-2 z-[400] bg-white/95 px-2.5 py-1 rounded-lg border border-slate-200 shadow-xs text-[11px] font-mono text-slate-700 flex flex-wrap items-center gap-x-2 gap-y-0.5 max-w-[85%]">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#087F5B] shrink-0" aria-hidden="true" />
                <span>
                  {numLat?.toFixed(6)}, {numLng?.toFixed(6)}
                </span>
              </span>
              {gpsAccuracyMeters !== null && (
                <span className="font-sans text-[10px] font-semibold text-[#087F5B] bg-[#E8F5EC] px-1.5 py-0.5 rounded">
                  Sai số ~±{gpsAccuracyMeters} m
                </span>
              )}
            </div>
          )}
        </div>

        {/* Basemap fallback notice (e.g. offline satellite error) */}
        {basemapNotice && (
          <div
            role="status"
            className="text-xs text-amber-900 bg-amber-50 px-3 py-2 rounded-xl border border-amber-200 shrink-0"
          >
            {basemapNotice}
          </div>
        )}

        {/* Geolocation Error Alert */}
        {geoError && (
          <div
            role="alert"
            className="text-xs text-amber-900 bg-amber-50 px-3 py-2 rounded-xl border border-amber-200 shrink-0"
          >
            {geoError}
          </div>
        )}
      </div>
    </>
  )
}

export default ProductionAreaMapPicker
