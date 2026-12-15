<?php

declare(strict_types=1);

namespace App\Services\MekaAi;

use Illuminate\Support\Str;

/**
 * 4-Layer Southern Vietnam Agronomy Lexicon & Diacritic-Safe Intent Analyzer (Master Plan V2).
 *
 * Strictly separates:
 * - Layer 1 (weight 1.00): Pure 1:1 lexical/dialect synonyms (bông <-> hoa, trái <-> quả, liếp <-> luống).
 * - Layer 2 (weight 0.65): Symptom -> Multi-Cause Candidate Expansion (xì mủ != single Phytophthora,
 *   vàng lá != single disease) with mandatory differential-diagnosis note.
 * - Layer 3 (weight 0.40): Soil / Ecology Distinction (đất chua != đất phèn) with safety distinction note.
 * - Layer 4 (weight 0.90): Crop-Scoped Technique Family (rút nước/phơi ruộng on rice -> AWD;
 *   siết nước on durian/mango -> flowering induction, NEVER mixing AWD into orchards).
 */
class VietnamAgronomyLexicon
{
    /**
     * Layer 1: Pure lexical / Southern dialect synonyms (weight 1.0).
     *
     * @var array<string, array<int, string>>
     */
    private const LAYER1_SYNONYMS = [
        'bong' => ['hoa', 'phat hoa', 'ra hoa'],
        'trai' => ['qua', 'dau trai', 'nuoi trai'],
        'coi dot' => ['dot non', 'choi non'],
        'dot non' => ['coi dot', 'choi non'],
        'liep' => ['luong', 'muong liep', 'len liep'],
        'len luong' => ['len liep', 'dap mo', 'thoat nuoc'],
        'day giong' => ['cay giong', 'giong cay', 'giong'],
        'sa' => ['gieo sa', 'luong giong'],
        'cay co mui' => ['buoi', 'cam sanh', 'quyt', 'chanh'],
        'nuoc man' => ['do man', 'han man', 'xam nhap man'],
        'suong com' => ['chay mui', 'roi loan sinh ly'],
    ];

    /**
     * Layer 2: Multi-cause symptom expansion (weight 0.65 — NEVER equates symptom to 1 pathogen).
     *
     * @var array<string, array{triggers: array<int, string>, candidates: array<int, string>, note: string}>
     */
    private const LAYER2_SYMPTOMS = [
        'gummosis' => [
            'triggers' => ['xi mu', 'chay nhua', 'nut than xi mu'],
            'candidates' => ['phytophthora', 'thoi re', 'sau duc than', 'ung nuoc', 'benh hai'],
            'note' => 'Triệu chứng xì mủ / chảy nhựa thân có thể do nhiều nguyên nhân (nấm Phytophthora, nấm Lasiodiplodia, sâu đục thân hoặc úng rễ/tổn thương cơ giới); hãy nêu các khả năng chính và cách kiểm tra phân biệt, không khẳng định 100% một tác nhân duy nhất.',
        ],
        'yellowing' => [
            'triggers' => ['vang la', 'la vang'],
            'candidates' => ['thoi re', 'fusarium', 'phytophthora', 'tuyen trung', 'ngap ung', 'greening', 'nhiem man', 'thieu dinh duong'],
            'note' => 'Triệu chứng vàng lá có nhiều nguyên nhân (thối rễ do nấm/tuyến trùng, ngập úng, đất chua phèn, thiếu dinh dưỡng, nhiễm mặn hoặc vàng lá gân xanh Greening trên cây có múi); cần phân biệt rõ theo biểu hiện rễ, gân lá và điều kiện đất nước.',
        ],
        'fruit_drop' => [
            'triggers' => ['rung trai non', 'rung qua non', 'rung bong'],
            'candidates' => ['canxi bo', 'soc nuoc', 'han man', 'canh tranh dot non', 'sau duc qua', 'bo tri', 'than thu'],
            'note' => 'Hiện tượng rụng bông / rụng trái non có thể xuất phát từ sinh lý (sốc nước, nắng nóng, cạnh tranh đọt non, thiếu Canxi-Bo) hoặc sâu bệnh (thán thư, sâu đục quả, bọ trĩ); nên phân biệt cả hai nhóm nguyên nhân.',
        ],
        'leaf_burn' => [
            'triggers' => ['chay bia la', 'chay la', 'kho dau gai'],
            'candidates' => ['do man', 'han man', 'nang nong', 'soc nuoc', 'phan bon'],
            'note' => 'Cháy bìa lá hoặc khô đầu gai mùa nắng có thể do nhiễm mặn nước tưới, sốc nhiệt/hạn, hoặc ngộ độc phân bón; khuyến nghị đo độ mặn nước tưới và kiểm tra ẩm độ đất trước khi kết luận.',
        ],
    ];

