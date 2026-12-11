import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getProvinceCropIconInputs,
  normalizeCropCategoryKey,
  resolveCropIconVisual,
  resolveProductionAreaVisual,
  selectDistinctCropIcons,
} from '../../src/features/farming/utils/cropIconResolver.ts'
import type { PublicMapProvinceEntry } from '../../src/types/publicMap.ts'

test('CropIconResolver: resolves exact slug, published slug, Vietnamese diacritics & accent-free aliases', () => {
  const pomelo = resolveCropIconVisual({ slug: 'buoi-da-xanh' })
  assert.equal(pomelo.iconSlug, 'buoi')
  assert.equal(pomelo.matchKind, 'catalog')
  assert.equal(pomelo.categoryKey, 'fruit')

  const durian = resolveCropIconVisual({ name: 'Sầu riêng Ri6 Tiền Giang' })
  assert.equal(durian.iconSlug, 'sau-rieng')
  assert.equal(durian.matchKind, 'catalog')

  const mangoNoAccent = resolveCropIconVisual({ name: 'xoai cat hoa loc' })
  assert.equal(mangoNoAccent.iconSlug, 'xoai')
  assert.equal(mangoNoAccent.matchKind, 'catalog')

  const riceAlias = resolveCropIconVisual({ name: 'Lúa ST25 Đông Xuân' })
  assert.equal(riceAlias.iconSlug, 'lua-nuoc')
  assert.equal(riceAlias.matchKind, 'catalog')

  const cucumber = resolveCropIconVisual({ name: 'Dưa leo Tiền Giang' })
  assert.equal(cucumber.iconSlug, 'dua-leo')
  assert.equal(cucumber.matchKind, 'catalog')

  // Dưa hấu is NOT in the 52-crop catalog: must never be mapped to a wrong catalog crop
  const watermelonNoCategory = resolveCropIconVisual({ name: 'Dưa hấu Long An' })
  assert.equal(watermelonNoCategory.matchKind, 'none')
  assert.equal(watermelonNoCategory.iconSlug, null)

  const coconut = resolveCropIconVisual({ name: 'Dừa xiêm xanh Bến Tre' })
  assert.equal(coconut.iconSlug, 'dua-xiem')
  assert.equal(coconut.matchKind, 'catalog')
})

test('CropIconResolver: falls back to category representative icon for custom non-catalog crops and none when unknown', () => {
  assert.equal(normalizeCropCategoryKey('FRUIT'), 'fruit')
  assert.equal(normalizeCropCategoryKey('GRAIN'), 'food_crop')
  assert.equal(normalizeCropCategoryKey('FLOWER'), 'flower_ornamental')

  const customFruit = resolveCropIconVisual({ name: 'Trái cây bản địa hiếm', category: 'FRUIT' })
  assert.equal(customFruit.matchKind, 'category_fallback')
  assert.equal(customFruit.iconSlug, 'xoai')
  assert.equal(customFruit.categoryKey, 'fruit')

  const customVeg = resolveCropIconVisual({ name: 'Rau rừng đặc sản', category: 'VEGETABLE' })
  assert.equal(customVeg.matchKind, 'category_fallback')
  assert.equal(customVeg.iconSlug, 'cai-xanh')

  const completelyUnknown = resolveCropIconVisual({ name: 'Cây thử nghiệm mới', category: null })
  assert.equal(completelyUnknown.matchKind, 'none')
  assert.equal(completelyUnknown.iconSlug, null)
})

