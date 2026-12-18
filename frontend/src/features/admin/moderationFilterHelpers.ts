import type { BuyerDemandModerationStatus } from '../farming/types/apiContract'
import type { HarvestListingModerationStatus } from '../../types/farmerHarvestListing'

const LISTING_MODERATION_FILTER_VALUES = new Set<HarvestListingModerationStatus | 'ALL'>([
  'PENDING',
  'APPROVED',
  'REJECTED',
  'HIDDEN',
  'FLAGGED',
  'ALL',
])

const DEMAND_MODERATION_FILTER_VALUES = new Set<BuyerDemandModerationStatus | 'ALL'>([
  'PENDING',
  'APPROVED',
  'REJECTED',
  'HIDDEN',
  'ALL',
])

export function parseListingModerationFilter(
  raw: string | null | undefined,
): HarvestListingModerationStatus | 'ALL' {
  const normalized = (raw ?? '').trim().toUpperCase() as HarvestListingModerationStatus | 'ALL'
  return LISTING_MODERATION_FILTER_VALUES.has(normalized) ? normalized : 'PENDING'
}

export function parseDemandModerationFilter(
  raw: string | null | undefined,
): BuyerDemandModerationStatus | 'ALL' {
  const normalized = (raw ?? '').trim().toUpperCase() as BuyerDemandModerationStatus | 'ALL'
  return DEMAND_MODERATION_FILTER_VALUES.has(normalized) ? normalized : 'PENDING'
}
