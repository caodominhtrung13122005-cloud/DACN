import assert from 'node:assert/strict'
import test from 'node:test'

import {
  parseDemandModerationFilter,
  parseListingModerationFilter,
} from '../src/features/admin/moderationFilterHelpers.ts'

test('M1: parseListingModerationFilter supports FLAGGED notification deep-links and safe defaults', () => {
  assert.equal(parseListingModerationFilter('FLAGGED'), 'FLAGGED')
  assert.equal(parseListingModerationFilter('flagged'), 'FLAGGED')
  assert.equal(parseListingModerationFilter('PENDING'), 'PENDING')
  assert.equal(parseListingModerationFilter('APPROVED'), 'APPROVED')
  assert.equal(parseListingModerationFilter('REJECTED'), 'REJECTED')
  assert.equal(parseListingModerationFilter('HIDDEN'), 'HIDDEN')
  assert.equal(parseListingModerationFilter('ALL'), 'ALL')

  // Unknown or missing status safely defaults to PENDING
  assert.equal(parseListingModerationFilter(null), 'PENDING')
  assert.equal(parseListingModerationFilter(''), 'PENDING')
  assert.equal(parseListingModerationFilter('UNKNOWN_STATUS'), 'PENDING')
})

test('M1: parseDemandModerationFilter validates demand moderation statuses cleanly', () => {
  assert.equal(parseDemandModerationFilter('PENDING'), 'PENDING')
  assert.equal(parseDemandModerationFilter('hidden'), 'HIDDEN')
  assert.equal(parseDemandModerationFilter('ALL'), 'ALL')
  // Demands do not have a FLAGGED queue -> falls back safely to PENDING
  assert.equal(parseDemandModerationFilter('FLAGGED'), 'PENDING')
  assert.equal(parseDemandModerationFilter(null), 'PENDING')
})
