import { CUSTOM_CROP_SLUG, parseNumericInput } from './calculators.ts'
import type { ConditionEvaluationStatus } from './salinityThresholds.ts'

export type SoilPhLevel = 'suitable' | 'too_acidic' | 'too_alkaline'

export interface SoilPhSourceInfo {
  code: string
  title: string
  organization: string
  legalDecisionNo: string | null
}

export interface CropSoilPhProfile {
  id: string
  name: string
  minPh: number
  maxPh: number
  source: SoilPhSourceInfo
  soilExcerpt: string
}

/**
 * Verified soil pH ranges extracted directly from MySQL `crops.soil_requirements`
 * and `knowledge_sources` for 9/10 published crops in MEKAGREEN.
 *
 * Intentionally excludes `lua-nuoc` (Lúa nước) because `src-mard-rice-145` / `crops.soil_requirements`
 * does NOT state a verified numeric pH range — it MUST return `insufficient_data`.
 * Also NEVER fabricates secondary warning/danger sub-thresholds beyond the source's `[minPh, maxPh]`.
 */
export const CROP_SOIL_PH_PROFILES: CropSoilPhProfile[] = [
  {
    id: 'xoai',
    name: 'Xoài',
    minPh: 5.0,
    maxPh: 6.5,
    source: {
      code: 'src-sofri-general-mango',
      title: 'Quy trình kỹ thuật thâm canh tổng hợp cây xoài cho các tỉnh Nam bộ',
      organization: 'Viện Cây ăn quả miền Nam (SOFRI) & Cục Trồng trọt',
      legalDecisionNo: 'Quyết định số 115/QĐ-TT-VPPN ngày 20/03/2023',
    },
    soilExcerpt: 'pH đất thích hợp: 5,0 – 6,5 (Mục 1, Trang 3 QĐ số 115/QĐ-TT-VPPN); bón vôi nông nghiệp điều chỉnh pH đất đạt 5,0 – 6,5 sau thu hoạch (Mục 5.2.1, Trang 5).',
  },
  {
    id: 'sau-rieng',
    name: 'Sầu riêng',
    minPh: 5.5,
    maxPh: 6.5,
    source: {
      code: 'src-sofri-durian-116',
      title: 'Quy trình kỹ thuật thâm canh tổng hợp cây sầu riêng cho các tỉnh Nam Bộ',
      organization: 'Viện Cây ăn quả miền Nam (SOFRI) & Cục Trồng trọt',
      legalDecisionNo: 'Quyết định số 116/QĐ-TT-VPPN ngày 20/03/2023',
    },
    soilExcerpt: 'Độ pH thích hợp khoảng 5,5 – 6,5 (tham chiếu QĐ số 116/QĐ-TT-VPPN); nhạy cảm với đất phèn chua và ngập úng, cần bón vôi nâng pH ở chân đất chua kết hợp hữu cơ hoai mục và Trichoderma.',
  },
  {
    id: 'buoi-da-xanh',
    name: 'Bưởi da xanh',
    minPh: 5.5,
    maxPh: 6.5,
    source: {
      code: 'src-sofri-buoi-da-xanh',
      title: 'Quy trình kỹ thuật canh tác và quản lý dịch hại tổng hợp trên Bưởi da xanh vùng Nam Bộ',
      organization: 'Viện Cây ăn quả miền Nam (SOFRI) & Cục Trồng trọt',
      legalDecisionNo: null,
    },
    soilExcerpt: 'Đất phù sa tơi xốp, tầng canh tác dày, giàu hữu cơ, pH 5,5 – 6,5.',
  },
  {
    id: 'chom-chom',
    name: 'Chôm chôm',
    minPh: 5.0,
    maxPh: 6.5,
    source: {
      code: 'src-sofri-chom-chom',
      title: 'Hướng dẫn kỹ thuật canh tác và phòng chống hạn mặn trên cây Chôm chôm Nam Bộ',
      organization: 'Viện Cây ăn quả miền Nam (SOFRI)',
      legalDecisionNo: null,
    },
    soilExcerpt: 'Đất phù sa ngọt hoặc đất đỏ/đất xám tơi xốp, giàu hữu cơ, thoát nước tốt, pH 5,0 – 6,5.',
  },
  {
    id: 'mit-thai',
    name: 'Mít Thái',
    minPh: 5.5,
    maxPh: 6.5,
    source: {
      code: 'src-sofri-mit-thai',
      title: 'Quy trình kỹ thuật thâm canh tổng hợp cây Mít cho các tỉnh phía Nam',
      organization: 'Viện Cây ăn quả miền Nam (SOFRI)',
      legalDecisionNo: null,
    },
    soilExcerpt: 'Đất phù sa, đất thịt pha, đất xám hoặc đất đỏ thoát nước tốt, pH 5,5 – 6,5.',
  },
  {
    id: 'nhan',
    name: 'Nhãn',
    minPh: 5.5,
    maxPh: 6.5,
    source: {
      code: 'src-sofri-nhan',
      title: 'Quy trình kỹ thuật thâm canh tổng hợp cây Nhãn cho các tỉnh Nam Bộ',
      organization: 'Viện Cây ăn quả miền Nam (SOFRI) & Cục Trồng trọt',
      legalDecisionNo: null,
    },
    soilExcerpt: 'Đất phù sa ven sông, đất thịt pha cát tơi xốp, thoát nước tốt, pH 5,5 – 6,5.',
  },
  {
    id: 'thanh-long',
    name: 'Thanh long',
    minPh: 5.5,
    maxPh: 6.5,
    source: {
      code: 'src-sofri-thanh-long-304',
      title: 'Quy trình kỹ thuật canh tác thanh long kiểu giàn chữ T (T-Bar), xử lý ra hoa trái vụ và quản lý dịch hại tổng hợp',
      organization: 'Viện Cây ăn quả miền Nam (SOFRI) & Cục Trồng trọt',
      legalDecisionNo: 'Quyết định số 304/QĐ-TT-CCN',
    },
    soilExcerpt: 'Đất thịt nhẹ, phù sa pha cát hoặc đất xám thoát nước nhanh, pH 5,5 – 6,5.',
  },
  {
    id: 'dua-xiem',
    name: 'Dừa xiêm',
    minPh: 5.5,
    maxPh: 7.5,
    source: {
      code: 'src-naec-dua-xiem',
      title: 'Hướng dẫn kỹ thuật canh tác và quản lý dịch hại sinh học trên cây Dừa uống nước vùng ĐBSCL',
      organization: 'Trung tâm Khuyến nông Quốc gia (NAEC) & Viện Cây ăn quả miền Nam (SOFRI)',
      legalDecisionNo: null,
    },
    soilExcerpt: 'Thích nghi rộng trên đất phù sa ven sông, đất giồng cát thoát nước tốt tại ĐBSCL, pH 5,5 – 7,5.',
  },
  {
    id: 'cam-sanh',
    name: 'Cam sành',
    minPh: 5.5,
    maxPh: 6.5,
    source: {
      code: 'src-sofri-cam-sanh',
      title: 'Quy trình kỹ thuật canh tác cây Cam sành và giải pháp thích ứng hạn mặn vùng ĐBSCL',
      organization: 'Viện Cây ăn quả miền Nam (SOFRI) & Cục Trồng trọt',
      legalDecisionNo: null,
    },
    soilExcerpt: 'Đất phù sa giàu mùn, tầng canh tác dày, tơi xốp, pH 5,5 – 6,5.',
  },
]

