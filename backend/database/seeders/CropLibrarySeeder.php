<?php

namespace Database\Seeders;

use App\Models\Crop;
use App\Models\CropCategory;
use App\Models\CropGrowthStage;
use App\Models\KnowledgeSource;
use Illuminate\Database\Seeder;

/**
 * Idempotent foundational Crop Library seeder for Southern Vietnam.
 *
 * GROUNDED CONTENT POLICY:
 * - Seeds 6 Southern Vietnam crop categories and 3 priority crops backed by official MARD / SOFRI / CLRRI documents:
 *   1) Xoài — QĐ 115/QĐ-TT-VPPN ngày 20/03/2023 (Cục Trồng trọt & Viện Cây ăn quả miền Nam - SOFRI) & NAEC 03/2023.
 *   2) Sầu riêng — QĐ 116/QĐ-TT-VPPN ngày 20/03/2023 (SOFRI / Cục Trồng trọt) & QĐ 362/QĐ-TT-CCN ngày 09/10/2023.
 *   3) Lúa nước — QĐ 145/QĐ-TT-CLT ngày 27/03/2024 (Cục Trồng trọt — Quy trình sản xuất lúa chất lượng cao và phát thải thấp vùng ĐBSCL).
 * - Zero invented pesticide prescriptions or ungrounded numeric dosages.
 * - Other ~49 Southern reference crops remain "Đang cập nhật" on /farming-solutions until official source documents are curated.
 */