test('selectDistinctCropIcons: handles 0, 1, 2, 3, >3 crops (+N), deduplicates same crop & ranks by weight', () => {
  // 0 crops -> neutral empty
  const empty = selectDistinctCropIcons([])
  assert.equal(empty.visible.length, 0)
  assert.equal(empty.overflowCount, 0)

  // Multiple listings of the SAME crop collapse into 1 icon with summed weight
  const sameCrop = selectDistinctCropIcons([
    { name: 'Bưởi da xanh', weight: 2, secondaryWeight: 1000 },
    { slug: 'buoi-da-xanh', name: 'Bưởi Bến Tre', weight: 3, secondaryWeight: 2500 },
  ])
  assert.equal(sameCrop.totalDistinct, 1)
  assert.equal(sameCrop.visible[0].iconSlug, 'buoi')
  assert.equal(sameCrop.visible[0].totalWeight, 5)
  assert.equal(sameCrop.overflowCount, 0)

  // 5 distinct crops -> returns top 3 ranked by listings_count weight + overflowCount = 2 (+2)
  const fiveCrops = selectDistinctCropIcons(
    [
      { name: 'Chôm chôm', weight: 1 },
      { name: 'Sầu riêng', weight: 5 },
      { name: 'Bưởi da xanh', weight: 8 },
      { name: 'Lúa nước', weight: 4 },
      { name: 'Xoài', weight: 2 },
    ],
    3,
  )
  assert.equal(fiveCrops.totalDistinct, 5)
  assert.equal(fiveCrops.visible.length, 3)
  assert.equal(fiveCrops.overflowCount, 2)
  assert.deepEqual(
    fiveCrops.visible.map((c) => c.iconSlug),
    ['buoi', 'sau-rieng', 'lua-nuoc'],
  )
})

test('getProvinceCropIconInputs: enforces privacy disclosure, prioritizes listings_count + kg tie-breaker, and never invents crops', () => {
  const zeroSupplyProvince = {
    province_code: '82',
    province_name: 'Đồng Tháp',
    disclosed: false,
    published_supply_stats: {
      disclosed: false,
      approved_listings_count: 0,
      crops: [],
    },
    crop_breakdown: [],
  } as unknown as PublicMapProvinceEntry

  assert.deepEqual(getProvinceCropIconInputs(zeroSupplyProvince, 'supply'), [])
  assert.deepEqual(getProvinceCropIconInputs(zeroSupplyProvince, 'farming'), [])

  // Even if raw crops array existed while disclosed=false, must still return []
  const undisclosedWithHiddenCrops = {
    province_code: '84',
    province_name: 'Vĩnh Long',
    disclosed: false,
    breakdown_disclosure: { crop_breakdown_disclosed: false },
    published_supply_stats: {
      disclosed: false,
      approved_listings_count: null,
      crops: [
        {
          crop_key: 'buoi-da-xanh',
          crop_name: 'Bưởi da xanh',
          category: 'FRUIT',
          listings_count: 2,
          available_quantity_kg: '500',
        },
      ],
    },
    crop_breakdown: [
      {
        crop_key: 'buoi-da-xanh',
        crop_name: 'Bưởi da xanh',
        category: 'FRUIT',
        seasons_count: 1,
        expected_yield_kg: '1000',
      },
    ],
  } as unknown as PublicMapProvinceEntry

  assert.deepEqual(getProvinceCropIconInputs(undisclosedWithHiddenCrops, 'supply'), [])
  assert.deepEqual(getProvinceCropIconInputs(undisclosedWithHiddenCrops, 'farming'), [])

  // Disclosed supply province with 4 distinct resolved icons + tie-breaker on available_quantity_kg
  const multiCropProvince = {
    province_code: '82',
    province_name: 'Đồng Tháp',
    disclosed: true,
    breakdown_disclosure: { crop_breakdown_disclosed: true },
    published_supply_stats: {
      disclosed: true,
      approved_listings_count: 7,
      crops: [
        {
          crop_key: 'xoai',
          crop_name: 'Xoài Cát Chu',
          category: 'FRUIT',
          listings_count: 2,
          available_quantity_kg: '1200',
        },
        {
          crop_key: 'buoi',
          crop_name: 'Bưởi da xanh',
          category: 'FRUIT',
          listings_count: 2,
          available_quantity_kg: '3500',
        },
        {
          crop_key: 'sau-rieng',
          crop_name: 'Sầu riêng Ri6',
          category: 'FRUIT',
          listings_count: 3,
          available_quantity_kg: '2000',
        },
        {
          crop_key: 'custom:dua-hau',
          crop_name: 'Dưa hấu Long An',
          category: 'FRUIT',
          listings_count: 1,
          available_quantity_kg: '900',
        },
        {
          crop_key: 'lua-nuoc',
          crop_name: 'Lúa ST25',
          category: 'GRAIN',
          listings_count: 1,
          available_quantity_kg: '5000',
        },
      ],
    },
    crop_breakdown: [
      {
        crop_key: 'lua-nuoc',
        crop_name: 'Lúa nước',
        category: 'GRAIN',
        seasons_count: 4,
        expected_yield_kg: '8000',
      },
      {
        crop_key: 'cam-sanh',
        crop_name: 'Cam sành',
        category: 'FRUIT',
        seasons_count: 2,
        expected_yield_kg: '3000',
      },
    ],
  } as unknown as PublicMapProvinceEntry

  const supplySelected = selectDistinctCropIcons(
    getProvinceCropIconInputs(multiCropProvince, 'supply'),
    3,
  )
  assert.equal(supplySelected.visible.length, 3)
  assert.equal(supplySelected.totalDistinct, 4)
  assert.equal(supplySelected.overflowCount, 1)
  assert.deepEqual(
    supplySelected.visible.map((v) => v.iconSlug),
    ['xoai', 'sau-rieng', 'buoi'],
  )

  const farmingSelected = selectDistinctCropIcons(
    getProvinceCropIconInputs(multiCropProvince, 'farming'),
    3,
  )
  assert.equal(farmingSelected.totalDistinct, 2)
  assert.equal(farmingSelected.overflowCount, 0)
  assert.deepEqual(
    farmingSelected.visible.map((v) => v.iconSlug),
    ['lua-nuoc', 'cam-sanh'],
  )
})

