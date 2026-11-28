#!/usr/bin/env node
/**
 * MEKAGREEN Build-Time Public Farming Data Compiler
 *
 * Generates frontend/src/data/farming/publicDataset.ts from authoring data
 * filtered through the Owner publication allowlist.
 *
 * Run: node frontend/scripts/generate-public-farming-data.mjs
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { CROPS } from '../src/data/farming/crops.ts'
import { PLANT_ISSUES } from '../src/data/farming/issues.ts'
import { CROP_CATEGORIES } from '../src/data/farming/categories.ts'
import { KNOWLEDGE_SOURCES } from '../src/data/farming/sources.ts'
import { PUBLICATION_ALLOWLIST } from '../src/data/farming/publicationAllowlist.ts'
import { compilePublicDataset } from '../src/features/farming/publishing/publicationGate.ts'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const rootDir = path.resolve(__dirname, '..')

const outputPath = path.join(rootDir, 'src', 'data', 'farming', 'publicDataset.ts')

console.log('----------------------------------------------------')
console.log('MEKAGREEN Build-Time Publication Gate Compiler')
console.log('----------------------------------------------------')
console.log(`Allowlist Approved Crops : ${PUBLICATION_ALLOWLIST.cropIds.length}`)
console.log(`Allowlist Approved Issues: ${PUBLICATION_ALLOWLIST.issueIds.length}`)

const result = compilePublicDataset(
  {
    crops: CROPS,
    plantIssues: PLANT_ISSUES,
    categories: CROP_CATEGORIES,
    sources: KNOWLEDGE_SOURCES,
  },
  PUBLICATION_ALLOWLIST
)

if (!result.success) {
  console.error('\n❌ PUBLICATION GATE REJECTED COMPILATION:')
  result.errors.forEach((err, idx) => console.error(`  ${idx + 1}. ${err}`))
  process.exit(1)
}

const fileContent = `/**
 * MEKAGREEN Farming Solutions - Generated Public Dataset
 *
 * Regional Scope: SOUTHERN_VIETNAM_ONLY
 *
 * GENERATED AT BUILD-TIME BY frontend/scripts/generate-public-farming-data.mjs
 * DO NOT EDIT MANUALLY. To publish content, update PUBLICATION_ALLOWLIST and re-run.
 *
 * Strict Security Guarantee:
 * This file contains ONLY verified, Owner-authorized records.
 * Unverified, source_checked, or draft authoring data is strictly excluded.
 */

import type {
  PublicCrop,
  PublicPlantIssue,
  CropCategory,
  KnowledgeSource,
  PublicDatasetMetadata,
} from '../../features/farming/types'

export const PUBLIC_CROPS: PublicCrop[] = ${JSON.stringify(result.publicDataset.crops, null, 2)}

export const PUBLIC_ISSUES: PublicPlantIssue[] = ${JSON.stringify(result.publicDataset.issues, null, 2)}

export const PUBLIC_CATEGORIES: CropCategory[] = ${JSON.stringify(result.publicDataset.categories, null, 2)}

export const PUBLIC_SOURCES: KnowledgeSource[] = ${JSON.stringify(result.publicDataset.sources, null, 2)}

export const PUBLICATION_METADATA: PublicDatasetMetadata = ${JSON.stringify(
  result.publicDataset.metadata,
  null,
  2
)}
`

fs.writeFileSync(outputPath, fileContent, 'utf8')

console.log(`- Compiled Public Crops   : ${result.publicDataset.crops.length}`)
console.log(`- Compiled Public Issues  : ${result.publicDataset.issues.length}`)
console.log(`- Compiled Public Sources : ${result.publicDataset.sources.length}`)
console.log(`- Output File Written     : src/data/farming/publicDataset.ts`)
console.log('----------------------------------------------------')
console.log('✅ PUBLICATION GATE COMPILATION SUCCESSFUL (Exit Code: 0)')

