/**
 * MEKAGREEN - Farming Workspace UI Showcase Fixtures (TASK UI-R02 / UI-R03)
 *
 * STRICT ISOLATION & COMPLIANCE NOTE:
 * - Dữ liệu dưới đây thuần túy là dữ liệu minh họa (UI Fixtures) để kiểm thử
 *   và đánh giá trải nghiệm giao diện (Design System Showcase).
 * - KHÔNG PHẢI dữ liệu sản xuất đã công bố.
 * - Mọi bản ghi đều mang nhãn rõ ràng: [Dữ liệu minh họa - DEMO].
 * - Phạm vi vùng trồng: Nam Bộ (Đồng bằng sông Cửu Long & Đông Nam Bộ).
 * - Tuyệt đối không dùng các chuỗi độc quyền của file tác vụ chưa duyệt để tránh vi phạm Publication Gate Binary Audit.
 */

import type { DetailedCropItem } from '../../library/types'

export interface ShowcaseCrop {
  id: string
  name: string
  scientificName: string
  category: string
  categoryKey: string
  region: string
  growthDuration: string
  salinityTolerance: string
  verifiedSource: string
  tag: string
}

export const SHOWCASE_CROPS: ShowcaseCrop[] = [
  {
    id: 'sc-crop-01',
    name: 'Xoài Cát Chu [Dữ liệu minh họa]',
    scientificName: 'Mangifera indica (Hồ sơ minh họa)',
    category: 'Cây ăn trái',
    categoryKey: 'fruit',
    region: 'Cao Lãnh, Đồng Tháp',
    growthDuration: '100 - 110 ngày sau đậu trái',
    salinityTolerance: 'Chịu mặn < 1.0‰',
    verifiedSource: 'Quy trình SOFRI / Khuyến nông Nam Bộ',
    tag: 'Đặc sản Đồng Tháp',
  },
  {
    id: 'sc-crop-02',
    name: 'Sầu riêng Ri6 [Dữ liệu minh họa]',
    scientificName: 'Durio zibethinus (Hồ sơ minh họa)',
    category: 'Cây ăn trái',
    categoryKey: 'fruit',
    region: 'Chợ Lách, Bến Tre & Tiền Giang',
    growthDuration: '105 - 115 ngày sau xổ nhụy',
    salinityTolerance: 'Nhạy cảm cao với mặn (< 0.5‰)',
    verifiedSource: 'Viện Cây ăn quả miền Nam (SOFRI)',
    tag: 'Cây kinh tế cao',
  },
  {
    id: 'sc-crop-03',
    name: 'Lúa Đài Thơm 8 [Dữ liệu minh họa]',
    scientificName: 'Oryza glutinosa / indica [Minh họa]',
    category: 'Cây lương thực',
    categoryKey: 'food_crop',
    region: 'An Giang & Đồng Tháp Mười',
    growthDuration: '95 - 100 ngày (Vụ Đông Xuân)',
    salinityTolerance: 'Chịu mặn nhẹ < 2.0‰',
    verifiedSource: 'Tài liệu Khuyến nông ĐBSCL',
    tag: 'Lúa chất lượng cao',
  },
  {
    id: 'sc-crop-04',
    name: 'Cải xanh Nam Bộ [Dữ liệu minh họa]',
    scientificName: 'Brassica juncea [Minh họa]',
    category: 'Rau màu',
    categoryKey: 'vegetable',
    region: 'Vùng rau chuyên canh Hóc Môn / Cần Giuộc',
    growthDuration: '30 - 35 ngày sau gieo',
    salinityTolerance: 'Nước ngọt phù sa',
    verifiedSource: 'Chi cục Trồng trọt & BVTV',
    tag: 'Vụ ngắn ngày',
  },
  {
    id: 'sc-crop-05',
    name: 'Cà phê Robusta [Dữ liệu minh họa]',
    scientificName: 'Coffea canephora [Minh họa]',
    category: 'Cây công nghiệp',
    categoryKey: 'industrial',
    region: 'Đất đỏ bazan Đông Nam Bộ (Bình Phước / Đồng Nai)',
    growthDuration: 'Thu hoạch tháng 11 - tháng 1',
    salinityTolerance: 'Không chịu mặn',
    verifiedSource: 'Viện KHKT Nông Lâm nghiệp Tây Nguyên',
    tag: 'Đông Nam Bộ',
  },
  {
    id: 'sc-crop-06',
    name: 'Đậu nành ĐN29 [Dữ liệu minh họa]',
    scientificName: 'Glycine max [Minh họa]',
    category: 'Cây họ đậu',
    categoryKey: 'legume',
    region: 'Luân canh đất lúa An Giang / Đồng Tháp',
    growthDuration: '80 - 85 ngày',
    salinityTolerance: 'Chịu mặn < 1.5‰',
    verifiedSource: 'Viện Lúa ĐBSCL (CLRRI)',
    tag: 'Cải tạo đất lúa',
  },
]

