import { AlertCircle } from 'lucide-react'

export interface GpsMismatchWarningBannerProps {
  isMismatched: boolean
  distKm: number | null
  communeName?: string | null
  provinceName?: string | null
  onPanMap: () => void
  id?: string
  buttonId?: string
}

/**
 * Non-blocking advisory warning shown when GPS coordinates fall outside the selected province/commune reference area.
 * Clicking the action button only pans the Leaflet camera viewport — never overwrites exact garden GPS coordinates.
 */
export function GpsMismatchWarningBanner({
  isMismatched,
  distKm,
  communeName,
  provinceName,
  onPanMap,
  id = 'gps-mismatch-warning-banner',
  buttonId = 'pan-map-to-commune-btn',
}: GpsMismatchWarningBannerProps) {
  if (!isMismatched) return null

  const areaLabel = communeName
    ? `${communeName}${provinceName ? ` (${provinceName})` : ''}`
    : provinceName || 'khu vực đã chọn'

  return (
    <div
      id={id}
      role="alert"
      className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
    >
      <div className="flex items-start gap-2">
        <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <div className="space-y-0.5 leading-relaxed">
          <p className="font-bold text-amber-900">
            Vị trí GPS chưa khớp địa phương đã chọn
            {distKm !== null ? ` (~${distKm} km)` : ''}
          </p>
          <p>
            Điểm ghim đang nằm ngoài khu vực của <strong>{areaLabel}</strong>. Bạn có thể kiểm
            tra lại tỉnh/xã hoặc bấm nút bên cạnh để đưa bản đồ về địa phương đã chọn và chấm lại
            vị trí.
          </p>
        </div>
      </div>

      <button
        id={buttonId}
        type="button"
        onClick={onPanMap}
        className="px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white font-semibold text-xs shrink-0 cursor-pointer"
      >
        Đưa bản đồ về {provinceName || communeName || 'địa phương'}
      </button>
    </div>
  )
}
