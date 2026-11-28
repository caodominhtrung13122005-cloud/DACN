import type { Crop } from '../../features/farming/types'

/**
 * Multi-crop database for MEKAGREEN Farming Solutions.
 *
 * Regional Scope Lock: SOUTHERN_VIETNAM_ONLY (Đồng bằng sông Cửu Long & Đông Nam Bộ).
 *
 * Grounded Content Policy (GEMINI.md & Task B1-B-003):
 * - 'crop-xoai' is verified directly against Quyết định số 115/QĐ-TT-VPPN ngày 20/03/2023
 *   (Cục Trồng trọt & Viện Cây ăn quả miền Nam - SOFRI), đạt trạng thái 'source_checked'.
 * - Other 5 crops remain strictly 'draft' as architectural scaffolds representing
 *   the multi-crop vision for Southern Vietnam, pending dedicated institutional verification.
 */
export const CROPS: Crop[] = [
  {
    id: 'crop-xoai',
    slug: 'xoai',
    commonName: 'Xoài',
    scientificName: 'Mangifera indica L.',
    categoryKey: 'fruit',
    shortDescription:
      'Cây ăn quả thân gỗ nhiệt đới lâu năm, canh tác tập trung tại vùng Đồng bằng sông Cửu Long (Đồng Tháp, Tiền Giang, An Giang, Vĩnh Long) và Đông Nam Bộ (Đồng Nai, Bình Phước, Tây Ninh).',
    soilRequirements:
      'Phù hợp với loại đất như đất phù sa, đất đỏ, đất xám; đất có thành phần cơ giới tơi xốp, đất thịt pha cát hay thịt nhẹ; pH đất thích hợp: 5,0 - 6,5 (Mục 1, Trang 3 QĐ số 115/QĐ-TT-VPPN của Cục Trồng trọt và Viện SOFRI). Tại ĐBSCL: Lên liếp rộng 5 - 8 m, mương rộng 1,5 - 3,0 m, sâu 1,0 - 1,5 m và đắp mô cao 0,4 - 0,6 m, đường kính 1,0 - 1,4 m (Mục 2.1.a, Trang 3). Tại vùng đất cao ráo thoát nước tốt Đông Nam Bộ: Đào hố trồng kích thước 1 m x 1 m x 0,8 m (vùng đất xấu đào hố to hơn), bón lót phân chuồng hoai mục (10 - 15 kg) hoặc phân hữu cơ vi sinh (2 - 4 kg) kết hợp super lân và vôi trước khi trồng 2 - 4 tuần (Mục 2.1.b, Trang 3; phương án đào hố này không áp dụng cho địa hình trũng ngập lũ ĐBSCL).',
    climateRequirements:
      'Nhiệt độ không khí thích hợp trung bình 25 - 27°C, lượng mưa trung bình 1.400 - 2.000 mm/năm. Sử dụng nguồn nước ngọt để tưới; vùng đất ngập úng mùa lũ ĐBSCL cần đắp đê bao ngăn lũ giữ mực nước ổn định trong mương cách mặt liếp ít nhất 0,6 m (Mục 5.1.6, Trang 4 - 5 QĐ 115); vùng đất có nguy cơ xâm nhập mặn vào mùa khô cần đắp đê ngăn mặn và mở rộng kênh mương trữ nước ngọt.',
    growthStages: [
      {
        id: 'stage-xoai-sau-thu-hoach',
        name: 'Sau thu hoạch & Tỉa cành tạo tán',
        order: 1,
        approximateDurationDays: '30 - 45 ngày',
        description: 'Tỉa bỏ cành không ra hoa, cành đã thu quả vụ trước, cành giao nhau trong tán, cành vượt và cành mọc sát mặt đất để tạo độ thông thoáng tán cây.',
        keyCareTasks: [
          'Tỉa bỏ cành vượt, cành vô hiệu và cành mang mầm bệnh cũ sau vụ thu hoạch (Mục 5.2.1, Trang 5 QĐ 115)',
          'Bón vôi sau khi cắt tỉa cành 1 - 2 ngày (1 - 5 kg/cây tùy độ chua của đất để điều chỉnh pH đạt 5,0 - 6,5) (Mục 5.2.1, Trang 5 QĐ 115)',
          'Bón phân hữu cơ hoai mục 10 - 30 kg/cây hoặc phân hữu cơ vi sinh 4 - 7 kg/cây kết hợp nấm đối kháng Trichoderma (Mục 5.2.1, Trang 5 & Mục 6.1, Trang 8 QĐ 115)',
          'Vệ sinh tàn dư cuống quả và lá rụng xung quanh gốc cây đem tiêu hủy để diệt nguồn nấm bệnh lưu tồn (Mục 6.1, Trang 8 QĐ 115)',
        ],
        sensitiveIssues: ['issue-than-thu-xoai'],
      },
      {
        id: 'stage-xoai-dot-non',
        name: 'Ra đọt non & Phát triển tán lá',
        order: 2,
        approximateDurationDays: '40 - 60 ngày',
        description: 'Cây phát đọt non đồng loạt (cơi đọt 1, cơi đọt 2). Chồi non chuyển dần từ màu đồng sang màu xanh nhạt rồi xanh đậm (lá lụa hoàn chỉnh).',
        keyCareTasks: [
          'Theo dõi mật độ côn trùng chích hút đọt non khi lá còn màu đồng (Mục 6.2, Trang 9 QĐ 115)',
          'Duy trì giữ cỏ trong vườn mùa khô và cắt khống chế chiều cao cỏ trong mùa mưa (Mục 5.1.5, Trang 4 QĐ 115)',
          'Tủ gốc giữ ẩm trong mùa khô bằng rơm rạ cách gốc 20 cm để phòng nấm bệnh cổ rễ (Mục 5.1.5, Trang 4 QĐ 115)',
        ],
        sensitiveIssues: ['issue-ray-bong-xoai'],
      },
      {
        id: 'stage-xoai-ra-hoa',
        name: 'Phân hóa mầm hoa & Trổ bông',
        order: 3,
        approximateDurationDays: '20 - 30 ngày',
        description: 'Chùm phát hoa vươn dài và trổ đều. Giai đoạn cực kỳ nhạy cảm với sương ẩm, mưa đêm và rầy chích hút phát hoa.',
        keyCareTasks: [
          'Chỉ kích thích ra hoa khi trời khô ráo và rút cạn nước trong mương vườn (Mục 5.2.3, Trang 6 QĐ 115)',
          'Bảo vệ côn trùng thụ phấn tự nhiên (ong mật, ruồi thụ phấn) và thiên địch trong vườn hoa xoài (Mục 6.2, Trang 9 QĐ 115)',
          'Thăm vườn vào sáng sớm để kiểm tra phát hoa từ giai đoạn nhú cựa gà (Mục 6.2, Trang 9 QĐ 115)',
        ],
        sensitiveIssues: ['issue-than-thu-xoai', 'issue-ray-bong-xoai'],
      },
      {
        id: 'stage-xoai-dau-trai',
        name: 'Đậu trái & Phát triển quả non',
        order: 4,
        approximateDurationDays: '60 - 75 ngày',
        description: 'Sau khi qua đợt rụng sinh lý, quả non phát triển nhanh. Thực hiện tỉa quả và bao trái bảo vệ quả.',
        keyCareTasks: [
          'Tỉa quả lúc 30 - 35 ngày sau đậu quả: loại bỏ quả bị sâu bệnh, quả dị dạng, quả còi cọc mọc thành chùm (Mục 5.2.4, Trang 7 QĐ 115)',
          'Bao quả lúc 30 - 40 ngày sau đậu quả bằng bao chuyên dụng để phòng ruồi đục quả và sâu đục quả (Mục 6.3, Trang 10 QĐ 115)',
          'Duy trì mực nước mương ổn định, tránh ngập úng hoặc dao động nước đột ngột làm rụng quả non (Mục 5.1.6, Trang 5 QĐ 115)',
        ],
        sensitiveIssues: ['issue-than-thu-xoai'],
      },
      {
        id: 'stage-xoai-thu-hoach',
        name: 'Chín & Thu hoạch',
        order: 5,
        approximateDurationDays: '10 - 15 ngày',
        description: 'Thu hoạch khi quả đạt độ chín kỹ thuật: thời gian từ khi nở hoa đến thu hoạch của xoài Cát Chu từ 75 - 80 ngày, xoài Cát Hòa Lộc từ 80 - 85 ngày (Mục 7, Trang 11 QĐ 115).',
        keyCareTasks: [
          'Thu hoạch lúc sáng sớm hoặc chiều mát, không thu hoạch sau cơn mưa hoặc khi trời có nhiều sương mù (Mục 7, Trang 11 QĐ 115)',
          'Cắt chừa cuống quả dài từ 5 - 10 cm để tránh nhựa mủ chảy làm dính đen vỏ quả (Mục 7, Trang 11 QĐ 115)',
          'Quả sau khi hái không để tiếp xúc trực tiếp với đất, xếp vào sọt có lót êm và vận chuyển về nơi sơ chế (Mục 7, Trang 11 QĐ 115)',
        ],
      },
    ],
    commonIssueIds: ['issue-than-thu-xoai', 'issue-ray-bong-xoai'],
    sourceIds: ['src-sofri-general-mango', 'src-naec-plant-protection', 'src-sofri-pest-research'],
    status: 'source_checked',
    updatedAt: '2026-11-11T14:35:00Z',
  },
  {
    id: 'crop-lua-nuoc',
    slug: 'lua-nuoc',
    commonName: 'Lúa nước',
    scientificName: 'Oryza sativa L.',
    categoryKey: 'food_crop',
    shortDescription:
      'Cây lương thực chủ lực của vùng Đồng bằng sông Cửu Long, chiếm tỷ trọng xuất khẩu lúa gạo lớn nhất cả nước.',
    soilRequirements:
      'Đất phù sa ngọt ven sông Tiền, sông Hậu; đất phù sa ngập lũ nhẹ hoặc đất phèn tiềm tàng đã qua thau chua rửa mặn.',
    climateRequirements:
      'Nhiệt độ thích hợp 25 - 32°C, nguồn nước tưới dồi dào từ hệ thống sông ngòi kênh rạch ĐBSCL.',
    commonIssueIds: [],
    sourceIds: [],
    status: 'draft',
    updatedAt: '2026-11-10T06:00:00Z',
  },
  {
    id: 'crop-dua-leo',
    slug: 'dua-leo',
    commonName: 'Dưa leo',
    scientificName: 'Cucumis sativus L.',
    categoryKey: 'vegetable',
    shortDescription:
      'Cây rau màu nhiệt đới ngắn ngày, thích hợp luân canh trên đất lúa hoặc trồng chuyên canh ven đô tại các tỉnh phía Nam.',
    soilRequirements:
      'Đất cát pha, đất thịt nhẹ, giàu mùn hữu cơ, tơi xốp và thoát nước tốt trong mùa mưa.',
    climateRequirements:
      'Nhiệt độ thích hợp 22 - 30°C, cần nhiều ánh sáng và tưới ẩm đều đặn.',
    commonIssueIds: [],
    sourceIds: [],
    status: 'draft',
    updatedAt: '2026-11-10T06:00:00Z',
  },
  {
    id: 'crop-dua-xiem',
    slug: 'dua-xiem',
    commonName: 'Dừa xiêm',
    scientificName: 'Cocos nucifera L.',
    categoryKey: 'industrial',
    shortDescription:
      'Cây công nghiệp lâu năm lấy nước giải khát, thích nghi đặc biệt với vùng đất trũng nhiễm phèn mặn nhẹ tại Bến Tre, Trà Vinh, Tiền Giang.',
    soilRequirements:
      'Đất phù sa ven sông rạch, chịu được độ mặn nhẹ dưới 4‰, tầng canh tác dày và thoát nước theo triều.',
    climateRequirements:
      'Khí hậu nhiệt đới gió mùa ẩm, nhiệt độ trung bình 27°C, lượng mưa trên 1.500 mm/năm.',
    commonIssueIds: [],
    sourceIds: [],
    status: 'draft',
    updatedAt: '2026-11-10T06:00:00Z',
  },
  {
    id: 'crop-dau-phong',
    slug: 'dau-phong',
    commonName: 'Đậu phộng',
    scientificName: 'Arachis hypogaea L.',
    categoryKey: 'legume',
    shortDescription:
      'Cây họ đậu lấy hạt giàu dầu và đạm, trồng phổ biến tại các vùng đất giồng cát ven biển ĐBSCL (Trà Vinh, Bến Tre) và đất xám Đông Nam Bộ (Tây Ninh).',
    soilRequirements:
      'Đất cát pha, đất giồng cát tơi xốp, dễ đâm tia củ và thoát nước nhanh.',
    climateRequirements:
      'Nhiệt độ 25 - 30°C, đủ ánh sáng trong giai đoạn ra hoa đâm tia.',
    commonIssueIds: [],
    sourceIds: [],
    status: 'draft',
    updatedAt: '2026-11-10T06:00:00Z',
  },
  {
    id: 'crop-mai-vang',
    slug: 'mai-vang',
    commonName: 'Mai vàng Nam Bộ',
    scientificName: 'Ochna integerrima',
    categoryKey: 'flower_ornamental',
    shortDescription:
      'Cây hoa cảnh biểu tượng truyền thống của phương Nam, được trồng phổ biến tại các làng nghề hoa kiểng Chợ Lách (Bến Tre), Sa Đéc (Đồng Tháp) và Thủ Đức (TP.HCM).',
    soilRequirements:
      'Đất thịt pha sét nhẹ trộn tro trấu, xơ dừa hoai mục, đất thoát nước tốt trong chậu hoặc bờ liếp cao.',
    climateRequirements:
      'Khí hậu nhiệt đới nhiều nắng, nhiệt độ 25 - 32°C, cần chăm sóc điều tiết tuốt lá trước Tết Nguyên đán.',
    commonIssueIds: [],
    sourceIds: [],
    status: 'draft',
    updatedAt: '2026-11-10T06:00:00Z',
  },
]