class CropLibrarySeeder extends Seeder
{
    public function run(): void
    {
        $categories = [
            [
                'key' => 'fruit',
                'name' => 'Cây ăn trái',
                'slug' => 'cay-an-trai',
                'description' => 'Các loại cây ăn quả nhiệt đới chủ lực tại Nam Bộ như xoài, sầu riêng, cam, bưởi.',
                'icon_name' => 'Apple',
                'display_order' => 1,
            ],
            [
                'key' => 'vegetable',
                'name' => 'Rau màu',
                'slug' => 'rau-mau',
                'description' => 'Các loại rau ăn lá, rau ăn quả và rau củ canh tác thương phẩm.',
                'icon_name' => 'Carrot',
                'display_order' => 2,
            ],
            [
                'key' => 'food_crop',
                'name' => 'Cây lương thực',
                'slug' => 'cay-luong-thuc',
                'description' => 'Cây trồng cung cấp tinh bột chủ đạo như lúa nước, bắp/ngô, khoai lang.',
                'icon_name' => 'Wheat',
                'display_order' => 3,
            ],
            [
                'key' => 'industrial',
                'name' => 'Cây công nghiệp',
                'slug' => 'cay-cong-nghiep',
                'description' => 'Cây công nghiệp ngắn ngày và dài ngày như dừa, mía, hồ tiêu, cà phê.',
                'icon_name' => 'Trees',
                'display_order' => 4,
            ],
            [
                'key' => 'legume',
                'name' => 'Cây họ đậu',
                'slug' => 'cay-ho-dau',
                'description' => 'Các loại đậu đỗ luân canh, cải tạo độ màu mỡ của đất.',
                'icon_name' => 'Sprout',
                'display_order' => 5,
            ],
            [
                'key' => 'flower_ornamental',
                'name' => 'Hoa và cây cảnh',
                'slug' => 'hoa-va-cay-canh',
                'description' => 'Hoa kiểng, cây cảnh phục vụ thị trường đô thị và lễ tết.',
                'icon_name' => 'Flower2',
                'display_order' => 6,
            ],
        ];

        $categoryByKey = [];
        foreach ($categories as $catData) {
            $categoryByKey[$catData['key']] = CropCategory::firstOrCreate(
                ['key' => $catData['key']],
                $catData
            );
        }

        $verifiedTimestamp = now();

        // ====================================================================
        // OFFICIAL SOURCES — XOÀI (QĐ 115/QĐ-TT-VPPN + NAEC 03/2023)
        // ====================================================================
        $sofriMangoSource = KnowledgeSource::firstOrCreate(
            ['code' => 'src-sofri-general-mango'],
            [
                'title' => 'Quy trình kỹ thuật thâm canh tổng hợp cây xoài cho các tỉnh Nam bộ',
                'author_organization' => 'Viện Cây ăn quả miền Nam (SOFRI) — ThS. Đoàn Thị Cẩm Hồng, TS. Võ Hữu Thoại và cộng sự',
                'publisher' => 'Cục Trồng trọt — Bộ Nông nghiệp & Phát triển Nông thôn',
                'legal_decision_no' => 'Quyết định số 115/QĐ-TT-VPPN ngày 20/03/2023',
                'url' => 'https://sofri.org.vn/vi/tin-tuc/khoa-hoc-cong-nghe/quy-trinh-ky-thuat-tham-canh-tong-hop-cay-xoai-cho-cac-tinh-nam-bo-745.html?download=2&id=0',
                'accessed_at' => '2026-11-10',
                'scope' => 'SOUTHERN_VIETNAM_ONLY',
                'supported_topics' => [
                    'Đất trồng phù sa, đất đỏ, đất xám; đất tơi xốp, thịt pha cát hay thịt nhẹ; pH đất: 5,0 - 6,5 (Mục 1, Trang 3)',
                    'Thiết kế liếp mương ĐBSCL: liếp rộng 5 - 8 m, mương rộng 1,5 - 3,0 m, sâu 1,0 - 1,5 m; đắp mô đường kính 1,0 - 1,4 m, chiều cao 0,4 - 0,6 m (Mục 2.1.a, Trang 3)',
                    'Thiết kế hố trồng vùng Đông Nam Bộ (đất cao ráo thoát nước tốt): kích thước 1 m x 1 m x 0,8 m; bón lót phân chuồng hoai mục/hữu cơ vi sinh + lân + vôi trước 2 - 4 tuần (Mục 2.1.b, Trang 3)',
                    'Nguồn nước tưới ngọt; đê bao ngăn lũ giữ mực nước mương cách mặt liếp ít nhất 0,6 m; đê ngăn mặn trữ nước mùa khô (Mục 5.1.6, Trang 4-5)',
                    'Tỉa cành tạo tán sau thu hoạch và bón vôi nông nghiệp điều chỉnh pH đất đạt 5,0 - 6,5 (Mục 5.2.1, Trang 5)',
                    'Kỹ thuật bao quả bằng bao chuyên dụng thời điểm 30 - 40 ngày sau đậu quả ngừa sâu đục quả và ruồi đục quả (Mục 6.3, Trang 10)',
                    'Thu hoạch theo chu kỳ: Xoài Cát Chu (75 - 80 ngày sau nở hoa), Xoài Cát Hòa Lộc (80 - 85 ngày); cắt cuống dài 5 - 10 cm (Mục 7, Trang 11)',
                ],
                'unsupported_topics' => [
                    'Đơn thuốc bảo vệ thực vật thương mại cụ thể hoặc tên biệt dược độc quyền trên nền tảng số',
                    'Cam kết năng suất cố định cho mọi chân đất hoặc mọi mùa vụ',
                ],
            ]
        );

        $naecSource = KnowledgeSource::firstOrCreate(
            ['code' => 'src-naec-plant-protection'],
            [
                'title' => 'Bản tin Khuyến nông & Phát triển Nông thôn, Số chuyên đề 03/2023',
                'author_organization' => 'Trung tâm Khuyến nông Quốc gia — Bộ Nông nghiệp & Phát triển Nông thôn',
                'publisher' => 'Bộ Nông nghiệp & Phát triển Nông thôn',
                'legal_decision_no' => null,
                'url' => 'https://khuyennongvn.gov.vn/data/documents/0/2023/09/05/hangweb/so-3.pdf',
                'accessed_at' => '2026-11-10',
                'scope' => 'SOUTHERN_VIETNAM_ONLY',
                'supported_topics' => [
                    'Thực tiễn ghi chép sổ nhật ký nông hộ và liên kết tiêu thụ xoài VietGAP tại Cao Lãnh, Đồng Tháp (Trang 14-15)',
                    'Nguyên tắc vệ sinh tàn dư vườn và tỉa cành tạo tán thông thoáng để giảm ẩm độ nấm bệnh',
                ],
                'unsupported_topics' => [
                    'Khuyến nghị mùa vụ và giống tại vùng Trung du, miền núi phía Bắc (ngoài phạm vi Nam Bộ)',
                ],
            ]
        );

        $sofriPestSource = KnowledgeSource::firstOrCreate(
            ['code' => 'src-sofri-pest-research'],
            [
                'title' => 'Tài liệu hướng dẫn điều tra và quản lý dịch hại tổng hợp trên xoài Nam Bộ',
                'author_organization' => 'Viện Cây ăn quả miền Nam (SOFRI)',
                'publisher' => 'Bộ Nông nghiệp & Phát triển Nông thôn',
                'legal_decision_no' => 'Quyết định số 115/QĐ-TT-VPPN ngày 20/03/2023',
                'url' => 'https://sofri.org.vn/vi/tin-tuc/khoa-hoc-cong-nghe/quy-trinh-ky-thuat-tham-canh-tong-hop-cay-xoai-cho-cac-tinh-nam-bo-745.html',
                'accessed_at' => '2026-11-10',
                'scope' => 'SOUTHERN_VIETNAM_ONLY',
                'supported_topics' => [
                    'Hai loài rầy bông gây hại chính trên xoài: Idioscopus niveosparsus và Idioscopus clypealis (QĐ 115, Trang 9)',
                    'Nhóm thiên địch tự nhiên trong vườn xoài: bọ cánh lưới, bọ rùa, bọ xít ăn mồi và nấm trắng Beauveria bassiana (QĐ 115, Trang 9)',
                ],
                'unsupported_topics' => [
                    'Kê đơn thuốc bảo vệ thực vật thương phẩm trực tiếp trên ứng dụng',
                ],
            ]
        );

        // ====================================================================
        // OFFICIAL SOURCES — SẦU RIÊNG (QĐ 116/QĐ-TT-VPPN + QĐ 362/QĐ-TT-CCN)
        // ====================================================================
        $sofriDurianSource = KnowledgeSource::firstOrCreate(
            ['code' => 'src-sofri-durian-116'],
            [
                'title' => 'Quy trình kỹ thuật thâm canh tổng hợp cây sầu riêng cho các tỉnh Nam Bộ',
                'author_organization' => 'Viện Cây ăn quả miền Nam (SOFRI) — TS. Võ Hữu Thoại, TS. Trần Thị Mỹ Hạnh và cộng sự',
                'publisher' => 'Cục Trồng trọt — Bộ Nông nghiệp & Phát triển Nông thôn',
                'legal_decision_no' => 'Quyết định số 116/QĐ-TT-VPPN ngày 20/03/2023',
                'url' => 'https://sofri.org.vn/vi/quy-trinh-khoa-hoc-cong-nghe/quy-trinh-ky-thuat-tham-canh-tong-hop-cay-sau-rieng-cho-cac-tinh-nam-bo.html',
                'accessed_at' => '2026-11-29',
                'scope' => 'SOUTHERN_VIETNAM_ONLY',
                'supported_topics' => [
                    'Đất trồng thoát nước tốt, độ pH thích hợp khoảng 5,5 - 6,5; nhạy cảm với đất phèn chua và ngập úng',
                    'Thiết kế mương liếp vùng ĐBSCL: đào mương rộng 1,5 - 3,0 m, sâu 1,0 - 1,2 m, lên liếp và đắp mô cao 50 - 80 cm chống ngập úng cổ rễ',
                    'Hệ thống đê bao kín kết hợp mương vườn để tiêu thoát nước mùa mưa và ngăn xâm nhập mặn, trữ nước ngọt mùa khô',
                    'Bón vôi nâng pH kết hợp phân hữu cơ hoai mục và chế phẩm sinh học Trichoderma hỗ trợ phòng bệnh thối rễ, xì mủ',
                ],
                'unsupported_topics' => [
                    'Kê đơn thuốc bảo vệ thực vật thương phẩm hoặc liều lượng hóa chất xử lý ra hoa cụ thể trên ứng dụng',
                    'Cam kết năng suất cố định cho từng vườn hoặc từng giống',
                ],
            ]
        );

        $mardDurianPruningSource = KnowledgeSource::firstOrCreate(
            ['code' => 'src-mard-durian-362'],
            [
                'title' => 'Quy trình tạm thời kỹ thuật cắt tỉa hoa, quả và thu hoạch sầu riêng',
                'author_organization' => 'Cục Trồng trọt — Bộ Nông nghiệp & Phát triển Nông thôn',
                'publisher' => 'Cục Trồng trọt — Bộ Nông nghiệp & Phát triển Nông thôn',
                'legal_decision_no' => 'Quyết định số 362/QĐ-TT-CCN ngày 09/10/2023',
                'url' => 'https://chicucttbvtvhcm.gov.vn/trong-trot/quyet-dinh-ban-hanh-quy-trinh-tam-thoi-ky-thuat-cat-tia-hoa-qua-va-thu-hoach-sau-rieng-1601.html',
                'accessed_at' => '2026-12-01',
                'scope' => 'SOUTHERN_VIETNAM_ONLY',
                'supported_topics' => [
                    'Nguyên tắc tỉa hoa và tỉa trái chọn lọc giúp cây phân bổ dinh dưỡng cân đối, giữ dáng trái đồng đều',
                    'Thu hoạch đúng độ chín sinh lý, tránh hái non làm giảm chất lượng cơm sầu riêng',
                ],
                'unsupported_topics' => [
                    'Hướng dẫn sử dụng hóa chất nhúng/ép chín trái ngoài quy định an toàn thực phẩm',
                ],
            ]
        );

        // ====================================================================
        // OFFICIAL SOURCES — LÚA NƯỚC ĐBSCL (QĐ 145/QĐ-TT-CLT)
        // ====================================================================
        $mardRiceSource = KnowledgeSource::firstOrCreate(
            ['code' => 'src-mard-rice-145'],
            [
                'title' => 'Quy trình kỹ thuật sản xuất lúa chất lượng cao và phát thải thấp vùng Đồng bằng sông Cửu Long',
                'author_organization' => 'Cục Trồng trọt phối hợp Viện Nghiên cứu Lúa gạo Quốc tế (IRRI) và các viện nghiên cứu ĐBSCL',
                'publisher' => 'Cục Trồng trọt — Bộ Nông nghiệp & Phát triển Nông thôn',
                'legal_decision_no' => 'Quyết định số 145/QĐ-TT-CLT ngày 27/03/2024',
                'url' => 'https://kmhub.trvc.vn/tai-lieu/quy-trinh-san-xuat-lua-chat-luong-cao-va-phat-thai-thap-tai-dbscl/',
                'accessed_at' => '2026-12-01',
                'scope' => 'SOUTHERN_VIETNAM_ONLY',
                'supported_topics' => [
                    'Gói kỹ thuật 1 phải 5 giảm: dùng giống xác nhận; giảm lượng giống gieo sạ (sạ hàng/sạ cụm/drone), giảm phân đạm, giảm thuốc BVTV, giảm nước tưới và giảm thất thoát sau thu hoạch',
                    'Làm đất và san phẳng mặt ruộng (chênh lệch dưới 5 cm, ưu tiên san phẳng laser); cày phơi ải định kỳ',
                    'Quản lý nước ngập - khô xen kẽ (AWD) với các đợt rút nước giữa vụ giúp rễ ăn sâu, cứng cây và giảm phát thải khí mê-tan',
                    'Thu hoạch bằng máy gặt đập liên hợp khi lúa chín 85 - 90%, sấy kịp thời trong 24 giờ về ẩm độ an toàn (~14%)',
                    'Quản lý rơm rạ tuần hoàn: thu gom rơm ra khỏi ruộng hoặc vùi kết hợp chế phẩm phân hủy, không đốt rơm rạ tại ruộng',
                ],
                'unsupported_topics' => [
                    'Kê đơn thuốc trừ sâu, trừ bệnh thương phẩm cụ thể theo từng đợt dịch',
                ],
            ]
        );

        // ====================================================================
        // 1. XOÀI — Verified & Published from QĐ 115/QĐ-TT-VPPN
        // ====================================================================
        $xoai = Crop::firstOrCreate(
            ['slug' => 'xoai'],
            [
                'code' => 'crop-xoai',
                'common_name' => 'Xoài',
                'scientific_name' => 'Mangifera indica L.',
                'category_id' => $categoryByKey['fruit']->id,
                'short_description' => 'Cây ăn quả thân gỗ nhiệt đới lâu năm, canh tác tập trung tại vùng Đồng bằng sông Cửu Long (Đồng Tháp, Tiền Giang, An Giang, Vĩnh Long) và Đông Nam Bộ (Đồng Nai, Bình Phước, Tây Ninh).',
                'soil_requirements' => 'Phù hợp với loại đất phù sa, đất đỏ, đất xám; đất có thành phần cơ giới tơi xốp, đất thịt pha cát hay thịt nhẹ; pH đất thích hợp: 5,0 - 6,5 (Mục 1, Trang 3 QĐ số 115/QĐ-TT-VPPN của Cục Trồng trọt và Viện SOFRI). Tại ĐBSCL: Lên liếp rộng 5 - 8 m, mương rộng 1,5 - 3,0 m, sâu 1,0 - 1,5 m và đắp mô cao 0,4 - 0,6 m, đường kính 1,0 - 1,4 m (Mục 2.1.a, Trang 3). Tại vùng đất cao ráo thoát nước tốt Đông Nam Bộ: Đào hố trồng kích thước 1 m x 1 m x 0,8 m, bón lót phân chuồng hoai mục (10 - 15 kg) hoặc phân hữu cơ vi sinh (2 - 4 kg) kết hợp super lân và vôi trước khi trồng 2 - 4 tuần (Mục 2.1.b, Trang 3).',
                'climate_requirements' => 'Nhiệt độ không khí thích hợp trung bình 25 - 27°C, lượng mưa trung bình 1.400 - 2.000 mm/năm. Sử dụng nguồn nước ngọt để tưới; vùng đất ngập úng mùa lũ ĐBSCL cần đắp đê bao ngăn lũ giữ mực nước ổn định trong mương cách mặt liếp ít nhất 0,6 m (Mục 5.1.6, Trang 4 - 5 QĐ 115); vùng đất có nguy cơ xâm nhập mặn vào mùa khô cần đắp đê ngăn mặn và mở rộng kênh mương trữ nước ngọt.',
                'regional_suitability' => 'Đồng bằng sông Cửu Long & Đông Nam Bộ',
                'authoring_status' => 'verified',
                'reviewed_by' => 'Đối chiếu tài liệu QĐ 115/QĐ-TT-VPPN (SOFRI)',
                'reviewed_at' => $verifiedTimestamp,
                'reviewer_organization' => 'Cục Trồng trọt & Viện SOFRI',
                'is_public' => true,
                'publication_approved_by' => null,
                'publication_approved_at' => $verifiedTimestamp,
                'publication_notes' => 'Tổng hợp trực tiếp từ QĐ số 115/QĐ-TT-VPPN ngày 20/03/2023 và Bản tin Khuyến nông 03/2023.',
            ]
        );

        if ($xoai->growthStages()->count() === 0) {
            $xoaiStages = [
                [
                    'stage_code' => 'stage-xoai-sau-thu-hoach',
                    'stage_name' => 'Sau thu hoạch & Tỉa cành tạo tán',
                    'order_index' => 1,
                    'approximate_duration_days' => '30 - 45 ngày',
                    'description' => 'Tỉa bỏ cành không ra hoa, cành đã thu quả vụ trước, cành giao nhau trong tán, cành vượt và cành mọc sát mặt đất để tạo độ thông thoáng tán cây.',
                    'key_care_tasks' => [
                        'Tỉa bỏ cành vượt, cành vô hiệu và cành mang mầm bệnh cũ sau vụ thu hoạch (Mục 5.2.1, Trang 5 QĐ 115)',
                        'Bón vôi sau khi cắt tỉa cành 1 - 2 ngày (1 - 5 kg/cây tùy độ chua của đất để điều chỉnh pH đạt 5,0 - 6,5) (Mục 5.2.1, Trang 5 QĐ 115)',
                        'Bón phân hữu cơ hoai mục 10 - 30 kg/cây hoặc phân hữu cơ vi sinh 4 - 7 kg/cây kết hợp nấm đối kháng Trichoderma (Mục 5.2.1, Trang 5 & Mục 6.1, Trang 8 QĐ 115)',
                        'Vệ sinh tàn dư cuống quả và lá rụng xung quanh gốc cây đem tiêu hủy để diệt nguồn nấm bệnh lưu tồn (Mục 6.1, Trang 8 QĐ 115)',
                    ],
                    'sensitive_issues' => ['Bệnh thán thư trên xoài'],
                ],
                [
                    'stage_code' => 'stage-xoai-dot-non',
                    'stage_name' => 'Ra đọt non & Phát triển tán lá',
                    'order_index' => 2,
                    'approximate_duration_days' => '40 - 60 ngày',
                    'description' => 'Cây phát đọt non đồng loạt (cơi đọt 1, cơi đọt 2). Chồi non chuyển dần từ màu đồng sang màu xanh nhạt rồi xanh đậm (lá lụa hoàn chỉnh).',
                    'key_care_tasks' => [
                        'Theo dõi mật độ côn trùng chích hút đọt non khi lá còn màu đồng (Mục 6.2, Trang 9 QĐ 115)',
                        'Duy trì giữ cỏ trong vườn mùa khô và cắt khống chế chiều cao cỏ trong mùa mưa (Mục 5.1.5, Trang 4 QĐ 115)',
                        'Tủ gốc giữ ẩm trong mùa khô bằng rơm rạ cách gốc 20 cm để phòng nấm bệnh cổ rễ (Mục 5.1.5, Trang 4 QĐ 115)',
                    ],
                    'sensitive_issues' => ['Rầy bông xoài'],
                ],
                [
                    'stage_code' => 'stage-xoai-ra-hoa',
                    'stage_name' => 'Phân hóa mầm hoa & Trổ bông',
                    'order_index' => 3,
                    'approximate_duration_days' => '20 - 30 ngày',
                    'description' => 'Chùm phát hoa vươn dài và trổ đều. Giai đoạn cực kỳ nhạy cảm với sương ẩm, mưa đêm và rầy chích hút phát hoa.',
                    'key_care_tasks' => [
                        'Chỉ kích thích ra hoa khi trời khô ráo và rút cạn nước trong mương vườn (Mục 5.2.3, Trang 6 QĐ 115)',
                        'Bảo vệ côn trùng thụ phấn tự nhiên (ong mật, ruồi thụ phấn) và thiên địch trong vườn hoa xoài (Mục 6.2, Trang 9 QĐ 115)',
                        'Thăm vườn vào sáng sớm để kiểm tra phát hoa từ giai đoạn nhú cựa gà (Mục 6.2, Trang 9 QĐ 115)',
                    ],
                    'sensitive_issues' => ['Bệnh thán thư trên xoài', 'Rầy bông xoài'],
                ],
                [
                    'stage_code' => 'stage-xoai-dau-trai',
                    'stage_name' => 'Đậu trái & Phát triển quả non',
                    'order_index' => 4,
                    'approximate_duration_days' => '60 - 75 ngày',
                    'description' => 'Sau khi qua đợt rụng sinh lý, quả non phát triển nhanh. Thực hiện tỉa quả và bao trái bảo vệ quả.',
                    'key_care_tasks' => [
                        'Tỉa quả lúc 30 - 35 ngày sau đậu quả: loại bỏ quả bị sâu bệnh, quả dị dạng, quả còi cọc mọc thành chùm (Mục 5.2.4, Trang 7 QĐ 115)',
                        'Bao quả lúc 30 - 40 ngày sau đậu quả bằng bao chuyên dụng để phòng ruồi đục quả và sâu đục quả (Mục 6.3, Trang 10 QĐ 115)',
                        'Duy trì mực nước mương ổn định, tránh ngập úng hoặc dao động nước đột ngột làm rụng quả non (Mục 5.1.6, Trang 5 QĐ 115)',
                    ],
                    'sensitive_issues' => ['Bệnh thán thư trên xoài'],
                ],
                [
                    'stage_code' => 'stage-xoai-thu-hoach',
                    'stage_name' => 'Chín & Thu hoạch',
                    'order_index' => 5,
                    'approximate_duration_days' => '10 - 15 ngày',
                    'description' => 'Thu hoạch khi quả đạt độ chín kỹ thuật: thời gian từ khi nở hoa đến thu hoạch của xoài Cát Chu từ 75 - 80 ngày, xoài Cát Hòa Lộc từ 80 - 85 ngày (Mục 7, Trang 11 QĐ 115).',
                    'key_care_tasks' => [
                        'Thu hoạch lúc sáng sớm hoặc chiều mát, không thu hoạch sau cơn mưa hoặc khi trời có nhiều sương mù (Mục 7, Trang 11 QĐ 115)',
                        'Cắt chừa cuống quả dài từ 5 - 10 cm để tránh nhựa mủ chảy làm dính đen vỏ quả (Mục 7, Trang 11 QĐ 115)',
                        'Quả sau khi hái không để tiếp xúc trực tiếp với đất, xếp vào sọt có lót êm và vận chuyển về nơi sơ chế (Mục 7, Trang 11 QĐ 115)',
                    ],
                    'sensitive_issues' => [],
                ],
            ];

            foreach ($xoaiStages as $stage) {
                CropGrowthStage::create(array_merge(['crop_id' => $xoai->id], $stage));
            }
        }

        $xoai->sources()->syncWithoutDetaching([
            $sofriMangoSource->id,
            $naecSource->id,
            $sofriPestSource->id,
        ]);

        // ====================================================================
        // 2. SẦU RIÊNG — Verified & Published from QĐ 116/QĐ-TT-VPPN & QĐ 362
        // ====================================================================
        $sauRieng = Crop::firstOrCreate(
            ['slug' => 'sau-rieng'],
            [
                'code' => 'crop-sau-rieng',
                'common_name' => 'Sầu riêng',
                'scientific_name' => 'Durio zibethinus',
                'category_id' => $categoryByKey['fruit']->id,
                'short_description' => 'Cây ăn quả đặc sản giá trị kinh tế cao, trồng tập trung tại Đồng bằng sông Cửu Long (Tiền Giang, Bến Tre, Vĩnh Long, Cần Thơ) và Đông Nam Bộ (Đồng Nai, Bình Phước, Tây Ninh). Cây rất nhạy cảm với ngập úng và nhiễm mặn.',
                'soil_requirements' => 'Đất trồng cần tầng canh tác dày, tơi xốp, thoát nước tốt và giàu hữu cơ; độ pH thích hợp khoảng 5,5 - 6,5 (tham chiếu QĐ số 116/QĐ-TT-VPPN của Cục Trồng trọt & Viện SOFRI). Tại vùng thấp trũng ĐBSCL cần đào mương rộng 1,5 - 3,0 m, sâu 1,0 - 1,2 m (tránh đào chạm tầng sinh phèn), lên liếp thoát nước và đắp mô cao 50 - 80 cm, rộng 80 - 100 cm để giữ bộ rễ thông thoáng. Bón vôi nâng pH ở chân đất chua kết hợp phân hữu cơ hoai mục và chế phẩm Trichoderma.',
                'climate_requirements' => 'Thích hợp khí hậu nhiệt đới ẩm Nam Bộ, cần nguồn nước ngọt ổn định để tưới. Vùng ĐBSCL phải có hệ thống đê bao kín kết hợp mương vườn để tiêu thoát nước nhanh trong mùa mưa lũ và ngăn xâm nhập mặn, trữ nước ngọt trong mùa khô; tránh để đọng nước quanh gốc gây ngạt rễ và nấm bệnh cổ rễ.',
                'regional_suitability' => 'Đồng bằng sông Cửu Long & Đông Nam Bộ',
                'authoring_status' => 'verified',
                'reviewed_by' => 'Đối chiếu tài liệu QĐ 116/QĐ-TT-VPPN & QĐ 362/QĐ-TT-CCN',
                'reviewed_at' => $verifiedTimestamp,
                'reviewer_organization' => 'Cục Trồng trọt & Viện SOFRI',
                'is_public' => true,
                'publication_approved_by' => null,
                'publication_approved_at' => $verifiedTimestamp,
                'publication_notes' => 'Tổng hợp các nguyên tắc canh tác cốt lõi từ QĐ 116/QĐ-TT-VPPN ngày 20/03/2023 và QĐ 362/QĐ-TT-CCN ngày 09/10/2023.',
            ]
        );

        if ($sauRieng->growthStages()->count() === 0) {
            $durianStages = [
                [
                    'stage_code' => 'stage-saurieng-phuc-hoi',
                    'stage_name' => 'Phục hồi sau thu hoạch & Vệ sinh vườn',
                    'order_index' => 1,
                    'approximate_duration_days' => 'Theo sức cây từng vườn',
                    'description' => 'Cắt tỉa cành khô, cành sâu bệnh, cành vượt và cải tạo đất sau khi kết thúc vụ thu hoạch để cây phục hồi bộ rễ và khung tán.',
                    'key_care_tasks' => [
                        'Tỉa bỏ cành sâu bệnh, cành khô, cành mọc sát mặt đất và cành đan chéo giúp tán thông thoáng',
                        'Kiểm tra độ pH đất, bón vôi cải tạo đất chua (đưa về ngưỡng 5,5 - 6,5) kết hợp phân hữu cơ hoai mục và chế phẩm sinh học Trichoderma',
                        'Khơi thông mương rãnh thoát nước, không để ứ đọng nước quanh gốc và mô trồng',
                    ],
                    'sensitive_issues' => ['Bệnh thối rễ, xì mủ thân (Phytophthora)'],
                ],
                [
                    'stage_code' => 'stage-saurieng-coi-dot',
                    'stage_name' => 'Ra cơi đọt & Phát triển bộ lá',
                    'order_index' => 2,
                    'approximate_duration_days' => 'Theo chu kỳ cơi đọt',
                    'description' => 'Nuôi bộ lá khỏe, đồng đều qua các đợt cơi đọt làm nền tảng quang hợp trước khi bước vào giai đoạn làm bông.',
                    'key_care_tasks' => [
                        'Theo dõi sâu rầy chích hút đọt non khi lá vừa nhú để giữ bộ lá nguyên vẹn',
                        'Tưới nước ngọt đầy đủ vào mùa khô, giữ ẩm vùng rễ và hạn chế xáo trộn rễ cám trên mặt mô',
                        'Bổ sung dinh dưỡng cân đối theo khuyến cáo kỹ thuật địa phương để cơi đọt ra đồng loạt',
                    ],
                    'sensitive_issues' => ['Rầy phấn, rầy nhảy chích hút đọt non', 'Bệnh cháy lá'],
                ],
                [
                    'stage_code' => 'stage-saurieng-ra-hoa',
                    'stage_name' => 'Phân hóa mầm hoa, Ra hoa & Tỉa hoa',
                    'order_index' => 3,
                    'approximate_duration_days' => 'Theo thời tiết và giống',
                    'description' => 'Quản lý ẩm độ vườn hợp lý khi phân hóa mầm hoa và tỉa bỏ hoa dư thừa, hoa đầu cành để tập trung dinh dưỡng cho chùm hoa khỏe (tham chiếu QĐ 362/QĐ-TT-CCN).',
                    'key_care_tasks' => [
                        'Điều tiết nước mương và theo dõi diễn biến thời tiết, tránh mưa trái mùa gây sốc nước hoặc đi đọt cạnh tranh dinh dưỡng',
                        'Tỉa bỏ chùm hoa mọc quá dày, hoa yếu, hoa ngoài đầu cành và giữ khoảng cách hợp lý giữa các chùm hoa trên cành mang trái',
                        'Theo dõi sâu bệnh hại hoa và bảo vệ điều kiện thụ phấn tự nhiên trong vườn',
                    ],
                    'sensitive_issues' => ['Rụng hoa sinh lý', 'Bệnh thán thư và nấm hại bông'],
                ],
                [
                    'stage_code' => 'stage-saurieng-nuoi-trai-thu-hoach',
                    'stage_name' => 'Đậu trái, Tỉa trái & Thu hoạch',
                    'order_index' => 4,
                    'approximate_duration_days' => 'Theo giống canh tác',
                    'description' => 'Tỉa bỏ trái méo, trái sâu bệnh theo từng đợt và duy trì chế độ tưới tiêu ổn định đến khi trái đạt độ chín thu hoạch (tham chiếu QĐ 362/QĐ-TT-CCN).',
                    'key_care_tasks' => [
                        'Tỉa trái chọn lọc qua các đợt sau đậu trái: loại bỏ trái dị dạng, trái bị sâu bệnh, trái mọc quá dày để giữ dáng trái đồng đều và cân đối sức cây',
                        'Giữ ẩm độ đất ổn định, tránh để vườn khô hạn đột ngột rồi tưới đẫm gây rụng trái hoặc nứt trái',
                        'Thu hoạch đúng độ chín kỹ thuật theo từng giống, không thu hoạch trái non và tránh làm dập gai, gãy cuống trong quá trình vận chuyển',
                    ],
                    'sensitive_issues' => ['Sâu đục trái', 'Bệnh thối trái do nấm Phytophthora'],
                ],
            ];

            foreach ($durianStages as $stage) {
                CropGrowthStage::create(array_merge(['crop_id' => $sauRieng->id], $stage));
            }
        }

        $sauRieng->sources()->syncWithoutDetaching([
            $sofriDurianSource->id,
            $mardDurianPruningSource->id,
        ]);

        // ====================================================================
        // 3. LÚA NƯỚC — Verified & Published from QĐ 145/QĐ-TT-CLT (ĐBSCL)
        // ====================================================================
        $luaNuoc = Crop::firstOrCreate(
            ['slug' => 'lua-nuoc'],
            [
                'code' => 'crop-lua-nuoc',
                'common_name' => 'Lúa nước',
                'scientific_name' => 'Oryza sativa L.',
                'category_id' => $categoryByKey['food_crop']->id,
                'short_description' => 'Cây lương thực chủ lực vùng Đồng bằng sông Cửu Long, áp dụng gói kỹ thuật "1 phải 5 giảm" và Quy trình kỹ thuật sản xuất lúa chất lượng cao, phát thải thấp theo Quyết định số 145/QĐ-TT-CLT ngày 27/03/2024 của Cục Trồng trọt.',
                'soil_requirements' => 'Đất phù sa ngọt ven sông Tiền, sông Hậu hoặc đất phù sa đã cải tạo thau chua rửa mặn. Theo QĐ 145/QĐ-TT-CLT: mặt ruộng cần được làm đất kỹ và san phẳng (độ chênh lệch mặt ruộng dưới 5 cm, ưu tiên san phẳng bằng tia laser) để chủ động tưới tiêu; định kỳ cày lật đất và phơi ải (thường sau vụ Đông Xuân) nhằm cắt đứt nguồn sâu bệnh lưu trú và cải thiện cấu trúc đất.',
                'climate_requirements' => 'Phù hợp khí hậu nhiệt đới gió mùa ĐBSCL có hệ thống thủy lợi chủ động tưới tiêu. Áp dụng kỹ thuật tưới ngập - khô xen kẽ (AWD) trong giai đoạn sinh trưởng nhằm tiết kiệm nước, giúp rễ ăn sâu cứng cây và giảm phát thải khí nhà kính; chủ động lịch thời vụ né rầy và phòng tránh xâm nhập mặn vùng ven biển.',
                'regional_suitability' => 'Đồng bằng sông Cửu Long',
                'authoring_status' => 'verified',
                'reviewed_by' => 'Đối chiếu tài liệu QĐ 145/QĐ-TT-CLT (Cục Trồng trọt)',
                'reviewed_at' => $verifiedTimestamp,
                'reviewer_organization' => 'Cục Trồng trọt — Bộ NN&PTNT',
                'is_public' => true,
                'publication_approved_by' => null,
                'publication_approved_at' => $verifiedTimestamp,
                'publication_notes' => 'Tổng hợp khung kỹ thuật canh tác từ QĐ số 145/QĐ-TT-CLT ngày 27/03/2024 (Quy trình sản xuất lúa chất lượng cao và phát thải thấp vùng ĐBSCL).',
            ]
        );

        if ($luaNuoc->growthStages()->count() === 0) {
            $riceStages = [
                [
                    'stage_code' => 'stage-lua-lam-dat-gieo-sa',
                    'stage_name' => 'Chuẩn bị đất & Gieo sạ đồng loạt',
                    'order_index' => 1,
                    'approximate_duration_days' => 'Trước sạ - 10 ngày sau sạ',
                    'description' => 'San phẳng mặt ruộng, tháo cạn nước trước sạ và sử dụng giống xác nhận theo lịch né rầy của địa phương (QĐ 145/QĐ-TT-CLT).',
                    'key_care_tasks' => [
                        'Làm đất và san phẳng mặt ruộng (chênh lệch không quá 5 cm) để tiết kiệm nước và quản lý cỏ dại đồng đều',
                        'Tháo cạn nước mặt ruộng trước khi gieo sạ khoảng 6 - 12 giờ',
                        'Sử dụng giống lúa xác nhận sạch bệnh, gieo sạ đồng loạt theo lịch né rầy bằng máy sạ hàng, sạ cụm hoặc thiết bị bay với lượng giống giảm theo khuyến cáo (khoảng 70 - 80 kg/ha)',
                    ],
                    'sensitive_issues' => ['Ốc bươu vàng', 'Cỏ dại đầu vụ'],
                ],
                [
                    'stage_code' => 'stage-lua-de-nhanh',
                    'stage_name' => 'Đẻ nhánh & Quản lý nước ướt - khô xen kẽ (AWD)',
                    'order_index' => 2,
                    'approximate_duration_days' => '15 - 40 ngày sau sạ',
                    'description' => 'Áp dụng kỹ thuật tưới ngập - khô xen kẽ và bón phân cân đối giúp lúa đẻ nhánh hữu hiệu, bộ rễ khỏe và giảm phát thải khí mê-tan.',
                    'key_care_tasks' => [
                        'Áp dụng tưới ngập - khô xen kẽ (AWD), thực hiện các đợt rút nước phơi ruộng giữa vụ (quan sát mực nước qua ống đo cách mặt ruộng khoảng 15 - 20 cm trước khi cấp nước lại)',
                        'Bón phân cân đối N-P-K đúng giai đoạn, tránh bón dư phân đạm làm lá rậm rạp dễ phát sinh sâu bệnh và đổ ngã',
                        'Thăm đồng thường xuyên theo nguyên tắc quản lý dịch hại tổng hợp (IPM), bảo vệ thiên địch tự nhiên trên bờ ruộng',
                    ],
                    'sensitive_issues' => ['Rầy nâu', 'Bệnh đạo ôn lá', 'Sâu cuốn lá nhỏ'],
                ],
                [
                    'stage_code' => 'stage-lua-lam-dong-tro-bong',
                    'stage_name' => 'Làm đòng & Trỗ bông',
                    'order_index' => 3,
                    'approximate_duration_days' => '45 - 75 ngày sau sạ',
                    'description' => 'Giai đoạn quyết định số hạt trên bông và tỷ lệ hạt chắc; cần duy trì lớp nước nông ổn định và bảo vệ bông lúa.',
                    'key_care_tasks' => [
                        'Duy trì lớp nước xăm xắp nông trên mặt ruộng trong giai đoạn lúa làm đòng và trỗ bông, tránh để ruộng khô nứt ảnh hưởng tỷ lệ hạt chắc',
                        'Bón phân đón đòng cân đối theo tình trạng sinh trưởng thực tế của ruộng lúa',
                        'Theo dõi sát bệnh đạo ôn cổ bông, lem lép hạt và rầy nâu; chỉ xử lý khi dịch hại vượt ngưỡng phòng trừ theo khuyến cáo cơ quan bảo vệ thực vật địa phương',
                    ],
                    'sensitive_issues' => ['Bệnh đạo ôn cổ bông', 'Bệnh lem lép hạt', 'Rầy nâu'],
                ],
                [
                    'stage_code' => 'stage-lua-chin-thu-hoach',
                    'stage_name' => 'Chín, Thu hoạch & Quản lý rơm rạ',
                    'order_index' => 4,
                    'approximate_duration_days' => '75 - 100 ngày sau sạ',
                    'description' => 'Rút nước trước thu hoạch giúp mặt ruộng khô ráo, thu hoạch bằng máy gặt đập liên hợp và xử lý rơm rạ tuần hoàn theo QĐ 145/QĐ-TT-CLT.',
                    'key_care_tasks' => [
                        'Rút cạn nước mặt ruộng trước thu hoạch khoảng 7 - 10 ngày để mặt ruộng khô ráo, hạn chế lầy lún cho máy gặt đập liên hợp',
                        'Thu hoạch khi lúa đạt độ chín 85 - 90%, phơi hoặc sấy kịp thời trong vòng 24 giờ để đạt độ ẩm bảo quản an toàn (~14%)',
                        'Thu gom rơm rạ ra khỏi ruộng (làm nấm, thức ăn chăn nuôi, phân hữu cơ) hoặc vùi rơm kết hợp chế phẩm sinh học; hạn chế tối đa đốt rơm rạ tại đồng',
                    ],
                    'sensitive_issues' => ['Đổ ngã cuối vụ', 'Thất thoát và ẩm mốc sau thu hoạch'],
                ],
            ];

            foreach ($riceStages as $stage) {
                CropGrowthStage::create(array_merge(['crop_id' => $luaNuoc->id], $stage));
            }
        }

        $luaNuoc->sources()->syncWithoutDetaching([
            $mardRiceSource->id,
        ]);
    }
}
