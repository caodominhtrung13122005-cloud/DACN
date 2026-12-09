<?php

declare(strict_types=1);

namespace App\Services\MekaAi;

use App\Models\Crop;
use App\Models\CropGrowthStage;
use Illuminate\Support\Str;
use Throwable;

/**
 * Lightweight Structured RAG Retriever on MySQL + Southern Vietnam Agronomy Knowledge Base.
 *
 * No Vector Database or external Embedding API required:
 * 1. Query Analyzer: detects crop entity (QUESTION priority > sidebar filter) and agronomic intents.
 * 2. Hybrid Retriever: reads published MySQL crops/stages/sources first, falls back to static KB when unseeded.
 * 3. Chunk Scorer & Assembler: ranks individual crop sections and growth stages by keyword & intent relevance,
 *    preserving full care tasks of matched stages instead of blindly truncating.
 * 4. Citation Mapper: returns exact verified `knowledge_sources` corresponding to the retrieved crop/chunks.
 */
class MekaRagRetriever
{
    private const MAX_TOTAL_CHARS = 3400;
    private const MAX_STAGE_CHUNKS = 4;

    /**
     * Alias keywords mapping Vietnamese crop/variety terms to canonical crop names or slugs.
     *
     * @var array<string, array<int, string>>
     */
    private const CROP_ALIASES = [
        'xoai' => ['xoai', 'mangifera', 'cat hoa loc', 'cat chu', 'xoai dai loan'],
        'sau-rieng' => ['sau rieng', 'durio', 'ri6', 'monthong', 'musang king'],
        'lua-nuoc' => ['lua nuoc', 'lua', 'st25', 'dai thom 8', 'om18', 'om5451', 'oryza'],
        'buoi-da-xanh' => ['buoi da xanh', 'buoi nam roi', 'buoi', 'citrus maxima'],
        'chom-chom' => ['chom chom', 'chom chom nhan', 'chom chom thai', 'chom chom java', 'nephelium'],
        'mit-thai' => ['mit thai', 'mit sieu som', 'mit ruot do', 'mit', 'artocarpus'],
        'nhan' => ['nhan', 'nhan ido', 'nhan xuong com vang', 'dimocarpus'],
        'thanh-long' => ['thanh long', 'hylocereus'],
        'dua-xiem' => ['dua xiem', 'dua uong nuoc', 'dua', 'cocos nucifera'],
        'cam-sanh' => ['cam sanh', 'cam xoan', 'citrus nobilis'],
    ];

    /**
     * Intent keyword map (ASCII-normalized) used for chunk ranking.
     *
     * @var array<string, array<int, string>>
     */
    private const INTENT_KEYWORDS = [
        'soil' => ['dat', 'ph', 'liep', 'mo', 'ho trong', 'bon lot', 'phen', 'voi', 'huu co', 'cai tao', 'tho nhuong'],
        'salinity_water' => ['man', 'han man', 'do man', 'nuoc', 'tuoi', 'ngap', 'ung', 'mua', 'muong', 'thoat nuoc', 'khi hau', 'awd', 'xiet nuoc'],
        'pest_disease' => ['sau', 'benh', 'ray', 'than thu', 'xi mu', 'thoi re', 'dom nau', 'xo den', 'choi rong', 'phan trang', 'vang la', 'nhen', 'bo tri', 'ruoi duc qua', 'dao on', 'ray nau', 'bo canh cung', 'kien vuong', 'trichoderma', 'ipm', 'trieu chung', 'la bi'],
        'growth_stage' => ['giai doan', 'ra hoa', 'tro bong', 'dau trai', 'bao trai', 'tia canh', 'tao tan', 'dot non', 'coi dot', 'de nhanh', 'lam dong', 'thu hoach', 'chin', 'sau thu hoach', 'gieo sa', 'xu ly ra hoa', 'rai vu'],
        'harvest_output' => ['thu hoach', 'bao quan', 'dong goi', 'tieu chuan', 'vietgap', 'globalgap', 'dau ra', 'thu mua', 'nguon cung', 'san luong'],
    ];