export function getSoilPhProfileBySlug(cropSlug: string): CropSoilPhProfile | null {
  if (!cropSlug || cropSlug === CUSTOM_CROP_SLUG) return null
  return CROP_SOIL_PH_PROFILES.find((item) => item.id === cropSlug) ?? null
}

export interface SoilPhConditionOutcome {
  status: ConditionEvaluationStatus
  numericValue: number | null
  level: SoilPhLevel | null
  levelLabel: string
  headline: string
  detail: string
  profile: CropSoilPhProfile | null
  source: SoilPhSourceInfo | null
}

function formatPhVi(val: number): string {
  return val.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 2 })
}

/**
 * Evaluate soil pH strictly against verified MySQL `crops.soil_requirements` ranges.
 * - `empty`: chưa nhập dữ liệu
 * - `invalid_input`: không phải số hoặc nằm ngoài thang pH 0–14
 * - `insufficient_data`: Lúa nước, Cây trồng khác, hoặc cây chưa có khoảng pH xác thực trong nguồn
 * - `evaluated`: Phù hợp / Chua hơn ngưỡng / Kiềm hơn ngưỡng + thông tin nguồn bắt buộc (không tạo ngưỡng phụ)
 */
export function evaluateSoilPhCondition(
  cropSlug: string,
  rawValue: string | number | null | undefined
): SoilPhConditionOutcome {
  const parsed = parseNumericInput(rawValue)
  const profile = getSoilPhProfileBySlug(cropSlug)

  if (parsed.status === 'empty') {
    return {
      status: 'empty',
      numericValue: null,
      level: null,
      levelLabel: 'Chưa nhập dữ liệu',
      headline: 'Chưa nhập kết quả đo pH đất',
      detail: 'Nhập chỉ số pH đất đo được (thang 0 – 14) để đối chiếu với khoảng khuyến cáo.',
      profile,
      source: null,
    }
  }

  if (
    parsed.status === 'invalid_input' ||
    parsed.value === null ||
    parsed.value < 0 ||
    parsed.value > 14
  ) {
    return {
      status: 'invalid_input',
      numericValue: null,
      level: null,
      levelLabel: 'Giá trị nhập không hợp lệ',
      headline: 'Giá trị pH đất không hợp lệ',
      detail: 'Chỉ số pH đất tiêu chuẩn nằm trong khoảng từ 0 đến 14.',
      profile,
      source: null,
    }
  }

  const numericValue = parsed.value

  if (!profile) {
    return {
      status: 'insufficient_data',
      numericValue,
      level: null,
      levelLabel: 'Chưa đủ dữ liệu',
      headline: 'Chưa đủ dữ liệu ngưỡng pH đất xác thực cho cây trồng này',
      detail:
        'Hồ sơ nguồn hiện có trong Thư viện MEKAGREEN chưa công bố khoảng pH đất định lượng cho loại cây đang chọn (như Lúa nước hoặc Cây trồng khác). Hệ thống không tự tạo ngưỡng pH.',
      profile: null,
      source: null,
    }
  }

  const rangeText = `${formatPhVi(profile.minPh)} – ${formatPhVi(profile.maxPh)}`
  const measuredText = formatPhVi(numericValue)

  if (numericValue < profile.minPh) {
    return {
      status: 'evaluated',
      numericValue,
      level: 'too_acidic',
      levelLabel: 'Chua hơn ngưỡng',
      headline: `pH đất ${measuredText} chua hơn ngưỡng khuyến cáo (${rangeText}) cho ${profile.name}`,
      detail: profile.soilExcerpt,
      profile,
      source: profile.source,
    }
  }

  if (numericValue > profile.maxPh) {
    return {
      status: 'evaluated',
      numericValue,
      level: 'too_alkaline',
      levelLabel: 'Kiềm hơn ngưỡng',
      headline: `pH đất ${measuredText} kiềm hơn ngưỡng khuyến cáo (${rangeText}) cho ${profile.name}`,
      detail: profile.soilExcerpt,
      profile,
      source: profile.source,
    }
  }

  return {
    status: 'evaluated',
    numericValue,
    level: 'suitable',
    levelLabel: 'Phù hợp',
    headline: `pH đất ${measuredText} phù hợp ngưỡng khuyến cáo (${rangeText}) cho ${profile.name}`,
    detail: profile.soilExcerpt,
    profile,
    source: profile.source,
  }
}
