import type { CropCategoryKey } from '../../features/farming/types'

export interface CropCatalogEntry {
  slug: string
  name: string
  categoryKey: CropCategoryKey
  aliases: string[]
}

export type FarmingAiTopicKey =
  | 'planting_care'
  | 'water_nutrition'
  | 'pests_diseases'
  | 'growth_development'
  | 'harvest'

export interface FarmingAiTopicOption {
  key: FarmingAiTopicKey
  label: string
  buildSamplePrompt: (cropName: string) => string
}

/**
 * Contract for navigating from Crop Quick View on /farming-solutions
 * to the dedicated AI Assistant page (/farming-solutions/ai).
 */
export interface FarmingAiNavigationContract {
  cropSlug: string
  cropName: string
  selectedTopic: FarmingAiTopicKey
  topicLabel: string
  suggestedPrompt: string
  targetUrl: string
}

export const FARMING_AI_TOPICS: readonly FarmingAiTopicOption[] = [
  {
    key: 'planting_care',
    label: 'Trồng và chăm sóc',
    buildSamplePrompt: (cropName: string) =>
      `Gợi ý câu hỏi: "Điều kiện đất trồng và kỹ thuật chăm sóc cơ bản cho cây ${cropName} tại Nam Bộ?"`,
  },
  {
    key: 'water_nutrition',
    label: 'Tưới nước và dinh dưỡng',
    buildSamplePrompt: (cropName: string) =>
      `Gợi ý câu hỏi: "Cách quản lý nước tưới và bổ sung dinh dưỡng theo từng đợt cho cây ${cropName}?"`,
  },
  {
    key: 'pests_diseases',
    label: 'Sâu bệnh',
    buildSamplePrompt: (cropName: string) =>
      `Gợi ý câu hỏi: "Những dấu hiệu sâu bệnh thường gặp trên cây ${cropName} và hướng phòng ngừa an toàn?"`,
  },
  {
    key: 'growth_development',
    label: 'Sinh trưởng và phát triển',
    buildSamplePrompt: (cropName: string) =>
      `Gợi ý câu hỏi: "Cây ${cropName} có các giai đoạn sinh trưởng chính nào cần lưu ý trong mùa vụ?"`,
  },
  {
    key: 'harvest',
    label: 'Thu hoạch',
    buildSamplePrompt: (cropName: string) =>
      `Gợi ý câu hỏi: "Cách xác định thời điểm thu hoạch và chăm sóc phục hồi cây ${cropName} sau vụ mùa?"`,
  },
]

export function buildFarmingAiNavigationContract(
  crop: CropCatalogEntry,
  selectedTopic: FarmingAiTopicKey
): FarmingAiNavigationContract {
  const topicObj =
    FARMING_AI_TOPICS.find((t) => t.key === selectedTopic) || FARMING_AI_TOPICS[0]
  const params = new URLSearchParams({
    cropSlug: crop.slug,
    cropName: crop.name,
    selectedTopic: topicObj.key,
  })
  return {
    cropSlug: crop.slug,
    cropName: crop.name,
    selectedTopic: topicObj.key,
    topicLabel: topicObj.label,
    suggestedPrompt: topicObj.buildSamplePrompt(crop.name),
    targetUrl: `/farming-solutions/ai?${params.toString()}`,
  }
}

export const CATEGORY_SCOPE_DESCRIPTIONS: Record<CropCategoryKey, string> = {
  fruit:
    'Danh mục các loại cây ăn trái nhiệt đới trồng tập trung tại vùng Đồng bằng sông Cửu Long và Đông Nam Bộ.',
  food_crop:
    'Danh mục các loại cây lương thực cung cấp tinh bột và ngũ cốc canh tác phổ biến tại các tỉnh phía Nam.',
  vegetable:
    'Danh mục các loại rau ăn lá, rau ăn quả và rau củ canh tác luân canh hoặc chuyên canh thương phẩm.',
  industrial:
    'Danh mục các loại cây công nghiệp lâu năm và ngắn ngày đặc trưng theo tiểu vùng sinh thái Nam Bộ.',
  legume:
    'Danh mục các loại cây họ đậu lấy hạt, lấy quả tươi và trồng xen canh cải tạo đất nông nghiệp.',
  flower_ornamental:
    'Danh mục các loại hoa kiểng và cây cảnh phục vụ thị trường đô thị và dịp lễ Tết tại Nam Bộ.',
}

/**
 * Southern Vietnam Crop Directory Catalog (52 Crops across 6 Categories)
 * Note: Publication status ("Đã có hướng dẫn" vs "Đang cập nhật") is strictly determined
 * at runtime by checking whether `entry.slug` exists in `PUBLIC_CROPS` (Publication Gate).
 */