    /**
     * Retrieve ranked agronomic context and verified citations for a user query.
     *
     * @return array{
     *   groundingText: string,
     *   resolvedCropName: string,
     *   sources: array<int, array<string, string>>,
     *   matchedMySqlCrop: ?Crop,
     *   chunkCount: int,
     *   intents: array<int, string>
     * }
     */
    public static function retrieve(string $cropName, string $question, string $categoryKey = 'other'): array
    {
        $cleanQuestion = trim($question);
        $cleanCrop = trim($cropName);

        if (SouthernAgronomyKnowledgeBase::isPureGreeting(mb_strtolower($cleanQuestion))) {
            return [
                'groundingText' => '',
                'resolvedCropName' => $cleanCrop !== '' ? $cleanCrop : 'Cây trồng Nam Bộ',
                'sources' => [],
                'matchedMySqlCrop' => null,
                'chunkCount' => 0,
                'intents' => [],
            ];
        }

        $questionAscii = self::normalizeAscii($cleanQuestion);
        $cropAscii = self::normalizeAscii($cleanCrop);
        $intents = self::detectIntents($questionAscii);
        $queryTokens = self::extractSearchTokens($questionAscii);

        // 1. Resolve published MySQL crop: QUESTION ALWAYS HAS PRIORITY OVER SIDEBAR FILTER
        $matchedFromQuestion = self::findPublishedCropInText($questionAscii);
        $staticCropMentionedInQuestion = SouthernAgronomyKnowledgeBase::findMatchingProfileKey($cleanQuestion);

        $matchedMySqlCrop = null;
        if ($matchedFromQuestion instanceof Crop) {
            $matchedMySqlCrop = $matchedFromQuestion;
        } elseif ($staticCropMentionedInQuestion === null && $cropAscii !== '' && $cropAscii !== self::normalizeAscii('Cây trồng Nam Bộ')) {
            // Only fall back to sidebar filter cropName if the user question did NOT mention another crop
            $matchedMySqlCrop = self::findPublishedCropInText($cropAscii);
        }

        $blocks = [];
        $sources = [];
        $chunkCount = 0;
        $resolvedCropName = $cleanCrop !== '' ? $cleanCrop : 'Cây trồng Nam Bộ';

        // 2. Build ranked MySQL chunks when a published crop is matched
        if ($matchedMySqlCrop instanceof Crop) {
            $resolvedCropName = (string) $matchedMySqlCrop->common_name;
            $mysqlBuild = self::assembleMySqlCropChunks($matchedMySqlCrop, $queryTokens, $intents);
            if ($mysqlBuild['text'] !== '') {
                $blocks[] = $mysqlBuild['text'];
                $chunkCount += $mysqlBuild['chunkCount'];
            }
            $sources = self::mapCropSources($matchedMySqlCrop);
        } else {
            // 3. Fallback to SouthernAgronomyKnowledgeBase static profile when crop is not yet seeded in MySQL
            $staticProfile = SouthernAgronomyKnowledgeBase::buildCropProfileOnly($cleanCrop, $cleanQuestion);
            if ($staticProfile['content'] !== '') {
                $blocks[] = $staticProfile['content'];
                $chunkCount++;
                if ($staticProfile['cropLabel'] !== '') {
                    $resolvedCropName = $staticProfile['cropLabel'];
                }
            }
        }

        // 4. Append regional hazard grounding (salinity intrusion, flood/acid-sulfate soil) when relevant
        $hazardBlock = SouthernAgronomyKnowledgeBase::buildRegionalHazardBlock(mb_strtolower($cleanQuestion));
        if ($hazardBlock !== '') {
            $blocks[] = $hazardBlock;
            $chunkCount++;
        }

        $assembled = count($blocks) > 0
            ? "\n\n" . implode("\n\n", array_unique($blocks))
            : '';

        if (mb_strlen($assembled) > self::MAX_TOTAL_CHARS) {
            $assembled = rtrim(mb_substr($assembled, 0, self::MAX_TOTAL_CHARS)) . '...';
        }

        return [
            'groundingText' => $assembled,
            'resolvedCropName' => $resolvedCropName,
            'sources' => $sources,
            'matchedMySqlCrop' => $matchedMySqlCrop,
            'chunkCount' => $chunkCount,
            'intents' => $intents,
        ];
    }

