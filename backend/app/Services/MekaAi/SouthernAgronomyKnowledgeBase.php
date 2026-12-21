<?php

declare(strict_types=1);

namespace App\Services\MekaAi;

use App\Models\Crop;
use Throwable;

/**
 * Modular Agronomic Knowledge Repository for Southern Vietnam (ĐBSCL & Đông Nam Bộ).
 *
 * Separated from AgronomyContextHelper so crop profiles, regional hazards (salinity, acid sulfate soil,
 * unseasonal rain), and institutional reference sources can be maintained and expanded cleanly.
 */
class SouthernAgronomyKnowledgeBase
{
    /**
     * Build verified crop & regional hazard grounding context for Meka AI prompt injection.
     */
    public static function buildGrounding(string $cropName, string $question): string
    {
        $cleanQuestion = mb_strtolower(trim($question));

        // Do not inject technical crop profiles when the user is only sending a short greeting
        if (self::isPureGreeting($cleanQuestion)) {
            return '';
        }

        $sections = [];
        $cropProfile = self::buildCropProfileOnly($cropName, $question);
        if ($cropProfile['content'] !== '') {
            $sections[] = $cropProfile['content'];
        }

        // Southern Vietnam specialized ecological & weather hazard grounding (Salinity, Phèn, Mưa trái mùa)
        $hazardGrounding = self::buildRegionalHazardBlock($cleanQuestion);
        if ($hazardGrounding !== '') {
            $sections[] = $hazardGrounding;
        }

        if (count($sections) === 0) {
            return '';
        }

        return "\n\n" . implode("\n\n", array_unique($sections));
    }

    /**
     * Detect whether a user question explicitly mentions one of the static Southern crop profiles.
     */
    public static function findMatchingProfileKey(string $text): ?string
    {
        $clean = mb_strtolower(trim($text));
        if ($clean === '') {
            return null;
        }

        foreach (self::getCropProfiles() as $key => $profile) {
            foreach ($profile['keywords'] as $kw) {
                $pattern = '/(?<![\p{L}\p{N}])' . preg_quote($kw, '/') . '(?![\p{L}\p{N}])/iu';
                if (preg_match($pattern, $clean) === 1) {
                    return $key;
                }
            }
        }

        return null;
    }

    /**
     * Build static Southern crop profile only (without duplicate MySQL lookup or regional hazard block).
     *
     * @return array{cropLabel: string, content: string}
     */
    public static function buildCropProfileOnly(string $cropName, string $question): array
    {
        $cleanQuestion = mb_strtolower(trim($question));
        $cleanCrop = mb_strtolower(trim($cropName));
        $profiles = self::getCropProfiles();

        // 1. Prioritize crop explicitly mentioned in question so sidebar filter never mixes a second crop
        $matchedFromQuestion = [];
        $firstLabel = '';
        foreach ($profiles as $key => $profile) {
            foreach ($profile['keywords'] as $kw) {
                if ($cleanQuestion !== '' && mb_stripos($cleanQuestion, $kw) !== false) {
                    $matchedFromQuestion[$key] = $profile['content'];
                    if ($firstLabel === '') {
                        $firstLabel = $profile['label'] ?? '';
                    }
                    break;
                }
            }
        }

        if (count($matchedFromQuestion) > 0) {
            return [
                'cropLabel' => $firstLabel,
                'content' => implode("\n\n", array_values($matchedFromQuestion)),
            ];
        }

        // 2. Fall back to selected cropName filter only when the question did not name a specific crop
        $matchedFromFilter = [];
        foreach ($profiles as $key => $profile) {
            foreach ($profile['keywords'] as $kw) {
                if ($cleanCrop !== '' && mb_stripos($cleanCrop, $kw) !== false) {
                    $matchedFromFilter[$key] = $profile['content'];
                    if ($firstLabel === '') {
                        $firstLabel = $profile['label'] ?? '';
                    }
                    break;
                }
            }
        }

        return [
            'cropLabel' => $firstLabel,
            'content' => implode("\n\n", array_values($matchedFromFilter)),
        ];
    }