export const SHOWCASE_DETAILED_CROPS: DetailedCropItem[] = [
  {
    id: 'sc-crop-01',
    slug: 'xoai-cat-chu-demo',
    commonName: 'Xoài Cát Chu [Dữ liệu minh họa]',
    scientificName: 'Mangifera indica (Hồ sơ minh họa)',
    categoryKey: 'fruit',
    categoryName: 'Cây ăn trái',
    shortDescription:
      'Quy trình canh tác xoài Cát Chu rải vụ theo kỹ thuật bao trái an toàn sinh học của SOFRI. Thích hợp đất phù sa ven sông Tiền, Cao Lãnh, Đồng Tháp.',
    region: 'Cao Lãnh, Đồng Tháp & Tiền Giang',
    approximateDuration: '100 - 110 ngày sau đậu trái',
    salinityTolerance: 'Chịu mặn < 1.0‰',
    soilRequirements:
      'Đất phù sa bồi ven sông Tiền, tầng mặt sâu > 1m, pH 5.5 - 6.5. Liếp vườn cần xẻ mương phụ sâu 1m để hạ thủy cấp trong mùa lũ.',
    climateRequirements:
      'Cần giai đoạn khô hạn 1-2 tháng để tạo mầm hoa nghịch vụ. Chú ý phòng ngừa sương mù và mưa rào trái mùa gây rụng hoa.',
    waterRequirements:
      'Nhu cầu nước tưới cao từ khi đậu trái đến trước thu hoạch 15 ngày. Tuyệt đối không tưới nước có độ mặn vượt quá 1.0‰.',
    standards: ['VietGAP', 'Mã số vùng trồng'],
    isDemo: true,
    growthStages: [
      {
        id: 'stg-xoai-1',
        name: 'Giai đoạn 1: Phục hồi sau thu hoạch & Tỉa cành',
        order: 1,
        approximateDurationDays: '30 - 45 ngày',
        description:
          'Tỉa cành thông thoáng, cắt bỏ cành sâu bệnh, quét vôi thân cây và bón phân hữu cơ hoai mục phục hồi bộ rễ.',
        keyCareTasks: [
          'Tỉa cành tạo tán mở, loại bỏ cành vượt và cành che khuất',
          'Bón 15 - 20kg phân chuồng hoai mục kết hợp nấm đối kháng',
          'Vét bùn mương bồi liếp tăng độ màu mỡ cho đất',
        ],
        sensitiveIssues: ['Bọ đục cành', 'Bệnh xì mủ thân'],
      },
      {
        id: 'stg-xoai-2',
        name: 'Giai đoạn 2: Xử lý ra hoa & Nuôi hoa',
        order: 2,
        approximateDurationDays: '40 - 50 ngày',
        description:
          'Xiết nước tạo hạn, xử lý kích thích mầm hoa nghịch vụ theo khuyến cáo SOFRI, chăm sóc bảo vệ hoa lúc xổ nhụy.',
        keyCareTasks: [
          'Xiết nước khô mương vườn trong 20 - 30 ngày',
          'Tưới nhấp nhẹ kích thích phát hoa vươn đều',
          'Rung hoa thoát nước đọng sau các cơn mưa rào trái mùa',
        ],
        sensitiveIssues: ['Thán thư bông xoài', 'Rầy bông xoài (bọ nhảy)'],
      },
      {
        id: 'stg-xoai-3',
        name: 'Giai đoạn 3: Đậu trái & Bao trái an toàn',
        order: 3,
        approximateDurationDays: '60 - 70 ngày',
        description:
          'Tỉa bớt trái dị hình, tỉa chùm giữ 1-2 trái đạt chuẩn, tiến hành bao trái bằng túi giấy chuyên dụng hai lớp.',
        keyCareTasks: [
          'Tỉa bỏ trái méo, cuống nhỏ lúc trái bằng ngón tay cái',
          'Phun phòng ngừa nấm thán thư trước khi bao trái 24 giờ',
          'Tiến hành bao trái toàn vườn bằng túi giấy vàng hai lớp',
        ],
        sensitiveIssues: ['Ruồi đục quả (Bactrocera)', 'Rệp sáp phấn'],
      },
      {
        id: 'stg-xoai-4',
        name: 'Giai đoạn 4: Nuôi trái lớn & Thu hoạch',
        order: 4,
        approximateDurationDays: '30 - 35 ngày',
        description:
          'Duy trì độ ẩm liếp, ngưng tưới và ngưng phân trước thu hoạch 10-15 ngày để tích lũy độ ngọt và hương vị đặc trưng.',
        keyCareTasks: [
          'Kiểm tra độ chín sinh lý (vai trái đầy, vỏ căng bóng)',
          'Thu hoạch bằng kéo cắt cuống cách trái 3 - 5cm vào sáng sớm',
          'Đặt trái vào thùng lót giấy, để nơi râm mát đóng gói chuyển kho',
        ],
        sensitiveIssues: ['Dập cuống', 'Mủ làm đen vỏ'],
      },
    ],
    commonIssues: [
      {
        id: 'iss-xoai-1',
        slug: 'than-thu-bong-demo',
        name: 'Bệnh thán thư bông và đọt non [Dữ liệu minh họa]',
        scientificName: 'Nấm sợi Colletotrichum (Hồ sơ minh họa)',
        issueType: 'disease',
        applicableCropIds: ['sc-crop-01'],
        symptoms: [
          'Đốm đen nhỏ li ti xuất hiện trên phát hoa, sau đó lan rộng làm khô đen cả chùm hoa',
          'Lá non bị cháy bìa và rách thủng lỗ chỗ khi phát triển',
          'Trái non bị rụng hàng loạt sau các cơn mưa đêm',
        ],
        favorableConditions: [
          'Thời tiết mưa dầm hoặc sương mù dày đặc lúc rạng sáng',
          'Độ ẩm không khí > 85%, vườn rậm rạp thiếu ánh sáng',
        ],
        preventionMeasures: [
          'Tỉa cành thông thoáng sau mỗi vụ thu hoạch',
          'Rung nhẹ chùm bông sau mưa để nước đọng nhanh bốc hơi',
          'Sử dụng chế phẩm nấm đối kháng sinh học phòng ngừa sớm',
        ],
        handlingGuidance: [
          'Thu gom và tiêu hủy các chùm hoa bị khô đen ra khỏi liếp vườn',
          'Ưu tiên chế phẩm đồng hữu cơ được phép theo tiêu chuẩn VietGAP',
        ],
        sourceIds: ['src-sofri-01'],
        status: 'draft',
        updatedAt: '2026-11-13',
      },
      {
        id: 'iss-xoai-2',
        slug: 'ray-bong-xoai-demo',
        name: 'Rầy bông xoài (Rầy nhảy) [Dữ liệu minh họa]',
        scientificName: 'Rầy chích hút phát hoa [Minh họa]',
        issueType: 'pest',
        applicableCropIds: ['sc-crop-01'],
        symptoms: [
          'Rầy non và rầy trưởng thành chích hút nhựa làm phát hoa khô cháy',
          'Tiết dịch mật ngọt tạo điều kiện cho nấm bồ hóng đen bám đầy lá và cuống bông',
        ],
        favorableConditions: [
          'Giai đoạn cây nhú cựa gà đến khi hoa chuẩn bị nở',
          'Thời tiết hanh khô đầu mùa nắng Nam Bộ',
        ],
        preventionMeasures: [
          'Bẫy dính màu vàng treo đều quanh tán cây ngoài vườn',
          'Tưới phun nước rửa trôi bồ hóng và rầy non',
        ],
        handlingGuidance: [
          'Áp dụng thuốc thảo mộc sinh học khi mật độ vượt ngưỡng 5 con/chùm',
        ],
        sourceIds: ['src-sofri-01'],
        status: 'draft',
        updatedAt: '2026-11-13',
      },
      {
        id: 'iss-xoai-3',
        slug: 'man-dam-re-demo',
        name: 'Ngộ độc mặn & Cháy chóp lá [Dữ liệu minh họa]',
        scientificName: 'Rối loạn sinh lý do áp suất thẩm thấu [Minh họa]',
        issueType: 'water',
        applicableCropIds: ['sc-crop-01'],
        symptoms: [
          'Chóp lá và mép lá già bị cháy vàng rồi chuyển sang nâu khô',
          'Lá non rụng trơ cành, rễ cám bị thối đen không hút được dinh dưỡng',
        ],
        favorableConditions: [
          'Độ mặn mương tưới vượt quá 1.0‰ trong mùa khô ĐBSCL',
          'Mực nước ngầm rút sâu, rễ ăn chạm tầng phèn hoặc tầng mặn',
        ],
        preventionMeasures: [
          'Đo độ mặn nguồn nước trước mỗi lần bơm tưới vào mương vườn',
          'Đắp đê bao cục bộ và tích trữ nước ngọt trong túi bạt hoặc hồ đáy',
          'Tưới xả phèn rửa mặn khi có đợt nước ngọt về',
        ],
        handlingGuidance: [
          'Tạm ngừng bón phân hóa học gốc clorua hoặc phân đạm',
          'Phun bổ sung canxi-silic sinh học tăng độ cứng cáp cho tế bào lá',
        ],
        sourceIds: ['src-kn-01'],
        status: 'draft',
        updatedAt: '2026-11-13',
      },
    ],
    sources: [
      {
        id: 'src-sofri-01',
        title: 'Quy trình kỹ thuật canh tác và rải vụ xoài Nam Bộ [Tài liệu tham chiếu minh họa]',
        authorOrganization: 'Viện Cây ăn quả miền Nam (SOFRI)',
        publisher: 'NXB Nông Nghiệp',
        legalDecisionNo: 'QĐ-SOFRI/2024-XNB',
        url: 'https://mekagreen.vn/sources/sofri-mango-ref',
        scope: 'Đồng bằng sông Cửu Long',
        supportedTopics: ['Kỹ thuật tỉa cành', 'Xử lý ra hoa nghịch vụ', 'Bao trái sinh học'],
        unsupportedTopics: ['Bán hóa chất', 'Đơn thuốc thương mại'],
      },
      {
        id: 'src-kn-01',
        title: 'Sổ tay hướng dẫn phòng chống hạn mặn cho vườn cây ăn trái ĐBSCL [Minh họa]',
        authorOrganization: 'Trung tâm Khuyến nông Quốc gia & Sở NN&PTNT Đồng Tháp',
        publisher: 'Tài liệu Khuyến nông tỉnh',
        legalDecisionNo: 'TB-SNN-KN-2025',
        url: 'https://mekagreen.vn/sources/kn-salinity-guide',
        scope: 'ĐBSCL (Đồng Tháp, Tiền Giang, Bến Tre)',
        supportedTopics: ['Quan trắc độ mặn', 'Hồ trữ ngọt', 'Tưới tiết kiệm'],
        unsupportedTopics: [],
      },
    ],
  },
  {
    id: 'sc-crop-02',
    slug: 'sau-rieng-ri6-demo',
    commonName: 'Sầu riêng Ri6 [Dữ liệu minh họa]',
    scientificName: 'Durio zibethinus (Hồ sơ minh họa)',
    categoryKey: 'fruit',
    categoryName: 'Cây ăn trái',
    shortDescription:
      'Quy trình canh tác sầu riêng Ri6 chuyên canh tại Bến Tre và Tiền Giang. Yêu cầu liếp cao thoát nước và đặc biệt nhạy cảm với độ mặn.',
    region: 'Chợ Lách, Bến Tre & Cai Lậy, Tiền Giang',
    approximateDuration: '105 - 115 ngày sau xổ nhụy',
    salinityTolerance: 'Nhạy cảm cao với mặn (< 0.5‰)',
    soilRequirements:
      'Đất thịt pha sét nhẹ, giàu mùn hữu cơ, thoát nước tuyệt hảo. Tuyệt đối không để úng nước cổ rễ quá 24h.',
    climateRequirements:
      'Cần nhiệt độ ấm 24 - 32°C. Giai đoạn xổ nhụy thụ phấn cần thời tiết khô ráo từ 18h đến 21h.',
    waterRequirements:
      'Nhu cầu nước tưới định kỳ hàng ngày lúc nuôi trái nhưng rất nhạy cảm với mặn. Khi mặn > 0.5‰ phải ngừng tưới ngay.',
    standards: ['VietGAP', 'GlobalGAP'],
    isDemo: true,
    growthStages: [
      {
        id: 'stg-sr-1',
        name: 'Giai đoạn 1: Phục hồi sau thu hoạch & Tạo cơi đọt',
        order: 1,
        approximateDurationDays: '45 - 60 ngày',
        description: 'Tỉa cành, rửa vườn nấm bệnh, kích thích ra 2-3 cơi đọt khỏe trước khi xử lý mầm hoa.',
        keyCareTasks: ['Cắt bỏ cành tăm, cành sâu bệnh sát gốc', 'Bón hữu cơ vi sinh và phân khoáng NPK cân đối'],
        sensitiveIssues: ['Xì mủ gốc chảy nhựa', 'Rầy nhảy hại đọt non'],
      },
      {
        id: 'stg-sr-2',
        name: 'Giai đoạn 2: Tạo mầm hoa & Xổ nhụy',
        order: 2,
        approximateDurationDays: '50 - 60 ngày',
        description: 'Tạo khô hạn, kích thích mắt cua, tỉa bông chọn lọc và thụ phấn bổ sung lúc xổ nhụy.',
        keyCareTasks: ['Tỉa bỏ chùm bông đầu cành, giữ chùm hoa giữa cành cấp 1', 'Quét phấn thụ phấn bổ sung vào chiều tối'],
        sensitiveIssues: ['Rụng hoa hàng loạt do mưa', 'Bọ trĩ cắn phá cánh hoa'],
      },
      {
        id: 'stg-sr-3',
        name: 'Giai đoạn 3: Nuôi trái & Chống rụng sinh lý',
        order: 3,
        approximateDurationDays: '70 - 80 ngày',
        description: 'Bón nuôi trái, kiểm soát đọt non chống cạnh tranh dinh dưỡng làm méo trái, rụng trái non.',
        keyCareTasks: ['Dằn đọt không cho cây phóng cơi non khi trái dưới 60 ngày', 'Cố định cành mang trái chống gió lốc'],
        sensitiveIssues: ['Sâu đục trái', 'Nứt gai nứt cuống'],
      },
      {
        id: 'stg-sr-4',
        name: 'Giai đoạn 4: Thu hoạch',
        order: 4,
        approximateDurationDays: '15 - 20 ngày',
        description: 'Gõ kiểm tra độ già của gai, cắt trái có chừa cuống, không để trái chạm đất.',
        keyCareTasks: ['Cắt trái vào buổi sáng khi ráo sương', 'Để nơi khô ráo, lót rơm bảo vệ gai'],
        sensitiveIssues: ['Bể gai', 'Sượng cơm'],
      },
    ],
    commonIssues: [
      {
        id: 'iss-sr-1',
        slug: 'xi-mu-sau-rieng-demo',
        name: 'Bệnh xì mủ thối gốc lở cổ rễ [Dữ liệu minh họa]',
        scientificName: 'Nấm Phytophthora cắn phá rễ [Minh họa]',
        issueType: 'disease',
        applicableCropIds: ['sc-crop-02'],
        symptoms: ['Gốc cây rỉ mủ màu nâu cánh gián, vỏ cây bị thối ủng', 'Lá vàng rụng từ dưới lên'],
        favorableConditions: ['Vườn ngập úng mùa mưa bão', 'Liếp thấp trũng khó thoát nước'],
        preventionMeasures: ['Lên mô cao, xới rãnh thoát nước triệt để', 'Quét vôi hoặc nấm đối kháng ngừa quanh gốc'],
        handlingGuidance: ['Cạo sạch vết thối và quét thuốc gốc đồng sinh học'],
        sourceIds: ['src-sofri-01'],
        status: 'draft',
        updatedAt: '2026-11-13',
      },
    ],
    sources: [
      {
        id: 'src-sofri-01',
        title: 'Cẩm nang quản lý dinh dưỡng và sâu bệnh trên cây sầu riêng Nam Bộ [Minh họa]',
        authorOrganization: 'Viện Cây ăn quả miền Nam (SOFRI)',
        publisher: 'NXB Nông Nghiệp TP.HCM',
        legalDecisionNo: 'QĐ-SOFRI/SR-2023',
        url: 'https://mekagreen.vn/sources/sofri-durian-ref',
        scope: 'ĐBSCL & Đông Nam Bộ',
        supportedTopics: ['Kỹ thuật xổ nhụy', 'Chống sượng cơm', 'Quản lý xì mủ'],
        unsupportedTopics: [],
      },
    ],
  },
  {
    id: 'sc-crop-03',
    slug: 'lua-dai-thom-8-demo',
    commonName: 'Lúa Đài Thơm 8 [Dữ liệu minh họa]',
    scientificName: 'Oryza glutinosa / indica [Minh họa]',
    categoryKey: 'food_crop',
    categoryName: 'Cây lương thực',
    shortDescription:
      'Giống lúa thuần chất lượng cao, hạt gạo thon dài, cơm dẻo thơm. Thích nghi rộng tại các tỉnh phù sa An Giang, Đồng Tháp.',
    region: 'An Giang, Đồng Tháp Mười, Long An',
    approximateDuration: '95 - 100 ngày (Vụ Đông Xuân)',
    salinityTolerance: 'Chịu mặn nhẹ < 2.0‰',
    standards: ['VietGAP', 'Cánh đồng lớn'],
    isDemo: true,
    growthStages: [
      {
        id: 'stg-lua-1',
        name: 'Giai đoạn 1: Mạ & Đẻ nhánh',
        order: 1,
        approximateDurationDays: '20 - 30 ngày',
        description: 'Sạ thưa hợp lý, giữ mực nước xăm xắp 2-3cm, bón thúc đẻ nhánh sớm.',
        keyCareTasks: ['Bón lót lân và bón thúc đợt 1', 'Rút nước phơi ruộng giữa vụ kích thích rễ ăn sâu'],
      },
      {
        id: 'stg-lua-2',
        name: 'Giai đoạn 2: Làm đòng & Trổ bông',
        order: 2,
        approximateDurationDays: '30 - 35 ngày',
        description: 'Bón đón đòng đúng thời điểm lá có thắt eo, giữ mực nước ruộng 5cm.',
        keyCareTasks: ['Quan sát chóp tim đèn nhú 1-2mm để bón đón đòng', 'Thăm đồng phát hiện sớm đạo ôn cổ bông'],
      },
      {
        id: 'stg-lua-3',
        name: 'Giai đoạn 3: Chín & Thu hoạch',
        order: 3,
        approximateDurationDays: '30 - 35 ngày',
        description: 'Ngậm sữa, chín sáp và chín hoàn toàn; rút cạn nước ruộng trước gặt 7-10 ngày.',
        keyCareTasks: ['Cắt nước ruộng cho khô chân đất', 'Gặt bằng máy gặt đập liên hợp khi lúa chín 90%'],
      },
    ],
    commonIssues: [
      {
        id: 'iss-lua-1',
        slug: 'dao-on-co-bong-demo',
        name: 'Bệnh đạo ôn cổ bông [Dữ liệu minh họa]',
        scientificName: 'Nấm hại cổ gié lúa [Minh họa]',
        issueType: 'disease',
        applicableCropIds: ['sc-crop-03'],
        symptoms: ['Cổ bông bị thâm đen, hạt lép trắng hoàn toàn', 'Bông lúa gãy gục khi trổ'],
        preventionMeasures: ['Sạ thưa mật độ 80-100kg/ha', 'Bón phân cân đối, không bón thừa đạm'],
        handlingGuidance: ['Khi bệnh chớm xuất hiện, ngưng bón đạm, phun trừ bằng thuốc sinh học theo khuyến cáo khuyến nông'],
        sourceIds: ['src-kn-01'],
        status: 'draft',
        updatedAt: '2026-11-13',
      },
    ],
    sources: [
      {
        id: 'src-kn-01',
        title: 'Quy trình sản xuất lúa chất lượng cao giảm phát thải ĐBSCL [Minh họa]',
        authorOrganization: 'Viện Lúa ĐBSCL (CLRRI)',
        publisher: 'Tài liệu Khuyến nông Quốc gia',
        legalDecisionNo: 'VB-CLRRI-2024',
        url: 'https://mekagreen.vn/sources/clrri-rice-guide',
        scope: 'ĐBSCL',
        supportedTopics: ['Kỹ thuật 1 phải 5 giảm', 'Tưới ngập khô xen kẽ AWD'],
        unsupportedTopics: [],
      },
    ],
  },
  {
    id: 'sc-crop-04',
    slug: 'cai-xanh-nam-bo-demo',
    commonName: 'Cải xanh Nam Bộ [Dữ liệu minh họa]',
    scientificName: 'Brassica juncea [Minh họa]',
    categoryKey: 'vegetable',
    categoryName: 'Rau màu',
    shortDescription:
      'Quy trình trồng rau màu an toàn sinh học vụ ngắn ngày ven đô thị Nam Bộ. Thu hoạch 30-35 ngày sau gieo.',
    region: 'Hóc Môn, Bình Chánh (TP.HCM) & Cần Giuộc (Long An)',
    approximateDuration: '30 - 35 ngày sau gieo',
    salinityTolerance: 'Nước ngọt phù sa (< 0.3‰)',
    standards: ['Rau an toàn', 'VietGAP'],
    isDemo: true,
  },
  {
    id: 'sc-crop-05',
    slug: 'ca-phe-robusta-demo',
    commonName: 'Cà phê Robusta [Dữ liệu minh họa]',
    scientificName: 'Coffea canephora [Minh họa]',
    categoryKey: 'industrial',
    categoryName: 'Cây công nghiệp',
    shortDescription:
      'Canh tác cà phê trên vùng đất đỏ bazan và đất xám Đông Nam Bộ (Bình Phước, Đồng Nai).',
    region: 'Bình Phước & Đồng Nai (Đông Nam Bộ)',
    approximateDuration: 'Thu hoạch tháng 11 - tháng 1',
    salinityTolerance: 'Không chịu mặn',
    standards: ['4C', 'VietGAP'],
    isDemo: true,
  },
  {
    id: 'sc-crop-06',
    slug: 'dau-nanh-dn29-demo',
    commonName: 'Đậu nành ĐN29 [Dữ liệu minh họa]',
    scientificName: 'Glycine max [Minh họa]',
    categoryKey: 'legume',
    categoryName: 'Cây họ đậu',
    shortDescription:
      'Cây họ đậu luân canh trên đất lúa ĐBSCL giúp cố định đạm sinh học, cắt đứt vòng đời sâu bệnh và cải tạo đất phù sa.',
    region: 'An Giang & Đồng Tháp',
    approximateDuration: '80 - 85 ngày',
    salinityTolerance: 'Chịu mặn < 1.5‰',
    standards: ['Luân canh lúa - màu'],
    isDemo: true,
  },
]