    /**
     * Resolve published MySQL crop sources by prioritizing crop mentioned in question first,
     * falling back to selected cropName filter.
     *
     * @return array<int, array<string, string>>
     */
    public static function resolvePublishedCropSources(string $cropName, string $question = ''): array
    {
        try {
            $questionAscii = self::normalizeAscii($question);
            $cropAscii = self::normalizeAscii($cropName);

            $matchedCrop = self::findPublishedCropInText($questionAscii);
            if (! $matchedCrop instanceof Crop) {
                $staticInQuestion = SouthernAgronomyKnowledgeBase::findMatchingProfileKey($question);
                if ($staticInQuestion === null && $cropAscii !== '' && $cropAscii !== self::normalizeAscii('Cây trồng Nam Bộ')) {
                    $matchedCrop = self::findPublishedCropInText($cropAscii);
                }
            }

            if (! $matchedCrop instanceof Crop) {
                return [];
            }

            return self::mapCropSources($matchedCrop);
        } catch (Throwable) {
            return [];
        }
    }

    /**
     * Match a published MySQL Crop inside normalized ASCII text (question or crop filter).
     */
    private static function findPublishedCropInText(string $normalizedText): ?Crop
    {
        if ($normalizedText === '') {
            return null;
        }

        try {
            $publishedCrops = Crop::published()
                ->with([
                    'growthStages' => fn ($q) => $q->orderBy('order_index', 'asc'),
                    'sources',
                ])
                ->get();

            if ($publishedCrops->isEmpty()) {
                return null;
            }

            $bestCrop = null;
            $bestScore = 0;

            foreach ($publishedCrops as $crop) {
                $nameAscii = self::normalizeAscii((string) $crop->common_name);
                $slugPlain = str_replace('-', ' ', strtolower((string) $crop->slug));
                $score = 0;

                if ($nameAscii !== '' && self::matchesWordBoundary($normalizedText, $nameAscii)) {
                    $score = max($score, 20 + strlen($nameAscii));
                }
                if ($slugPlain !== '' && self::matchesWordBoundary($normalizedText, $slugPlain)) {
                    $score = max($score, 18 + strlen($slugPlain));
                }

                $aliases = self::CROP_ALIASES[(string) $crop->slug] ?? [];
                foreach ($aliases as $alias) {
                    if (self::matchesWordBoundary($normalizedText, $alias)) {
                        $score = max($score, 15 + strlen($alias));
                    }
                }

                if ($score > $bestScore) {
                    $bestScore = $score;
                    $bestCrop = $crop;
                }
            }

            return $bestCrop;
        } catch (Throwable) {
            return null;
        }
    }