    /**
     * Public helper exposing regional hazard grounding (Salinity, Phèn, Mưa trái mùa) for MekaRagRetriever.
     */
    public static function buildRegionalHazardBlock(string $normalizedQuestion): string
    {
        return self::buildRegionalHazardGrounding($normalizedQuestion);
    }

    public static function isPureGreeting(string $normalizedQuestion): bool
    {
        if ($normalizedQuestion === '') {
            return false;
        }
        $stripped = trim((string) preg_replace('/[!?.,;:~]+/u', ' ', $normalizedQuestion));
        $stripped = trim((string) preg_replace('/\s+/u', ' ', $stripped));

        return (bool) preg_match(
            '/^(xin chào|xin chao|chào|chao|chào bạn|chao ban|chào ai|chao ai|chào meka|chao meka|chào meka ai|chao meka ai|hello|hi|alo|hey)(\s+(meka|meka ai|ai|bạn|ban|bạn ơi|ban oi|ad|shop|bro|ơi|oi|bot|trợ lý|tro ly|anh|chị|chi|em))?$/iu',
            $stripped
        );
    }

    /**
     * Strict zero-quota matcher for Guest introductory / capability questions about Meka AI or MEKAGREEN.
     * Deliberately rejects any specific crop, soil/salinity, pest diagnosis, or general-knowledge queries
     * so Guests can only greet and learn what Meka AI does without touching RAG or Gemini quota.
     */
    public static function isGuestIntroQuery(string $normalizedQuestion): bool
    {
        if ($normalizedQuestion === '') {
            return false;
        }

        $stripped = trim((string) preg_replace('/[!?.,;:~]+/u', ' ', $normalizedQuestion));
        $stripped = trim((string) preg_replace('/\s+/u', ' ', $stripped));

        if ($stripped === '' || mb_strlen($stripped) > 120) {
            return false;
        }

        $ascii = VietnamAgronomyLexicon::normalizeAscii($stripped);

        // Reject if the query asks about a specific crop or concrete agronomic parameters
        // (avoid bare ASCII "nhan" colliding with "nhan dien" = nhận diện)
        if (preg_match('/\b(sau rieng|buoi|xoai|thanh long|lua nuoc|cam sanh|mit|dua xiem|chom chom|cay nhan|vuon nhan|quyt|chanh|ph|do man|bon phan|npk|phytophthora|than thu|xi mu|ray nau|awd|thuoc bvtv)\b/i', $ascii)) {
            return false;
        }

        return (bool) preg_match(
            '/^(ban la ai|meka ai la gi|meka la gi|mekagreen la gi|gioi thieu( ve)? (meka ai|meka|mekagreen)|meka ai (lam duoc|co the lam|co chuc nang|ho tro)( nhung)? gi|ban (lam duoc|co the lam|ho tro|giup duoc)( nhung)? gi|huong dan( su dung)? meka ai|cach (dung|su dung) (meka ai|nhan dien sau benh( bang anh| bang hinh anh)?)|tinh nang( cua)? meka ai( la gi)?|tai sao phai dang nhap|dang nhap de lam gi)$/i',
            $ascii
        );
    }