    /**
     * Layer 3: Soil & ecology distinction (ordinary acid soil != acid sulfate soil).
     *
     * @var array<string, array{triggers: array<int, string>, related: array<int, string>, note: string}>
     */
    private const LAYER3_SOIL_DISTINCTION = [
        'acid_sulfate' => [
            'triggers' => ['dat phen', 'xi phen', 'phen tiem tang', 'phen hoat dong', 'rua phen'],
            'related' => ['thau chua rua phen', 'lan nung chay', 'bon voi', 'ph', 'khong cay sau'],
            'note' => 'Đất phèn (phèn hoạt động / phèn tiềm tàng giàu Al3+, Fe2+, SO4^2- vùng Đồng Tháp Mười, Tứ Giác Long Xuyên, U Minh) khác với đất chua thông thường: tuyệt đối KHÔNG cày sâu làm xáo trộn tầng sinh phèn, cần rửa phèn và giữ ẩm/nâng pH đúng quy trình.',
        ],
        'ordinary_acid' => [
            'triggers' => ['dat chua', 'chua nhe', 'ph thap', 'ha ph'],
            'related' => ['bon voi', 'ph', 'huu co', 'cai tao dat'],
            'note' => 'Phân biệt đất chua thông thường (pH thấp do rửa trôi/bón phân hóa học kéo dài — cải tạo chủ yếu bằng bón vôi nông nghiệp + phân hữu cơ) với đất phèn (có tầng sinh phèn cần rửa phèn, không cày sâu).',
        ],
    ];

    /**
     * Layer 4: Crop-scoped agronomic techniques (prevents mixing Rice AWD into Fruit orchards).
     *
     * @var array<string, array{triggers: array<int, string>, rice_terms: array<int, string>, fruit_terms: array<int, string>}>
     */
    private const LAYER4_CROP_TECHNIQUES = [
        'water_drawdown' => [
            'triggers' => ['rut nuoc', 'phoi ruong', 'siet nuoc', 'xiet nuoc', 'awd', 'uot kho xen ke', 'ngap kho xen ke'],
            'rice_terms' => ['awd', 'tuoi ngap kho xen ke', '15 - 20 cm', '15 - 40', 'de nhanh', 'truoc thu hoach'],
            'fruit_terms' => ['phan hoa mam hoa', 'xu ly ra hoa', 'muc nuoc muong', 'ngan man', 'tao kho han'],
        ],
    ];

