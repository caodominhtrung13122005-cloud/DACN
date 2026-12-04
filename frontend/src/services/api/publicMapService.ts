import axios from 'axios'
import { apiClient } from './client'
import { normalizeSouthernProvinceCode } from '../../features/marketplace/filterUtils'
import type {
  PublicMapOptionsResponse,
  PublicMapStatsFilters,
  PublicMapStatsResponse,
} from '../../types/publicMap'
import { parseApiValidationError } from '../../utils/apiError'

const STATS_CACHE_TTL_MS = 30_000

let cachedOptions: PublicMapOptionsResponse | null = null
let inFlightOptions: Promise<PublicMapOptionsResponse> | null = null

const statsCache = new Map<string, { data: PublicMapStatsResponse; cachedAt: number }>()
const inFlightStats = new Map<string, Promise<PublicMapStatsResponse>>()

export type PublicMapErrorKind = 'network' | 'rate_limit' | 'client' | 'server' | 'unknown'

export interface PublicMapErrorInfo {
  kind: PublicMapErrorKind
  isRateLimited: boolean
  isNetworkError: boolean
  retryAfterSeconds: number | null
  statusCode: number | null
  message: string
}

export function sanitizePublicMapFilters(
  filters: PublicMapStatsFilters
): Record<string, string | number> {
  const query: Record<string, string | number> = {}

  const provinceCode = normalizeSouthernProvinceCode(filters.province_code)
  if (provinceCode) {
    query.province_code = provinceCode
  }

  const category = filters.category?.trim()
  if (category) {
    query.category = category
  }

  if (typeof filters.crop_id === 'number' && Number.isInteger(filters.crop_id) && filters.crop_id > 0) {
    query.crop_id = filters.crop_id
  }

  const cropName = filters.crop_name?.trim()
  if (cropName) {
    query.crop_name = cropName
  }

  const harvestMonth = filters.harvest_month?.trim()
  if (harvestMonth && /^\d{4}-(0[1-9]|1[0-2])$/.test(harvestMonth)) {
    query.harvest_month = harvestMonth
  }

  return query
}

function buildStatsCacheKey(query: Record<string, string | number>): string {
  return JSON.stringify({
    province_code: query.province_code ?? null,
    category: query.category ?? null,
    crop_id: query.crop_id ?? null,
    crop_name: query.crop_name ?? null,
    harvest_month: query.harvest_month ?? null,
  })
}

export function parsePublicMapError(err: unknown): PublicMapErrorInfo {
  if (axios.isAxiosError(err)) {
    const status = err.response?.status ?? null

    if (!err.response) {
      return {
        kind: 'network',
        isRateLimited: false,
        isNetworkError: true,
        retryAfterSeconds: null,
        statusCode: null,
        message: 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra kết nối và thử lại.',
      }
    }

    if (status === 429) {
      const retryHeader = err.response?.headers?.['retry-after']
      const parsedRetry = retryHeader ? Number.parseInt(String(retryHeader), 10) : NaN
      const retryAfterSeconds = Number.isFinite(parsedRetry) && parsedRetry > 0 ? parsedRetry : null
      return {
        kind: 'rate_limit',
        isRateLimited: true,
        isNetworkError: false,
        retryAfterSeconds,
        statusCode: 429,
        message: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau.',
      }
    }

    if (status && status < 500) {
      const parsed = parseApiValidationError(
        err,
        'Không thể tải dữ liệu theo bộ lọc đã chọn. Vui lòng thử lại.'
      )
      return {
        kind: 'client',
        isRateLimited: false,
        isNetworkError: false,
        retryAfterSeconds: null,
        statusCode: status,
        message: parsed.message,
      }
    }

    return {
      kind: 'server',
      isRateLimited: false,
      isNetworkError: false,
      retryAfterSeconds: null,
      statusCode: status,
      message: 'Máy chủ đang gặp sự cố khi tải dữ liệu. Vui lòng thử lại sau.',
    }
  }

  return {
    kind: 'unknown',
    isRateLimited: false,
    isNetworkError: false,
    retryAfterSeconds: null,
    statusCode: null,
    message: 'Không thể tải dữ liệu. Vui lòng thử lại.',
  }
}

export function isAbortError(err: unknown): boolean {
  return (
    axios.isCancel(err) ||
    (err instanceof DOMException && err.name === 'AbortError') ||
    (err instanceof Error && err.name === 'CanceledError')
  )
}

export function clearPublicMapCache(): void {
  cachedOptions = null
  inFlightOptions = null
  statsCache.clear()
  inFlightStats.clear()
}

function raceWithAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise
  if (signal.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'))
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new DOMException('Aborted', 'AbortError'))
    signal.addEventListener('abort', onAbort, { once: true })
    promise.then(
      (val) => {
        signal.removeEventListener('abort', onAbort)
        resolve(val)
      },
      (err) => {
        signal.removeEventListener('abort', onAbort)
        reject(err)
      }
    )
  })
}

export const publicMapService = {
  /**
   * Fetch 8 Southern Vietnam provinces (post-2025), 6 categories, and approved public crops.
   * Deduplicates concurrent calls and caches verified metadata in memory.
   */
  async getMapOptions(forceRefresh = false): Promise<PublicMapOptionsResponse> {
    if (!forceRefresh && cachedOptions) {
      return cachedOptions
    }
    if (!forceRefresh && inFlightOptions) {
      return inFlightOptions
    }

    inFlightOptions = apiClient
      .get<PublicMapOptionsResponse>('/public/map/options')
      .then((res) => {
        cachedOptions = res.data
        return res.data
      })
      .finally(() => {
        inFlightOptions = null
      })

    return inFlightOptions
  },

  /**
   * Fetch aggregated province-level Southern Vietnam statistics (k >= 3, anti-inference safe).
   * Deduplicates concurrent requests (including React StrictMode double-mounts) and caches per filter key.
   */
  async getMapStats(
    filters: PublicMapStatsFilters = {},
    options?: { signal?: AbortSignal; forceRefresh?: boolean }
  ): Promise<PublicMapStatsResponse> {
    if (options?.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError')
    }

    const query = sanitizePublicMapFilters(filters)
    const key = buildStatsCacheKey(query)
    const now = Date.now()

    if (!options?.forceRefresh) {
      const cached = statsCache.get(key)
      if (cached && now - cached.cachedAt < STATS_CACHE_TTL_MS) {
        return cached.data
      }

      const pending = inFlightStats.get(key)
      if (pending) {
        return raceWithAbort(pending, options?.signal)
      }
    }

    const requestPromise = apiClient
      .get<PublicMapStatsResponse>('/public/map/stats', {
        params: query,
      })
      .then((res) => {
        statsCache.set(key, { data: res.data, cachedAt: Date.now() })
        return res.data
      })
      .finally(() => {
        inFlightStats.delete(key)
      })

    inFlightStats.set(key, requestPromise)
    return raceWithAbort(requestPromise, options?.signal)
  },
}

export default publicMapService