    /**
     * Resolve institutional reference sources by categoryKey and cropName.
     *
     * @return array<int, array<string, string>>
     */
    public static function resolveSources(string $categoryKey, string $cropName): array
    {
        $sources = [];
        $lowerCrop = mb_strtolower($cropName);

        if (in_array($categoryKey, ['rice', 'food_crop'], true) || mb_stripos($lowerCrop, 'lúa') !== false) {
            $sources[] = [
                'id' => 'src-clrri',
                'title' => 'Quy trình kỹ thuật canh tác lúa giảm chi phí và thích ứng biến đổi khí hậu vùng ĐBSCL',
                'organization' => 'Viện Lúa Đồng bằng sông Cửu Long (CLRRI)',
            ];
        } elseif (mb_stripos($lowerCrop, 'xoài') !== false) {
            $sources[] = [
                'id' => 'src-sofri-general-mango',
                'title' => 'Quy trình kỹ thuật canh tác cây xoài (QĐ 115/QĐ-TT-VPPN)',
                'organization' => 'Cục Trồng trọt & Viện Cây ăn quả miền Nam (SOFRI)',
                'legalDecisionNo' => 'Quyết định số 115/QĐ-TT-VPPN ngày 20/03/2023',
            ];
            $sources[] = [
                'id' => 'src-sofri-pest-research',
                'title' => 'Tài liệu hướng dẫn điều tra và quản lý dịch hại tổng hợp trên xoài Nam Bộ',
                'organization' => 'Viện Cây ăn quả miền Nam (SOFRI)',
            ];
        } elseif (
            mb_stripos($lowerCrop, 'sầu riêng') !== false ||
            mb_stripos($lowerCrop, 'chôm chôm') !== false ||
            mb_stripos($lowerCrop, 'bưởi') !== false ||
            mb_stripos($lowerCrop, 'cam') !== false ||
            in_array($categoryKey, ['fruit', 'fruit_tree'], true)
        ) {
            $sources[] = [
                'id' => 'src-sofri-fruit',
                'title' => 'Quy trình kỹ thuật canh tác và quản lý dịch hại tổng hợp (IPM) trên cây ăn quả chủ lực Nam Bộ',
                'organization' => 'Viện Cây ăn quả miền Nam (SOFRI) & Cục Trồng trọt',
            ];
        } else {
            $sources[] = [
                'id' => 'src-iasvn',
                'title' => 'Hướng dẫn kỹ thuật canh tác cây trồng cạn, rau màu và cây công nghiệp các tỉnh phía Nam',
                'organization' => 'Viện Khoa học Kỹ thuật Nông nghiệp miền Nam (IAS) & Viện Cây ăn quả miền Nam (SOFRI)',
            ];
        }

        $sources[] = [
            'id' => 'src-naec-plant-protection',
            'title' => 'Tài liệu Khuyến nông & Quản lý dịch hại tổng hợp (IPM) vùng Nam Bộ',
            'organization' => 'Trung tâm Khuyến nông Quốc gia (NAEC)',
        ];

        return $sources;
    }

