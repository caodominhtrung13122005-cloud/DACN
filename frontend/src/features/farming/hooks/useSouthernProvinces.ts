import { useEffect, useMemo, useState } from 'react'
import { profileService } from '../../../services/api/profileService'
import type { AdministrativeUnit } from '../../../types/auth'
import { SOUTHERN_PROVINCE_CODES } from '../utils/southernVietnamGeo'

const SOUTHERN_CODE_SET = new Set<string>(SOUTHERN_PROVINCE_CODES)

/**
 * Fetches the 8 canonical post-2025 Southern Vietnam provinces/cities (with communes)
 * directly from the unified Backend administrative catalog API (`/api/administrative-units`).
 */
export function useSouthernProvinces() {
  const [provinces, setProvinces] = useState<AdministrativeUnit[]>([])
  const [loading, setLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string>('')

  useEffect(() => {
    let isMounted = true

    async function loadUnits() {
      try {
        const res = await profileService.getAdministrativeUnits()
        if (!isMounted) return

        const canonicalOnly = (res.data || []).filter((u) => SOUTHERN_CODE_SET.has(u.code))
        setProvinces(canonicalOnly)
        if (res.notice) {
          setNotice(res.notice)
        }
        setError(null)
      } catch {
        if (!isMounted) return
        setError('Không thể tải danh mục 8 tỉnh/thành Nam Bộ từ máy chủ.')
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    loadUnits()

    return () => {
      isMounted = false
    }
  }, [])

  const provinceLabelsByCode = useMemo<Record<string, string>>(() => {
    const labels: Record<string, string> = {}
    for (const prov of provinces) {
      labels[prov.code] = prov.name
    }
    return labels
  }, [provinces])

  return {
    provinces,
    provinceLabelsByCode,
    loading,
    error,
    notice,
  }
}