test('resolveProductionAreaVisual: prioritizes real seasons, uses clear catalog name hint when 0 seasons, falls back to Trees otherwise', () => {
  // 1. 0 seasons + clear catalog match -> visual-only area_name_hint
  const durianHint = resolveProductionAreaVisual('Vườn Sầu Riêng Ri6 Khu B', [])
  assert.equal(durianHint.source, 'area_name_hint')
  assert.equal(durianHint.selection.visible[0]?.iconSlug, 'sau-rieng')
  assert.equal(durianHint.hintCropName, 'Sầu riêng')

  const pomeloHint = resolveProductionAreaVisual('Vườn Bưởi Da Xanh', [])
  assert.equal(pomeloHint.source, 'area_name_hint')
  assert.equal(pomeloHint.selection.visible[0]?.iconSlug, 'buoi')

  const mangoHint = resolveProductionAreaVisual('Vườn Xoài Cát Hòa Lộc', [])
  assert.equal(mangoHint.source, 'area_name_hint')
  assert.equal(mangoHint.selection.visible[0]?.iconSlug, 'xoai')

  // Accented Vietnamese "Dừa Bến Tre" -> dua-xiem, while "Dưa hấu Long An" stays none
  const coconutBenTre = resolveProductionAreaVisual('Dừa Bến Tre', [])
  assert.equal(coconutBenTre.source, 'area_name_hint')
  assert.equal(coconutBenTre.selection.visible[0]?.iconSlug, 'dua-xiem')

  // 2. Real season ALWAYS overrides area name (even when area name mentions another crop)
  const realSeasonWins = resolveProductionAreaVisual('Vườn Bưởi Cũ Chuyển Đổi', [
    { slug: 'lua-nuoc', name: 'Lúa nước', weight: 3 },
  ])
  assert.equal(realSeasonWins.source, 'seasons')
  assert.equal(realSeasonWins.selection.visible[0]?.iconSlug, 'lua-nuoc')
  assert.equal(realSeasonWins.hintCropName, null)

  // 3. 0 seasons + generic/unknown name -> source 'none' (Trees fallback)
  const genericArea = resolveProductionAreaVisual('Đất Trống Chuẩn Bị Cải Tạo Khu D', [])
  assert.equal(genericArea.source, 'none')
  assert.equal(genericArea.selection.visible.length, 0)

  const nonCatalogName = resolveProductionAreaVisual('Vườn Dưa Hấu Long An', [])
  assert.equal(nonCatalogName.source, 'none')
  assert.equal(nonCatalogName.selection.visible.length, 0)
})