    /**
     * Diacritic-sensitive Vietnamese pest/disease indicators.
     * Prevents "sầu riêng" or "sau thu hoạch" (ASCII "sau") from matching "sâu" (insect pest)!
     *
     * @var array<int, string>
     */
    private const DIACRITIC_PEST_DISEASE_TERMS = [
        'sâu', 'sâu hại', 'sâu bệnh', 'sâu đục', 'sâu vẽ bùa', 'sâu đầu đen', 'sâu tơ', 'sâu keo',
        'sùng', 'bọ hà', 'bọ trĩ', 'bọ cánh cứng', 'bọ xít', 'bọ nhảy', 'kiến vương',
        'rầy', 'rầy nâu', 'rầy bông', 'rầy chổng cánh', 'rầy nhảy', 'rệp', 'rệp sáp', 'nhện đỏ', 'nhện lông nhung',
        'ruồi đục quả', 'ốc bươu vàng', 'tuyến trùng',
        'bệnh', 'nấm', 'vi khuẩn', 'virus', 'thán thư', 'xì mủ', 'chảy nhựa', 'thối rễ', 'thối gốc',
        'thối cành', 'thối đầu trái', 'thối nụ', 'thối cuống', 'đen bông', 'đốm nâu', 'xơ đen', 'chổi rồng', 'đạo ôn',
        'lem lép hạt', 'vàng lá', 'phấn trắng', 'ghẻ sẹo', 'loét', 'héo xanh', 'héo vàng', 'héo rũ',
        'sương mai', 'gỉ trắng', 'rỉ sắt', 'khảm lá', 'chết nhanh', 'chết chậm', 'nấm hồng',
        'phytophthora', 'fusarium', 'trichoderma', 'greening', 'ipm', 'thiên địch', 'dịch hại',
        'sẹo da cám', 'mắt én', 'xoăn lá', 'đốm lõm', 'mọc chùm', 'ăn khuyết', 'cháy múi', 'sượng cơm', 'sượng trái',
    ];

    /**
     * Diacritic-safe intent map covering all 12 canonical knowledge topics.
     *
     * @var array<string, array<int, string>>
     */
    private const INTENT_KEYWORDS_ASCII = [
        'soil' => [
            'dat', 'ph', 'liep', 'luong', 'len luong', 'len liep', 'dap mo', 'mo dat', 'mo trong',
            'ho trong', 'bon lot', 'phen', 'dat chua', 'voi', 'cai tao', 'tho nhuong', 'san phang',
            'mat do', 'khoang cach trong', 'khoang cach', 'tru trong', 'luon canh', 'luan canh', 'chai cung',
        ],
        'salinity_water' => [
            'man', 'han man', 'do man', 'nuoc', 'tuoi', 'ngap', 'ung', 'mua', 'muong',
            'thoat nuoc', 'khi hau', 'awd', 'siet nuoc', 'xiet nuoc', 'phoi ruong', 'rut nuoc',
            'nang nong', 'suong muoi', 'kho han', 'ms/cm', 'ec', 'phan nghin', 'dong cong', 'tru nuoc',
        ],
        'growth_stage' => [
            'giai doan', 'ra hoa', 'tro bong', 'ra bong', 'dau trai', 'bao trai', 'tia canh', 'tao tan',
            'tuyen trai', 'chong den', 'dot non', 'coi dot', 'de nhanh', 'lam dong', 'gieo sa',
            'xu ly ra hoa', 'rai vu', 'sinh truong', 'sinh hoc', 'dac diem', 'dac tinh', 'uu nhuoc diem', 'sieu som', 'giong', 'bon phan',
            'phan bon', 'huu co', 'npk', 'n-p-k', 'canxi-bo', 'kali', 'dinh duong', 'nuoi trai',
            'nuoi bong', 'phuc hoi', 'rung trai', 'nut trai', 'suong com', 'chay mui', 'suong trai',
            'thu phan', 'tuot la', 'khai thac mu', 'kien thiet', 'quy trinh', 'goi ky thuat', 'gian chu t',
            '1 phai 5 giam', 'luong giong', 'day giong', 'mang phu',
        ],
        'harvest_output' => [
            'thu hoach', 'bao quan', 'dong goi', 'tieu chuan', 'vietgap', 'globalgap', 'dau ra',
            'thu mua', 'nguon cung', 'san luong', 'do chin', 'rom ra', 'thuong pham', 'xuat khau',
            'van chuyen', 'nhat ky canh tac', 'thoi gian cach ly', 'ton du',
        ],
    ];

