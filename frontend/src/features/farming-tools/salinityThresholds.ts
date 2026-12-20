import { CUSTOM_CROP_SLUG, parseNumericInput } from './calculators.ts'

export type SalinityStatus = 'safe' | 'warning' | 'danger'

export type SalinityUnit = 'ppt' | 'g_per_l' | 'ec_ms_cm'

export type ConditionEvaluationStatus = 'empty' | 'invalid_input' | 'insufficient_data' | 'evaluated'

export const SALINITY_UNIT_OPTIONS: Record<
  SalinityUnit,
  { label: string; symbol: string; supportsDirectThreshold: boolean; note: string }
> = {
  ppt: {
    label: 'Phần nghìn (‰)',
    symbol: '‰',
    supportsDirectThreshold: true,
    note: 'Đơn vị tiêu chuẩn trong khuyến cáo hạn mặn SOFRI/CLRRI (1‰ ≈ 1 g muối/kg nước).',
  },
  g_per_l: {
    label: 'Gam trên lít (g/L)',
    symbol: 'g/L',
    supportsDirectThreshold: true,
    note: 'Tương đương thực địa với ‰ trong các bản tin khuyến nông nước tưới ĐBSCL.',
  },
  ec_ms_cm: {
    label: 'Độ dẫn điện EC (mS/cm)',
    symbol: 'mS/cm',
    supportsDirectThreshold: false,
    note: 'Chưa tự quy đổi sang ‰ vì hệ số quy đổi phụ thuộc thành phần ion và nhiệt độ nước.',
  },
}

export interface SalinitySourceInfo {
  code: string
  title: string
  organization: string
}

export interface SalinityStageRule {
  key: string
  label: string
  safeMaxPpt: number
  warningMaxPpt: number
  /** When true, warning ceiling is strictly exclusive (< warningMaxPpt), e.g. Durian < 0.5‰ per QĐ 116 Tr. 3. */
  warningUpperExclusive?: boolean
  note: string
}

export interface CropSalinityProfile {
  id: string
  name: string
  groupLabel: string
  sourceCode: string
  sourceTitle: string
  sourceOrg: string
  stages: SalinityStageRule[]
  dangerActions: string[]
  warningActions: string[]
  safeActions: string[]
}

/**
 * Verified Southern Vietnam irrigation water salinity thresholds (‰ ≈ g/L) for 9/10 published crops.
 * Sourced from Southern Horticultural Research Institute (SOFRI), Cuu Long Delta Rice Research Institute (CLRRI),
 * and National Agricultural Extension Center (NAEC).
 * Note: Thanh long (`thanh-long`) intentionally has NO entry here because no verified salinity threshold exists
 * in the current knowledge sources — it MUST return `insufficient_data`.
 */
