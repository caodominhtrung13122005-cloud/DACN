import { useEffect, useRef, useState, useCallback } from 'react'
import L from 'leaflet'
import {
  Compass,
  LocateFixed,
  MapPin,
  Trash2,
} from 'lucide-react'

// Default center: Southern Vietnam (ĐBSCL & Đông Nam Bộ)
const SOUTHERN_VN_CENTER: [number, number] = [10.45, 106.35]
const DEFAULT_ZOOM = 8

export interface ProductionAreaMapPickerProps {
  latitude?: string | number | null
  longitude?: string | number | null
  onChange?: (lat: string, lng: string) => void
  onClear?: () => void
  readOnly?: boolean
  centerCommune?: {
    lat?: number | null
    lng?: number | null
    name?: string
  }
  focusTrigger?: number
  title?: string
  height?: string
}

function createEmeraldPinIcon(): L.DivIcon {
  const html = `
    <div style="position: relative; display: flex; flex-direction: column; align-items: center; cursor: pointer; transform: translate(-50%, -100%);">
      <div style="width: 32px; height: 32px; border-radius: 50% 50% 50% 0; background: #087F5B; transform: rotate(-45deg); display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 10px rgba(0,0,0,0.3); border: 2px solid #ffffff;">
        <div style="width: 10px; height: 10px; border-radius: 50%; background: #ffffff; transform: rotate(45deg);"></div>
      </div>
      <div style="width: 14px; height: 5px; border-radius: 50%; background: rgba(0,0,0,0.25); margin-top: -2px; filter: blur(1px);"></div>
    </div>
  `
  return L.divIcon({
    html,
    className: 'mekagreen-custom-pin',
    iconSize: [32, 38],
    iconAnchor: [16, 38],
    popupAnchor: [0, -38],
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
  height = '340px',
}: ProductionAreaMapPickerProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null)
  const mapInstanceRef = useRef<L.Map | null>(null)
  const markerRef = useRef<L.Marker | null>(null)
  const [locating, setLocating] = useState<boolean>(false)
  const [geoError, setGeoError] = useState<string | null>(null)

  const numLat = latitude !== undefined && latitude !== null && latitude !== '' ? Number(latitude) : null
  const numLng = longitude !== undefined && longitude !== null && longitude !== '' ? Number(longitude) : null
  const hasCoordinates = numLat !== null && numLng !== null && !isNaN(numLat) && !isNaN(numLng)

  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange
  const readOnlyRef = useRef(readOnly)
  readOnlyRef.current = readOnly

  // Initialize Map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return

    let initialCenter = SOUTHERN_VN_CENTER
    let initialZoom = DEFAULT_ZOOM

    if (numLat !== null && numLng !== null && !isNaN(numLat) && !isNaN(numLng)) {
      initialCenter = [numLat, numLng]
      initialZoom = 14
    } else if (centerCommune?.lat && centerCommune?.lng) {
      initialCenter = [centerCommune.lat, centerCommune.lng]
      initialZoom = 13
    }

    const map = L.map(mapContainerRef.current, {
      center: initialCenter,
      zoom: initialZoom,
      zoomControl: true,
      attributionControl: true,
    })

    L.tileLayer('https://{s}.tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution:
        '&copy; OpenStreetMap contributors &bull; MEKAGREEN Southern Vietnam',
    }).addTo(map)

    mapInstanceRef.current = map

    // Handle Map Clicks to place marker
    map.on('click', (e: L.LeafletMouseEvent) => {
      if (!readOnlyRef.current && onChangeRef.current) {
        const { lat, lng } = e.latlng
        const formattedLat = lat.toFixed(7)
        const formattedLng = lng.toFixed(7)
        onChangeRef.current(formattedLat, formattedLng)
      }
    })

    // Force size recalculation to prevent gray tiles
    setTimeout(() => {
      map.invalidateSize()
    }, 200)

    return () => {
      map.remove()
      mapInstanceRef.current = null
      markerRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []) // Mount once

  // Sync Marker when coordinates change
  useEffect(() => {
    const map = mapInstanceRef.current
    if (!map) return

    if (hasCoordinates) {
      const position: [number, number] = [numLat, numLng]
      const icon = createEmeraldPinIcon()

      if (markerRef.current) {
        markerRef.current.setLatLng(position)
      } else {
        const marker = L.marker(position, {
          icon,
          draggable: !readOnly,
          title: title || 'Vị trí vùng sản xuất',
        }).addTo(map)

        if (!readOnly && onChange) {
          marker.on('dragend', () => {
            const pos = marker.getLatLng()
            onChange(pos.lat.toFixed(7), pos.lng.toFixed(7))
          })
        }

        if (title) {
          marker.bindPopup(
            `<div style="font-family: sans-serif; font-size: 13px;">
              <strong>${title}</strong><br/>
              <span style="color: #666; font-size: 11px;">${position[0].toFixed(5)}, ${position[1].toFixed(5)}</span>
            </div>`
          )
        }

        markerRef.current = marker
      }
    } else {
      if (markerRef.current) {
        markerRef.current.remove()
        markerRef.current = null
      }
    }
  }, [hasCoordinates, numLat, numLng, readOnly, title, onChange])

  // Fly to commune/province camera when selected (if no marker exists) or when user explicitly clicks "Di chuyển bản đồ" (focusTrigger > 0)
  // Task MEKA-GEO-FIX-004 Requirement #1: Only moves the map camera, never assigns fake GPS coordinates to the garden.
  useEffect(() => {
    const map = mapInstanceRef.current
    if (!map) return
    if (hasCoordinates && focusTrigger === 0) return

    if (centerCommune?.lat && centerCommune?.lng) {
      map.flyTo([centerCommune.lat, centerCommune.lng], 12, {
        duration: 1.0,
      })
    }
  }, [centerCommune?.lat, centerCommune?.lng, hasCoordinates, focusTrigger])

  // Geolocation Handler
  const handleGetMyLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setGeoError('Trình duyệt không hỗ trợ định vị GPS.')
      return
    }

    setLocating(true)
    setGeoError(null)

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false)
        const lat = pos.coords.latitude
        const lng = pos.coords.longitude
        const formattedLat = lat.toFixed(7)
        const formattedLng = lng.toFixed(7)

        if (onChange) {
          onChange(formattedLat, formattedLng)
        }

        const map = mapInstanceRef.current
        if (map) {
          map.flyTo([lat, lng], 15, { duration: 1.0 })
        }
      },
      (err) => {
        setLocating(false)
        if (err.code === err.PERMISSION_DENIED) {
          setGeoError('Bạn chưa cấp quyền truy cập vị trí trên trình duyệt.')
        } else {
          setGeoError('Không thể lấy tọa độ hiện tại. Vui lòng chọn trên bản đồ.')
        }
      },
      { enableHighAccuracy: true, timeout: 8000 }
    )
  }, [onChange])

  // Clear Marker
  const handleClearMarker = useCallback(() => {
    if (markerRef.current) {
      markerRef.current.remove()
      markerRef.current = null
    }
    if (onClear) {
      onClear()
    }
  }, [onClear])

  return (
    <div className="space-y-2">
      {/* Map Action Toolbar */}
      {!readOnly && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 text-stone-600">
            <Compass className="w-4 h-4 text-[#087F5B]" aria-hidden="true" />
            <span className="font-medium">
              {hasCoordinates
                ? 'Nhấp bản đồ hoặc kéo ghim để đổi vị trí'
                : 'Nhấp trên bản đồ để cắm điểm tọa độ'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleGetMyLocation}
              disabled={locating}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-medium transition-colors cursor-pointer disabled:opacity-50"
            >
              <LocateFixed className="w-3.5 h-3.5" />
              <span>{locating ? 'Đang định vị...' : 'Vị trí của tôi'}</span>
            </button>

            {hasCoordinates && onClear && (
              <button
                type="button"
                onClick={handleClearMarker}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-medium transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Xóa ghim</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Map Container */}
      <div
        className="relative rounded-xl border border-stone-300 overflow-hidden shadow-inner bg-stone-100 z-0"
        style={{ height }}
      >
        <div ref={mapContainerRef} className="w-full h-full" />

        {/* Floating coordinates indicator badge */}
        {hasCoordinates && (
          <div className="absolute bottom-2 left-2 z-[400] bg-white/95 backdrop-blur-xs px-2.5 py-1 rounded-md border border-stone-200 shadow-xs text-[11px] font-mono text-stone-700 flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>
              {numLat?.toFixed(6)}, {numLng?.toFixed(6)}
            </span>
          </div>
        )}
      </div>

      {/* Geolocation Error Alert */}
      {geoError && (
        <div className="text-[11px] text-amber-700 bg-amber-50 px-3 py-1.5 rounded-lg border border-amber-200">
          {geoError}
        </div>
      )}
    </div>
  )
}

export default ProductionAreaMapPicker
