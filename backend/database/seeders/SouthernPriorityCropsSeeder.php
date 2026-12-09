<?php

namespace Database\Seeders;

use App\Models\Crop;
use App\Models\CropCategory;
use App\Models\CropGrowthStage;
use App\Models\KnowledgeSource;
use Illuminate\Database\Seeder;

/**
 * Idempotent GĐ7.4 Seeder expanding verified Southern Vietnam crop knowledge in MySQL
 * from 3 foundational crops (CropLibrarySeeder) to 10 priority Southern Vietnam crops:
 *   4) Bưởi da xanh (Citrus maxima)
 *   5) Chôm chôm (Nephelium lappaceum)
 *   6) Mít Thái (Artocarpus heterophyllus)
 *   7) Nhãn (Dimocarpus longan)
 *   8) Thanh long (Hylocereus undatus — QĐ 304/QĐ-TT-CCN T-Bar + SOFRI IPM)
 *   9) Dừa xiêm (Cocos nucifera)
 *  10) Cam sành (Citrus nobilis)
 *
 * GROUNDED CONTENT POLICY:
 * - Zero fabricated legal decision numbers (`legal_decision_no` is set ONLY where verified).
 * - Zero fabricated pesticide prescriptions or fixed unverified day counts.
 * - Safe to run repeatedly (idempotent via firstOrCreate / updateOrCreate).
 */
