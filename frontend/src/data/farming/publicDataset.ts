/**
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

export const PUBLIC_CROPS: PublicCrop[] = []

export const PUBLIC_ISSUES: PublicPlantIssue[] = []

export const PUBLIC_CATEGORIES: CropCategory[] = [
  {
    "key": "fruit",
    "name": "Cây ăn trái",
    "slug": "cay-an-trai",
    "description": "Các loại cây ăn quả nhiệt đới chủ lực tại Nam Bộ như xoài, sầu riêng, cam, bưởi.",
    "iconName": "Apple",
    "displayOrder": 1
  },
  {
    "key": "vegetable",
    "name": "Rau màu",
    "slug": "rau-mau",
    "description": "Các loại rau ăn lá, rau ăn quả và rau củ canh tác thương phẩm.",
    "iconName": "Carrot",
    "displayOrder": 2
  },
  {
    "key": "food_crop",
    "name": "Cây lương thực",
    "slug": "cay-luong-thuc",
    "description": "Cây trồng cung cấp tinh bột chủ đạo như lúa nước, bắp/ngô, khoai lang.",
    "iconName": "Wheat",
    "displayOrder": 3
  },
  {
    "key": "industrial",
    "name": "Cây công nghiệp",
    "slug": "cay-cong-nghiep",
    "description": "Cây công nghiệp ngắn ngày và dài ngày như dừa, mía, hồ tiêu, cà phê.",
    "iconName": "Trees",
    "displayOrder": 4
  },
  {
    "key": "legume",
    "name": "Cây họ đậu",
    "slug": "cay-ho-dau",
    "description": "Các loại đậu đỗ luân canh, cải tạo độ màu mỡ của đất.",
    "iconName": "Sprout",
    "displayOrder": 5
  },
  {
    "key": "flower_ornamental",
    "name": "Hoa và cây cảnh",
    "slug": "hoa-va-cay-canh",
    "description": "Hoa kiểng, cây cảnh phục vụ thị trường đô thị và lễ tết.",
    "iconName": "Flower2",
    "displayOrder": 6
  }
]

export const PUBLIC_SOURCES: KnowledgeSource[] = []

export const PUBLICATION_METADATA: PublicDatasetMetadata = {
  "regionalScope": "SOUTHERN_VIETNAM_ONLY",
  "compiledAt": "2026-12-04T15:06:44.607Z",
  "totalPublishedCrops": 0,
  "totalPublishedIssues": 0,
  "publishedBy": null
}
