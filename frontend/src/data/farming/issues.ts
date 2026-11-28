import type { PlantIssue } from '../../features/farming/types'

/**
 * Plant issues repository for MEKAGREEN Farming Solutions.
 *
 * Regional Scope Lock: SOUTHERN_VIETNAM_ONLY (Đồng bằng sông Cửu Long & Đông Nam Bộ).
 *
 * Grounded Content Policy (GEMINI.md & Task B1-B-003):
 * - Both issues are strictly verified against Quyết định số 115/QĐ-TT-VPPN ngày 20/03/2023
 *   (Cục Trồng trọt & Viện Cây ăn quả miền Nam - SOFRI), đạt trạng thái 'source_checked'.
 * - Explicit distinction between SOFRI source findings, secondary references, and MEKAGREEN MVP safety policy.
 * - Zero chemical pesticide prescriptions, commercial trade names, or dosages.
 * - Strict elimination of unevidenced comparative claims and extrapolation.
 */
export const PLANT_ISSUES: PlantIssue[] = [
  {
    id: 'issue-than-thu-xoai',
    slug: 'than-thu-xoai',
    name: 'Bệnh thán thư trên xoài',
    scientificName: 'Colletotrichum spp.',
    issueType: 'disease',
    applicableCropIds: ['crop-xoai'],
    symptoms: [
      'Trên lá non và chồi: Xuất hiện các đốm nhỏ màu nâu, sau lớn dần, khô và rách ở giữa phiến lá; khi ẩm độ cao có thể làm cháy khô chồi non (Tài liệu hướng dẫn phòng trừ bệnh thán thư xoài - SOFRI).',
      'Trên phát hoa: Nấm tấn công làm thui hoa, khô đen cuống hoa và chùm hoa, gây rụng hoa hàng loạt làm giảm nghiêm trọng tỷ lệ đậu quả (Tài liệu hướng dẫn phòng trừ bệnh thán thư xoài - SOFRI; Mục 6.2 QĐ 115).',
      'Trên quả: Xuất hiện các đốm tròn màu nâu đến đen, hơi lõm xuống bề mặt vỏ quả non hoặc quả trưởng thành; bệnh phát triển nặng làm thối đen vỏ quả (Tài liệu hướng dẫn phòng trừ bệnh thán thư xoài - SOFRI).',
    ],
    favorableConditions: [
      'Thời tiết nóng ẩm, độ ẩm không khí kéo dài trên 85%.',
      'Mưa nhiều, mưa đêm hoặc những ngày có sương mù dày đặc vào giai đoạn cây nhú đọt và trổ hoa tại Nam Bộ.',
      'Vườn xoài rậm rạp, cành tán giao nhau che khuất ánh sáng và thoát nước mương liếp kém.',
    ],
    causes: [
      'Do nấm Colletotrichum spp. gây hại trên các bộ phận non của cây xoài (theo Mục 6.1, Trang 8 Quyết định số 115/QĐ-TT-VPPN của Cục Trồng trọt và Viện Cây ăn quả miền Nam - SOFRI).',
    ],
    preventionMeasures: [
      'Cắt tỉa, loại bỏ cành vô hiệu, cành vượt, cành bị sâu bệnh, cành tổn thương sau thu hoạch; thu gom và đem tiêu hủy tàn dư bệnh để giảm nguồn mầm bệnh lưu tồn (Mục 6.1, Trang 8 QĐ 115 SOFRI).',
      'Bón phân cân đối theo quy trình canh tác, tăng cường bón phân hữu cơ hoai mục kết hợp bổ sung nấm đối kháng Trichoderma vào đất xung quanh tán gốc cây (Mục 6.1, Trang 8 QĐ 115 SOFRI).',
    ],
    handlingGuidance: [
      'Khi phát hiện triệu chứng thán thư xuất hiện trên chồi non và phát hoa, cần tạm dừng bón phân đạm đơn.',
      'Thường xuyên kiểm tra vườn trong các giai đoạn nhạy cảm: khi cây nhú chồi non, nhú mầm hoa (> 50% số cây có mầm hoa) và khi cây ra hoa rộ (> 50% phát hoa đã nở) (Mục 6.1 & Mục 6.2 QĐ 115 SOFRI).',
      'Chính sách nền tảng MEKAGREEN: Nền tảng không kê toa hoạt chất hóa học thương phẩm hoặc cung cấp liều lượng thuốc BVTV trong phiên bản MVP. Khi bệnh phát sinh thành dịch vượt ngưỡng phòng ngừa canh tác, nhà nông tham vấn Trạm Trồng trọt & BVTV địa phương để áp dụng thuốc BVTV được phép theo nguyên tắc 4 đúng (QĐ 115 SOFRI có quy định các nhóm hoạt chất phòng trừ thán thư được cơ quan chuyên môn cho phép khi có dịch).',
    ],
    sourceIds: ['src-sofri-general-mango', 'src-naec-plant-protection'],
    status: 'source_checked',
    updatedAt: '2026-11-11T14:35:00Z',
  },
  {
    id: 'issue-ray-bong-xoai',
    slug: 'ray-bong-xoai',
    name: 'Rầy bông xoài',
    scientificName: 'Idioscopus spp.',
    issueType: 'pest',
    applicableCropIds: ['crop-xoai'],
    symptoms: [
      'Rầy trưởng thành và rầy non tập trung chích hút nhựa ở chùm hoa và chồi non trong giai đoạn ra hoa (Mục 6.2, Trang 9 QĐ 115 SOFRI).',
      'Chùm hoa bị khô héo, chuyển sang màu nâu đen và rụng hoa, làm giảm khả năng đậu quả (Mục 6.2, Trang 9 QĐ 115 SOFRI).',
      'Rầy bài tiết dịch mật ngọt tạo môi trường thuận lợi cho nấm bồ hóng (Capnodium sp.) phát triển bám đen bề mặt lá và phát hoa, làm giảm khả năng quang hợp (Mục 6.1 & 6.2, Trang 9 QĐ 115 SOFRI).',
    ],
    favorableConditions: [
      'Thời tiết khô ấm xen kẽ các đợt sương ẩm vào mùa hoa xoài tại Nam Bộ (thường từ tháng 12 đến tháng 3 năm sau).',
      'Vườn xoài rậm rạp, các lứa hoa ra rải rác không đồng loạt tạo nguồn thức ăn liên tục cho rầy.',
    ],
    causes: [
      'Các loài rầy thuộc giống Idioscopus (phổ biến nhất tại Nam Bộ là Idioscopus niveosparsus và Idioscopus clypealis) sinh sản nhanh và chích hút tập trung trên phát hoa xoài (Mục 6.2, Trang 9 QĐ 115 SOFRI).',
    ],
    preventionMeasures: [
      'Cắt tỉa cành thông thoáng sau thu hoạch để ánh sáng xuyên vào tán, giảm nơi rầy ẩn náu qua mùa (Mục 6.2, Trang 9 QĐ 115 SOFRI).',
      'Tạo môi trường phát triển các loài thiên địch tự nhiên trong vườn xoài: bọ cánh lưới (Chrysoperla sp., Suarius sp.), bọ rùa (bọ rùa chữ nhân, bọ rùa sáu vệt, bọ rùa đỏ) và các loài bọ xít ăn mồi (Mục 6.2, Trang 9 QĐ 115 SOFRI).',
      'Ghi nhận khoa học: Tài liệu SOFRI ghi nhận nấm trắng Beauveria bassiana có hiệu quả ký sinh tự nhiên trên rầy bông xoài (Mục 6.2, Trang 9 QĐ 115 SOFRI).',
      'Chăm sóc và điều tiết giúp cây ra đọt và ra hoa tập trung để dễ quản lý mật độ rầy chích hút.',
    ],
    handlingGuidance: [
      'Thăm vườn thường xuyên, kiểm tra phát hoa từ giai đoạn nhú cựa gà đến trước khi hoa nở rộ (Mục 6.2, Trang 9 QĐ 115 SOFRI).',
      'Khuyến cáo canh tác an toàn sinh thái: Hạn chế phun xịt các loại hóa chất có phổ tác động rộng trong thời kỳ hoa đang nở rộ để bảo vệ đàn ong mật và côn trùng thụ phấn tự nhiên trong vườn xoài.',
      'Chính sách nền tảng MEKAGREEN: Nền tảng không hướng dẫn tự pha chế hoặc kê đơn thuốc thương phẩm. Nhà nông liên hệ cán bộ khuyến nông hoặc trạm BVTV địa phương để được tư vấn xử lý theo nguyên tắc 4 đúng khi mật số rầy vượt ngưỡng gây hại kinh tế (QĐ 115 SOFRI có hướng dẫn các nhóm hoạt chất đặc trị được đăng ký khi cần thiết).',
    ],
    sourceIds: ['src-sofri-general-mango', 'src-sofri-pest-research'],
    status: 'source_checked',
    updatedAt: '2026-11-11T14:35:00Z',
  },
]