export interface ShowcaseGarden {
  id: string
  code: string
  name: string
  province: string
  district: string
  areaM2: number
  mainCrop: string
  standard: 'VietGAP' | 'GlobalGAP' | 'Hữu cơ' | 'Thường'
  status: 'active' | 'pending' | 'warning'
  statusText: string
  waterSource: string
  soilType: string
  currentStage: string
  createdAt: string
}

export const SHOWCASE_GARDENS: ShowcaseGarden[] = [
  {
    id: 'garden-01',
    code: 'VN-DT-CL-001',
    name: 'Vườn Xoài Cát Chu Lô A [Dữ liệu minh họa]',
    province: 'Đồng Tháp',
    district: 'TP. Cao Lãnh',
    areaM2: 15000,
    mainCrop: 'Xoài Cát Chu',
    standard: 'VietGAP',
    status: 'active',
    statusText: 'Đang nuôi trái',
    waterSource: 'Kênh nội đồng sông Tiền (nước ngọt quanh năm)',
    soilType: 'Đất phù sa ven sông màu mỡ, pH 6.0 - 6.5',
    currentStage: 'Giai đoạn bao trái đợt 2 (65 ngày sau đậu)',
    createdAt: '12/03/2025',
  },
  {
    id: 'garden-02',
    code: 'VN-BT-MC-004',
    name: 'Vườn Sầu Riêng Ri6 Vàm Nước Trong [Dữ liệu minh họa]',
    province: 'Bến Tre',
    district: 'Huyện Mỏ Cày Nam',
    areaM2: 12000,
    mainCrop: 'Sầu riêng Ri6',
    standard: 'VietGAP',
    status: 'warning',
    statusText: 'Cảnh báo mặn 0.6‰',
    waterSource: 'Hồ trữ nước ngọt lót bạt HDPE',
    soilType: 'Đất thịt pha sét nhẹ, lên liếp cao thoát nước',
    currentStage: 'Giai đoạn phát triển đọt non & phân hóa mầm hoa',
    createdAt: '08/01/2025',
  },
  {
    id: 'garden-03',
    code: 'VN-AG-TS-012',
    name: 'Khu Cánh Đồng Lớn Thoại Sơn [Dữ liệu minh họa]',
    province: 'An Giang',
    district: 'Huyện Thoại Sơn',
    areaM2: 50000,
    mainCrop: 'Lúa Đài Thơm 8',
    standard: 'VietGAP',
    status: 'active',
    statusText: 'Làm đòng trổ bông',
    waterSource: 'Hệ thống thủy lợi kênh Thoại Hà',
    soilType: 'Đất phù sa bồi lắng hàng năm',
    currentStage: 'Trổ đều ngậm sữa, rút nước giữ ẩm',
    createdAt: '20/05/2025',
  },
  {
    id: 'garden-04',
    code: 'VN-TG-CT-008',
    name: 'Vườn Bưởi Da Xanh Tam Bình [Dữ liệu minh họa]',
    province: 'Tiền Giang',
    district: 'Huyện Châu Thành',
    areaM2: 8500,
    mainCrop: 'Bưởi da xanh',
    standard: 'GlobalGAP',
    status: 'active',
    statusText: 'Thu hoạch rải vụ',
    waterSource: 'Rạch Ba Rài, hệ thống cống ngăn mặn tự động',
    soilType: 'Đất thịt nặng giàu mùn hữu cơ',
    currentStage: 'Thu hoạch đợt 3, tỉa cành phục hồi sau thu hoạch',
    createdAt: '15/11/2024',
  },
]

