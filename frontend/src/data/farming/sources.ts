import type { KnowledgeSource } from '../../features/farming/types'

/**
 * Knowledge sources repository for MEKAGREEN Farming Solutions.
 *
 * Scope Lock: SOUTHERN_VIETNAM_ONLY (Đồng bằng sông Cửu Long & Đông Nam Bộ).
 *
 * All records strictly verified against direct document URLs and ministerial decisions.
 * Status: SOURCE_CHECKED (Matched directly against official institutional publications).
 */
export const KNOWLEDGE_SOURCES: KnowledgeSource[] = [
  {
    id: 'src-sofri-general-mango',
    title: 'Quy trình kỹ thuật thâm canh tổng hợp cây xoài cho các tỉnh Nam bộ',
    authorOrganization: 'Viện Cây ăn quả miền Nam (SOFRI) — Nhóm tác giả: ThS. Đoàn Thị Cẩm Hồng, TS. Võ Hữu Thoại và cộng sự',
    publisher: 'Cục Trồng trọt — Bộ Nông nghiệp & Phát triển Nông thôn',
    legalDecisionNo: 'Quyết định số 115/QĐ-TT-VPPN ngày 20/03/2023',
    url: 'https://sofri.org.vn/vi/tin-tuc/khoa-hoc-cong-nghe/quy-trinh-ky-thuat-tham-canh-tong-hop-cay-xoai-cho-cac-tinh-nam-bo-745.html?download=2&id=0',
    accessedAt: '2026-11-10T07:05:21Z',
    scope: 'Áp dụng cho các vùng trồng xoài tại các tỉnh, thành Nam Bộ (Đồng bằng sông Cửu Long và Đông Nam Bộ) — [SOUTHERN_SCOPE_CONFIRMED]',
    supportedTopics: [
      'Đất trồng phù sa, đất đỏ, đất xám; đất tơi xốp, thịt pha cát hay thịt nhẹ; pH đất: 5,0 - 6,5 (Mục 1, Trang 3)',
      'Thiết kế liếp mương ĐBSCL: liếp rộng 5 - 8 m, mương rộng 1,5 - 3,0 m, sâu 1,0 - 1,5 m; đắp mô đường kính 1,0 - 1,4 m, chiều cao 0,4 - 0,6 m (Mục 2.1.a, Trang 3)',
      'Thiết kế hố trồng vùng Đông Nam Bộ (đất cao ráo thoát nước tốt): kích thước 1 m x 1 m x 0,8 m; bón lót phân chuồng hoai mục/hữu cơ vi sinh + lân + vôi trước 2 - 4 tuần (Mục 2.1.b, Trang 3)',
      'Giống chủ lực Nam Bộ: Xoài Cát Hòa Lộc, Xoài Cát Chu (Mục 3, Trang 3)',
      'Nguồn nước tưới ngọt; đê bao ngăn lũ giữ mực nước mương cách mặt liếp ít nhất 0,6 m; đê ngăn mặn trữ nước mùa khô; hệ thống tưới tiết kiệm (Mục 5.1.6, Trang 4-5)',
      'Tỉa cành tạo tán sau thu hoạch và bón vôi nông nghiệp điều chỉnh pH đất đạt 5,0 - 6,5 (Mục 5.2.1, Trang 5)',
      'Biện pháp canh tác phòng ngừa bệnh thán thư: cắt tỉa cành thông thoáng sau thu hoạch, thu gom tiêu hủy tàn dư bệnh, bón phân hữu cơ kết hợp nấm đối kháng Trichoderma (Mục 6.1, Trang 8)',
      'Ghi nhận sinh học: Nấm trắng Beauveria bassiana có hiệu quả ký sinh tự nhiên trên rầy bông xoài (Mục 6.2, Trang 9)',
      'Quản lý rầy bông xoài (Idioscopus spp.): bảo vệ thiên địch ăn mồi tự nhiên gồm bọ cánh lưới Chrysoperla sp., Suarius sp., bọ rùa chữ nhân, bọ rùa sáu vệt, bọ rùa đỏ và bọ xít ăn mồi (Mục 6.2, Trang 9)',
      'Kỹ thuật bao quả bằng bao chuyên dụng thời điểm 30 - 40 ngày sau đậu quả ngừa sâu đục quả và ruồi đục quả (Mục 6.3, Trang 10)',
      'Thu hoạch theo chu kỳ: Xoài Cát Chu (75 - 80 ngày sau nở hoa), Xoài Cát Hòa Lộc (80 - 85 ngày); cắt cuống dài 5 - 10 cm tránh chảy mủ đen vỏ (Mục 7, Trang 11)',
    ],
    unsupportedTopics: [
      'Đơn thuốc bảo vệ thực vật thương mại cụ thể hoặc tên biệt dược độc quyền trên nền tảng số',
      'Liều lượng hóa chất kích thích ra hoa trái vụ tự chế ngoài hướng dẫn chuyên môn',
      'Cam kết năng suất cố định cho mọi chân đất hoặc mọi mùa vụ',
    ],
  },
  {
    id: 'src-naec-plant-protection',
    title: 'Bản tin Khuyến nông & Phát triển Nông thôn, Số chuyên đề 03/2023',
    authorOrganization: 'Trung tâm Khuyến nông Quốc gia — Bộ Nông nghiệp & Phát triển Nông thôn',
    publisher: 'Bộ Nông nghiệp & Phát triển Nông thôn',
    url: 'https://khuyennongvn.gov.vn/data/documents/0/2023/09/05/hangweb/so-3.pdf',
    accessedAt: '2026-11-10T07:07:03Z',
    scope: 'Trang 14-15: Mô hình nhật ký canh tác & xoài VietGAP tại Cao Lãnh, Đồng Tháp [SOUTHERN_SCOPE_CONFIRMED]; Trang 18-19: Hướng dẫn kỹ thuật trồng xoài tại vùng Trung du, miền núi phía Bắc [OUT_OF_SCOPE đối với khuyến nghị nông học Nam Bộ]',
    supportedTopics: [
      'Thực tiễn ghi chép sổ nhật ký nông hộ và liên kết tiêu thụ xoài VietGAP tại Cao Lãnh, Đồng Tháp (Trang 14-15)',
      'Nguyên tắc vệ sinh tàn dư vườn và tỉa cành tạo tán thông thoáng tán cây để giảm độ ẩm nấm bệnh phát sinh',
    ],
    unsupportedTopics: [
      'Khuyến nghị mùa vụ, giống và kỹ thuật trồng xoài tại vùng Trung du và miền núi phía Bắc (không áp dụng cho vùng Nam Bộ)',
      'Khuyến nghị thương mại hoặc kê đơn hoạt chất hóa học trên ứng dụng',
    ],
  },
  {
    id: 'src-sofri-pest-research',
    title: 'Tài liệu hướng dẫn điều tra và quản lý dịch hại tổng hợp trên xoài Nam Bộ',
    authorOrganization: 'Viện Cây ăn quả miền Nam (SOFRI)',
    publisher: 'Bộ Nông nghiệp & Phát triển Nông thôn',
    url: 'https://sofri.org.vn/vi/tin-tuc/khoa-hoc-cong-nghe/quy-trinh-ky-thuat-tham-canh-tong-hop-cay-xoai-cho-cac-tinh-nam-bo-745.html',
    accessedAt: '2026-11-10T07:05:21Z',
    scope: 'Nội dung tích hợp trong Quy trình kỹ thuật QĐ 115/QĐ-TT-VPPN cho các tỉnh Nam Bộ — [SOUTHERN_SCOPE_CONFIRMED]',
    supportedTopics: [
      'Hai loài rầy bông gây hại chính trên xoài: Idioscopus niveosparsus và Idioscopus clypealis (QĐ 115, Trang 9)',
      'Tập tính chích hút phát hoa và chồi non làm khô chùm hoa, bài tiết mật ngọt làm phát sinh nấm bồ hóng Capnodium sp. (QĐ 115, Trang 9)',
      'Nhóm thiên địch tự nhiên trong vườn xoài: bọ cánh lưới Chrysoperla sp., Suarius sp., bọ rùa chữ nhân, bọ rùa sáu vệt, bọ rùa đỏ, bọ xít ăn mồi và nấm trắng Beauveria bassiana (QĐ 115, Trang 9)',
    ],
    unsupportedTopics: [
      'Khẳng định tài liệu SOFRI cấm thuốc BVTV (SOFRI có liệt kê hoạt chất cho phép; việc không đưa thuốc hóa học lên ứng dụng là Chính sách nội dung riêng của MEKAGREEN)',
      'Kê đơn thuốc thương phẩm trực tiếp trên ứng dụng',
    ],
  },
]