    /**
     * Rank and assemble chunks from a published MySQL Crop without blind truncation of care tasks.
     *
     * @param array<int, string> $queryTokens
     * @param array<int, string> $intents
     * @return array{text: string, chunkCount: int}
     */
    private static function assembleMySqlCropChunks(Crop $crop, array $queryTokens, array $intents): array
    {
        $header = sprintf(
            'Hồ sơ cây trồng đã thẩm định trong Thư viện MEKAGREEN (%s%s):',
            $crop->common_name,
            $crop->scientific_name ? " — {$crop->scientific_name}" : ''
        );

        $lines = [$header];
        $chunkCount = 1;

        if (! empty($crop->short_description)) {
            $lines[] = '- Tổng quan: ' . self::truncate((string) $crop->short_description, 320);
        }

        // Score soil & climate blocks
        $sectionCandidates = [];
        if (! empty($crop->soil_requirements)) {
            $soilScore = self::scoreText((string) $crop->soil_requirements, $queryTokens)
                + (in_array('soil', $intents, true) ? 12 : 3);
            $sectionCandidates[] = [
                'score' => $soilScore,
                'line' => '- Thổ nhưỡng & làm đất: ' . self::truncate((string) $crop->soil_requirements, 520),
            ];
        }

        if (! empty($crop->climate_requirements)) {
            $climateScore = self::scoreText((string) $crop->climate_requirements, $queryTokens)
                + (in_array('salinity_water', $intents, true) ? 12 : 3);
            $sectionCandidates[] = [
                'score' => $climateScore,
                'line' => '- Khí hậu & nước tưới: ' . self::truncate((string) $crop->climate_requirements, 480),
            ];
        }

        usort($sectionCandidates, static fn (array $a, array $b): int => $b['score'] <=> $a['score']);
        foreach ($sectionCandidates as $sec) {
            $lines[] = $sec['line'];
            $chunkCount++;
        }

        // Score each growth stage individually so matched stages keep ALL relevant tasks & sensitive issues
        if ($crop->growthStages->isNotEmpty()) {
            $scoredStages = [];
            foreach ($crop->growthStages as $stage) {
                if (! $stage instanceof CropGrowthStage) {
                    continue;
                }
                $tasks = is_array($stage->key_care_tasks) ? $stage->key_care_tasks : [];
                $issues = is_array($stage->sensitive_issues) ? $stage->sensitive_issues : [];

                $stageBlob = implode(' ', array_filter([
                    (string) $stage->stage_name,
                    (string) ($stage->description ?? ''),
                    implode(' ', $tasks),
                    implode(' ', $issues),
                ]));

                $score = self::scoreText($stageBlob, $queryTokens);
                // Extra weight when sensitive issues (pests/diseases) directly match query tokens
                if (! empty($issues)) {
                    $issueScore = self::scoreText(implode(' ', $issues), $queryTokens);
                    $score += $issueScore * 2;
                    if (in_array('pest_disease', $intents, true) && $issueScore > 0) {
                        $score += 8;
                    }
                }
                if (in_array('growth_stage', $intents, true)) {
                    $score += 3;
                }

                $scoredStages[] = [
                    'stage' => $stage,
                    'tasks' => $tasks,
                    'issues' => $issues,
                    'score' => $score,
                    'order' => (int) $stage->order_index,
                ];
            }

            // Sort by relevance score descending, keeping natural stage order on tie
            usort($scoredStages, static function (array $a, array $b): int {
                if ($b['score'] !== $a['score']) {
                    return $b['score'] <=> $a['score'];
                }

                return $a['order'] <=> $b['order'];
            });

            $selectedStages = array_slice($scoredStages, 0, self::MAX_STAGE_CHUNKS);
            // Restore chronological order among selected stages for clearer prompt reading
            usort($selectedStages, static fn (array $a, array $b): int => $a['order'] <=> $b['order']);

            $lines[] = '- Các giai đoạn sinh trưởng & lưu ý kỹ thuật phù hợp nhất với câu hỏi:';
            foreach ($selectedStages as $item) {
                /** @var CropGrowthStage $stage */
                $stage = $item['stage'];
                $tasks = $item['tasks'];
                $issues = $item['issues'];

                // Rank tasks inside the stage so query-matching tasks are NEVER dropped
                $rankedTasks = self::rankStringItems($tasks, $queryTokens);
                $durationPart = ! empty($stage->approximate_duration_days)
                    ? " [{$stage->approximate_duration_days}]"
                    : '';

                $stageLine = "  * {$stage->stage_name}{$durationPart}";
                if (! empty($issues)) {
                    $stageLine .= ' (Dịch hại/rủi ro nhạy cảm: ' . implode(', ', $issues) . ')';
                }
                if (! empty($rankedTasks)) {
                    $stageLine .= ' — ' . self::truncate(implode('; ', $rankedTasks), 520);
                }
                $lines[] = $stageLine;
                $chunkCount++;
            }
        }

        if ($crop->sources->isNotEmpty()) {
            $sourceLabels = $crop->sources
                ->map(static fn ($s): string => trim($s->title . ($s->legal_decision_no ? " ({$s->legal_decision_no})" : '')))
                ->filter()
                ->values()
                ->all();
            if (! empty($sourceLabels)) {
                $lines[] = '- Nguồn tài liệu chính thống đã đối chiếu: ' . implode(' | ', $sourceLabels);
            }
        }

        return [
            'text' => implode("\n", $lines),
            'chunkCount' => $chunkCount,
        ];
    }

    /**
     * @return array<int, array<string, string>>
     */
    private static function mapCropSources(Crop $crop): array
    {
        if ($crop->sources->isEmpty()) {
            return [];
        }

        return $crop->sources
            ->map(static function ($src): array {
                $item = [
                    'id' => (string) ($src->code ?: "src-{$src->id}"),
                    'title' => (string) $src->title,
                    'organization' => (string) ($src->author_organization ?: $src->publisher ?: 'Cơ quan chuyên môn nông nghiệp'),
                ];
                if (! empty($src->legal_decision_no)) {
                    $item['legalDecisionNo'] = (string) $src->legal_decision_no;
                }
                if (! empty($src->url)) {
                    $item['url'] = (string) $src->url;
                }

                return $item;
            })
            ->values()
            ->all();
    }