export const CROP_SALINITY_PROFILES: CropSalinityProfile[] = [
  {
    id: 'sau-rieng',
    name: 'Sầu riêng',
    groupLabel: 'Nhóm mẫn cảm rất cao với mặn',
    sourceCode: 'src-sofri-durian-116',
    sourceTitle: 'Khuyến cáo phòng chống hạn, xâm nhập mặn trên cây ăn trái vùng ĐBSCL',
    sourceOrg: 'Viện Cây ăn quả miền Nam (SOFRI)',
    stages: [
      {
        key: 'general',
        label: 'Toàn chu kỳ (đặc biệt ra hoa & nuôi trái)',
        safeMaxPpt: 0.3,
        warningMaxPpt: 0.5,
        warningUpperExclusive: true,
        note: 'Theo QĐ 116/QĐ-TT-VPPN (SOFRI, Tr. 3), nước tưới sầu riêng phải có độ mặn < 0,5‰ (an toàn <= 0,3‰, cảnh báo 0,3 đến dưới 0,5‰; từ 0,5‰ trở lên là nguy hiểm, cần ngưng tưới).',
      },
    ],
    safeActions: [
      'Có thể bơm trữ nước ngọt vào mương vườn; luôn đo kiểm tra lại độ mặn trước mỗi đợt mở cống.',
      'Duy trì tủ gốc giữ ẩm bằng rơm rạ/lục bình khô (cách gốc 15–20 cm) để giảm bốc hơi.',
    ],
    warningActions: [
      'Độ mặn đã chạm ngưỡng nhạy cảm của sầu riêng; hạn chế tối đa lấy nước mới vào mương, ưu tiên dùng nguồn nước ngọt đã trữ.',
      'Không xử lý ra hoa rải vụ khi không chủ động đủ nước ngọt nuôi bông và nuôi trái.',
      'Theo dõi biểu hiện cháy chóp lá và rìa lá trên cành non.',
    ],
    dangerActions: [
      'NGƯNG TƯỚI NGAY và đóng kín cống ngăn mặn xâm nhập vào mương vườn.',
      'Tủ gốc dày giữ ẩm, tỉa bớt cành vô hiệu/hoa/trái non nếu cây có dấu hiệu suy kiệt để giảm thoát hơi nước.',
      'Tuyệt đối không bón phân hóa học chứa gốc muối (Clo, Natri) trong thời điểm vườn bị ảnh hưởng mặn.',
    ],
  },
  {
    id: 'chom-chom',
    name: 'Chôm chôm',
    groupLabel: 'Nhóm mẫn cảm rất cao với mặn',
    sourceCode: 'src-sofri-chom-chom',
    sourceTitle: 'Hướng dẫn kỹ thuật canh tác và phòng chống hạn mặn trên cây Chôm chôm Nam Bộ',
    sourceOrg: 'Viện Cây ăn quả miền Nam (SOFRI)',
    stages: [
      {
        key: 'general',
        label: 'Toàn chu kỳ canh tác',
        safeMaxPpt: 0.4,
        warningMaxPpt: 0.5,
        note: 'Nước tưới an toàn cần <= 0,4‰, vùng cảnh báo 0,4–0,5‰; trên 0,5‰ lá dễ cháy chóp, cháy rìa và tuyệt đối không tưới >= 1,0‰.',
      },
    ],
    safeActions: [
      'Chủ động lấy trữ nước ngọt vào mương vườn và kiểm tra độ mặn định kỳ theo con nước triều.',
      'Giữ ẩm mặt liếp ổn định trong giai đoạn phát triển cơm trái.',
    ],
    warningActions: [
      'Ngưng bơm bổ sung nếu độ mặn tiếp tục tăng; chỉ dùng lượng nước ngọt dự trữ tưới tiết kiệm.',
      'Tủ gốc bằng rơm rạ hoặc cỏ khô cách gốc 15–20 cm để giữ ẩm.',
    ],
    dangerActions: [
      'NGƯNG LẤY NƯỚC TƯỚI NGAY để tránh cháy lá và rụng lá hàng loạt.',
      'Tỉa bớt cành vượt, trái dày và không bón phân hóa học gốc muối cho đến khi nguồn nước ngọt ổn định trở lại.',
    ],
  },
  {
    id: 'nhan',
    name: 'Nhãn',
    groupLabel: 'Nhóm mẫn cảm cao với mặn',
    sourceCode: 'src-sofri-nhan',
    sourceTitle: 'Quy trình kỹ thuật thâm canh tổng hợp cây Nhãn cho các tỉnh Nam Bộ',
    sourceOrg: 'Viện Cây ăn quả miền Nam (SOFRI) & Cục Trồng trọt',
    stages: [
      {
        key: 'general',
        label: 'Toàn chu kỳ canh tác',
        safeMaxPpt: 0.4,
        warningMaxPpt: 0.8,
        note: 'SOFRI xếp Nhãn vào nhóm mẫn cảm với mặn (an toàn <= 0,4‰, cảnh báo 0,4–0,8‰, không tưới nước >= 1,0‰).',
      },
    ],
    safeActions: [
      'An toàn để tưới và tích trữ nước ngọt trong mương liếp.',
      'Đo lại độ mặn trước mỗi lần mở cống vào các đợt triều cường mùa khô.',
    ],
    warningActions: [
      'Hạn chế lấy nước trực tiếp từ sông rạch; ưu tiên nguồn nước ngọt đã trữ và tưới tiết kiệm.',
      'Chưa nên kích xử lý ra hoa trái vụ nếu nguồn nước ngọt không đảm bảo đủ cho giai đoạn nuôi trái.',
    ],
    dangerActions: [
      'NGƯNG TƯỚI NGAY và đóng kín hệ thống đê bao, cống bọng.',
      'Tủ gốc giữ ẩm, tăng cường theo dõi sức tán lá và chỉ phục hồi bón hữu cơ sinh học khi độ mặn hạ về mức an toàn.',
    ],
  },
  {
    id: 'lua-nuoc',
    name: 'Lúa nước',
    groupLabel: 'Cây lương thực ĐBSCL (phân ngưỡng theo giai đoạn)',
    sourceCode: 'src-clrri-rice-salinity',
    sourceTitle: 'Hướng dẫn ứng phó hạn mặn vùng ĐBSCL',
    sourceOrg: 'Viện Lúa ĐBSCL (CLRRI) & Cục Trồng trọt',
    stages: [
      {
        key: 'ma-lam-dong',
        label: 'Giai đoạn Mạ & Làm đòng – Trỗ bông (rất nhạy mặn)',
        safeMaxPpt: 0.8,
        warningMaxPpt: 1.0,
        note: 'Giai đoạn mạ và làm đòng – trỗ rất mẫn cảm với mặn, khuyến cáo giữ độ mặn nước tưới <= 0,8‰ (tối đa không vượt 1,0‰).',
      },
      {
        key: 'de-nhanh',
        label: 'Giai đoạn Đẻ nhánh',
        safeMaxPpt: 1.0,
        warningMaxPpt: 1.5,
        note: 'Giai đoạn đẻ nhánh chịu mặn tốt hơn giai đoạn mạ/trỗ nhưng vẫn cần giữ <= 1,0‰ an toàn và không vượt 1,5‰.',
      },
    ],
    safeActions: [
      'Có thể dẫn nước vào ruộng theo lịch tưới ướt – khô xen kẽ (AWD) hợp lý.',
      'Theo dõi bản tin độ mặn trên kênh rạch địa phương trước các đợt triều cường.',
    ],
    warningActions: [
      'Hạn chế bơm thêm nước; giữ mực nước ngọt sẵn có trên mặt ruộng và tránh để ruộng nứt nẻ sâu gây bốc phèn – mặn.',
      'Kiểm tra độ mặn kênh dẫn vào buổi sáng sớm và khi triều rút để tranh thủ gạn lấy nước ngọt.',
    ],
    dangerActions: [
      'ĐÓNG CỐNG NGĂN MẶN NGAY, không bơm nước nhiễm mặn lên ruộng.',
      'Theo dõi hướng dẫn của trạm khuyến nông/thủy lợi địa phương về lịch xả ngọt để rửa mặn kịp thời.',
    ],
  },
  {
    id: 'buoi-da-xanh',
    name: 'Bưởi da xanh',
    groupLabel: 'Cây có múi — Chịu mặn trung bình',
    sourceCode: 'src-sofri-buoi-da-xanh',
    sourceTitle: 'Quy trình kỹ thuật canh tác và quản lý dịch hại tổng hợp trên Bưởi da xanh vùng Nam Bộ',
    sourceOrg: 'Viện Cây ăn quả miền Nam (SOFRI) & Cục Trồng trọt',
    stages: [
      {
        key: 'general',
        label: 'Toàn chu kỳ canh tác',
        safeMaxPpt: 0.8,
        warningMaxPpt: 1.5,
        note: 'SOFRI khuyến cáo nước tưới Bưởi da xanh tốt nhất <= 0,8‰, vùng cảnh báo 0,8–1,5‰ và không vượt 1,5–2,0‰.',
      },
    ],
    safeActions: [
      'Nước đạt mức an toàn để tưới giữ ẩm và tích trữ vào mương liếp.',
      'Kết hợp bón phân hữu cơ + Trichoderma giữ bộ rễ khỏe trước cao điểm mùa khô.',
    ],
    warningActions: [
      'Hạn chế tưới nhiều lần bằng nước lợ nhẹ; ưu tiên dùng nước ngọt đã trữ và tủ gốc giữ ẩm.',
      'Không bón phân hóa học có gốc Clo/Natri trong giai đoạn nguồn nước nhiễm mặn nhẹ.',
    ],
    dangerActions: [
      'NGƯNG LẤY NƯỚC TƯỚI NGAY để tránh vàng lá, rụng trái non và suy kiệt bộ rễ.',
      'Tủ gốc dày, tỉa bớt trái đeo quá dày và chờ nguồn nước ngọt ổn định để tưới rửa nhẹ vùng rễ.',
    ],
  },
  {
    id: 'cam-sanh',
    name: 'Cam sành',
    groupLabel: 'Cây có múi — Chịu mặn trung bình',
    sourceCode: 'src-sofri-cam-sanh',
    sourceTitle: 'Quy trình kỹ thuật canh tác cây Cam sành và giải pháp thích ứng hạn mặn vùng ĐBSCL',
    sourceOrg: 'Viện Cây ăn quả miền Nam (SOFRI) & Cục Trồng trọt',
    stages: [
      {
        key: 'general',
        label: 'Toàn chu kỳ canh tác',
        safeMaxPpt: 0.8,
        warningMaxPpt: 1.5,
        note: 'Khuyến cáo tốt nhất <= 0,8‰, cảnh báo 0,8–1,5‰; không tưới nước vượt quá 1,5‰ để tránh vàng lá thối rễ và suy cây.',
      },
    ],
    safeActions: [
      'An toàn để tưới giữ ẩm vừa đủ (lưu ý không để đọng nước mặt liếp).',
      'Tranh thủ trữ nước ngọt trong mương trước các đợt xâm nhập mặn sâu.',
    ],
    warningActions: [
      'Giảm tần suất tưới bằng nước có độ mặn 0,8–1,5‰; ưu tiên nước ngọt dự trữ.',
      'Tủ gốc giữ ẩm và tránh xới xáo mạnh làm đứt rễ tơ trong mùa khô.',
    ],
    dangerActions: [
      'NGƯNG TƯỚI NGAY và đóng kín cống ngăn mặn.',
      'Tỉa bớt cành vô hiệu, không bón phân vô cơ liều cao gây cháy rễ khi đất đang khô mặn.',
    ],
  },
  {
    id: 'xoai',
    name: 'Xoài',
    groupLabel: 'Nhóm chịu mặn khá hơn cây có múi',
    sourceCode: 'src-sofri-general-mango',
    sourceTitle: 'Phân nhóm ngưỡng chịu mặn cây ăn trái Nam Bộ & QĐ 115/QĐ-TT-VPPN',
    sourceOrg: 'Viện Cây ăn quả miền Nam (SOFRI) & Cục Trồng trọt',
    stages: [
      {
        key: 'general',
        label: 'Toàn chu kỳ (ưu tiên nước ngọt khi nuôi bông/trái)',
        safeMaxPpt: 1.5,
        warningMaxPpt: 3.0,
        note: 'Xoài chịu mặn trung bình – khá (an toàn <= 1,5‰, cảnh báo ngắn hạn 1,5–3,0‰), tốt nhất vẫn giữ < 1,5‰ khi nuôi bông và trái.',
      },
    ],
    safeActions: [
      'Độ mặn trong ngưỡng an toàn đối với cây xoài; vẫn nên đo lại khi nguồn nước biến động theo triều.',
      'Duy trì đê bao và mương trữ ngọt chủ động cho giai đoạn nuôi trái.',
    ],
    warningActions: [
      'Chỉ tưới cầm chừng khi thật sự cần thiết và không kéo dài nhiều đợt liên tiếp để tránh tích tụ muối trong đất.',
      'Tủ gốc giữ ẩm và bổ sung phân hữu cơ khi có nguồn nước ngọt trở lại.',
    ],
    dangerActions: [
      'NGƯNG TƯỚI NGAY — độ mặn vượt 3,0‰ có thể gây cháy mép lá, rụng hoa và nhỏ trái.',
      'Đóng cống ngăn mặn, tỉa bớt trái dị dạng và chờ nguồn nước ngọt dưới 1,5‰.',
    ],
  },
  {
    id: 'mit-thai',
    name: 'Mít Thái',
    groupLabel: 'Nhóm chịu mặn trung bình – khá',
    sourceCode: 'src-sofri-mit-thai',
    sourceTitle: 'Phân nhóm ngưỡng chịu mặn cây ăn trái ĐBSCL & Quy trình canh tác Mít phía Nam',
    sourceOrg: 'Viện Cây ăn quả miền Nam (SOFRI)',
    stages: [
      {
        key: 'general',
        label: 'Toàn chu kỳ canh tác',
        safeMaxPpt: 1.5,
        warningMaxPpt: 3.0,
        note: 'Mít chịu mặn khá hơn nhóm sầu riêng và cây có múi (an toàn <= 1,5‰, cảnh báo ngắn hạn 1,5–3,0‰), ưu tiên < 1,5‰.',
      },
    ],
    safeActions: [
      'Nguồn nước trong ngưỡng an toàn để tưới giữ ẩm mặt mô.',
      'Tủ gốc rơm rạ mùa khô giúp ổn định độ ẩm nuôi trái.',
    ],
    warningActions: [
      'Hạn chế tưới kéo dài bằng nước lợ để tránh tích lũy muối trên mô trồng.',
      'Ưu tiên nguồn nước ngọt đã trữ, đặc biệt với cây đang mang nhiều trái.',
    ],
    dangerActions: [
      'NGƯNG TƯỚI NGAY và đóng kín cống ngăn mặn.',
      'Tỉa bớt trái yếu/dị dạng để giảm tải cho cây và giữ ẩm gốc bằng vật liệu hữu cơ khô.',
    ],
  },
  {
    id: 'dua-xiem',
    name: 'Dừa xiêm',
    groupLabel: 'Nhóm chịu mặn khá',
    sourceCode: 'src-naec-dua-xiem',
    sourceTitle: 'Hướng dẫn kỹ thuật canh tác và quản lý dịch hại sinh học trên cây Dừa uống nước vùng ĐBSCL',
    sourceOrg: 'Trung tâm Khuyến nông Quốc gia (NAEC) & Viện Cây ăn quả miền Nam (SOFRI)',
    stages: [
      {
        key: 'general',
        label: 'Toàn chu kỳ canh tác',
        safeMaxPpt: 2.0,
        warningMaxPpt: 4.5,
        note: 'Dừa chịu mặn khá (an toàn <= 2,0‰, cảnh báo tạm thời 2,0–4,5‰), nhưng mặn kéo dài vẫn làm giảm đậu trái và nhỏ trái.',
      },
    ],
    safeActions: [
      'Nguồn nước trong ngưỡng an toàn cho vườn dừa xiêm.',
      'Kết hợp tủ gốc bằng tàu lá dừa khô và bón hữu cơ + Kali định kỳ.',
    ],
    warningActions: [
      'Dừa chịu được tạm thời nhưng không nên để nước mặn ngâm mương kéo dài liên tục vì dễ gây treo cổ/nhỏ trái.',
      'Tăng cường tủ gốc giữ ẩm và tranh thủ gạn nước ngọt khi độ mặn kênh rạch giảm.',
    ],
    dangerActions: [
      'NGƯNG LẤY NƯỚC VÀO MƯƠNG — độ mặn cao kéo dài ảnh hưởng năng suất và kích thước trái dừa.',
      'Đóng cống giữ nước ngọt còn lại trong mương, tủ gốc dày và chờ đợt xả ngọt.',
    ],
  },
]