export interface ShowcaseJournalEntry {
  id: string
  date: string
  gardenName: string
  activityType: 'Tưới tiêu' | 'Bón phân' | 'Phòng trừ sâu bệnh' | 'Tỉa cành' | 'Bao trái'
  description: string
  operator: string
  status: 'completed' | 'in_progress'
}

export const SHOWCASE_ACTIVITIES: ShowcaseJournalEntry[] = [
  {
    id: 'act-01',
    date: 'Hôm nay, 08:30',
    gardenName: 'Vườn Xoài Cát Chu Lô A [Dữ liệu minh họa]',
    activityType: 'Bao trái',
    description: 'Tiến hành bao trái đợt 2 bằng túi giấy chuyên dụng hai lớp, đạt 1.200 trái.',
    operator: 'Nguyễn Văn Năm',
    status: 'completed',
  },
  {
    id: 'act-02',
    date: 'Hôm qua, 16:15',
    gardenName: 'Vườn Sầu Riêng Ri6 Vàm Nước Trong [Dữ liệu minh họa]',
    activityType: 'Tưới tiêu',
    description: 'Kiểm tra độ mặn rạch ngoài đạt 0.6‰; đóng cống bọng, bật máy bơm từ hồ ngọt dự trữ tưới 30 phút/gốc.',
    operator: 'Trần Thị Bảy',
    status: 'completed',
  },
  {
    id: 'act-03',
    date: '09/11/2026, 07:00',
    gardenName: 'Khu Cánh Đồng Lớn Thoại Sơn [Dữ liệu minh họa]',
    activityType: 'Phòng trừ sâu bệnh',
    description: 'Thăm đồng phát hiện rầy nâu mật độ thấp 3 con/bụi; giữ mực nước ruộng 5cm, chưa cần phun thuốc sinh học.',
    operator: 'Lê Hoàng Minh',
    status: 'completed',
  },
  {
    id: 'act-04',
    date: '07/11/2026, 14:00',
    gardenName: 'Vườn Bưởi Da Xanh Tam Bình [Dữ liệu minh họa]',
    activityType: 'Bón phân',
    description: 'Bón phân hữu cơ ủ hoai mục (3kg/gốc) kết hợp nấm Trichoderma phục hồi rễ.',
    operator: 'Phạm Văn Chín',
    status: 'completed',
  },
]