    /**
     * @return array<int, string>
     */
    private static function detectIntents(string $questionAscii): array
    {
        if ($questionAscii === '') {
            return [];
        }

        $detected = [];
        foreach (self::INTENT_KEYWORDS as $intent => $keywords) {
            foreach ($keywords as $kw) {
                if (self::matchesWordBoundary($questionAscii, $kw)) {
                    $detected[] = $intent;
                    break;
                }
            }
        }

        return $detected;
    }

    /**
     * Extract meaningful Vietnamese/ASCII n-grams (single words >= 2 chars and adjacent bigrams) for scoring.
     *
     * @return array<int, string>
     */
    private static function extractSearchTokens(string $normalizedAscii): array
    {
        if ($normalizedAscii === '') {
            return [];
        }

        $stopwords = [
            'cho', 'hoi', 'la', 'gi', 'nhu', 'the', 'nao', 'bao', 'nhieu', 'cua', 'tai', 'o',
            'va', 'hay', 'hoac', 'voi', 'trong', 'khi', 'thi', 'co', 'khong', 'duoc', 'can',
            'nen', 'lam', 'sao', 'cach', 'mot', 'cac', 'nhung', 'nay', 'do', 'toi', 'ban', 'meka', 'ai',
        ];

        $rawWords = preg_split('/[^a-z0-9]+/', $normalizedAscii) ?: [];
        $words = array_values(array_filter(
            $rawWords,
            static fn (string $w): bool => strlen($w) >= 2 && ! in_array($w, $stopwords, true)
        ));

        $tokens = $words;
        $count = count($words);
        for ($i = 0; $i < $count - 1; $i++) {
            $tokens[] = $words[$i] . ' ' . $words[$i + 1];
        }

        return array_values(array_unique($tokens));
    }

    /**
     * @param array<int, string> $queryTokens
     */
    private static function scoreText(string $text, array $queryTokens): int
    {
        if ($text === '' || count($queryTokens) === 0) {
            return 0;
        }

        $haystack = self::normalizeAscii($text);
        $score = 0;

        foreach ($queryTokens as $token) {
            if (str_contains($haystack, $token)) {
                $score += str_contains($token, ' ') ? 5 : 2;
            }
        }

        return $score;
    }

    /**
     * Prioritize items that match the user's question first, preserving remaining items in original order.
     *
     * @param array<int, string> $items
     * @param array<int, string> $queryTokens
     * @return array<int, string>
     */
    private static function rankStringItems(array $items, array $queryTokens): array
    {
        if (count($items) <= 1 || count($queryTokens) === 0) {
            return array_values($items);
        }

        $indexed = [];
        foreach (array_values($items) as $idx => $item) {
            $indexed[] = [
                'text' => (string) $item,
                'score' => self::scoreText((string) $item, $queryTokens),
                'idx' => $idx,
            ];
        }

        usort($indexed, static function (array $a, array $b): int {
            if ($b['score'] !== $a['score']) {
                return $b['score'] <=> $a['score'];
            }

            return $a['idx'] <=> $b['idx'];
        });

        return array_map(static fn (array $row): string => $row['text'], $indexed);
    }

    private static function normalizeAscii(string $value): string
    {
        $trimmed = trim($value);
        if ($trimmed === '') {
            return '';
        }

        return preg_replace('/\s+/', ' ', Str::ascii(mb_strtolower($trimmed))) ?: '';
    }

    private static function matchesWordBoundary(string $text, string $needle): bool
    {
        if ($text === '' || $needle === '') {
            return false;
        }

        return (bool) preg_match('/(?:^|[^a-z0-9])' . preg_quote($needle, '/') . '(?:$|[^a-z0-9])/', $text);
    }

    private static function truncate(string $value, int $maxLength): string
    {
        $trimmed = trim($value);
        if ($trimmed === '' || mb_strlen($trimmed) <= $maxLength) {
            return $trimmed;
        }

        return rtrim(mb_substr($trimmed, 0, $maxLength)) . '...';
    }
}