export function getSalinityProfileBySlug(cropSlug: string): CropSalinityProfile | null {
  if (!cropSlug || cropSlug === CUSTOM_CROP_SLUG) return null
  return CROP_SALINITY_PROFILES.find((item) => item.id === cropSlug) ?? null
}

/**
 * Reference seawater salinity (~35‰). Values > 35‰ are physically possible (brine / hypersaline water)
 * and are NOT rejected as physically impossible — instead they are flagged as exceeding standard
 * agricultural irrigation source range while still being evaluated as `danger` against verified crop limits.
 */
export const SEAWATER_REFERENCE_PPT = 35

export interface SalinityConditionOutcome {
  status: ConditionEvaluationStatus
  unit: SalinityUnit
  numericValue: number | null
  level: SalinityStatus | null
  levelLabel: string
  headline: string
  detail: string
  actions: string[]
  exceedsStandardIrrigationRange: boolean
  rangeContextNote: string | null
  crop: CropSalinityProfile | null
  stage: SalinityStageRule | null
  source: SalinitySourceInfo | null
}

/**
 * Evaluate irrigation water salinity with strict separation of:
 * 1. `empty`: chưa nhập dữ liệu
 * 2. `invalid_input`: lỗi đầu vào toán học/vật lý (không phải số, âm, hoặc > 1000‰ đối với phần nghìn)
 * 3. `insufficient_data`: dữ liệu hợp lệ nhưng thiếu nguồn xác thực (Thanh long, Cây trồng khác, hoặc đơn vị EC mS/cm)
 * 4. `evaluated`: dữ liệu hợp lệ + có nguồn xác thực (An toàn / Cảnh báo / Nguy hiểm + thông tin nguồn bắt buộc)
 *
 * Per Owner specification: values > 35‰ are NOT treated as physically impossible;
 * they remain valid input evaluated as `danger` with an explicit note distinguishing source evaluation bounds.
 */