    /**
     * Curated Southern Vietnam crop profiles (fallback for crops not yet seeded in MySQL).
     *
     * @return array<string, array{label?: string, keywords: array<int, string>, content: string}>
     */
    private static function getCropProfiles(): array
    {
        return [
            'xoai' => [
                'keywords' => ['xoài', 'mangifera', 'cát hòa lộc', 'cát chu'],
                'content' => <<<'TEXT'
Tài liệu chuẩn đã kiểm chứng của MEKAGREEN cho cây Xoài (Mangifera indica L.) theo Quyết định số 115/QĐ-TT-VPPN (Cục Trồng trọt & Viện Cây ăn quả miền Nam - SOFRI):
- Đất và khí hậu Nam Bộ: Đất phù sa cổ, phù sa ven sông, đất đỏ/đất xám thoát nước tốt, pH 5.0–6.5. Tại ĐBSCL: lên liếp rộng 5–8 m, mương rộng 1.5–3.0 m, sâu 1.0–1.5 m, đắp mô cao 0.4–0.6 m, giữ mực nước mương cách mặt liếp ít nhất 0.6 m. Tại Đông Nam Bộ: đào hố 1x1x0.8 m, bón lót phân hữu cơ hoai mục + super lân + vôi trước 2–4 tuần.
- 5 giai đoạn sinh trưởng chính: (1) Sau thu hoạch & Tỉa cành tạo tán (bón vôi điều chỉnh pH, phân hữu cơ + Trichoderma), (2) Ra đọt non & Phát triển tán lá, (3) Phân hóa mầm hoa & Trổ bông (cần khô hạn 2–3 tháng, bảo vệ côn trùng thụ phấn), (4) Đậu trái & Nuôi quả non (tỉa quả dị dạng và bao trái lúc 30–40 ngày sau đậu quả ngừa ruồi đục quả), (5) Chín & Thu hoạch (Xoài Cát Chu 75–80 ngày sau nở hoa, Cát Hòa Lộc 80–85 ngày; cắt chừa cuống 5–10 cm tránh chảy mủ đen vỏ).
- Dịch hại trọng điểm:
  * Bệnh thán thư (Colletotrichum spp.): đốm nâu đen trên lá non, khô đen bông, thối đen trái trong điều kiện mưa đêm/sương ẩm >85%; phòng bằng tỉa cành thông thoáng, vệ sinh tàn dư bệnh, bón hữu cơ + Trichoderma, bao trái sớm.
  * Rầy bông xoài (Idioscopus niveosparsus, I. clypealis): chích hút nhựa phát hoa/đọt non gây khô rụng hoa và nấm bồ hóng (Capnodium sp.); phòng bằng tỉa cành sau thu hoạch, ra hoa đồng loạt, bảo vệ thiên địch (bọ cánh lưới Chrysoperla, bọ rùa, nấm trắng Beauveria bassiana).
TEXT,
            ],

            'sau_rieng' => [
                'keywords' => ['sầu riêng', 'ri6', 'monthong', 'musang king'],
                'content' => <<<'TEXT'
Hồ sơ kỹ thuật canh tác cây Sầu riêng (Durio zibethinus) tại Nam Bộ (tham chiếu Viện Cây ăn quả miền Nam - SOFRI):
- Đất, liếp mương và độ mặn: Cây cực kỳ mẫn cảm với ngập úng và nhiễm mặn (độ mặn nước tưới an toàn phải < 0.5‰, tuyệt đối không tưới nước nhiễm mặn > 0.5‰). Đất thịt pha, phù sa ngọt ĐBSCL (Đồng Tháp, Vĩnh Long, Cần Thơ) hoặc đất đỏ bazan thoát nước tốt Đông Nam Bộ (TP. Đồng Nai, Tây Ninh); pH đất 5.5–6.5. Tại ĐBSCL bắt buộc đắp mô cao 0.6–0.8 m, mặt mô rộng 1.0–1.5 m và bồi bùn/mở rộng mô hàng năm, rãnh thoát nước sâu tránh đọng nước vùng cổ rễ.
- Các giai đoạn chăm sóc trọng tâm: (1) Phục hồi sau thu hoạch & nuôi 2–3 đợt đọt non (chồi non) khỏe, (2) Xiết nước phân hóa mầm hoa (cần 10–14 ngày khô ráo liên tục), (3) Nuôi bông & Xổ nhụy (hạn chế tưới thừa nước khi xổ nhụy, bổ sung Canxi-Bo chống rụng), (4) Tuyển trái & Nuôi trái (tỉa trái qua 3 đợt, kiểm soát đọt non cạnh tranh dinh dưỡng với trái non để tránh rụng trái và sượng cơm), (5) Thu hoạch & Chăm sóc bộ rễ.
- Dịch hại trọng điểm:
  * Bệnh xì mủ thân, thối rễ, thối trái (nấm Phytophthora palmivora): phát sinh mạnh khi vườn ẩm ướt, thoát nước kém, bón thừa đạm; phòng bằng mô cao thoát nước tốt, bón phân hữu cơ hoai mục kết hợp nấm đối kháng Trichoderma định kỳ quanh vùng rễ, tỉa cành thông thoáng, không để cành sát mặt đất.
  * Rầy nhảy (Allocaridara malayensis) hại đọt non và Nhện đỏ (Eutetranychus sp.) hại lá mùa nắng: quản lý bằng điều khiển đợt đọt non ra đồng loạt, phun tia nước mặt dưới lá giảm mật số nhện mùa khô và bảo vệ thiên địch.
TEXT,
            ],

            'chom_chom' => [
                'keywords' => ['chôm chôm', 'chôm chôm nhãn', 'chôm chôm thái', 'chôm chôm java', 'nephelium'],
                'content' => <<<'TEXT'
Hồ sơ kỹ thuật canh tác cây Chôm chôm (Nephelium lappaceum) tại Nam Bộ (tham chiếu Viện Cây ăn quả miền Nam - SOFRI):
- Đất, nguồn nước và độ mặn: Trồng tập trung tại vùng phù sa ngọt ĐBSCL (Vĩnh Long, Đồng Tháp) và Đông Nam Bộ (TP. Đồng Nai). Thích hợp đất phù sa ngọt hoặc đất đỏ/xám tơi xốp, giàu hữu cơ, pH 5.0–6.5. Rất nhạy cảm với mặn (độ mặn nước tưới phải < 0.5‰; trên 0.5–1.0‰ lá bị cháy chóp và rìa lá, rụng lá và suy kiệt cây).
- Các giai đoạn chăm sóc trọng tâm: (1) Tỉa cành tạo tán ngay sau thu hoạch & bón phân hữu cơ + vôi phục hồi, nuôi 2–3 đợt đọt non khỏe, (2) Xiết nước tạo khô hạn (khoảng 20–30 ngày tùy giống và chân đất) để cây phân hóa mầm hoa, (3) Trổ bông & Đậu trái (tưới giữ ẩm nhẹ khi hoa nở, bổ sung hoa đực hoặc ong thụ phấn để tăng đậu trái), (4) Nuôi trái & Phòng nứt trái (duy trì độ ẩm đất ổn định trong giai đoạn trái phát triển cơm; tránh để đất khô hạn lâu rồi gặp mưa lớn đột ngột gây nứt trái hàng loạt, bổ sung Canxi-Bo), (5) Thu hoạch khi vỏ chuyển màu đặc trưng theo giống.
- Dịch hại trọng điểm:
  * Bệnh phấn trắng (nấm Oidium nepheliae): phủ lớp phấn trắng trên chồi non, phát hoa và trái non làm khô bông, đen gai và rụng trái; phòng bằng tỉa cành thông thoáng sau thu hoạch, thu gom chùm bông/trái bệnh đem tiêu hủy.
  * Sâu đục trái (Conogethes punctiferalis, Cryptophlebia ombrodelta) và Rệp sáp phấn: vệ sinh vườn, tỉa bỏ trái dị hình hoặc trái đeo quá dày, bảo vệ kiến vàng và thiên địch tự nhiên trong vườn.
TEXT,
            ],

            'cay_co_mui' => [
                'keywords' => ['bưởi', 'bưởi da xanh', 'bưởi năm roi', 'cam sành', 'cam xoàn', 'cây có múi'],
                'content' => <<<'TEXT'
Hồ sơ kỹ thuật canh tác nhóm Cây có múi — Bưởi da xanh, Bưởi Năm Roi, Cam sành (Citrus spp.) tại Nam Bộ (tham chiếu SOFRI):
- Đất, liếp mương và độ mặn: Trồng phổ biến tại các vùng cây ăn trái chủ lực ĐBSCL (Vĩnh Long, Đồng Tháp, Cần Thơ). Đất phù sa tơi xốp, tầng canh tác dày, pH 5.5–6.5; tại ĐBSCL lên liếp đắp mô cao 0.4–0.6 m, thoát nước tốt, mực nước mương cách mặt liếp > 0.6 m. Ngưỡng chịu mặn nước tưới tối đa khoảng 1.0–1.5‰ (tốt nhất < 0.8‰).
- Chăm sóc theo chu kỳ: Tỉa cành tạo tán thông thoáng (loại bỏ cành vượt, cành tăm, cành sâu bệnh trong lòng tán); bón phân hữu cơ hoai mục kết hợp nấm đối kháng Trichoderma 2–3 lần/năm; điều khiển ra đọt non đồng loạt để hạn chế rầy chổng cánh; tỉa trái dị dạng và bao trái bưởi bảo vệ mẫu mã.
- Dịch hại trọng điểm:
  * Bệnh vàng lá thối rễ (nấm Fusarium solani, Phytophthora sp. kết hợp tuyến trùng): thường xảy ra sau ngập úng hoặc đất bí chặt, chua phèn; phòng bằng thoát nước mương liếp triệt để, xới phá váng, bón vôi nâng pH và tăng cường phân hữu cơ + Trichoderma.
  * Bệnh vàng lá gân xanh (Greening) do vi khuẩn truyền qua Rầy chổng cánh (Diaphorina citri): trồng cây giống sạch bệnh, điều khiển đợt đọt non tập trung, nuôi kiến vàng (Oecophylla smaragdina) trong vườn cây có múi để khống chế rầy chổng cánh, sâu vẽ bùa và nhện hại.
TEXT,
            ],

            'nhan_mangcut_thanhlong_mit' => [
                'keywords' => ['nhãn', 'măng cụt', 'thanh long', 'mít thái', 'mít', 'vú sữa', 'ổi', 'chuối'],
                'content' => <<<'TEXT'
Hồ sơ kỹ thuật canh tác cây ăn trái đặc sản Nam Bộ (Nhãn, Măng cụt, Thanh long, Mít Thái, Vú sữa, Ổi, Chuối — tham chiếu SOFRI):
- Cây Nhãn (Ido, Xuồng cơm vàng): Quản lý bệnh chổi rồng bằng giống ít nhiễm (Nhãn Ido), cắt tỉa và tiêu hủy chồi/phát hoa bị biến dạng chổi rồng, kiểm soát nhện lông nhung (Eriophyes dimocarpi) khi cây nhú đọt non.
- Cây Măng cụt: Cây ưa bóng nhẹ giai đoạn kiến thiết (1–3 năm đầu cần trồng cây che bóng tạm), cực nhạy mặn (< 0.5‰); phòng hiện tượng xì mủ trái và sượng múi bằng cách giữ ẩm độ đất ổn định, không để khô hạn xen kẽ ngập nước đột ngột giai đoạn trái lớn.
- Cây Thanh long (Tây Ninh, Đồng Tháp): Lên liếp cao thoát nước mùa mưa, bón nhiều phân hữu cơ hoai mục + Trichoderma; phòng bệnh đốm nâu (Neoscytalidium dimidiatum) bằng vệ sinh cắt tỉa cành bệnh đem tiêu hủy, không tưới phun mưa lên tán khi vườn đang có vết đốm nâu.
- Cây Mít Thái: Đắp mô cao tránh ngập úng gây thối gốc xì mủ; phòng bệnh xơ đen mít (vi khuẩn Pantoea stewartii xâm nhập qua hoa/trái non vào mùa mưa) bằng cách tỉa bớt trái dị dạng, thoát nước tốt, bổ sung Canxi-Bo và bao trái sớm khi trái đạt kích thước chuẩn.
TEXT,
            ],

            'lua_nuoc' => [
                'keywords' => ['lúa', 'lúa nước', 'st25', 'đài thơm 8', 'om18', 'oryza'],
                'content' => <<<'TEXT'
Hồ sơ kỹ thuật canh tác Lúa nước vùng ĐBSCL (tham chiếu Viện Lúa Đồng bằng sông Cửu Long - CLRRI & Cục Trồng trọt):
- Quy trình cốt lõi: Áp dụng kỹ thuật "1 Phải 5 Giảm" (Phải dùng giống xác nhận; Giảm lượng giống gieo sạ xuống 80–100 kg/ha, Giảm phân đạm thừa, Giảm thuốc BVTV, Giảm nước tưới bằng phương pháp tưới ngập – khô xen kẽ AWD, Giảm thất thoát sau thu hoạch).
- Quản lý đất và nước đầu vụ: Cày ải phơi đất hoặc vệ sinh đồng ruộng, xử lý rơm rạ bằng chế phẩm nấm Trichoderma để tránh ngộ độc hữu cơ; vùng đất phèn cần thau chua rửa phèn đầu vụ và bón lân nung chảy/vôi; vùng ven biển theo dõi độ mặn (< 1.0–1.5‰ tùy giai đoạn, giai đoạn mạ và làm đòng – trổ cực nhạy mặn).
- Dịch hại trọng điểm:
  * Rầy nâu (Nilaparvata lugens) & bệnh Vàng lùn - Lùn xoắn lá: gieo sạ đồng loạt, "né rầy" theo lịch khuyến nông địa phương, sạ thưa, không bón thừa đạm, bảo tồn thiên địch (nhện, bọ xít mù xanh) trong 40 ngày đầu sau sạ.
  * Bệnh Đạo ôn lá & Đạo ôn cổ bông (Pyricularia oryzae) và Cháy bìa lá (Xanthomonas oryzae): chọn giống kháng, bón phân cân đối N-P-K theo bảng so màu lá lúa (LCC), giữ mực nước hợp lý.
TEXT,
            ],

            'dua_va_cong_nghiep' => [
                'keywords' => ['dừa', 'dừa xiêm', 'hồ tiêu', 'cà phê', 'mía', 'cao su', 'điều', 'ca cao', 'cói'],
                'content' => <<<'TEXT'
Hồ sơ kỹ thuật canh tác Dừa xiêm & Cây công nghiệp Nam Bộ (Vĩnh Long, Đồng Tháp, Cà Mau & Đông Nam Bộ):
- Cây Dừa xiêm (Cocos nucifera): Thích nghi tốt với vùng đất phù sa ven sông, chịu mặn khá (ngưỡng 4.0–5.0‰ trong ngắn hạn, nhưng kéo dài vẫn giảm đậu trái và nhỏ trái); bồi bùn mương liếp hàng năm, tủ gốc giữ ẩm mùa khô, bón bổ sung phân hữu cơ và Kali/Clo tự nhiên giúp nước dừa ngọt và tăng đậu trái. Phòng trừ Bọ cánh cứng hại đọt dừa (Brontispa longissima) bằng biện pháp sinh học nhân thả ong ký sinh Asecodes hispinarum và nấm xanh Metarhizium anisopliae; vệ sinh vườn diệt nơi sinh sản của Kiến vương (Oryctes rhinoceros).
- Hồ tiêu, Cà phê, Điều, Ca cao (Đông Nam Bộ & xen vườn dừa ĐBSCL): Chú trọng thoát nước tuyệt đối trong mùa mưa để phòng bệnh chết nhanh/chết chậm trên hồ tiêu (Phytophthora capsici), bón phân hữu cơ vi sinh + Trichoderma và tỉa cành thông thoáng.
TEXT,
            ],

            'rau_mau_va_ho_dau' => [
                'keywords' => ['dưa leo', 'khổ qua', 'cải', 'cà chua', 'ớt', 'rau muống', 'bầu', 'bí', 'hành', 'đậu phộng', 'đậu xanh', 'đậu nành', 'đậu đũa', 'đậu đen', 'đậu bắp', 'đậu rồng', 'đậu ván'],
                'content' => <<<'TEXT'
Hồ sơ kỹ thuật canh tác Rau màu & Cây họ đậu tại Nam Bộ (tham chiếu Viện KHKT Nông nghiệp miền Nam - IAS & NAEC):
- Thiết kế liếp và luân canh: Lên liếp cao 25–35 cm trong mùa mưa để thoát nước nhanh, tránh thối rễ và héo xanh vi khuẩn (Ralstonia solanacearum); sử dụng màng phủ nông nghiệp hoặc rơm rạ tủ liếp giữ ẩm, hạn chế cỏ dại và bọ trĩ/rệp chích hút.
- Luân canh cải tạo đất: Luân canh rau màu hoặc lúa nước với nhóm Cây họ đậu (Đậu phộng, Đậu xanh, Đậu nành) giúp vi khuẩn nốt sần Rhizobium cố định đạm sinh học, cắt đứt vòng đời mầm bệnh lưu tồn trong đất.
- Quản lý dịch hại tổng hợp (IPM): Dùng bẫy dính màu vàng/xanh thu hút bọ trĩ, bọ phấn trắng, ruồi đục lá; bón phân hữu cơ hoai mục ủ với Trichoderma ngừa bệnh lở cổ rễ (Rhizoctonia solani, Pythium).
TEXT,
            ],

            'hoa_cay_canh' => [
                'keywords' => ['mai vàng', 'cúc mâm xôi', 'hoa giấy', 'hoa lan', 'vạn thọ', 'hoa hồng', 'hoa súng', 'hoa sen', 'kiểng lá', 'bonsai'],
                'content' => <<<'TEXT'
Hồ sơ kỹ thuật canh tác Hoa và Cây cảnh truyền thống Nam Bộ (Đồng Tháp, Vĩnh Long, TP.HCM):
- Giá thể và nước tưới: Giá thể trồng chậu (Mai vàng, Cúc mâm xôi, Hoa giấy, Vạn thọ) cần tơi xốp, thoát nước cực tốt (phối trộn tro trấu, xơ dừa đã xả chát, vỏ trấu và phân hữu cơ hoai mục + Trichoderma); tuyệt đối không để đọng nước đáy chậu gây thối rễ. Nguồn nước tưới phải ngọt hoàn toàn (độ mặn < 0.3–0.5‰).
- Điều tiết sinh trưởng & Ra hoa Tết:
  * Mai vàng Nam Bộ: Xả tàn/tỉa cành sau Tết, nuôi đọt từ tháng 2 đến tháng 7 âm lịch, từ tháng 8–11 âm lịch tăng Lân và Kali để tạo nụ kim chắc khỏe; tính ngày tuốt lá mai vào khoảng rằm tháng Chạp (13–17/12 âm lịch) tùy kích thước nụ ("vỏ trấu") và thời tiết nắng/lạnh.
  * Cúc mâm xôi & Vạn thọ Tết: Bấm ngọn định kỳ đúng đợt để tạo mâm tán tròn đều, phòng bệnh héo xanh và đốm lá trong giai đoạn mưa cuối mùa.
TEXT,
            ],
        ];
    }