    /**
     * Southern Vietnam crop & agronomy domain indicators (including Wave 1–3 crops and common field tasks).
     *
     * @var array<int, string>
     */
    private const EXTRA_SOUTHERN_CROP_AND_AGRONOMY_TERMS = [
        'vu sua', 'mang cut', 'oi', 'oi le', 'oi nu hoang', 'chuoi', 'dua hau', 'bap', 'ngo',
        'khoai lang', 'khoai mi', 'san', 'ho tieu', 'dieu', 'cao su', 'ca phe',
        'quyt', 'quyt hong', 'quyt duong', 'chanh', 'chanh khong hat', 'mang cau', 'na', 'man',
        'du du', 'ca chua', 'dua leo', 'ot', 'ot chi thien', 'kho qua', 'cai xanh', 'rau muong',
        'dau nanh', 'dau phong', 'dau xanh', 'mia', 'mia duong', 'mai vang',
        'len luong', 'day giong', 'bo ha', 'sung khoai', 'ton du thuoc', 'thuoc hoa hoc',
        'trai vu', 'chong den', 'mat do trong', 'khoang cach trong', 'bo re', 'tuyen trung',
        'coi dot', 'dot non', 'mat en', 'seo da cam', 'dom lom', 'chay bia la', 'khai thac mu',
        'kiwi', 'tao fuji',
    ];

