export type PlantPartId =
  | 'leaf'
  | 'stem'
  | 'stem_branch'
  | 'panicle'
  | 'grain'
  | 'fruit'
  | 'root'
  | 'unknown'

export type PestSymptomId =
  | 'yellowing'
  | 'brown_spot'
  | 'leaf_spot_blight'
  | 'panicle_blight'
  | 'grain_discoloration'
  | 'planthopper_sucking'
  | 'gummosis'
  | 'wilting'
  | 'leaf_eating_pest'
  | 'root_rot'
  | 'mold_fungus'
  | 'other'
  | 'unclear'

export type CropDiagnosisProfileKey = 'rice' | 'vegetable_short_term' | 'orchard'

export interface PlantPartOption {
  id: PlantPartId
  label: string
}

export interface PestSymptomOption {
  id: PestSymptomId
  label: string
}

export interface CropDiagnosisProfile {
  key: CropDiagnosisProfileKey
  plantParts: readonly PlantPartOption[]
  symptoms: readonly PestSymptomOption[]
  notePlaceholder: string
}

export interface PestDiagnosisContextState {
  plantPart: PlantPartId
  symptoms: PestSymptomId[]
  additionalNotes: string
}

export const PEST_DIAGNOSIS_NOTE_MAX_LENGTH = 300

export const PLANT_PART_OPTIONS: readonly PlantPartOption[] = [
  { id: 'leaf', label: 'Lá' },
  { id: 'stem_branch', label: 'Thân/cành' },
  { id: 'fruit', label: 'Quả' },
  { id: 'root', label: 'Rễ' },
  { id: 'unknown', label: 'Chưa xác định' },
] as const

export const PEST_SYMPTOM_OPTIONS: readonly PestSymptomOption[] = [
  { id: 'yellowing', label: 'Vàng lá' },
  { id: 'brown_spot', label: 'Đốm nâu' },
  { id: 'gummosis', label: 'Xì mủ' },
  { id: 'wilting', label: 'Héo cây' },
  { id: 'leaf_eating_pest', label: 'Sâu ăn lá' },
  { id: 'root_rot', label: 'Thối rễ' },
  { id: 'mold_fungus', label: 'Nấm mốc' },
  { id: 'other', label: 'Khác' },
  { id: 'unclear', label: 'Chưa rõ' },
] as const

const RICE_PROFILE: CropDiagnosisProfile = {
  key: 'rice',
  plantParts: [
    { id: 'leaf', label: 'Lá' },
    { id: 'stem', label: 'Thân' },
    { id: 'panicle', label: 'Bông' },
    { id: 'grain', label: 'Hạt' },
    { id: 'root', label: 'Rễ' },
    { id: 'unknown', label: 'Chưa xác định' },
  ],
  symptoms: [
    { id: 'yellowing', label: 'Vàng lá' },
    { id: 'leaf_spot_blight', label: 'Đốm lá / cháy lá' },
    { id: 'panicle_blight', label: 'Khô bông / thối cổ bông' },
    { id: 'grain_discoloration', label: 'Lem lép hạt' },
    { id: 'planthopper_sucking', label: 'Chích hút / rầy' },
    { id: 'leaf_eating_pest', label: 'Cuốn lá / sâu ăn lá' },
    { id: 'root_rot', label: 'Thối gốc / thối rễ' },
    { id: 'other', label: 'Khác' },
    { id: 'unclear', label: 'Chưa rõ' },
  ],
  notePlaceholder: 'Ví dụ: lúa đang đẻ nhánh 25 ngày sau sạ, xuất hiện rải rác ven bờ...',
}