export const SOUTHERN_CROP_CATALOG: readonly CropCatalogEntry[] = [
  // 1. Cây ăn trái (12 cây)
  { slug: 'xoai', name: 'Xoài', categoryKey: 'fruit', aliases: ['Xoài Cát Hòa Lộc', 'Xoài Cát Chu', 'Xoài Đài Loan'] },
  { slug: 'sau-rieng', name: 'Sầu riêng', categoryKey: 'fruit', aliases: ['Sầu riêng Ri6', 'Sầu riêng Monthong'] },
  { slug: 'buoi', name: 'Bưởi', categoryKey: 'fruit', aliases: ['Bưởi da xanh', 'Bưởi Năm Roi'] },
  { slug: 'chom-chom', name: 'Chôm chôm', categoryKey: 'fruit', aliases: ['Chôm chôm nhãn', 'Chôm chôm Thái', 'Chôm chôm Java'] },
  { slug: 'nhan', name: 'Nhãn', categoryKey: 'fruit', aliases: ['Nhãn Ido', 'Nhãn xuồng cơm vàng'] },
  { slug: 'mang-cut', name: 'Măng cụt', categoryKey: 'fruit', aliases: ['Măng cụt Lái Thiêu', 'Măng cụt Chợ Lách'] },
  { slug: 'cam-sanh', name: 'Cam sành', categoryKey: 'fruit', aliases: ['Cam xoàn', 'Cam mật'] },
  { slug: 'thanh-long', name: 'Thanh long', categoryKey: 'fruit', aliases: ['Thanh long ruột đỏ', 'Thanh long ruột trắng'] },
  { slug: 'mit-thai', name: 'Mít Thái', categoryKey: 'fruit', aliases: ['Mít siêu sớm', 'Mít ruột đỏ'] },
  { slug: 'vu-sua', name: 'Vú sữa', categoryKey: 'fruit', aliases: ['Vú sữa Lò Rèn', 'Vú sữa bơ hồng'] },
  { slug: 'oi', name: 'Ổi', categoryKey: 'fruit', aliases: ['Ổi lê', 'Ổi nữ hoàng', 'Ổi trân châu'] },
  { slug: 'chuoi', name: 'Chuối', categoryKey: 'fruit', aliases: ['Chuối già Nam Mỹ', 'Chuối sáp', 'Chuối xiêm'] },

  // 2. Cây lương thực (8 cây)
  { slug: 'lua-nuoc', name: 'Lúa nước', categoryKey: 'food_crop', aliases: ['Lúa ST25', 'Lúa Đài Thơm 8', 'Lúa OM18'] },
  { slug: 'bap-ngo', name: 'Bắp (Ngô)', categoryKey: 'food_crop', aliases: ['Bắp nếp', 'Bắp ngọt', 'Ngô lai'] },
  { slug: 'khoai-lang', name: 'Khoai lang', categoryKey: 'food_crop', aliases: ['Khoai lang tím Nhật', 'Khoai lang mật'] },
  { slug: 'khoai-mi', name: 'Khoai mì (Sắn)', categoryKey: 'food_crop', aliases: ['Củ sắn', 'Khoai mì cao sản'] },
  { slug: 'khoai-mon', name: 'Khoai môn', categoryKey: 'food_crop', aliases: ['Khoai môn sáp', 'Khoai sọ'] },
  { slug: 'khoai-mo', name: 'Khoai mỡ', categoryKey: 'food_crop', aliases: ['Khoai mỡ tím', 'Khoai mỡ trắng'] },
  { slug: 'cao-luong', name: 'Cao lương', categoryKey: 'food_crop', aliases: ['Bo bo', 'Cao lương ngọt'] },
  { slug: 'hat-ke', name: 'Kê', categoryKey: 'food_crop', aliases: ['Kê vàng', 'Ngũ cốc hạt nhỏ'] },

  // 3. Rau màu (8 cây)
  { slug: 'dua-leo', name: 'Dưa leo', categoryKey: 'vegetable', aliases: ['Dưa chuột'] },
  { slug: 'kho-qua', name: 'Khổ qua', categoryKey: 'vegetable', aliases: ['Mướp đắng'] },
  { slug: 'cai-xanh', name: 'Cải xanh', categoryKey: 'vegetable', aliases: ['Cải bẹ xanh', 'Cải ngọt', 'Cải thìa'] },
  { slug: 'ca-chua', name: 'Cà chua', categoryKey: 'vegetable', aliases: ['Cà chua bi', 'Cà chua thương phẩm'] },
  { slug: 'ot-chi-thien', name: 'Ớt chỉ thiên', categoryKey: 'vegetable', aliases: ['Ớt sừng', 'Ớt hiểm'] },
  { slug: 'rau-muong', name: 'Rau muống', categoryKey: 'vegetable', aliases: ['Rau muống nước', 'Rau muống hạt'] },
  { slug: 'bau-bi', name: 'Bầu & Bí xanh', categoryKey: 'vegetable', aliases: ['Bầu sao', 'Bí đao', 'Bí đỏ'] },
  { slug: 'hanh-la', name: 'Hành lá & Hẹ', categoryKey: 'vegetable', aliases: ['Hành hương', 'Hẹ lá'] },

  // 4. Cây công nghiệp (8 cây)
  { slug: 'dua-xiem', name: 'Dừa xiêm', categoryKey: 'industrial', aliases: ['Dừa xiêm xanh', 'Dừa ta', 'Dừa sáp'] },
  { slug: 'ho-tieu', name: 'Hồ tiêu', categoryKey: 'industrial', aliases: ['Tiêu đen', 'Hạt tiêu'] },
  { slug: 'ca-phe', name: 'Cà phê', categoryKey: 'industrial', aliases: ['Cà phê vối', 'Cà phê Robusta'] },
  { slug: 'mia', name: 'Mía', categoryKey: 'industrial', aliases: ['Mía đường', 'Mía ép nước'] },
  { slug: 'cao-su', name: 'Cao su', categoryKey: 'industrial', aliases: ['Mủ cao su Đông Nam Bộ'] },
  { slug: 'dieu', name: 'Điều', categoryKey: 'industrial', aliases: ['Hạt điều', 'Đào lộn hột'] },
  { slug: 'ca-cao', name: 'Ca cao', categoryKey: 'industrial', aliases: ['Ca cao trồng xen vườn dừa'] },
  { slug: 'coi-lac', name: 'Cói (Lác)', categoryKey: 'industrial', aliases: ['Cây lác dệt chiếu'] },

  // 5. Cây họ đậu (8 cây)
  { slug: 'dau-phong', name: 'Đậu phộng (Lạc)', categoryKey: 'legume', aliases: ['Củ lạc', 'Đậu phộng giấy'] },
  { slug: 'dau-xanh', name: 'Đậu xanh', categoryKey: 'legume', aliases: ['Đậu xanh hạt', 'Đậu xanh mỡ'] },
  { slug: 'dau-nanh', name: 'Đậu nành (Đậu tương)', categoryKey: 'legume', aliases: ['Đậu tương', 'Đậu nành rau'] },
  { slug: 'dau-dua', name: 'Đậu đũa', categoryKey: 'legume', aliases: ['Đậu đũa giàn'] },
  { slug: 'dau-den', name: 'Đậu đen', categoryKey: 'legume', aliases: ['Đậu đen xanh lòng'] },
  { slug: 'dau-bap', name: 'Đậu bắp', categoryKey: 'legume', aliases: ['Đậu bắp xanh'] },
  { slug: 'dau-rong', name: 'Đậu rồng', categoryKey: 'legume', aliases: ['Đậu khía'] },
  { slug: 'dau-van', name: 'Đậu ván', categoryKey: 'legume', aliases: ['Đậu ván trắng'] },

  // 6. Hoa và cây cảnh (8 cây)
  { slug: 'mai-vang', name: 'Mai vàng Nam Bộ', categoryKey: 'flower_ornamental', aliases: ['Mai vàng Chợ Lách', 'Mai Thủ Đức'] },
  { slug: 'cuc-mam-xoi', name: 'Cúc mâm xôi', categoryKey: 'flower_ornamental', aliases: ['Cúc Sa Đéc', 'Cúc đại đóa'] },
  { slug: 'hoa-giay', name: 'Hoa giấy', categoryKey: 'flower_ornamental', aliases: ['Hoa giấy ngũ sắc', 'Bông giấy'] },
  { slug: 'hoa-lan', name: 'Hoa lan', categoryKey: 'flower_ornamental', aliases: ['Lan Dendro', 'Lan Hồ Điệp', 'Lan Mokara'] },
  { slug: 'van-tho', name: 'Hoa vạn thọ', categoryKey: 'flower_ornamental', aliases: ['Vạn thọ Tết', 'Vạn thọ Pháp'] },
  { slug: 'hoa-hong', name: 'Hoa hồng', categoryKey: 'flower_ornamental', aliases: ['Hồng cổ Sa Đéc', 'Hồng nhung'] },
  { slug: 'hoa-sung', name: 'Hoa súng & Sen', categoryKey: 'flower_ornamental', aliases: ['Hoa sen Đồng Tháp', 'Súng Thái'] },
  { slug: 'kieng-la', name: 'Kiểng lá & Bonsai', categoryKey: 'flower_ornamental', aliases: ['Mai chiếu thủy', 'Vạn niên tùng'] },
]