    /**
     * Analyze a question with all 4 lexicon layers and diacritic-safe intent detection.
     *
     * @return array{
     *   intents: array<int, string>,
     *   topicWeights: array<string, float>,
     *   expandedTokens: array<int, array{token: string, weight: float, layer: int}>,
     *   advisoryNotes: array<int, string>,
     *   hasAgronomySignal: bool,
     *   isSalinityQuery: bool,
     *   isAcidSulfateQuery: bool,
     *   isOrdinaryAcidSoilQuery: bool,
     *   isFloodOrRainQuery: bool,
     *   isQuantitativeQuery: bool
     * }
     */
    public static function analyze(string $question, ?string $resolvedCropSlug = null): array
    {
        $clean = trim($question);
        $lowerUtf8 = mb_strtolower($clean);
        $ascii = self::normalizeAscii($clean);

        $intents = self::detectIntentsDiacriticSafe($lowerUtf8, $ascii);
        $topicWeights = self::inferTopicWeights($lowerUtf8, $ascii, $intents);
        $expandedTokens = [];
        $advisoryNotes = [];

        // Layer 1: Pure lexical synonyms (1.0x)
        foreach (self::LAYER1_SYNONYMS as $trigger => $synonyms) {
            if (self::matchesWordBoundary($ascii, $trigger)) {
                foreach ($synonyms as $syn) {
                    $expandedTokens[] = ['token' => $syn, 'weight' => 1.0, 'layer' => 1];
                }
            }
        }

        // Layer 2: Multi-cause symptom expansion (0.65x + differential advisory note)
        foreach (self::LAYER2_SYMPTOMS as $symptom) {
            foreach ($symptom['triggers'] as $trigger) {
                if (self::matchesWordBoundary($ascii, $trigger)) {
                    foreach ($symptom['candidates'] as $cand) {
                        $expandedTokens[] = ['token' => $cand, 'weight' => 0.65, 'layer' => 2];
                    }
                    $advisoryNotes[] = $symptom['note'];
                    break;
                }
            }
        }

        // Layer 3: Soil / Ecology distinction (0.4x — acid soil != acid sulfate soil)
        $isAcidSulfate = false;
        foreach (self::LAYER3_SOIL_DISTINCTION['acid_sulfate']['triggers'] as $trigger) {
            if (self::matchesWordBoundary($ascii, $trigger)) {
                $isAcidSulfate = true;
                break;
            }
        }

        $isOrdinaryAcid = false;
        foreach (self::LAYER3_SOIL_DISTINCTION['ordinary_acid']['triggers'] as $trigger) {
            if (self::matchesWordBoundary($ascii, $trigger)) {
                $isOrdinaryAcid = true;
                break;
            }
        }

        if ($isAcidSulfate) {
            foreach (self::LAYER3_SOIL_DISTINCTION['acid_sulfate']['related'] as $rel) {
                $expandedTokens[] = ['token' => $rel, 'weight' => 0.4, 'layer' => 3];
            }
            $advisoryNotes[] = self::LAYER3_SOIL_DISTINCTION['acid_sulfate']['note'];
        }
        if ($isOrdinaryAcid) {
            foreach (self::LAYER3_SOIL_DISTINCTION['ordinary_acid']['related'] as $rel) {
                $expandedTokens[] = ['token' => $rel, 'weight' => 0.4, 'layer' => 3];
            }
            $advisoryNotes[] = self::LAYER3_SOIL_DISTINCTION['ordinary_acid']['note'];
        }

        // Layer 4: Crop-scoped technique family (0.9x — rice AWD vs orchard water stress)
        foreach (self::LAYER4_CROP_TECHNIQUES as $tech) {
            $triggered = false;
            foreach ($tech['triggers'] as $trigger) {
                if (self::matchesWordBoundary($ascii, $trigger)) {
                    $triggered = true;
                    break;
                }
            }
            if (! $triggered) {
                continue;
            }

            if ($resolvedCropSlug === 'lua-nuoc' || self::matchesWordBoundary($ascii, 'lua') || self::matchesWordBoundary($ascii, 'ruong') || self::matchesWordBoundary($ascii, 'awd')) {
                foreach ($tech['rice_terms'] as $rt) {
                    $expandedTokens[] = ['token' => $rt, 'weight' => 0.9, 'layer' => 4];
                }
            } elseif ($resolvedCropSlug !== null) {
                foreach ($tech['fruit_terms'] as $ft) {
                    $expandedTokens[] = ['token' => $ft, 'weight' => 0.9, 'layer' => 4];
                }
            }
        }

        $isSalinity = mb_stripos($lowerUtf8, 'mặn') !== false
            || mb_stripos($lowerUtf8, 'hạn mặn') !== false
            || str_contains($ascii, 'ms/cm')
            || self::matchesWordBoundary($ascii, 'phan nghin');

        $isFloodOrRain = mb_stripos($lowerUtf8, 'ngập') !== false
            || mb_stripos($lowerUtf8, 'úng') !== false
            || mb_stripos($lowerUtf8, 'phèn') !== false
            || mb_stripos($lowerUtf8, 'mưa') !== false;

        $isQuantitative = (bool) preg_match(
            '/(?:bao\s+nhiêu|ngưỡng|tối\s+đa|tối\s+ưu|mấy|cm|kg\/ha|‰|phần\s+nghìn|ms\/cm|\bpH\b|mật\s+độ|khoảng\s+cách|quyết\s+định|qđ)/iu',
            $clean
        );

        $hasAgronomySignal = count($intents) > 0
            || self::containsAnyAsciiKeyword($ascii, self::EXTRA_SOUTHERN_CROP_AND_AGRONOMY_TERMS);

        // Deduplicate expanded tokens keeping highest weight per token
        $dedupTokens = [];
        foreach ($expandedTokens as $entry) {
            $t = $entry['token'];
            if (! isset($dedupTokens[$t]) || $entry['weight'] > $dedupTokens[$t]['weight']) {
                $dedupTokens[$t] = $entry;
            }
        }

        return [
            'intents' => $intents,
            'topicWeights' => $topicWeights,
            'expandedTokens' => array_values($dedupTokens),
            'advisoryNotes' => array_values(array_unique($advisoryNotes)),
            'hasAgronomySignal' => $hasAgronomySignal,
            'isSalinityQuery' => $isSalinity,
            'isAcidSulfateQuery' => $isAcidSulfate,
            'isOrdinaryAcidSoilQuery' => $isOrdinaryAcid,
            'isFloodOrRainQuery' => $isFloodOrRain,
            'isQuantitativeQuery' => $isQuantitative,
        ];
    }