const VEGETABLE_SHORT_TERM_PROFILE: CropDiagnosisProfile = {
  key: 'vegetable_short_term',
  plantParts: [
    { id: 'leaf', label: 'Lá' },
    { id: 'stem_branch', label: 'Thân/dây' },
    { id: 'fruit', label: 'Quả/củ' },
    { id: 'root', label: 'Rễ' },
    { id: 'unknown', label: 'Chưa xác định' },
  ],
  symptoms: [
    { id: 'yellowing', label: 'Vàng lá' },
    { id: 'brown_spot', label: 'Đốm nâu / đốm lá' },
    { id: 'wilting', label: 'Héo rũ' },
    { id: 'leaf_eating_pest', label: 'Sâu ăn lá / đục quả' },
    { id: 'planthopper_sucking', label: 'Chích hút / xoăn lá' },
    { id: 'root_rot', label: 'Thối rễ / thối gốc' },
    { id: 'mold_fungus', label: 'Nấm mốc / phấn trắng' },
    { id: 'other', label: 'Khác' },
    { id: 'unclear', label: 'Chưa rõ' },
  ],
  notePlaceholder: 'Ví dụ: cây mới trồng 3 tuần, héo rũ vào buổi trưa nắng hoặc sau mưa...',
}

const ORCHARD_PROFILE: CropDiagnosisProfile = {
  key: 'orchard',
  plantParts: PLANT_PART_OPTIONS,
  symptoms: PEST_SYMPTOM_OPTIONS,
  notePlaceholder: 'Ví dụ: mới xuất hiện sau mưa 2 ngày, chủ yếu ở đọt non hoặc chùm quả...',
}

const VEGETABLE_SLUG_PREFIXES = [
  'dua-hau',
  'dua-leo',
  'dua-luoi',
  'ca-chua',
  'ot',
  'kho-qua',
  'cai',
  'rau',
  'hanh',
  'he',
  'khoai',
  'dau',
  'bap',
  'ngo',
  'bau',
  'bi',
  'muop',
  'cu-san',
  'gung',
  'nghe',
  'sa',
]

function matchesSlugHint(slug: string, hint: string): boolean {
  return slug === hint || slug.startsWith(`${hint}-`)
}

function normalizeSimpleAscii(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim()
}

export function getCropDiagnosisProfile(input: {
  cropSlug?: string | null
  cropName?: string | null
  categoryKey?: string | null
}): CropDiagnosisProfile {
  const slug = normalizeSimpleAscii(input.cropSlug ?? '')
  const name = normalizeSimpleAscii(input.cropName ?? '')
  const cat = normalizeSimpleAscii(input.categoryKey ?? '')

  if (
    cat === 'rice' ||
    cat === 'lua' ||
    slug === 'lua' ||
    slug.startsWith('lua-') ||
    name === 'lua' ||
    name.startsWith('lua ')
  ) {
    return RICE_PROFILE
  }

  if (
    cat === 'vegetable' ||
    cat === 'vegetables' ||
    cat === 'short_term' ||
    cat === 'root_tuber' ||
    cat === 'rau_mau' ||
    VEGETABLE_SLUG_PREFIXES.some((hint) => matchesSlugHint(slug, hint))
  ) {
    return VEGETABLE_SHORT_TERM_PROFILE
  }

  return ORCHARD_PROFILE
}

const FALLBACK_PLANT_PART_LABELS: Record<PlantPartId, string> = {
  leaf: 'Lá',
  stem: 'Thân',
  stem_branch: 'Thân/cành',
  panicle: 'Bông',
  grain: 'Hạt',
  fruit: 'Quả',
  root: 'Rễ',
  unknown: 'Chưa xác định',
}

const FALLBACK_SYMPTOM_LABELS: Record<PestSymptomId, string> = {
  yellowing: 'Vàng lá',
  brown_spot: 'Đốm nâu',
  leaf_spot_blight: 'Đốm lá / cháy lá',
  panicle_blight: 'Khô bông / thối cổ bông',
  grain_discoloration: 'Lem lép hạt',
  planthopper_sucking: 'Chích hút / rầy',
  gummosis: 'Xì mủ',
  wilting: 'Héo cây',
  leaf_eating_pest: 'Sâu ăn lá',
  root_rot: 'Thối rễ',
  mold_fungus: 'Nấm mốc',
  other: 'Dấu hiệu khác',
  unclear: 'Chưa rõ',
}

export function createInitialPestDiagnosisContext(): PestDiagnosisContextState {
  return {
    plantPart: 'unknown',
    symptoms: [],
    additionalNotes: '',
  }
}