    /**
     * Specialized Southern Vietnam weather, salinity intrusion, and acid-sulfate soil grounding.
     */
    private static function buildRegionalHazardGrounding(string $combined): string
    {
        $isSalinity = mb_stripos($combined, 'mặn') !== false || mb_stripos($combined, 'hạn mặn') !== false;
        $isFloodOrAcid = mb_stripos($combined, 'ngập') !== false || mb_stripos($combined, 'phèn') !== false || mb_stripos($combined, 'mưa') !== false;

        $blocks = [];

        if ($isSalinity) {
            $blocks[] = <<<'SALINITY'
Bảng ngưỡng chịu mặn nước tưới của cây trồng Nam Bộ & Quy trình ứng phó hạn mặn (Viện Cây ăn quả miền Nam - SOFRI):
- Phân nhóm ngưỡng chịu mặn tối đa của nước tưới:
  1. Nhóm rất mẫn cảm (< 0.5‰): Sầu riêng, Chôm chôm, Măng cụt, Hoa kiểng chậu.
  2. Nhóm chịu mặn yếu (0.5 – 1.5‰): Bưởi, Cam, Quýt, Nhãn, Vú sữa, Lúa giai đoạn mạ & trổ.
  3. Nhóm chịu mặn trung bình (1.5 – 3.0‰): Xoài, Mít, Ổi, Chuối.
  4. Nhóm chịu mặn khá (4.0 – 5.0‰): Dừa xiêm, Cói/Lác.
- Nguyên tắc canh tác mùa hạn mặn ĐBSCL: Đo độ mặn trước mỗi lần lấy nước vào mương vườn; củng cố đê bao và lót bạt mương trữ nước ngọt; tỉa bớt cành vô hiệu và trái để giảm thoát hơi nước; tủ gốc dày bằng rơm rạ/lục bình khô (cách gốc 15–20 cm); tuyệt đối KHÔNG xử lý ra hoa rải vụ khi không chủ động đủ nguồn nước ngọt nuôi bông và nuôi trái.
SALINITY;
        }

        if ($isFloodOrAcid) {
            $blocks[] = <<<'FLOOD'
Quy trình quản lý Ngập úng, Xì phèn & Mưa trái mùa tại Nam Bộ (SOFRI & CLRRI):
- Khi vườn bị ngập úng hoặc mưa lớn kéo dài: Khẩn trương bơm thoát nước mương liếp (giữ mực nước mương thấp hơn mặt liếp ít nhất 0.6 m); không đi lại nhiều trên mặt mô khi đất còn nhão để tránh nén chặt đứt rễ tơ; khi đất vừa ráo mặt, xới nhẹ phá váng tạo độ thông thoáng oxy cho vùng rễ.
- Hạ phèn & Phục hồi rễ: Bón vôi nông nghiệp hoặc Lân nung chảy để nâng pH đất, sau 7–10 ngày tưới phân hữu cơ sinh học/humic kết hợp nấm đối kháng Trichoderma để tái tạo rễ tơ và ngăn nấm Phytophthora / Fusarium gây thối rễ.
FLOOD;
        }

        return implode("\n\n", $blocks);
    }
}