    /**
     * Diacritic-safe intent detector fixing the baseline bug where "sầu riêng" matched "sâu".
     *
     * @return array<int, string>
     */
    public static function detectIntentsDiacriticSafe(string $lowerUtf8, string $ascii): array
    {
        if ($ascii === '') {
            return [];
        }

        $detected = [];

        foreach (self::INTENT_KEYWORDS_ASCII as $intent => $keywords) {
            foreach ($keywords as $kw) {
                if (self::matchesWordBoundary($ascii, $kw)) {
                    $detected[] = $intent;
                    break;
                }
            }
        }

        // Diacritic-safe fertilization cue ("bón" != "bốn"/"bồn"/"bòn")
        if (
            self::matchesUnicodeWordBoundary($lowerUtf8, 'bón')
            || self::containsAnyAsciiKeyword($ascii, ['bon luc nao', 'bon khi nao', 'vay bon'])
        ) {
            $detected[] = 'growth_stage';
        }

        // Pest/disease check MUST use diacritic-aware matching for Vietnamese words like "sâu" vs "sầu"/"sau"
        foreach (self::DIACRITIC_PEST_DISEASE_TERMS as $term) {
            if (self::matchesUnicodeWordBoundary($lowerUtf8, $term)) {
                $detected[] = 'pest_disease';
                break;
            }
        }

        return array_values(array_unique($detected));
    }

    /**
     * Map query cues directly to the 12 canonical AgronomyKnowledgeChunk topic_keys.
     *
     * @param array<int, string> $intents
     * @return array<string, float>
     */
    private static function inferTopicWeights(string $lowerUtf8, string $ascii, array $intents): array
    {
        $weights = [];

        $addWeight = static function (string $topic, float $w) use (&$weights): void {
            $weights[$topic] = max($weights[$topic] ?? 0.0, $w);
        };

        if (self::containsAnyAsciiKeyword($ascii, ['dac diem', 'giong', 'sinh hoc', 'quy trinh', 'goi ky thuat', 'uu nhuoc diem', 'khac nhau', '1 phai 5 giam', 'gian chu t'])) {
            $addWeight('overview_varieties', 1.0);
        }
        if (in_array('soil', $intents, true) || self::containsAnyAsciiKeyword($ascii, ['ph', 'len liep', 'len luong', 'dap mo', 'dat phen', 'dat chua', 'san phang', 'cai tao dat'])) {
            $addWeight('soil_land_prep', 1.0);
        }
        if (in_array('salinity_water', $intents, true)) {
            $addWeight('salinity_water_climate', 1.1);
        }
        if (self::containsAnyAsciiKeyword($ascii, ['khoang cach', 'mat do', 'luong giong', 'sa hang', 'sa cum', 'day giong', 'cay giong'])) {
            $addWeight('planting_density', 1.1);
        }
        if (self::containsAnyAsciiKeyword($ascii, ['giai doan', 'lam dong', 'tro bong', 'de nhanh', 'tu ra nu', 'sinh truong', 'sau thu hoach'])) {
            $addWeight('growth_stages', 0.95);
        }
        if (self::containsAnyAsciiKeyword($ascii, ['tia canh', 'tao tan', 'ra hoa', 'tuyen trai', 'bao trai', 'chong den', 'cat tia', 'thu phan', 'tuot la'])) {
            $addWeight('pruning_canopy_flowering', 1.1);
        }
        if (
            self::matchesUnicodeWordBoundary($lowerUtf8, 'bón')
            || self::containsAnyAsciiKeyword($ascii, ['bon phan', 'phan bon', 'bon luc nao', 'bon khi nao', 'vay bon', 'lieu luong', 'huu co', 'npk', 'n-p-k', 'canxi-bo', 'kali', 'dinh duong', 'vi luong', 'nuoi trai'])
        ) {
            $addWeight('nutrition_fertilizer', 1.1);
        }
        if (self::matchesAnyUnicodeTerm($lowerUtf8, ['sâu', 'rầy', 'rệp', 'nhện', 'bọ trĩ', 'ruồi đục quả', 'bọ cánh cứng', 'kiến vương', 'kiến vàng', 'sùng', 'bọ hà', 'bọ xít', 'bọ nhảy', 'tuyến trùng', 'ốc bươu vàng', 'thiên địch', 'ong ký sinh'])) {
            $addWeight('pests_insects', 1.1);
        }
        if (self::matchesAnyUnicodeTerm($lowerUtf8, ['bệnh', 'nấm', 'vi khuẩn', 'virus', 'thán thư', 'xì mủ', 'thối rễ', 'thối gốc', 'đốm nâu', 'xơ đen', 'chổi rồng', 'đạo ôn', 'phấn trắng', 'greening', 'vàng lá', 'phytophthora', 'fusarium', 'trichoderma', 'héo xanh', 'héo vàng', 'sương mai', 'khảm lá', 'chết nhanh', 'chết chậm', 'ghẻ sẹo', 'loét'])) {
            $addWeight('diseases_pathology', 1.1);
        }
        if (self::containsAnyAsciiKeyword($ascii, ['sinh ly', 'chay mui', 'suong com', 'suong trai', 'nut trai', 'rung trai non', 'kho chay dau gai', 'chay bia la'])) {
            $addWeight('physiological_disorders', 1.1);
        }
        if (self::containsAnyAsciiKeyword($ascii, ['thu hoach', 'do chin', 'bao quan', 'rom ra', 'van chuyen', 'do tuoi trai'])) {
            $addWeight('harvest_postharvest', 1.05);
        }
        if (self::containsAnyAsciiKeyword($ascii, ['vietgap', 'globalgap', 'ma so vung trong', 'nhat ky', 'dau ra', 'thu mua', 'xuat khau', 'thoi gian cach ly', 'ton du'])) {
            $addWeight('standards_output_safety', 1.05);
        }

        // Default broad boost when pest_disease intent is set without specific insect/disease subtype
        if (in_array('pest_disease', $intents, true) && ! isset($weights['pests_insects']) && ! isset($weights['diseases_pathology'])) {
            $addWeight('diseases_pathology', 0.9);
            $addWeight('pests_insects', 0.85);
        }

        return $weights;
    }

