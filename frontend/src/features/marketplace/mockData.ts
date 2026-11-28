/**
 * DEPRECATED & RETIRED — D4.5-FIX-03
 * Mock data has been isolated and removed from production builds to eliminate
 * the risk of accidental mock data leakage into public marketplace / map views.
 * Real data must be fetched from Backend API endpoints.
 */
import type { FarmingLogEntry, HarvestListing } from '../../types/harvestListing'

export type { FarmingLogEntry, HarvestListing }

export const MOCK_HARVEST_LISTINGS: HarvestListing[] = []