export function evaluateSalinityCondition(params: {
  cropSlug: string
  rawValue: string | number | null | undefined
  unit: SalinityUnit
  stageKey?: string
}): SalinityConditionOutcome {
  const { cropSlug, rawValue, unit, stageKey } = params
  const parsed = parseNumericInput(rawValue)

  if (parsed.status === 'empty') {
    return {
      status: 'empty',
      unit,
      numericValue: null,
      level: null,
      levelLabel: 'Chưa nhập dữ liệu',
      headline: 'Chưa nhập kết quả đo độ mặn nước tưới',
      detail: 'Nhập giá trị độ mặn đo được tại mương/kênh để đối chiếu với nguồn khuyến nông.',
      actions: [],
      exceedsStandardIrrigationRange: false,
      rangeContextNote: null,
      crop: getSalinityProfileBySlug(cropSlug),
      stage: null,
      source: null,
    }
  }

  if (
    parsed.status === 'invalid_input' ||
    parsed.value === null ||
    parsed.value < 0 ||
    (unit === 'ppt' && parsed.value > 1000)
  ) {
    const reason =
      unit === 'ppt' && parsed.value !== null && parsed.value > 1000
        ? 'Đơn vị phần nghìn (‰) không thể vượt quá 1.000‰.'
        : 'Độ mặn phải là số không âm hợp lệ (>= 0).'

    return {
      status: 'invalid_input',
      unit,
      numericValue: null,
      level: null,
      levelLabel: 'Giá trị nhập không hợp lệ',
      headline: 'Giá trị đo độ mặn không hợp lệ',
      detail: reason,
      actions: [],
      exceedsStandardIrrigationRange: false,
      rangeContextNote: null,
      crop: getSalinityProfileBySlug(cropSlug),
      stage: null,
      source: null,
    }
  }

  const numericValue = parsed.value

  // Unit EC (mS/cm): do NOT fabricate an arbitrary EC-to-ppt conversion factor
  if (unit === 'ec_ms_cm') {
    return {
      status: 'insufficient_data',
      unit,
      numericValue,
      level: null,
      levelLabel: 'Chưa đủ dữ liệu',
      headline: 'Chưa đủ dữ liệu để đánh giá trực tiếp theo đơn vị EC (mS/cm)',
      detail:
        'Các nguồn khuyến nông hiện có trong MEKAGREEN (SOFRI, CLRRI) công bố ngưỡng theo ‰ (g/L) và không có hệ số quy đổi EC chuẩn chung cho từng nguồn nước địa phương. Hệ thống không tự quy đổi EC để tránh kết luận sai.',
      actions: [],
      exceedsStandardIrrigationRange: false,
      rangeContextNote: null,
      crop: getSalinityProfileBySlug(cropSlug),
      stage: null,
      source: null,
    }
  }

  const crop = getSalinityProfileBySlug(cropSlug)
  if (!crop) {
    return {
      status: 'insufficient_data',
      unit,
      numericValue,
      level: null,
      levelLabel: 'Chưa đủ dữ liệu',
      headline: 'Chưa đủ dữ liệu ngưỡng chịu mặn xác thực cho cây trồng này',
      detail:
        'Thư viện MEKAGREEN hiện chưa có nguồn khuyến nông xác thực về ngưỡng chịu mặn nước tưới cho loại cây đang chọn (ví dụ Thanh long hoặc Cây trồng khác). Không tự áp dụng ngưỡng của cây khác.',
      actions: [],
      exceedsStandardIrrigationRange: false,
      rangeContextNote: null,
      crop: null,
      stage: null,
      source: null,
    }
  }

  const stage = crop.stages.find((s) => s.key === stageKey) ?? crop.stages[0]
  const unitSymbol = SALINITY_UNIT_OPTIONS[unit].symbol
  const formattedVal = numericValue.toLocaleString('vi-VN', { maximumFractionDigits: 2 })
  const source: SalinitySourceInfo = {
    code: crop.sourceCode,
    title: crop.sourceTitle,
    organization: crop.sourceOrg,
  }

  const exceedsStandardIrrigationRange = numericValue > SEAWATER_REFERENCE_PPT
  const rangeContextNote = exceedsStandardIrrigationRange
    ? `Giá trị ${formattedVal} ${unitSymbol} cao hơn cả độ mặn nước biển trung bình (~35‰) và vượt xa dải đánh giá nước tưới canh tác trong nguồn khuyến nông. Vui lòng kiểm tra lại đơn vị hiển thị hoặc hiệu chuẩn máy đo.`
    : null

  if (numericValue <= stage.safeMaxPpt) {
    return {
      status: 'evaluated',
      unit,
      numericValue,
      level: 'safe',
      levelLabel: 'An toàn',
      headline: `Độ mặn ${formattedVal} ${unitSymbol} nằm trong ngưỡng an toàn cho ${crop.name}`,
      detail: stage.note,
      actions: crop.safeActions,
      exceedsStandardIrrigationRange: false,
      rangeContextNote: null,
      crop,
      stage,
      source,
    }
  }

  const isWithinWarning = stage.warningUpperExclusive
    ? numericValue < stage.warningMaxPpt
    : numericValue <= stage.warningMaxPpt

  if (isWithinWarning) {
    return {
      status: 'evaluated',
      unit,
      numericValue,
      level: 'warning',
      levelLabel: 'Cảnh báo — Cần theo dõi sát',
      headline: `Độ mặn ${formattedVal} ${unitSymbol} ở vùng cảnh báo đối với ${crop.name}`,
      detail: stage.note,
      actions: crop.warningActions,
      exceedsStandardIrrigationRange: false,
      rangeContextNote: null,
      crop,
      stage,
      source,
    }
  }

  return {
    status: 'evaluated',
    unit,
    numericValue,
    level: 'danger',
    levelLabel: 'Nguy hiểm — Ngưng lấy nước tưới',
    headline: `Độ mặn ${formattedVal} ${unitSymbol} vượt ngưỡng an toàn cho ${crop.name}`,
    detail: stage.note,
    actions: crop.dangerActions,
    exceedsStandardIrrigationRange,
    rangeContextNote,
    crop,
    stage,
    source,
  }
}

export interface SalinityEvaluation {
  status: SalinityStatus
  statusLabel: string
  headline: string
  detail: string
  actions: string[]
  crop: CropSalinityProfile
  stage: SalinityStageRule
}

/**
 * Backward-compatible adapter for unmodified FarmingToolsPage.tsx during GĐ7.2.
 * Bug #7 fixed: returns `null` when cropId is not in verified profiles instead of falling back to Sầu riêng.
 */
export function evaluateSalinity(
  cropId: string,
  salinityPpt: number,
  stageKey?: string
): SalinityEvaluation | null {
  const outcome = evaluateSalinityCondition({
    cropSlug: cropId,
    rawValue: salinityPpt,
    unit: 'ppt',
    stageKey,
  })
  if (outcome.status !== 'evaluated' || !outcome.level || !outcome.crop || !outcome.stage) {
    return null
  }
  return {
    status: outcome.level,
    statusLabel: outcome.levelLabel,
    headline: outcome.headline,
    detail: outcome.detail,
    actions: outcome.actions,
    crop: outcome.crop,
    stage: outcome.stage,
  }
}