    public static function normalizeAscii(string $value): string
    {
        $trimmed = trim($value);
        if ($trimmed === '') {
            return '';
        }

        return preg_replace('/\s+/', ' ', Str::ascii(mb_strtolower($trimmed))) ?: '';
    }

    /**
     * @param array<int, string> $keywords
     */
    public static function containsAnyAsciiKeyword(string $haystackAscii, array $keywords): bool
    {
        foreach ($keywords as $kw) {
            if ($kw !== '' && self::matchesWordBoundary($haystackAscii, $kw)) {
                return true;
            }
        }

        return false;
    }

    public static function matchesWordBoundary(string $textAscii, string $needleAscii): bool
    {
        if ($textAscii === '' || $needleAscii === '') {
            return false;
        }

        return (bool) preg_match('/(?:^|[^a-z0-9])' . preg_quote($needleAscii, '/') . '(?:$|[^a-z0-9])/', $textAscii);
    }

    /**
     * @param array<int, string> $terms
     */
    private static function matchesAnyUnicodeTerm(string $lowerUtf8, array $terms): bool
    {
        foreach ($terms as $term) {
            if (self::matchesUnicodeWordBoundary($lowerUtf8, $term)) {
                return true;
            }
        }

        return false;
    }

    public static function matchesUnicodeWordBoundary(string $lowerUtf8, string $needleUtf8): bool
    {
        if ($lowerUtf8 === '' || $needleUtf8 === '') {
            return false;
        }

        return (bool) preg_match(
            '/(?<![\p{L}\p{N}])' . preg_quote($needleUtf8, '/') . '(?![\p{L}\p{N}])/iu',
            $lowerUtf8
        );
    }
}