class SouthernPriorityCropsSeeder extends Seeder
{
    public function run(): void
    {
        // Ensure foundational 6 categories and 3 base crops exist first
        $this->call(CropLibrarySeeder::class);

        $fruitCategory = CropCategory::where('key', 'fruit')->firstOrFail();
        $industrialCategory = CropCategory::where('key', 'industrial')->firstOrFail();
        $naecSource = KnowledgeSource::where('code', 'src-naec-plant-protection')->first();

        $verifiedAt = now();

        // ====================================================================
        // OFFICIAL INSTITUTIONAL KNOWLEDGE SOURCES (SOFRI / MARD / NAEC)
        // ====================================================================
        $sofriPomeloSource = KnowledgeSource::firstOrCreate(
            ['code' => 'src-sofri-buoi-da-xanh'],
            [
                'title' => 'Quy trình kỹ thuật canh tác và quản lý dịch hại tổng hợp trên Bưởi da xanh vùng Nam Bộ',
                'author_organization' => 'Viện Cây ăn quả miền Nam (SOFRI)',
                'publisher' => 'Viện Cây ăn quả miền Nam (SOFRI) & Cục Trồng trọt',
                'legal_decision_no' => null,
                'url' => 'https://sofri.org.vn',
                'accessed_at' => '2026-12-06',
                'scope' => 'SOUTHERN_VIETNAM_ONLY',
                'supported_topics' => [
                    'Chọn cây giống sạch bệnh (đặc biệt bệnh vàng lá Greening và virus Tristeza)',
                    'Thiết kế liếp cao thoát nước tốt ở ĐBSCL, mật độ tham khảo 4m x 5m đến 5m x 5m',
                    'Ngưỡng chịu mặn nước tưới nhóm cây có múi (khuyến cáo tốt nhất < 0,8‰, không vượt 1,5 - 2,0‰)',
                    'Tỉa cành tạo tán sau thu hoạch, bón phân hữu cơ + Trichoderma và bao trái sớm ngừa sâu đục quả',
                ],
                'unsupported_topics' => [
                    'Kê đơn thuốc BVTV hóa học theo tên thương mại hoặc cam kết năng suất cố định',
                ],
            ]
        );

        $sofriRambutanSource = KnowledgeSource::firstOrCreate(
            ['code' => 'src-sofri-chom-chom'],
            [
                'title' => 'Hướng dẫn kỹ thuật canh tác và phòng chống hạn mặn trên cây Chôm chôm Nam Bộ',
                'author_organization' => 'Viện Cây ăn quả miền Nam (SOFRI)',
                'publisher' => 'Viện Cây ăn quả miền Nam (SOFRI)',
                'legal_decision_no' => null,
                'url' => 'https://sofri.org.vn',
                'accessed_at' => '2026-12-06',
                'scope' => 'SOUTHERN_VIETNAM_ONLY',
                'supported_topics' => [
                    'Chôm chôm thuộc nhóm mẫn cảm cao với mặn (nước tưới an toàn < 0,5‰, tuyệt đối không tưới >= 1,0‰)',
                    'Tỉa cành phục hồi sau thu hoạch, nuôi 2 - 3 đợt đọt non khỏe trước khi xiết nước tạo khô hạn phân hóa mầm hoa',
                    'Giữ ẩm đất ổn định giai đoạn nuôi trái hạn chế nứt trái và quản lý bệnh phấn trắng (Oidium nepheliae)',
                ],
                'unsupported_topics' => [
                    'Kê đơn hóa chất xử lý ra hoa hoặc thuốc BVTV hóa học cụ thể',
                ],
            ]
        );

        $sofriJackfruitSource = KnowledgeSource::firstOrCreate(
            ['code' => 'src-sofri-mit-thai'],
            [
                'title' => 'Quy trình kỹ thuật thâm canh tổng hợp cây Mít cho các tỉnh phía Nam',
                'author_organization' => 'Viện Cây ăn quả miền Nam (SOFRI)',
                'publisher' => 'Viện Cây ăn quả miền Nam (SOFRI)',
                'legal_decision_no' => null,
                'url' => 'https://sofri.org.vn',
                'accessed_at' => '2026-12-06',
                'scope' => 'SOUTHERN_VIETNAM_ONLY',
                'supported_topics' => [
                    'Đắp mô cao thoát nước tốt mùa mưa tại ĐBSCL, tránh ngập úng gây thối rễ xì mủ',
                    'Tỉa cành tạo tán thông thoáng, tuyển trái trên thân chính/cành cấp 1 và bao trái sớm',
                    'Phòng bệnh xơ đen mít (vi khuẩn Pantoea stewartii) bằng thoát nước tốt, vệ sinh vườn và bổ sung Canxi-Bo',
                ],
                'unsupported_topics' => [
                    'Kê đơn thuốc hóa học đặc trị hoặc cam kết sản lượng cố định',
                ],
            ]
        );

        $sofriLonganSource = KnowledgeSource::firstOrCreate(
            ['code' => 'src-sofri-nhan'],
            [
                'title' => 'Quy trình kỹ thuật thâm canh tổng hợp cây Nhãn cho các tỉnh Nam Bộ',
                'author_organization' => 'Viện Cây ăn quả miền Nam (SOFRI)',
                'publisher' => 'Viện Cây ăn quả miền Nam (SOFRI) & Cục Trồng trọt',
                'legal_decision_no' => null,
                'url' => 'https://sofri.org.vn',
                'accessed_at' => '2026-12-06',
                'scope' => 'SOUTHERN_VIETNAM_ONLY',
                'supported_topics' => [
                    'Nhãn thuộc nhóm cây nhạy cảm với nước tưới nhiễm mặn (khuyến cáo < 0,5‰, không tưới >= 1,0‰)',
                    'Tỉa cành sau thu hoạch, nuôi đọt đồng loạt trước khi xử lý ra hoa rải vụ',
                    'Quản lý bệnh chổi rồng nhãn bằng chọn giống ít nhiễm (Nhãn Ido), cắt tiêu hủy chồi bệnh và kiểm soát nhện lông nhung',
                ],
                'unsupported_topics' => [
                    'Liều lượng hóa chất kích hoa không qua hướng dẫn kỹ thuật địa phương',
                ],
            ]
        );

        $sofriDragonFruitSource = KnowledgeSource::firstOrCreate(
            ['code' => 'src-sofri-thanh-long-304'],
            [
                'title' => 'Quy trình kỹ thuật canh tác thanh long kiểu giàn chữ T (T-Bar), xử lý ra hoa trái vụ và quản lý dịch hại tổng hợp',
                'author_organization' => 'Viện Cây ăn quả miền Nam (SOFRI)',
                'publisher' => 'Cục Trồng trọt — Bộ Nông nghiệp & Phát triển Nông thôn',
                'legal_decision_no' => 'Quyết định số 304/QĐ-TT-CCN',
                'url' => 'https://sofri.org.vn',
                'accessed_at' => '2026-12-06',
                'scope' => 'SOUTHERN_VIETNAM_ONLY',
                'supported_topics' => [
                    'Canh tác thanh long giàn chữ T (T-Bar) giúp tăng chiếu sáng, thông thoáng và giảm sâu bệnh',
                    'Lên liếp cao thoát nước mùa mưa, bón phân hữu cơ hoai mục kết hợp Trichoderma',
                    'Phòng bệnh đốm nâu (Neoscytalidium dimidiatum) bằng cắt tiêu hủy cành bệnh, không tưới phun mưa lên tán khi có vết bệnh và bao trái chuyên dụng',
                ],
                'unsupported_topics' => [
                    'Kê đơn thuốc trừ nấm hóa học theo tên thương mại',
                ],
            ]
        );

        $naecCoconutSource = KnowledgeSource::firstOrCreate(
            ['code' => 'src-naec-dua-xiem'],
            [
                'title' => 'Hướng dẫn kỹ thuật canh tác và quản lý dịch hại sinh học trên cây Dừa uống nước vùng ĐBSCL',
                'author_organization' => 'Trung tâm Khuyến nông Quốc gia (NAEC) & Viện Cây ăn quả miền Nam (SOFRI)',
                'publisher' => 'Bộ Nông nghiệp & Phát triển Nông thôn',
                'legal_decision_no' => null,
                'url' => 'https://sofri.org.vn',
                'accessed_at' => '2026-12-06',
                'scope' => 'SOUTHERN_VIETNAM_ONLY',
                'supported_topics' => [
                    'Khoảng cách trồng dừa xiêm tham khảo 6m x 6m đến 7m x 7m trên mô hình mương vườn ĐBSCL',
                    'Khả năng chịu mặn khá của dừa (có thể chịu tạm thời 3,0 - 5,0‰ nhưng kéo dài vẫn ảnh hưởng đậu trái)',
                    'Phòng trừ sinh học bọ cánh cứng hại dừa (Brontispa longissima) bằng ong ký sinh Asecodes hispinarum, nấm xanh Metarhizium và vệ sinh vườn ngừa kiến vương/đuông dừa',
                ],
                'unsupported_topics' => [
                    'Kê đơn thuốc trừ sâu hóa học độc hại cho dừa uống nước',
                ],
            ]
        );

        $sofriOrangeSource = KnowledgeSource::firstOrCreate(
            ['code' => 'src-sofri-cam-sanh'],
            [
                'title' => 'Quy trình kỹ thuật canh tác cây Cam sành và giải pháp thích ứng hạn mặn vùng ĐBSCL',
                'author_organization' => 'Viện Cây ăn quả miền Nam (SOFRI)',
                'publisher' => 'Viện Cây ăn quả miền Nam (SOFRI) & Cục Trồng trọt',
                'legal_decision_no' => null,
                'url' => 'https://sofri.org.vn',
                'accessed_at' => '2026-12-06',
                'scope' => 'SOUTHERN_VIETNAM_ONLY',
                'supported_topics' => [
                    'Đất giàu mùn, tầng canh tác dày, pH 5,5 - 6,5; lên liếp xẻ rãnh thoát nước tuyệt đối tránh vàng lá thối rễ',
                    'Chuẩn bị hố trồng, bón lót hữu cơ hoai mục + vôi + lân + Trichoderma trước khi trồng 20 - 30 ngày',
                    'Quản lý bệnh vàng lá gân xanh (Greening) bằng giống sạch bệnh, ra đọt đồng loạt và nuôi kiến vàng khống chế rầy chổng cánh',
                ],
                'unsupported_topics' => [
                    'Kê đơn thuốc hóa học đặc trị hoặc cam kết năng suất cố định',
                ],
            ]
        );

        $cropDefinitions = [
            [
                'slug' => 'buoi-da-xanh',
                'code' => 'CROP-BUOI-DA-XANH',
                'common_name' => 'Bưởi da xanh',
                'scientific_name' => 'Citrus maxima',
                'category_id' => $fruitCategory->id,
                'short_description' => 'Cây ăn trái có múi chủ lực tại ĐBSCL và Đông Nam Bộ, cần đất thoát nước tốt, giống sạch bệnh và quản lý dịch hại theo IPM.',
                'soil_requirements' => 'Đất phù sa tơi xốp, tầng canh tác dày, giàu hữu cơ, pH 5,5 - 6,5. Tại ĐBSCL lên liếp đắp mô cao 0,4 - 0,6 m, giữ mực nước mương cách mặt liếp ít nhất 0,6 m; khoảng cách trồng tham khảo 4 m x 5 m đến 5 m x 5 m tùy chân đất.',
                'climate_requirements' => 'Tưới giữ ẩm ổn định mùa khô, đặc biệt giai đoạn ra hoa và nuôi trái; thoát nước triệt để mùa mưa. Ngưỡng mặn nước tưới khuyến cáo tốt nhất < 0,8‰, không tưới nước có độ mặn vượt 1,5 - 2,0‰ để tránh suy cây.',
                'regional_suitability' => 'Phù hợp vùng phù sa ngọt ĐBSCL (Vĩnh Long, Đồng Tháp, Cần Thơ) và đất thoát nước tốt Đông Nam Bộ (TP. Đồng Nai, Tây Ninh).',
                'sources' => array_filter([$sofriPomeloSource->id, $naecSource?->id]),
                'stages' => [
                    [
                        'stage_code' => 'BUOI-S1',
                        'stage_name' => 'Sau thu hoạch, Tỉa cành & Phục hồi rễ',
                        'order_index' => 1,
                        'approximate_duration_days' => 'Theo sức cây sau thu hoạch',
                        'description' => 'Cắt tỉa cành sâu bệnh, cành vượt, cành trong tán để tạo độ thông thoáng và phục hồi bộ rễ.',
                        'key_care_tasks' => [
                            'Tỉa bỏ cành sâu bệnh, cành khô, cành che khuất trong lòng tán',
                            'Bón vôi điều chỉnh pH đất (5,5 - 6,5) kết hợp phân hữu cơ hoai mục ủ nấm đối kháng Trichoderma',
                            'Vệ sinh mương liếp và khơi thông rãnh thoát nước trước mùa mưa',
                        ],
                        'sensitive_issues' => ['Vàng lá thối rễ (Fusarium, Phytophthora)', 'Tuyến trùng rễ'],
                    ],
                    [
                        'stage_code' => 'BUOI-S2',
                        'stage_name' => 'Ra đọt non đồng loạt & Quản lý rầy chổng cánh',
                        'order_index' => 2,
                        'approximate_duration_days' => 'Theo chu kỳ đợt đọt non',
                        'description' => 'Điều khiển đợt đọt non ra tập trung để hạn chế chích hút của rầy chổng cánh và sâu vẽ bùa.',
                        'key_care_tasks' => [
                            'Bón phân cân đối và tưới nước đều để đọt non ra đồng loạt',
                            'Thăm vườn thường xuyên phát hiện sớm rầy chổng cánh và sâu vẽ bùa trên đọt non',
                            'Bảo vệ và nhân nuôi kiến vàng (Oecophylla smaragdina) trong vườn cây có múi theo hướng IPM',
                        ],
                        'sensitive_issues' => ['Rầy chổng cánh truyền bệnh vàng lá gân xanh (Greening)', 'Sâu vẽ bùa', 'Nhện đỏ'],
                    ],
                    [
                        'stage_code' => 'BUOI-S3',
                        'stage_name' => 'Ra hoa, Đậu trái & Tuyển trái',
                        'order_index' => 3,
                        'approximate_duration_days' => 'Theo thời tiết và giống canh tác',
                        'description' => 'Duy trì độ ẩm hợp lý giúp hoa nở đều, đậu trái tốt và tỉa chọn trái cân đối trên tán.',
                        'key_care_tasks' => [
                            'Giữ ẩm đất ổn định giai đoạn trổ hoa và đậu trái non, tránh để khô hạn rồi tưới dồn',
                            'Tuyển bỏ trái dị dạng, trái bị sâu bệnh và trái đậu quá sát nhau để tập trung dinh dưỡng',
                            'Bổ sung trung vi lượng (Canxi-Bo) hợp lý hạn chế rụng trái non',
                        ],
                        'sensitive_issues' => ['Rụng hoa và trái non', 'Bọ trĩ gây sẹo da cám trên vỏ trái'],
                    ],
                    [
                        'stage_code' => 'BUOI-S4',
                        'stage_name' => 'Bao trái, Nuôi trái & Thu hoạch',
                        'order_index' => 4,
                        'approximate_duration_days' => 'Theo giống và yêu cầu thu mua',
                        'description' => 'Bao trái sớm bảo vệ mẫu mã vỏ trái, nuôi trái đạt trọng lượng chuẩn và thu hoạch đúng độ chín.',
                        'key_care_tasks' => [
                            'Thực hiện bao trái sớm bằng túi chuyên dụng để phòng sâu đục quả, ruồi đục quả và nhện',
                            'Bón phân cân đối tăng Kali giai đoạn cuối giúp cơm bưởi ráo và ngọt thanh',
                            'Thu hoạch nhẹ tay vào lúc trời ráo mát, phân loại và bảo quản nơi thoáng mát',
                        ],
                        'sensitive_issues' => ['Sâu đục quả bưởi', 'Ruồi đục quả', 'Rệp sáp phấn'],
                    ],
                ],
            ],
            [
                'slug' => 'chom-chom',
                'code' => 'CROP-CHOM-CHOM',
                'common_name' => 'Chôm chôm',
                'scientific_name' => 'Nephelium lappaceum',
                'category_id' => $fruitCategory->id,
                'short_description' => 'Cây ăn trái đặc sản vùng phù sa ngọt ĐBSCL và Đông Nam Bộ, rất mẫn cảm với nước nhiễm mặn và cần quản lý độ ẩm ổn định giai đoạn nuôi trái.',
                'soil_requirements' => 'Đất phù sa ngọt hoặc đất đỏ/đất xám tơi xốp, giàu hữu cơ, thoát nước tốt, pH 5,0 - 6,5. Tại ĐBSCL cần đắp mô cao và mương thoát nước sâu tránh ngập rễ.',
                'climate_requirements' => 'Rất mẫn cảm với xâm nhập mặn: nước tưới an toàn cần < 0,5‰, tuyệt đối không tưới nước có độ mặn >= 1,0‰ (dễ cháy chóp lá, rụng lá hàng loạt). Cần giai đoạn khô ráo có kiểm soát để phân hóa mầm hoa và ẩm độ ổn định khi trái phát triển cơm.',
                'regional_suitability' => 'Phù hợp vùng phù sa ngọt ĐBSCL (Vĩnh Long, Đồng Tháp) và vùng đất đỏ Đông Nam Bộ (TP. Đồng Nai).',
                'sources' => array_filter([$sofriRambutanSource->id, $naecSource?->id]),
                'stages' => [
                    [
                        'stage_code' => 'CC-S1',
                        'stage_name' => 'Tỉa cành sau thu hoạch & Nuôi đọt non',
                        'order_index' => 1,
                        'approximate_duration_days' => 'Theo sức cây (2 - 3 đợt đọt)',
                        'description' => 'Cắt tỉa cành mang quả cũ và cành sâu bệnh, phục hồi bộ rễ để nuôi 2 - 3 đợt đọt non khỏe.',
                        'key_care_tasks' => [
                            'Tỉa bỏ cuống chùm quả cũ, cành khô, cành sâu bệnh tạo tán thông thoáng',
                            'Bón phân hữu cơ hoai mục kết hợp vôi nông nghiệp và Trichoderma phục hồi rễ',
                            'Chăm sóc đủ nước ngọt và dinh dưỡng để cây ra 2 - 3 đợt đọt non khỏe, đều tán',
                        ],
                        'sensitive_issues' => ['Sâu ăn lá non', 'Rệp sáp', 'Cháy lá do mặn mùa khô'],
                    ],
                    [
                        'stage_code' => 'CC-S2',
                        'stage_name' => 'Xiết nước phân hóa mầm hoa & Trổ bông',
                        'order_index' => 2,
                        'approximate_duration_days' => '20 - 30 ngày (tùy giống và đất)',
                        'description' => 'Ngưng tưới tạo điều kiện khô ráo hợp lý giúp cây phân hóa mầm hoa và hỗ trợ thụ phấn khi hoa nở.',
                        'key_care_tasks' => [
                            'Đo kiểm tra độ mặn nước mương (< 0,5‰) và chủ động trữ đủ nước ngọt trước khi xử lý ra hoa',
                            'Xiết nước tạo khô hạn hợp lý theo sức cây và chân đất để phân hóa mầm hoa',
                            'Tưới giữ ẩm nhẹ trở lại khi phát hoa nhú đều; bảo vệ côn trùng thụ phấn tự nhiên',
                        ],
                        'sensitive_issues' => ['Bệnh phấn trắng (Oidium nepheliae) làm khô đen phát hoa', 'Khô bông do thiếu nước ngọt'],
                    ],
                    [
                        'stage_code' => 'CC-S3',
                        'stage_name' => 'Đậu trái, Nuôi trái & Phòng nứt trái',
                        'order_index' => 3,
                        'approximate_duration_days' => 'Theo giống (Nhãn, Java, Thái)',
                        'description' => 'Duy trì ẩm độ đất ổn định, phòng bệnh phấn trắng và hạn chế hiện tượng nứt trái khi gặp mưa đột ngột.',
                        'key_care_tasks' => [
                            'Duy trì độ ẩm đất ổn định suốt giai đoạn phát triển cơm, tránh khô hạn kéo dài rồi gặp mưa lớn đột ngột gây nứt trái',
                            'Tỉa bỏ trái dị hình hoặc chùm quá dày; bổ sung Canxi-Bo hợp lý',
                            'Thu gom tiêu hủy chùm bông/trái bị phấn trắng và bảo vệ kiến vàng, thiên địch',
                        ],
                        'sensitive_issues' => ['Nứt trái do sốc ẩm độ', 'Bệnh phấn trắng hại gai và trái non', 'Sâu đục trái và rệp sáp'],
                    ],
                    [
                        'stage_code' => 'CC-S4',
                        'stage_name' => 'Thu hoạch & Bảo quản sau thu hoạch',
                        'order_index' => 4,
                        'approximate_duration_days' => 'Theo nhiều đợt chín của chùm quả',
                        'description' => 'Thu hoạch khi vỏ và gai chuyển màu đặc trưng theo giống, tránh làm dập gai và mất nước nhanh.',
                        'key_care_tasks' => [
                            'Thu hoạch vào sáng sớm hoặc chiều mát khi trái đạt độ chín và màu sắc đặc trưng của giống',
                            'Cắt nguyên chùm gọn gàng, che mát và hạn chế phơi nắng làm héo đen gai',
                            'Phân loại theo quy cách thương nhân yêu cầu và vận chuyển sớm sau cắt',
                        ],
                        'sensitive_issues' => ['Héo đen gai do nắng nóng sau cắt', 'Dập trái khi đóng gói quá chặt'],
                    ],
                ],
            ],
            [
                'slug' => 'mit-thai',
                'code' => 'CROP-MIT-THAI',
                'common_name' => 'Mít Thái',
                'scientific_name' => 'Artocarpus heterophyllus',
                'category_id' => $fruitCategory->id,
                'short_description' => 'Cây ăn trái cho trái sớm, phổ biến tại ĐBSCL và Đông Nam Bộ; cần đắp mô cao thoát nước tốt, tuyển trái chuẩn và phòng bệnh xơ đen mùa mưa.',
                'soil_requirements' => 'Đất phù sa, đất thịt pha, đất xám hoặc đất đỏ thoát nước tốt, pH 5,5 - 6,5. Tại ĐBSCL bắt buộc lên liếp đắp mô cao để tránh ngập úng gây thối rễ, xì mủ gốc.',
                'climate_requirements' => 'Chịu mặn khá hơn nhóm sầu riêng và cây có múi (ngưỡng tham khảo 1,5 - 3,0‰ trong thời gian ngắn theo SOFRI, tốt nhất vẫn tưới nước ngọt < 1,5‰). Mùa mưa cần thoát nước nhanh quanh gốc.',
                'regional_suitability' => 'Phù hợp nhiều tỉnh ĐBSCL (Đồng Tháp, Vĩnh Long, Cần Thơ, An Giang) và Đông Nam Bộ (TP. Đồng Nai, Tây Ninh).',
                'sources' => array_filter([$sofriJackfruitSource->id, $naecSource?->id]),
                'stages' => [
                    [
                        'stage_code' => 'MIT-S1',
                        'stage_name' => 'Phục hồi sau thu hoạch & Tỉa cành tạo tán',
                        'order_index' => 1,
                        'approximate_duration_days' => 'Theo sức cây từng vườn',
                        'description' => 'Tỉa bỏ cành tăm, cành sát đất và bón hữu cơ phục hồi bộ rễ để chuẩn bị lứa bông tiếp theo.',
                        'key_care_tasks' => [
                            'Cắt tỉa cành vượt, cành sát mặt đất và cành sâu bệnh giúp thân chính thông thoáng',
                            'Bón phân hữu cơ hoai mục ủ nấm Trichoderma quanh vùng rễ và kiểm tra thoát nước mương liếp',
                            'Vệ sinh tàn dư trái bệnh cũ nhằm giảm nguồn vi khuẩn và nấm trong vườn',
                        ],
                        'sensitive_issues' => ['Thối gốc xì mủ thân (Phytophthora)', 'Sâu đục thân, đục cành'],
                    ],
                    [
                        'stage_code' => 'MIT-S2',
                        'stage_name' => 'Ra bông & Tuyển trái',
                        'order_index' => 2,
                        'approximate_duration_days' => 'Theo giống và điều kiện thời tiết',
                        'description' => 'Tuyển chọn trái cân đối trên thân chính và cành cấp 1 khỏe, loại bỏ sớm trái dị dạng.',
                        'key_care_tasks' => [
                            'Loại bỏ trái đeo ở cành nhỏ yếu, trái cong vẹo hoặc trái méo dễ xơ đen',
                            'Giữ số lượng trái phù hợp với tuổi cây và sức tán để đảm bảo trọng lượng thương phẩm',
                            'Bổ sung Canxi-Bo hợp lý giúp hạn chế nứt gai và tăng độ đồng đều múi',
                        ],
                        'sensitive_issues' => ['Bệnh xơ đen mít (Pantoea stewartii) mùa mưa', 'Rệp sáp bám cuống trái'],
                    ],
                    [
                        'stage_code' => 'MIT-S3',
                        'stage_name' => 'Bao trái & Nuôi trái phát triển múi',
                        'order_index' => 3,
                        'approximate_duration_days' => 'Theo giống và mùa vụ',
                        'description' => 'Bao trái sớm bảo vệ mẫu mã vỏ, cung cấp dinh dưỡng và ẩm độ ổn định đến khi già trái.',
                        'key_care_tasks' => [
                            'Bao trái sớm sau khi tuyển trái để ngăn sâu đục trái và ruồi đục quả',
                            'Chống đỡ hoặc buộc cố định trái lớn trên cành mang quả để tránh gãy cành mùa gió',
                            'Bón phân cân đối tăng Kali giai đoạn nuôi múi, giữ ẩm đất vừa phải tránh úng gốc',
                        ],
                        'sensitive_issues' => ['Sâu đục trái mít', 'Ruồi đục quả', 'Xì mủ gốc khi mưa kéo dài'],
                    ],
                    [
                        'stage_code' => 'MIT-S4',
                        'stage_name' => 'Thu hoạch đúng độ già thương phẩm',
                        'order_index' => 4,
                        'approximate_duration_days' => 'Theo giống và yêu cầu thu mua',
                        'description' => 'Kiểm tra gai, màu cuống và âm thanh vỏ để cắt đúng độ già theo tiêu chuẩn thu mua.',
                        'key_care_tasks' => [
                            'Quan sát gai nở đều, khoảng cách gai giãn rộng và lá đài gần cuống chuyển vàng để xác định độ già',
                            'Cắt trái nhẹ nhàng, kê lót sạch tránh dính đất hoặc trầy xước vỏ chảy mủ',
                            'Phân loại theo kích cỡ và kiểm tra tỷ lệ xơ đen trước khi giao thương nhân',
                        ],
                        'sensitive_issues' => ['Cắt non giảm chất lượng múi', 'Trầy dập vỏ khi vận chuyển'],
                    ],
                ],
            ],
            [
                'slug' => 'nhan',
                'code' => 'CROP-NHAN',
                'common_name' => 'Nhãn',
                'scientific_name' => 'Dimocarpus longan',
                'category_id' => $fruitCategory->id,
                'short_description' => 'Cây ăn trái chủ lực ĐBSCL (Nhãn Ido, Xuồng cơm vàng), đòi hỏi quản lý chặt bệnh chổi rồng, nhện lông nhung và nguồn nước ngọt an toàn.',
                'soil_requirements' => 'Đất phù sa ven sông, đất thịt pha cát tơi xốp, thoát nước tốt, pH 5,5 - 6,5. Lên liếp cao và giữ mương thoát nước thoáng vào mùa mưa.',
                'climate_requirements' => 'Nhãn thuộc nhóm mẫn cảm với nước nhiễm mặn theo khuyến cáo SOFRI (nên giữ nước tưới < 0,5‰, không tưới nước >= 1,0‰). Cần kiểm soát ẩm độ tốt khi xử lý ra hoa rải vụ.',
                'regional_suitability' => 'Phù hợp vùng đất phù sa ngọt dọc sông Tiền, sông Hậu (Đồng Tháp, Vĩnh Long, Cần Thơ, Tây Ninh).',
                'sources' => array_filter([$sofriLonganSource->id, $naecSource?->id]),
                'stages' => [
                    [
                        'stage_code' => 'NHAN-S1',
                        'stage_name' => 'Tỉa cành sau thu hoạch & Nuôi đọt đồng loạt',
                        'order_index' => 1,
                        'approximate_duration_days' => 'Theo chu kỳ 2 - 3 đợt đọt non',
                        'description' => 'Cắt tỉa cành mang trái cũ, dọn sạch chồi bị chổi rồng và chăm sóc đọt non đồng loạt.',
                        'key_care_tasks' => [
                            'Cắt tỉa cành sau thu hoạch, loại bỏ và tiêu hủy ngay chồi/nhánh có dấu hiệu chổi rồng',
                            'Bón phân hữu cơ hoai mục + Trichoderma và vôi nâng pH phục hồi rễ',
                            'Kiểm soát nhện lông nhung (Eriophyes dimocarpi) ngay khi cây bắt đầu nhú đọt non',
                        ],
                        'sensitive_issues' => ['Bệnh chổi rồng nhãn', 'Nhện lông nhung', 'Sâu ăn đọt non'],
                    ],
                    [
                        'stage_code' => 'NHAN-S2',
                        'stage_name' => 'Xử lý ra hoa & Trổ bông',
                        'order_index' => 2,
                        'approximate_duration_days' => 'Theo giống và điều kiện thời tiết',
                        'description' => 'Điều khiển cây ra hoa đồng loạt khi bộ lá đã thuần thục, bảo vệ côn trùng thụ phấn.',
                        'key_care_tasks' => [
                            'Chỉ tiến hành xử lý ra hoa khi cây khỏe, đủ lá và chủ động được nguồn nước ngọt',
                            'Theo dõi sát phát hoa mới nhú để phát hiện sớm chổi rồng và bọ xít hôi',
                            'Giữ ẩm nhẹ và hạn chế phun xịt làm ảnh hưởng ong thụ phấn khi hoa nở rộ',
                        ],
                        'sensitive_issues' => ['Bệnh chổi rồng trên phát hoa', 'Bọ xít hại nhãn', 'Sương mai làm khô bông'],
                    ],
                    [
                        'stage_code' => 'NHAN-S3',
                        'stage_name' => 'Đậu trái, Nuôi trái & Phòng rụng trái',
                        'order_index' => 3,
                        'approximate_duration_days' => 'Theo giống canh tác',
                        'description' => 'Nuôi chùm quả đồng đều, tỉa bớt trái kẹ và quản lý sâu đục cuống quả.',
                        'key_care_tasks' => [
                            'Tỉa bỏ trái nhỏ dị dạng trên chùm quá dày giúp trái lớn đều và mẫu mã sáng',
                            'Tưới giữ ẩm ổn định tránh nứt trái và bổ sung Kali giai đoạn lên cơm',
                            'Vệ sinh vườn, thu gom trái rụng để cắt nguồn sâu đục cuống quả và ruồi đục quả',
                        ],
                        'sensitive_issues' => ['Sâu đục cuống quả', 'Rụng trái sinh lý', 'Bệnh thối trái mùa mưa'],
                    ],
                    [
                        'stage_code' => 'NHAN-S4',
                        'stage_name' => 'Thu hoạch & Phân loại chùm quả',
                        'order_index' => 4,
                        'approximate_duration_days' => 'Theo độ chín từng giống',
                        'description' => 'Thu hoạch khi vỏ sáng bóng, hạt chuyển nâu đen và độ ngọt đạt chuẩn.',
                        'key_care_tasks' => [
                            'Thu hoạch lúc trời khô ráo, tránh cắt khi vỏ còn ướt mưa dễ thâm vỏ khi bảo quản',
                            'Cắt chừa cuống chùm gọn gàng, loại bỏ trái nứt hoặc sâu bệnh trước khi đóng sọt',
                            'Để nơi thoáng mát và giao hàng sớm sau thu hoạch',
                        ],
                        'sensitive_issues' => ['Thâm vỏ nhanh sau thu hoạch nếu gặp ẩm nóng'],
                    ],
                ],
            ],
            [
                'slug' => 'thanh-long',
                'code' => 'CROP-THANH-LONG',
                'common_name' => 'Thanh long',
                'scientific_name' => 'Hylocereus undatus',
                'category_id' => $fruitCategory->id,
                'short_description' => 'Cây ăn trái nhiệt đới trồng theo trụ hoặc giàn chữ T (T-Bar theo QĐ 304/QĐ-TT-CCN của SOFRI), cần thoát nước tốt và quản lý nghiêm bệnh đốm nâu.',
                'soil_requirements' => 'Đất thịt nhẹ, phù sa pha cát hoặc đất xám thoát nước nhanh, pH 5,5 - 6,5. Vùng thấp ĐBSCL lên liếp cao, bón nhiều phân hữu cơ hoai mục kết hợp Trichoderma; có thể áp dụng mô hình giàn chữ T (T-Bar) giúp tán thông thoáng.',
                'climate_requirements' => 'Ưa nắng, chịu hạn khá nhưng rất sợ ngập úng kéo dài gây thối rễ và bùng phát bệnh đốm nâu. Không tưới phun mưa lên tán cành khi vườn đang xuất hiện vết bệnh đốm nâu.',
                'regional_suitability' => 'Phù hợp vùng Đông Nam Bộ (Tây Ninh) và các vùng chuyên canh ĐBSCL (Đồng Tháp).',
                'sources' => array_filter([$sofriDragonFruitSource->id, $naecSource?->id]),
                'stages' => [
                    [
                        'stage_code' => 'TL-S1',
                        'stage_name' => 'Vệ sinh vườn, Tỉa cành & Bón hữu cơ',
                        'order_index' => 1,
                        'approximate_duration_days' => 'Định kỳ sau mỗi đợt thu hoạch',
                        'description' => 'Cắt bỏ cành già, cành sâu bệnh (đặc biệt cành nhiễm đốm nâu) và bổ sung phân hữu cơ cho bộ rễ nổi.',
                        'key_care_tasks' => [
                            'Cắt tỉa cành già, cành khuất tán và thu gom tiêu hủy triệt để cành bị bệnh đốm nâu',
                            'Bón phân hữu cơ hoai mục ủ nấm đối kháng Trichoderma quanh gốc, tủ rơm giữ ẩm vừa phải',
                            'Kiểm tra hệ thống thoát nước liếp mương trước các đợt mưa lớn',
                        ],
                        'sensitive_issues' => ['Bệnh đốm nâu (Neoscytalidium dimidiatum)', 'Thối cành do ẩm độ cao'],
                    ],
                    [
                        'stage_code' => 'TL-S2',
                        'stage_name' => 'Ra nụ, Xử lý trái vụ & Thụ phấn',
                        'order_index' => 2,
                        'approximate_duration_days' => 'Theo vụ thuận hoặc lịch thắp đèn trái vụ',
                        'description' => 'Tỉa bớt nụ dày trên cành, thụ phấn bổ sung (với giống cần thụ phấn) và bảo vệ nụ hoa.',
                        'key_care_tasks' => [
                            'Tỉa chọn giữ 1 - 2 nụ khỏe trên mỗi cành mang quả để trái đạt trọng lượng lớn',
                            'Kiểm soát kiến, bọ trĩ và rệp sáp tấn công nụ hoa và tai trái',
                            'Tưới giữ ẩm vùng gốc hợp lý, tránh tưới trực tiếp lên tán khi độ ẩm không khí cao',
                        ],
                        'sensitive_issues' => ['Thối nụ hoa mùa mưa', 'Kiến và bọ trĩ gây sẹo tai quả'],
                    ],
                    [
                        'stage_code' => 'TL-S3',
                        'stage_name' => 'Bao trái & Nuôi trái lớn',
                        'order_index' => 3,
                        'approximate_duration_days' => '28 - 35 ngày sau nở hoa',
                        'description' => 'Vuốt tai, bao trái chuyên dụng và bón dinh dưỡng giúp trái lên màu đẹp, chắc tai.',
                        'key_care_tasks' => [
                            'Bao trái sớm bằng túi chuyên dụng (như quy trình IPM của SOFRI) ngừa ruồi đục quả và đốm nâu trên vỏ',
                            'Bón phân cân đối giàu Kali giai đoạn trái phát triển giúp vỏ đỏ đẹp, tai xanh cứng',
                            'Hạn chế tưới thừa nước sát ngày thu hoạch để giảm nguy cơ nứt trái',
                        ],
                        'sensitive_issues' => ['Bệnh đốm nâu trên vỏ trái', 'Ruồi đục quả', 'Nứt trái khi mưa lớn'],
                    ],
                    [
                        'stage_code' => 'TL-S4',
                        'stage_name' => 'Thu hoạch & Đóng gói',
                        'order_index' => 4,
                        'approximate_duration_days' => 'Thu hoạch gọn theo lứa chín',
                        'description' => 'Cắt trái khi vỏ chuyển đỏ đều, tai còn xanh tươi và làm mát nhanh sau thu hoạch.',
                        'key_care_tasks' => [
                            'Thu hoạch vào sáng sớm, cắt gọn phần cuống sát cành tránh làm tổn thương cành mẹ',
                            'Đặt trái nhẹ nhàng trong sọt có lót mềm tránh gãy tai và bầm vỏ',
                            'Phân loại theo trọng lượng và tình trạng vỏ theo tiêu chuẩn đơn vị thu mua',
                        ],
                        'sensitive_issues' => ['Gãy tai hoặc trầy vỏ làm giảm hạng thương phẩm'],
                    ],
                ],
            ],
            [
                'slug' => 'dua-xiem',
                'code' => 'CROP-DUA-XIEM',
                'common_name' => 'Dừa xiêm',
                'scientific_name' => 'Cocos nucifera',
                'category_id' => $industrialCategory->id,
                'short_description' => 'Cây dừa uống nước chủ lực vùng ven sông, ven biển ĐBSCL; chịu mặn khá và chú trọng quản lý sinh học bọ cánh cứng, đuông dừa.',
                'soil_requirements' => 'Thích nghi rộng trên đất phù sa ven sông, đất giồng cát thoát nước tốt tại ĐBSCL, pH 5,5 - 7,5. Mô hình mương vườn lên liếp rộng, khoảng cách trồng tham khảo 6 m x 6 m đến 7 m x 7 m.',
                'climate_requirements' => 'Chịu mặn khá (có thể chịu ngắn hạn khoảng 3,0 - 5,0‰ theo khuyến cáo SOFRI, nhưng mặn kéo dài vẫn làm giảm đậu trái và nhỏ trái). Tủ gốc mùa khô và bồi bùn mương liếp hằng năm.',
                'regional_suitability' => 'Phù hợp rộng khắp ĐBSCL (Vĩnh Long, Đồng Tháp, Cà Mau, Cần Thơ) và một số vùng Đông Nam Bộ.',
                'sources' => array_filter([$naecCoconutSource->id, $naecSource?->id]),
                'stages' => [
                    [
                        'stage_code' => 'DUA-S1',
                        'stage_name' => 'Bồi bùn mương liếp & Bón phân cân đối',
                        'order_index' => 1,
                        'approximate_duration_days' => 'Định kỳ hằng năm / 2 - 3 tháng',
                        'description' => 'Bồi bùn bổ sung phù sa cho liếp vườn, tủ gốc giữ ẩm và bón đủ hữu cơ cùng Kali giúp nước dừa ngọt.',
                        'key_care_tasks' => [
                            'Vét bùn mương bồi lên mặt liếp định kỳ 1 - 2 năm/lần để bổ sung dinh dưỡng và giữ chặt gốc',
                            'Bón phân hữu cơ hoai mục kết hợp Kali và lượng muối ăn hợp lý theo khuyến cáo khuyến nông địa phương để tăng độ ngọt nước dừa',
                            'Tủ gốc bằng lá dừa khô hoặc rơm rạ trong mùa khô hạn mặn',
                        ],
                        'sensitive_issues' => ['Rụng trái non do thiếu nước mùa khô hoặc thiếu Kali', 'Suy tán khi mặn kéo dài'],
                    ],
                    [
                        'stage_code' => 'DUA-S2',
                        'stage_name' => 'Quản lý sinh học sâu hại đọt và thân',
                        'order_index' => 2,
                        'approximate_duration_days' => 'Theo dõi liên tục quanh năm',
                        'description' => 'Ưu tiên biện pháp sinh học và vệ sinh vườn để khống chế bọ cánh cứng, kiến vương và đuông dừa.',
                        'key_care_tasks' => [
                            'Phòng trừ bọ cánh cứng hại dừa (Brontispa longissima) bằng nhân thả ong ký sinh Asecodes hispinarum và nấm xanh Metarhizium anisopliae',
                            'Dọn sạch thân dừa mục, đống rác hữu cơ ẩm trong vườn để cắt nơi sinh sản của kiến vương (Oryctes rhinoceros)',
                            'Kiểm tra sớm vết đục ở cổ hũ và thân để ngăn chặn đuông dừa kịp thời',
                        ],
                        'sensitive_issues' => ['Bọ cánh cứng hại đọt dừa', 'Kiến vương', 'Đuông dừa', 'Nứt thân xì mủ'],
                    ],
                    [
                        'stage_code' => 'DUA-S3',
                        'stage_name' => 'Nuôi buồng & Thu hoạch dừa uống nước',
                        'order_index' => 3,
                        'approximate_duration_days' => 'Định kỳ 20 - 30 ngày/lứa buồng',
                        'description' => 'Vệ sinh mo nang, chống đỡ buồng nặng và thu hoạch đúng độ tuổi nước ngọt, cơm mỏng mềm.',
                        'key_care_tasks' => [
                            'Thường xuyên vệ sinh bẹ lá khô và mo nang cũ trên tán để hạn chế chuột và sâu hại trú ẩn',
                            'Thu hoạch buồng dừa đúng độ tuổi dừa uống nước (nước ngọt thanh, cơm vừa mỏng)',
                            'Hạ buồng bằng dây nhẹ tay tránh rơi dập nứt vỏ gây chua nước khi vận chuyển',
                        ],
                        'sensitive_issues' => ['Chuột và sóc cắn trái non', 'Nứt trái do rơi khi thu hoạch'],
                    ],
                ],
            ],
            [
                'slug' => 'cam-sanh',
                'code' => 'CROP-CAM-SANH',
                'common_name' => 'Cam sành',
                'scientific_name' => 'Citrus nobilis',
                'category_id' => $fruitCategory->id,
                'short_description' => 'Cây có múi trồng tập trung tại ĐBSCL, rất nhạy cảm với ngập úng; cần lên liếp thoát nước tốt, giống sạch bệnh và quản lý chặt vàng lá thối rễ.',
                'soil_requirements' => 'Đất phù sa giàu mùn, tầng canh tác dày, tơi xốp, pH 5,5 - 6,5. Cần cày ải, lên liếp cao và xẻ rãnh thoát nước kỹ; hố trồng bón lót phân chuồng hoai mục, vôi bột, lân và Trichoderma ủ trước 20 - 30 ngày.',
                'climate_requirements' => 'Rất nhạy cảm với tình trạng đọng nước vùng rễ (gây vàng lá thối rễ). Về độ mặn thuộc nhóm cây có múi chịu mặn trung bình: khuyến cáo tốt nhất < 0,8‰, tránh tưới nước vượt 1,5 - 2,0‰; có thể tham khảo gốc ghép chịu mặn của SOFRI ở vùng nguy cơ.',
                'regional_suitability' => 'Phù hợp vùng chuyên canh cây có múi ĐBSCL (Vĩnh Long, Cần Thơ, Đồng Tháp).',
                'sources' => array_filter([$sofriOrangeSource->id, $naecSource?->id]),
                'stages' => [
                    [
                        'stage_code' => 'CS-S1',
                        'stage_name' => 'Phục hồi sau thu hoạch & Bảo vệ bộ rễ',
                        'order_index' => 1,
                        'approximate_duration_days' => 'Theo sức cây sau thu hoạch',
                        'description' => 'Tỉa cành thông thoáng, phá váng mặt đất và bổ sung hữu cơ sinh học để phòng vàng lá thối rễ.',
                        'key_care_tasks' => [
                            'Tỉa bỏ cành sâu bệnh, cành khô, cành vượt sau thu hoạch',
                            'Kiểm tra pH đất, bón vôi và phân hữu cơ hoai mục ủ nấm đối kháng Trichoderma',
                            'Khơi thông rãnh thoát nước, không để nước đọng quanh gốc trong mùa mưa',
                        ],
                        'sensitive_issues' => ['Bệnh vàng lá thối rễ (Fusarium, Phytophthora)', 'Tuyến trùng hại rễ'],
                    ],
                    [
                        'stage_code' => 'CS-S2',
                        'stage_name' => 'Ra đọt non đồng loạt & Phòng rầy chổng cánh',
                        'order_index' => 2,
                        'approximate_duration_days' => 'Theo đợt đọt non',
                        'description' => 'Điều khiển đọt ra đồng loạt kết hợp thiên địch (kiến vàng) để khống chế môi giới truyền bệnh Greening.',
                        'key_care_tasks' => [
                            'Bón phân và tưới nước đồng bộ để cây ra đọt non tập trung',
                            'Theo dõi sát rầy chổng cánh, sâu vẽ bùa và nhện hại khi lá còn non',
                            'Duy trì kiến vàng trong vườn và loại bỏ ngay cây bị nặng bệnh vàng lá gân xanh để tránh lây lan',
                        ],
                        'sensitive_issues' => ['Bệnh vàng lá gân xanh (Greening)', 'Rầy chổng cánh', 'Sâu vẽ bùa', 'Bệnh loét cam'],
                    ],
                    [
                        'stage_code' => 'CS-S3',
                        'stage_name' => 'Ra hoa, Đậu trái & Nuôi trái',
                        'order_index' => 3,
                        'approximate_duration_days' => 'Theo thời tiết và tuổi vườn',
                        'description' => 'Giữ ẩm đều giúp đậu trái ổn định, tỉa bớt trái dị dạng và quản lý nhện đỏ làm da lu.',
                        'key_care_tasks' => [
                            'Tưới giữ ẩm đều giai đoạn hoa nở và trái non, tránh sốc nước gây rụng trái',
                            'Tỉa bỏ trái nhỏ dị dạng, trái bị sâu bệnh để trái còn lại lớn đồng đều',
                            'Theo dõi nhện đỏ, bọ trĩ sớm để giữ vỏ cam sáng, không bị da cám/da lu',
                        ],
                        'sensitive_issues' => ['Nhện đỏ gây da lu', 'Rụng trái non', 'Ruồi đục quả'],
                    ],
                    [
                        'stage_code' => 'CS-S4',
                        'stage_name' => 'Chín & Thu hoạch',
                        'order_index' => 4,
                        'approximate_duration_days' => 'Khi trái đạt độ ngọt chuẩn',
                        'description' => 'Cắt trái nhẹ tay vào lúc khô ráo, phân loại theo kích cỡ và tránh trầy xước túi tinh dầu vỏ.',
                        'key_care_tasks' => [
                            'Thu hoạch vào ngày nắng ráo, dùng kéo cắt sát cuống không giật làm rách vỏ',
                            'Không để trái tiếp xúc trực tiếp với đất ẩm, phân loại kích cỡ trước khi xuất vườn',
                            'Bảo quản nơi thoáng mát và giao sớm cho đơn vị thu mua',
                        ],
                        'sensitive_issues' => ['Thối trái sau thu hoạch do trầy xước vỏ hoặc ẩm nóng'],
                    ],
                ],
            ],
        ];

        foreach ($cropDefinitions as $def) {
            $attributes = [
                'slug' => $def['slug'],
                'code' => $def['code'],
                'common_name' => $def['common_name'],
                'scientific_name' => $def['scientific_name'],
                'category_id' => $def['category_id'],
                'short_description' => $def['short_description'],
                'soil_requirements' => $def['soil_requirements'],
                'climate_requirements' => $def['climate_requirements'],
                'regional_suitability' => $def['regional_suitability'],
                'authoring_status' => 'verified',
                'reviewed_by' => 'Ban Biên tập Kỹ thuật MEKAGREEN (Đối chiếu SOFRI / NAEC / Cục Trồng trọt)',
                'reviewed_at' => $verifiedAt,
                'reviewer_organization' => 'MEKAGREEN — Nam Bộ',
                'is_public' => true,
                'publication_approved_at' => $verifiedAt,
                'publication_notes' => 'Hồ sơ cây trồng chủ lực Nam Bộ GĐ7.4 đã đối chiếu tài liệu SOFRI / Cục Trồng trọt / NAEC.',
            ];

            $crop = Crop::query()
                ->where('slug', $def['slug'])
                ->orWhereRaw('LOWER(code) = ?', [strtolower($def['code'])])
                ->first();

            if ($crop) {
                $crop->update($attributes);
            } else {
                $crop = Crop::create($attributes);
            }

            $crop->sources()->syncWithoutDetaching($def['sources']);

            foreach ($def['stages'] as $stage) {
                CropGrowthStage::updateOrCreate(
                    ['crop_id' => $crop->id, 'stage_code' => $stage['stage_code']],
                    $stage
                );
            }
        }
    }
}