/**
 * Multi-select toggle for symptoms where "Chưa rõ" (`unclear`) is mutually exclusive
 * with specific symptoms so user intent remains unambiguous.
 */
export function toggleSymptomSelection(
  current: readonly PestSymptomId[],
  target: PestSymptomId
): PestSymptomId[] {
  const exists = current.includes(target)
  if (target === 'unclear') {
    return exists ? [] : ['unclear']
  }

  const withoutUnclear = current.filter((item) => item !== 'unclear')
  if (exists) {
    return withoutUnclear.filter((item) => item !== target)
  }

  return [...withoutUnclear, target]
}

export interface BuildPestDiagnosisPromptInput {
  cropName: string
  cropSlug?: string | null
  categoryKey?: string | null
  plantPart: PlantPartId
  symptoms: readonly PestSymptomId[]
  additionalNotes?: string
}

/**
 * Synthesizes a structured Vietnamese agronomy prompt combining user-provided context
 * with explicit verification framing so Meka AI distinguishes user notes from what is
 * actually visible in the uploaded photo and triggers accurate RAG V2 retrieval.
 */
export function buildPestDiagnosisPrompt(input: BuildPestDiagnosisPromptInput): string {
  const safeCrop = input.cropName.trim() || 'cây trồng'
  const profile = getCropDiagnosisProfile({
    cropSlug: input.cropSlug,
    cropName: input.cropName,
    categoryKey: input.categoryKey,
  })
  const cleanNote = (input.additionalNotes ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, PEST_DIAGNOSIS_NOTE_MAX_LENGTH)

  const hasSpecificPart = input.plantPart !== 'unknown'
  const specificSymptoms = input.symptoms.filter((s) => s !== 'unclear')
  const isMarkedUnclear = input.symptoms.includes('unclear')

  const resolvePartLabel = (id: PlantPartId): string =>
    profile.plantParts.find((p) => p.id === id)?.label ?? FALLBACK_PLANT_PART_LABELS[id]

  const resolveSymptomLabel = (id: PestSymptomId): string => {
    if (id === 'other') return 'Dấu hiệu khác'
    return profile.symptoms.find((s) => s.id === id)?.label ?? FALLBACK_SYMPTOM_LABELS[id]
  }

  const userDetails: string[] = []
  if (hasSpecificPart) {
    userDetails.push(`bộ phận nghi ảnh hưởng: ${resolvePartLabel(input.plantPart)}`)
  }
  if (specificSymptoms.length > 0) {
    const labels = specificSymptoms.map(resolveSymptomLabel)
    userDetails.push(`dấu hiệu quan sát ban đầu: ${labels.join(', ')}`)
  } else if (isMarkedUnclear) {
    userDetails.push('triệu chứng: người trồng chưa rõ biểu hiện cụ thể')
  }
  if (cleanNote !== '') {
    userDetails.push(`mô tả thêm: ${cleanNote}`)
  }

  if (userDetails.length === 0) {
    return (
      `Nhờ Meka AI xem ảnh và kiểm tra dấu hiệu sâu bệnh hại trên cây ${safeCrop} ` +
      `(người trồng chưa chọn bộ phận hoặc triệu chứng cụ thể). ` +
      `Hãy mô tả những gì quan sát được trực tiếp trên ảnh, nêu các nguyên nhân khả dĩ và gợi ý hướng kiểm tra, xử lý an toàn.`
    )
  }

  return (
    `Nhờ Meka AI xem ảnh và kiểm tra sâu bệnh hại trên cây ${safeCrop}. ` +
    `Thông tin người trồng cung cấp ban đầu (chỉ để tham khảo, cần đối chiếu lại theo ảnh thực tế): ${userDetails.join('; ')}. ` +
    `Hãy phân biệt biểu hiện thực tế quan sát được trên ảnh với thông tin mô tả ban đầu, nêu các nguyên nhân sâu bệnh hoặc sinh lý khả dĩ, dấu hiệu phân biệt và hướng kiểm tra, xử lý an toàn.`
  )
}
