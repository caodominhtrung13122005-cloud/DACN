<?php

declare(strict_types=1);

namespace App\Services\MekaAi;

use App\Models\AgronomyKnowledgeChunk;
use App\Models\Crop;
use App\Models\CropGrowthStage;
use App\Models\KnowledgeSource;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Throwable;

/**
 * Structured Chunk RAG V2 Retriever on MySQL + 4-Layer VietnamAgronomyLexicon.
 *
 * Key GĐ8.1 guarantees:
 * 1. Diacritic-safe Domain & Intent Analyzer (fixes "sầu riêng" -> "sâu" false positive).
 * 2. Distinguishes Domain Routing (`domain`, `ragRequested`) from Actual Verified Retrieval (`ragRetrieved`, `coverageTier`).
 * 3. Queries strictly `verifiedActive()` rows in `agronomy_knowledge_chunks` (double-locked on verified chunk + verified source).
 * 4. Multi-signal ChunkReranker + ElasticContextAssembler (1,800-token dynamic spillover, 0% mid-chunk truncation).
 * 5. Emits `[E1..Ek]` evidence handles with chunk-level verified sources (eliminating crop-level off-topic source leaks).
 */
class MekaRagRetriever
{
    /**
     * Alias keywords mapping Vietnamese crop/variety terms to canonical crop slugs.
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
        'nhan' => ['nhan ido', 'nhan xuong com vang', 'dimocarpus'],
        'thanh-long' => ['thanh long', 'hylocereus'],
        'dua-xiem' => ['dua xiem', 'dua uong nuoc', 'cocos nucifera'],
        'cam-sanh' => ['cam sanh', 'cam xoan', 'citrus nobilis'],
    ];

    /**
     * Unpublished / out-of-catalog crop names that must be recognized as specific crops
     * so Meka AI enters Tier 2 honest fallback (zero fake sources) instead of leaking unrelated regional sources.
     *
     * @var array<int, string>
     */
    private const UNVERIFIED_SPECIFIC_CROPS = [
        'vu sua', 'mang cut', 'oi', 'chuoi', 'dua hau', 'bap', 'ngo', 'khoai lang', 'khoai mi',
        'ho tieu', 'dieu', 'cao su', 'ca phe', 'quyt', 'chanh', 'mang cau', 'na', 'man',
        'du du', 'ca chua', 'dua leo', 'ot', 'ot chi thien', 'kho qua', 'cai xanh', 'rau muong',
        'dau nanh', 'dau phong', 'dau xanh', 'mia', 'mai vang', 'kiwi', 'tao fuji',
    ];

    /**
     * General farming / MEKAGREEN domain indicators (ASCII-normalized).
     *
     * @var array<int, string>
     */
    private const GENERAL_AGRONOMY_TERMS = [
        'nong nghiep', 'nong san', 'canh tac', 'vuon', 'ruong',
        'cay trong', 'cay an trai', 'giong cay', 'cay giong', 'phan bon', 'bon phan',
        'thuoc bvtv', 'bvtv', 'sau hai', 'benh hai', 'nang suat', 'mua vu', 'vu mua',
        'thu mua', 'vung trong', 'trong cay', 'cham soc cay',
        'hoa mau', 'rau mau', 'thuy loi', 'ngan man', 'rua man', 'bo re', 'tan la',
        'la vang', 'chay la', 'rung trai', 'rung bong', 'nuoi trai', 'nhap man', 'nuoc tuoi',
        'dat chua', 'dat phen', 'bon voi', 'huu co', 'vi sinh', 'thien dich', 'vietgap',
        'globalgap', 'san luong', 'nguon cung', 'de nghi thu mua', 'hop tac xa',
        'len luong', 'day giong', 'sung khoai', 'bo ha', 'thuoc hoa hoc', 'ton du',
    ];

    /**
     * Casual self-introduction / social remarks and MEKAGREEN platform UI questions
     * that should NOT trigger agricultural crop-document RAG unless paired with actual crop/technical cues.
     *
     * @var array<int, string>
     */
    private const CASUAL_OR_PLATFORM_PHRASES = [
        'toi la nong dan', 'minh la nong dan', 'em la nong dan', 'anh la nong dan',
        'toi la thuong nhan', 'minh la thuong nhan', 'toi la khach', 'minh la khach',
        'cong cu nong vu', 'ho tro dau ra', 'ban do nong nghiep', 'cong nong dan',
        'cong thuong nhan', 'mekagreen la gi', 'mekagreen co gi', 'trang web nay',
        'nen tang nay', 'dang ky tai khoan', 'quen mat khau', 'doi mat khau',
        'cam on', 'thank you', 'thanks', 'hieu roi', 'duoc roi', 'ok bro', 'tam biet',
    ];

    /**
     * Technical cultivation / pest / soil-water cues that override casual/platform guards
     * (e.g. "tôi là nông dân, thanh long bị sâu thì làm sao" MUST still run agronomy RAG).
     *
     * @var array<int, string>
     */
    private const TECHNICAL_AGRONOMY_OVERRIDE_TERMS = [
        'sau', 'benh', 'phan bon', 'bon phan', 'thuoc', 'do man', 'nhap man', 'ngan man',
        'rua man', 'ph dat', 'dat phen', 'dat chua', 'nuoc tuoi', 'tuoi nuoc', 'thu hoach',
        'ra hoa', 'dau trai', 'nuoi trai', 'bao trai', 'tia canh', 'cat tia', 'xi mu',
        'thoi re', 'than thu', 'dom nau', 'vang la', 'chay la', 'rung trai', 'rung bong',
        'bon voi', 'tu goc', 'kich bong', 'chong den', 'mua keo dai', 'han man',
    ];

    /**
     * Explicit market / trader realtime price cues (GĐ8.6a).
     * Never match technical words such as "giá thể" or "bán trái" without an actual price question.
     *
     * @var array<int, string>
     */
    private const MARKET_PRICE_PHRASES = [
        'gia ban', 'gia thu mua', 'gia nong san', 'gia hom nay', 'gia hien nay',
        'gia thi truong', 'gia tai vuon', 'gia ca hom nay', 'gia ca thi truong',
        'gia bao nhieu', 'thuong lai thu mua', 'thuong lai mua', 'ban bao nhieu tien',
        'bao nhieu tien mot ky', 'bao nhieu tien 1 ky', 'bao nhieu tien 1 kg',
        'bao nhieu tien 1kg', 'bao nhieu 1 kg', 'bao nhieu 1kg', 'bao nhieu mot ky',
        'bao nhieu 1 ky', 'gia ri6', 'gia monthong', 'gia musang king',
    ];

    /**
     * Chemical pesticide / fungicide / PGR / dosage / PHI cues for GĐ8.6a safety guardrail.
     *
     * @var array<int, string>
     */
    private const PESTICIDE_DOSAGE_CUES = [
        'thuoc bvtv', 'thuoc tru sau', 'thuoc tru benh', 'thuoc tri', 'thuoc nam',
        'hoat chat', 'phun thuoc', 'xit thuoc', 'pha thuoc', 'nong do',
        'thoi gian cach ly', 'ngay cach ly', 'paclobutrazol', 'pbz',
        'lieu luong thuoc', 'lieu phun', 'lieu pha', 'lieu paclobutrazol',
        'kich thich ra hoa bang thuoc', 'tri bang thuoc', 'dung thuoc gi',
        'phun thuoc gi', 'xit thuoc gi', 'thuoc gi tri', 'thuoc nao tri',
    ];

    /**
     * Strong non-agronomy topic keywords (ASCII-normalized) used to detect topic switches
     * and prevent agricultural RAG from firing on general-knowledge / coding / math queries.
     *
     * @var array<int, string>
     */
    private const NON_AGRONOMY_KEYWORDS = [
        'react', 'reactjs', 'vue', 'vuejs', 'angular', 'nextjs', 'javascript', 'typescript',
        'python', 'java', 'php', 'laravel', 'nodejs', 'html', 'css', 'tailwind', 'sql',
        'mysql', 'mongodb', 'docker', 'kubernetes', 'git', 'github', 'linux', 'windows',
        'lap trinh', 'viet code', 'doan code', 'code c', 'ngon ngu c', 'c++', 'c#', 'golang',
        'thuat toan', 'cau truc du lieu', 'frontend', 'backend', 'fullstack', 'phan mem',
        'bai tap', 'toan hoc', 'giai toan', 'phuong trinh', 'bat phuong trinh', 'tich phan',
        'dao ham', 'hinh hoc', 'xac suat', 'thong ke toan', 'so nguyen to', 'chia het',
        'bang bao nhieu', 'bang may', 'tinh tong', 'tinh giup phep', 'dich sang', 'dich cau',
        'tieng anh', 'tieng nhat', 'tieng trung', 'tieng han', 'translate', 'english',
        'thu do', 'hanh tinh', 'lich su the gioi', 'vat ly', 'cong thuc nau an', 'nau mon',
        'ban la ai', 'ban ten gi', 'ban lam duoc gi', 'ke chuyen', 'lam tho', 'viet email',
        'viet don', 'sua ngu phap', 'tom tat van ban', 'giao thuc http', 'http', 'dinh luat newton',
    ];

    /**
     * Retrieve ranked atomic verified chunks and evidence handles ONLY when user intent needs agronomy RAG.
     *
     * @param array{
     *   history?: array<int, array{question?: string, summary?: string}>,
     *   hasImage?: bool,
     *   hasWorkspaceContext?: bool,
     *   personalContextText?: string
     * } $options
     * @return array{
     *   usedRag: bool,
     *   ragRequested: bool,
     *   ragRetrieved: bool,
     *   coverageTier: 'tier1_verified'|'tier2_unverified_fallback'|'tier3_general',
     *   domain: 'agronomy'|'general',
     *   groundingText: string,
     *   resolvedCropName: string,
     *   sources: array<int, array<string, string>>,
     *   matchedMySqlCrop: ?Crop,
     *   chunkCount: int,
     *   truncatedChunks: int,
     *   intents: array<int, string>,
     *   evidenceItems: array<int, array<string, mixed>>,
     *   lexiconNotes: array<int, string>,
     *   budgetReport: array<string, int>
     * }
     */
    public static function retrieve(
        string $cropName,
        string $question,
        string $categoryKey = 'other',
        array $options = []
    ): array {
        $cleanQuestion = trim($question);
        $cleanCrop = trim($cropName);
        $personalContextText = (string) ($options['personalContextText'] ?? '');

        if (SouthernAgronomyKnowledgeBase::isPureGreeting(mb_strtolower($cleanQuestion))) {
            return self::emptyGeneralResult($cleanCrop !== '' ? $cleanCrop : 'Cây trồng Nam Bộ');
        }

        $rawQuestionAscii = self::normalizeAscii($cleanQuestion);
        $typoNormalized = VietnamAgronomyLexicon::normalizeControlledTypos($rawQuestionAscii, $cleanQuestion);
        $questionAscii = $typoNormalized['ascii'];
        $cropAscii = self::normalizeAscii($cleanCrop);
        $history = is_array($options['history'] ?? null) ? $options['history'] : [];

        // 1. Detect strong non-agronomy signal first (coding/math/translation/HTTP/physics)
        $hasStrongNonAgronomy = self::hasStrongNonAgronomySignal($questionAscii, $cleanQuestion);

        // 2. Detect explicit crop or agronomy intent directly in the user's question (diacritic-safe!)
        $matchedFromQuestion = self::findPublishedCropInText($questionAscii, $cleanQuestion);
        $staticCropMentionedInQuestion = SouthernAgronomyKnowledgeBase::findMatchingProfileKey($cleanQuestion);
        $mentionsUnverifiedSpecificCrop = $matchedFromQuestion === null
            && self::containsAnyKeyword($questionAscii, self::UNVERIFIED_SPECIFIC_CROPS);

        $preAnalysis = VietnamAgronomyLexicon::analyze($cleanQuestion, $matchedFromQuestion?->slug);
        $intents = $preAnalysis['intents'];
        $queryTokens = self::extractSearchTokens($questionAscii);

        // 2a. Realtime market / trader price guard (GĐ8.6a):
        // Queries asking today's farmgate / market price must NEVER trigger agronomy RAG or attach crop PDFs.
        if (self::isMarketPriceQuery($questionAscii, $cleanQuestion)) {
            return self::emptyGeneralResult('', false, true);
        }

        // 2b. Personal account / farm-profile lookup guard (GĐ8.4):
        // Questions asking about the user's own areas/area size/seasons/demands (e.g. "tôi đang trồng 7 vùng à",
        // "diện tích là bn", "tôi có mấy mùa vụ") WITHOUT technical cultivation/pest/salinity/soil cues must NOT
        // fire agronomy RAG or attach unrelated crop PDFs; MekaAiService answers them strictly from <user_profile>.
        if (self::isPersonalAccountLookupQuery(
            $questionAscii,
            $matchedFromQuestion,
            $staticCropMentionedInQuestion,
            $mentionsUnverifiedSpecificCrop,
            $preAnalysis
        )) {
            return self::emptyGeneralResult('', true);
        }

        // 2c. Casual self-introduction / social acknowledgements & MEKAGREEN platform UI questions (GĐ8.4b):
        // Never trigger crop-document RAG or inherit prior-turn crop PDFs when no real crop/technical cue is present.
        if (self::isCasualOrPlatformOnlyQuery(
            $questionAscii,
            $matchedFromQuestion,
            $staticCropMentionedInQuestion,
            $mentionsUnverifiedSpecificCrop,
            $preAnalysis
        )) {
            return self::emptyGeneralResult('');
        }

        $hasExplicitAgronomy = $matchedFromQuestion instanceof Crop
            || $staticCropMentionedInQuestion !== null
            || $mentionsUnverifiedSpecificCrop
            || $preAnalysis['hasAgronomySignal']
            || self::containsAnyKeyword($questionAscii, self::GENERAL_AGRONOMY_TERMS);

        // If query is strongly non-agronomy (e.g. "Mô tả HTTP", "React là gì") without explicit crop/agronomy terms, force general!
        if (
            $hasStrongNonAgronomy
            && ! ($matchedFromQuestion instanceof Crop)
            && $staticCropMentionedInQuestion === null
            && ! $mentionsUnverifiedSpecificCrop
            && ! self::containsAnyKeyword($questionAscii, self::GENERAL_AGRONOMY_TERMS)
        ) {
            return self::emptyGeneralResult('');
        }

        // 3. Evaluate contextual follow-up & crop inheritance from recent conversation history
        $inheritedCropFromHistory = null;
        $isAgronomyFollowUp = false;
        $isPureChallengeFollowUp = false;
        $challengeAnchorQuestion = '';

        if (! $hasStrongNonAgronomy && count($history) > 0) {
            $followUp = self::inspectAgronomyFollowUp($questionAscii, $history, $cleanQuestion, $hasExplicitAgronomy);
            if ($followUp['isAgronomy']) {
                $inheritedCropFromHistory = $followUp['matchedMySqlCrop'];
                if (! $hasExplicitAgronomy) {
                    $isAgronomyFollowUp = true;
                    $isPureChallengeFollowUp = (bool) ($followUp['isPureChallenge'] ?? false);
                    $challengeAnchorQuestion = trim((string) ($followUp['anchorQuestion'] ?? ''));
                    if (count($followUp['intents']) > 0) {
                        $intents = $followUp['intents'];
                    }
                }
            }
        }

        // 4. General / non-agronomy questions MUST NEVER trigger agronomy RAG (even with page crop filter or image)
        if (! $hasExplicitAgronomy && ! $isAgronomyFollowUp) {
            return self::emptyGeneralResult('');
        }

        // 5. Resolve published MySQL crop: QUESTION priority > conversation follow-up > page crop filter
        $matchedMySqlCrop = null;
        if ($matchedFromQuestion instanceof Crop) {
            $matchedMySqlCrop = $matchedFromQuestion;
        } elseif ($inheritedCropFromHistory instanceof Crop) {
            $matchedMySqlCrop = $inheritedCropFromHistory;
        } elseif (
            ! $mentionsUnverifiedSpecificCrop
            && $staticCropMentionedInQuestion === null
            && $cropAscii !== ''
            && $cropAscii !== self::normalizeAscii('Cây trồng Nam Bộ')
        ) {
            $matchedMySqlCrop = self::findPublishedCropInText($cropAscii, $cleanCrop);
        }

        // When the turn is a pure short verification/challenge follow-up ("chắc ko", "sai rồi") immediately
        // challenging an agronomy answer, anchor retrieval & coverage analysis to the nearest substantive
        // agronomy question so ChunkReranker re-fetches the exact documents being challenged.
        $effectiveQuestion = ($isPureChallengeFollowUp && $challengeAnchorQuestion !== '')
            ? $challengeAnchorQuestion
            : $cleanQuestion;
        $effectiveQuestionAscii = ($isPureChallengeFollowUp && $challengeAnchorQuestion !== '')
            ? self::normalizeAscii($challengeAnchorQuestion)
            : $questionAscii;
        if ($isPureChallengeFollowUp && $challengeAnchorQuestion !== '') {
            $queryTokens = self::extractSearchTokens($effectiveQuestionAscii);
        }

        // Re-run lexicon with resolved crop slug so Layer 4 (rice AWD vs orchard water stress) scopes accurately!
        $resolvedSlug = $matchedMySqlCrop instanceof Crop ? (string) $matchedMySqlCrop->slug : null;
        $lexiconAnalysis = VietnamAgronomyLexicon::analyze($effectiveQuestion, $resolvedSlug);
        if (count($lexiconAnalysis['intents']) > 0) {
            $intents = $lexiconAnalysis['intents'];
        } elseif ($isAgronomyFollowUp && count($intents) > 0) {
            $lexiconAnalysis['intents'] = $intents;
        }

        $resolvedCropName = $matchedMySqlCrop instanceof Crop
            ? (string) $matchedMySqlCrop->common_name
            : ($cleanCrop !== '' ? $cleanCrop : 'Cây trồng Nam Bộ');

        // 6. Tier 2 Honest Fallback when MySQL library IS seeded and user asked about an unpublished/out-of-catalog crop.
        //    When MySQL crops table is completely unseeded (e.g., isolated unit tests), gracefully fall back to static KB profiles.
        if ($matchedMySqlCrop === null && ($mentionsUnverifiedSpecificCrop || $staticCropMentionedInQuestion !== null)) {
            $hasAnyPublishedCrops = false;
            try {
                $hasAnyPublishedCrops = Crop::published()->exists();
            } catch (Throwable) {
                $hasAnyPublishedCrops = false;
            }

            if (! $hasAnyPublishedCrops && $staticCropMentionedInQuestion !== null) {
                $staticProfile = SouthernAgronomyKnowledgeBase::buildCropProfileOnly($cleanCrop, $cleanQuestion);
                $staticBlocks = [];
                if ($staticProfile['content'] !== '') {
                    $staticBlocks[] = $staticProfile['content'];
                }
                $hazardBlock = SouthernAgronomyKnowledgeBase::buildRegionalHazardBlock(mb_strtolower($cleanQuestion));
                if ($hazardBlock !== '') {
                    $staticBlocks[] = $hazardBlock;
                }
                if (count($staticBlocks) > 0) {
                    return [
                        'usedRag' => true,
                        'ragRequested' => true,
                        'ragRetrieved' => true,
                        'coverageTier' => 'tier1_verified',
                        'domain' => 'agronomy',
                        'groundingText' => "\n\n" . implode("\n\n", array_unique($staticBlocks)),
                        'resolvedCropName' => $staticProfile['cropLabel'] !== '' ? $staticProfile['cropLabel'] : $resolvedCropName,
                        'sources' => [],
                        'matchedMySqlCrop' => null,
                        'chunkCount' => count($staticBlocks),
                        'truncatedChunks' => 0,
                        'intents' => $intents,
                        'evidenceItems' => [],
                        'lexiconNotes' => $lexiconAnalysis['advisoryNotes'],
                        'budgetReport' => [
                            'totalBudgetTokens' => ElasticContextAssembler::TOTAL_BUDGET_TOKENS,
                            'slotATokens' => 0,
                            'slotBTokens' => 0,
                            'slotCTokens' => 0,
                            'notesTokens' => 0,
                            'usedTokens' => 0,
                            'remainingTokens' => ElasticContextAssembler::TOTAL_BUDGET_TOKENS,
                            'slotBSpilloverTokens' => ElasticContextAssembler::SLOT_B_MAX_TOKENS,
                            'skippedOversizeChunks' => 0,
                            'truncatedChunks' => 0,
                        ],
                    ];
                }
            }

            $unverifiedNote = 'Hồ sơ kỹ thuật chuyên sâu cho cây trồng này chưa được thẩm định trong Thư viện MEKAGREEN. Chỉ cung cấp nguyên lý canh tác an toàn chung, tuyệt đối không tự bịa số liệu định lượng, số Quyết định pháp lý hoặc đơn thuốc hóa học.';

            return [
                'usedRag' => true,
                'ragRequested' => true,
                'ragRetrieved' => false,
                'coverageTier' => 'tier2_unverified_fallback',
                'domain' => 'agronomy',
                'groundingText' => "\n\n" . $unverifiedNote,
                'resolvedCropName' => $resolvedCropName,
                'sources' => [],
                'matchedMySqlCrop' => null,
                'chunkCount' => 0,
                'truncatedChunks' => 0,
                'intents' => $intents,
                'evidenceItems' => [],
                'lexiconNotes' => $lexiconAnalysis['advisoryNotes'],
                'budgetReport' => [
                    'totalBudgetTokens' => ElasticContextAssembler::TOTAL_BUDGET_TOKENS,
                    'slotATokens' => 0,
                    'slotBTokens' => 0,
                    'slotCTokens' => 0,
                    'notesTokens' => 0,
                    'usedTokens' => 0,
                    'remainingTokens' => ElasticContextAssembler::TOTAL_BUDGET_TOKENS,
                    'slotBSpilloverTokens' => ElasticContextAssembler::SLOT_B_MAX_TOKENS,
                    'skippedOversizeChunks' => 0,
                    'truncatedChunks' => 0,
                ],
            ];
        }

        // 7. Fetch verified candidate chunks from `agronomy_knowledge_chunks` (double-locked on verified chunk + verified source)
        $candidates = self::fetchVerifiedCandidates(
            $matchedMySqlCrop,
            $effectiveQuestionAscii,
            $lexiconAnalysis
        );

        // 8. Rank candidates with multi-signal ChunkReranker & assemble with ElasticContextAssembler (0% truncation)
        $ranked = ChunkReranker::rank($candidates, $resolvedSlug, $queryTokens, $lexiconAnalysis);
        $assembled = ElasticContextAssembler::assemble(
            $ranked,
            $resolvedCropName,
            $personalContextText,
            $lexiconAnalysis['advisoryNotes']
        );

        $ragRetrieved = $assembled['chunkCount'] > 0;
        $groundingText = $assembled['groundingText'];
        if (! $ragRetrieved && $matchedMySqlCrop instanceof Crop) {
            $unverifiedNote = 'Hiện không có bằng chứng tri thức đã kiểm duyệt đang hoạt động cho yêu cầu này trong Thư viện MEKAGREEN. Chỉ nêu nguyên lý canh tác an toàn chung, tuyệt đối không tự bịa số liệu định lượng, số Quyết định pháp lý hoặc đơn thuốc hóa học.';
            $groundingText = $groundingText !== ''
                ? $groundingText . "\n\n" . $unverifiedNote
                : "\n\n" . $unverifiedNote;
        }

        $coverageAnalysis = self::analyzeCoverageAndSafety(
            $effectiveQuestionAscii,
            $lexiconAnalysis,
            $assembled['evidenceItems'],
            $groundingText
        );

        return [
            'usedRag' => true,
            'ragRequested' => true,
            'ragRetrieved' => $ragRetrieved,
            'isMarketPriceQuery' => false,
            'coverageGap' => $coverageAnalysis['coverageGap'],
            'coverageGapNote' => $coverageAnalysis['coverageGapNote'],
            'pesticideSafetyGuard' => $coverageAnalysis['pesticideSafetyGuard'],
            'coverageTier' => $ragRetrieved ? 'tier1_verified' : 'tier2_unverified_fallback',
            'domain' => 'agronomy',
            'groundingText' => $groundingText,
            'resolvedCropName' => $resolvedCropName,
            'sources' => $assembled['sources'],
            'matchedMySqlCrop' => $matchedMySqlCrop,
            'chunkCount' => $assembled['chunkCount'],
            'truncatedChunks' => $assembled['truncatedChunks'],
            'intents' => $intents,
            'evidenceItems' => $assembled['evidenceItems'],
            'lexiconNotes' => $lexiconAnalysis['advisoryNotes'],
            'budgetReport' => $assembled['budgetReport'],
        ];
    }

    /**
     * Fetch verified chunks from MySQL `agronomy_knowledge_chunks` (with FULLTEXT score when available),
     * or synthesize atomic in-memory chunks from a published Crop if the chunks table has not been seeded yet.
     *
     * @param array<string, mixed> $lexiconAnalysis
     * @return array<int, array<string, mixed>>
     */
    private static function fetchVerifiedCandidates(
        ?Crop $matchedCrop,
        string $questionAscii,
        array $lexiconAnalysis
    ): array {
        $candidates = [];
        $targetSlugs = [];
        if ($matchedCrop instanceof Crop) {
            $targetSlugs[] = (string) $matchedCrop->slug;
        }

        $needsRegional = (bool) ($lexiconAnalysis['isSalinityQuery'] ?? false)
            || (bool) ($lexiconAnalysis['isAcidSulfateQuery'] ?? false)
            || (bool) ($lexiconAnalysis['isOrdinaryAcidSoilQuery'] ?? false)
            || (bool) ($lexiconAnalysis['isFloodOrRainQuery'] ?? false);

        if ($needsRegional) {
            $targetSlugs[] = AgronomyKnowledgeChunk::REGIONAL_CROP_SLUG;
        }

        if (count($targetSlugs) === 0) {
            return [];
        }

        $dbChunks = collect();
        try {
            $query = AgronomyKnowledgeChunk::verifiedActive()
                ->with('knowledgeSource')
                ->whereIn('crop_slug', $targetSlugs);

            $ftQuery = trim((string) preg_replace('/[^a-z0-9\s]+/', ' ', $questionAscii));
            if ($ftQuery !== '' && DB::getDriverName() === 'mysql') {
                $query->select('agronomy_knowledge_chunks.*')
                    ->selectRaw('MATCH(title, search_text_ascii) AGAINST(? IN NATURAL LANGUAGE MODE) AS ft_score', [$ftQuery]);
            }

            $dbChunks = $query->get();
        } catch (Throwable) {
            $dbChunks = collect();
        }

        $hasCropDbChunks = false;
        $hasRegionalDbChunks = false;

        foreach ($dbChunks as $chunk) {
            if (! $chunk instanceof AgronomyKnowledgeChunk) {
                continue;
            }
            if ($matchedCrop instanceof Crop && $chunk->crop_slug === $matchedCrop->slug) {
                $hasCropDbChunks = true;
            }
            if ($chunk->crop_slug === AgronomyKnowledgeChunk::REGIONAL_CROP_SLUG) {
                $hasRegionalDbChunks = true;
            }

            $src = $chunk->knowledgeSource;
            $candidates[] = [
                'id' => $chunk->id,
                'chunk_code' => (string) $chunk->chunk_code,
                'crop_slug' => (string) $chunk->crop_slug,
                'topic_key' => (string) $chunk->topic_key,
                'title' => (string) $chunk->title,
                'content' => (string) $chunk->content,
                'search_text_ascii' => (string) $chunk->search_text_ascii,
                'intent_tags' => is_array($chunk->intent_tags) ? $chunk->intent_tags : [],
                'structured_metrics' => is_array($chunk->structured_metrics) ? $chunk->structured_metrics : [],
                'source' => $src instanceof KnowledgeSource ? $src->toCitationArray($chunk->source_section_ref) : null,
                'source_tier' => $src instanceof KnowledgeSource ? (string) ($src->source_tier ?: 'research_institute') : 'research_institute',
                'source_section_ref' => (string) ($chunk->source_section_ref ?? ''),
                'priority_weight' => (int) ($chunk->priority_weight ?? 50),
                'fulltext_score' => (float) ($chunk->getAttribute('ft_score') ?? 0.0),
                'verification_status' => (string) $chunk->verification_status,
                'is_active' => (bool) $chunk->is_active,
                'archived_at' => $chunk->archived_at?->toIso8601String(),
                'content_verified' => $chunk->isContentVerified(),
            ];
        }

        // Strict governance gate (GĐ8.2.2 MUST FIX 1):
        // Fallback synthesis from `crops` or static regional PHP is ONLY allowed when the entire
        // `agronomy_knowledge_chunks` table has NEVER been seeded (0 total rows — legacy isolated unit tests).
        // Once the chunks table contains any rows (production MySQL or seeded test DB), archiving or
        // unpublishing chunks MUST NEVER be bypassed by fallback synthesis.
        $chunksTableIsEmpty = false;
        if (($matchedCrop instanceof Crop && ! $hasCropDbChunks) || ($needsRegional && ! $hasRegionalDbChunks)) {
            try {
                $chunksTableIsEmpty = ! AgronomyKnowledgeChunk::query()->exists();
            } catch (Throwable) {
                $chunksTableIsEmpty = false;
            }
        }

        if ($chunksTableIsEmpty && $matchedCrop instanceof Crop && ! $hasCropDbChunks) {
            foreach (self::synthesizeAtomicChunksFromCrop($matchedCrop) as $syn) {
                $candidates[] = $syn;
            }
        }

        if ($chunksTableIsEmpty && $needsRegional && ! $hasRegionalDbChunks) {
            foreach (self::synthesizeRegionalHazardChunks($lexiconAnalysis) as $reg) {
                $candidates[] = $reg;
            }
        }

        return $candidates;
    }

    /**
     * Synthesize atomic topic-mapped chunks in-memory for a published MySQL Crop when the chunks table is empty.
     *
     * @return array<int, array<string, mixed>>
     */
    private static function synthesizeAtomicChunksFromCrop(Crop $crop): array
    {
        $crop->loadMissing(['growthStages', 'sources']);
        $slug = (string) $crop->slug;
        // Even in legacy empty-chunks-table fallback, never expose archived sources
        $sources = $crop->sources
            ->filter(static fn (KnowledgeSource $s): bool => $s->verification_status !== 'archived')
            ->values();
        $items = [];

        $pickSource = static function (string $topicKey) use ($sources, $slug): ?array {
            if ($sources->isEmpty()) {
                return null;
            }
            $byCode = $sources->keyBy('code');
            $chosen = null;

            if ($slug === 'sau-rieng') {
                if (in_array($topicKey, ['pruning_canopy_flowering', 'harvest_postharvest'], true) && $byCode->has('src-mard-durian-362')) {
                    $chosen = $byCode->get('src-mard-durian-362');
                } elseif ($byCode->has('src-sofri-durian-116')) {
                    $chosen = $byCode->get('src-sofri-durian-116');
                }
            } elseif ($slug === 'xoai') {
                if (in_array($topicKey, ['pests_insects', 'diseases_pathology'], true) && $byCode->has('src-sofri-pest-research')) {
                    $chosen = $byCode->get('src-sofri-pest-research');
                } elseif ($byCode->has('src-sofri-general-mango')) {
                    $chosen = $byCode->get('src-sofri-general-mango');
                }
            }

            if (! $chosen instanceof KnowledgeSource && in_array($topicKey, ['salinity_water_climate', 'soil_land_prep', 'overview_varieties', 'growth_stages'], true)) {
                $chosen = $sources->first(static function (KnowledgeSource $s): bool {
                    $code = strtolower((string) $s->code);

                    return ! str_contains($code, 'plant-protection') && ! str_contains($code, 'pest-research');
                });
            }

            if (! $chosen instanceof KnowledgeSource) {
                $chosen = $sources->first();
            }

            return $chosen instanceof KnowledgeSource ? $chosen->toCitationArray() : null;
        };

        if (! empty(trim((string) $crop->short_description))) {
            $title = "{$crop->common_name} — Tổng quan hồ sơ đã thẩm định";
            $content = sprintf(
                'Hồ sơ cây trồng đã thẩm định trong Thư viện MEKAGREEN (%s%s): %s',
                $crop->common_name,
                $crop->scientific_name ? " — {$crop->scientific_name}" : '',
                trim((string) $crop->short_description)
            );
            $items[] = self::makeSyntheticChunk("{$slug}--overview", $slug, 'overview_varieties', $title, $content, ['growth_stage'], $pickSource('overview_varieties'), 60);
        }

        if (! empty(trim((string) $crop->soil_requirements))) {
            $title = "{$crop->common_name} — Thổ nhưỡng & làm đất";
            $items[] = self::makeSyntheticChunk("{$slug}--soil", $slug, 'soil_land_prep', $title, trim((string) $crop->soil_requirements), ['soil'], $pickSource('soil_land_prep'), 75);
        }

        if (! empty(trim((string) $crop->climate_requirements))) {
            $title = "{$crop->common_name} — Khí hậu, nước tưới & độ mặn";
            $items[] = self::makeSyntheticChunk("{$slug}--climate", $slug, 'salinity_water_climate', $title, trim((string) $crop->climate_requirements), ['salinity_water'], $pickSource('salinity_water_climate'), 85);
        }

        foreach ($crop->growthStages as $stage) {
            if (! $stage instanceof CropGrowthStage) {
                continue;
            }
            $tasks = is_array($stage->key_care_tasks) ? $stage->key_care_tasks : [];
            $issues = is_array($stage->sensitive_issues) ? $stage->sensitive_issues : [];
            $duration = ! empty($stage->approximate_duration_days) ? " [{$stage->approximate_duration_days}]" : '';
            $lines = ["{$stage->stage_name}{$duration}"];
            if (! empty(trim((string) $stage->description))) {
                $lines[] = trim((string) $stage->description);
            }
            if (count($tasks) > 0) {
                $lines[] = 'Công việc chăm sóc: ' . implode('; ', $tasks);
            }
            if (count($issues) > 0) {
                $lines[] = 'Dịch hại/rủi ro nhạy cảm: ' . implode(', ', $issues);
            }
            $blob = self::normalizeAscii(implode(' ', $lines));
            $topic = str_contains($blob, 'thu hoach') ? 'harvest_postharvest'
                : (str_contains($blob, 'tia') || str_contains($blob, 'ra hoa') || str_contains($blob, 'bao trai') ? 'pruning_canopy_flowering'
                    : (count($issues) > 0 ? 'diseases_pathology' : 'growth_stages'));

            $tags = ['growth_stage'];
            if (count($issues) > 0) {
                $tags[] = 'pest_disease';
            }
            if (str_contains($blob, 'awd') || str_contains($blob, 'man') || str_contains($blob, 'nuoc')) {
                $tags[] = 'salinity_water';
            }
            if (str_contains($blob, 'thu hoach')) {
                $tags[] = 'harvest_output';
            }

            $items[] = self::makeSyntheticChunk(
                sprintf('%s--stage-%02d', $slug, (int) $stage->order_index),
                $slug,
                $topic,
                "{$crop->common_name} — {$stage->stage_name}",
                implode("\n", $lines),
                $tags,
                $pickSource($topic),
                70
            );
        }

        return $items;
    }

    /**
     * Synthesize regional hazard chunks in-memory when the chunks table has not been bootstrapped yet.
     *
     * @param array<string, mixed> $lexiconAnalysis
     * @return array<int, array<string, mixed>>
     */
    private static function synthesizeRegionalHazardChunks(array $lexiconAnalysis): array
    {
        $items = [];
        if (! empty($lexiconAnalysis['isSalinityQuery'])) {
            $content = SouthernAgronomyKnowledgeBase::buildRegionalHazardBlock('hạn mặn');
            if ($content !== '') {
                $items[] = self::makeSyntheticChunk(
                    'regional--salinity-thresholds-sofri',
                    AgronomyKnowledgeChunk::REGIONAL_CROP_SLUG,
                    'salinity_water_climate',
                    'Bảng ngưỡng chịu mặn nước tưới và ứng phó hạn mặn Nam Bộ (SOFRI)',
                    $content,
                    ['salinity_water'],
                    [
                        'id' => 'src-sofri-salinity-guide',
                        'title' => 'Hướng dẫn phân nhóm ngưỡng chịu mặn nước tưới và biện pháp ứng phó hạn mặn cho cây ăn quả Nam Bộ',
                        'organization' => 'Viện Cây ăn quả miền Nam (SOFRI)',
                    ],
                    95
                );
            }
        }
        if (! empty($lexiconAnalysis['isAcidSulfateQuery']) || ! empty($lexiconAnalysis['isFloodOrRainQuery'])) {
            $content = SouthernAgronomyKnowledgeBase::buildRegionalHazardBlock('ngập phèn mưa');
            if ($content !== '') {
                $items[] = self::makeSyntheticChunk(
                    'regional--flood-and-acid-sulfate-soil',
                    AgronomyKnowledgeChunk::REGIONAL_CROP_SLUG,
                    'soil_land_prep',
                    'Quản lý ngập úng, đất phèn và mưa trái mùa Nam Bộ (SOFRI & CLRRI)',
                    $content,
                    ['soil', 'salinity_water'],
                    [
                        'id' => 'src-sofri-clrri-flood-acid-soil',
                        'title' => 'Hướng dẫn kỹ thuật quản lý ngập úng, đất phèn và cải tạo pH đất vườn cây ăn quả vùng ĐBSCL',
                        'organization' => 'Viện Cây ăn quả miền Nam (SOFRI) & Viện Lúa ĐBSCL (CLRRI)',
                    ],
                    88
                );
            }
        }

        return $items;
    }

    /**
     * @param array<int, string> $intentTags
     * @param array<string, string>|null $source
     * @return array<string, mixed>
     */
    private static function makeSyntheticChunk(
        string $chunkCode,
        string $cropSlug,
        string $topicKey,
        string $title,
        string $content,
        array $intentTags,
        ?array $source,
        int $priorityWeight
    ): array {
        return [
            'id' => null,
            'chunk_code' => $chunkCode,
            'crop_slug' => $cropSlug,
            'topic_key' => $topicKey,
            'title' => $title,
            'content' => $content,
            'search_text_ascii' => AgronomyKnowledgeChunk::buildSearchTextAscii($title, $content, $cropSlug, $topicKey, null, $intentTags),
            'intent_tags' => $intentTags,
            'structured_metrics' => [],
            'source' => $source,
            'source_tier' => ! empty($source['legalDecisionNo']) ? 'legal_decision' : 'research_institute',
            'source_section_ref' => '',
            'priority_weight' => $priorityWeight,
            'fulltext_score' => 0.0,
        ];
    }

    /**
     * Detect personal account / farm-profile lookup queries (e.g. "tôi đang trồng 7 vùng à",
     * "diện tích là bn", "tôi có mấy mùa vụ", "nhu cầu thu mua của tôi có mấy tin") that must be
     * answered strictly from <user_profile> without triggering agronomy RAG or attaching crop sources.
     *
     * @param array<string, mixed> $preAnalysis
     */
    private static function isPersonalAccountLookupQuery(
        string $questionAscii,
        ?Crop $matchedFromQuestion,
        ?string $staticCropMentionedInQuestion,
        bool $mentionsUnverifiedSpecificCrop,
        array $preAnalysis
    ): bool {
        if (
            $matchedFromQuestion instanceof Crop
            || $staticCropMentionedInQuestion !== null
            || $mentionsUnverifiedSpecificCrop
        ) {
            return false;
        }

        // Never treat genuine technical cultivation / disease / salinity / soil questions as pure profile lookup
        $technicalIntents = array_intersect(
            is_array($preAnalysis['intents'] ?? null) ? $preAnalysis['intents'] : [],
            ['soil', 'salinity_water', 'pest_disease', 'growth_stage']
        );
        if (count($technicalIntents) > 0) {
            return false;
        }

        $technicalTerms = [
            'ky thuat', 'cham soc', 'sau benh', 'benh hai', 'sau hai', 'phan bon', 'bon phan',
            'do man', 'han man', 'nuoc tuoi', 'tuoi', 'dat phen', 'dat chua', 'ngap', 'ung',
            'cat tia', 'tia canh', 'ra hoa', 'chong den', 'bao trai', 'thu hoach', 'bao quan',
            'phong tru', 'xu ly', 'trieu chung', 'vang la', 'chay la', 'xi mu', 'rung trai',
            'mat do', 'khoang cach', 'giong cay', 'cay giong', 'awd', 'vietgap', 'globalgap',
            'quy trinh', 'huong dan', 'tieu chuan', 'thuoc bvtv', 'bvtv', 'thien dich',
        ];
        if (self::containsAnyKeyword($questionAscii, $technicalTerms)) {
            return false;
        }

        $profileSubjectTerms = [
            'vung trong', 'vung', 'vuon', 'dien tich', 'mua vu', 'vu mua',
            'ho so', 'tai khoan', 'nhu cau thu mua', 'tin nguon cung', 'de nghi thu mua', 'thoa thuan',
        ];
        $hasProfileSubject = self::containsAnyKeyword($questionAscii, $profileSubjectTerms);
        if (! $hasProfileSubject) {
            return false;
        }

        $personalOrCountCues = [
            'cua toi', 'toi dang', 'toi co', 'minh dang', 'minh co', 'ben toi', 'nha toi',
            'may vung', 'bao nhieu vung', 'so vung', 'vung nao', 'cac vung', 'danh sach vung',
            'dien tich', 'rong bao nhieu', 'bao nhieu ha', 'bao nhieu m2', 'la bn', 'bao nhieu',
            'may vu', 'bao nhieu vu', 'cac vu', 'may tin', 'bao nhieu tin', 'dang mo', 'thong ke',
        ];
        if (self::containsAnyKeyword($questionAscii, $personalOrCountCues)) {
            return true;
        }

        return (bool) preg_match('/\b\d+\s*(?:vung|vu|vuon|ha|hecta|m2|tin)\b/', $questionAscii);
    }

    /**
     * @return array<string, mixed>
     */
    private static function emptyGeneralResult(
        string $resolvedCropName,
        bool $isPersonalLookup = false,
        bool $isMarketPriceQuery = false
    ): array {
        return [
            'usedRag' => false,
            'ragRequested' => false,
            'ragRetrieved' => false,
            'isPersonalLookup' => $isPersonalLookup,
            'isMarketPriceQuery' => $isMarketPriceQuery,
            'coverageGap' => false,
            'coverageGapNote' => '',
            'pesticideSafetyGuard' => false,
            'coverageTier' => 'tier3_general',
            'domain' => 'general',
            'groundingText' => '',
            'resolvedCropName' => $resolvedCropName,
            'sources' => [],
            'matchedMySqlCrop' => null,
            'chunkCount' => 0,
            'truncatedChunks' => 0,
            'intents' => [],
            'evidenceItems' => [],
            'lexiconNotes' => [],
            'budgetReport' => [
                'totalBudgetTokens' => ElasticContextAssembler::TOTAL_BUDGET_TOKENS,
                'slotATokens' => 0,
                'slotBTokens' => 0,
                'slotCTokens' => 0,
                'notesTokens' => 0,
                'usedTokens' => 0,
                'remainingTokens' => ElasticContextAssembler::TOTAL_BUDGET_TOKENS,
                'slotBSpilloverTokens' => ElasticContextAssembler::SLOT_B_MAX_TOKENS,
                'skippedOversizeChunks' => 0,
                'truncatedChunks' => 0,
            ],
        ];
    }

    /**
     * Detect realtime farmgate / trader / market price queries while protecting technical phrases
     * like "giá thể" (growing medium), "rệp sáp giả" (mealybug), or "bán trái" (fruit handling/grading).
     */
    public static function isMarketPriceQuery(string $questionAscii, string $rawQuestion = ''): bool
    {
        if ($questionAscii === '') {
            return false;
        }

        // Never treat "giá thể" (growing medium) queries as market price queries
        if (self::matchesWordBoundary($questionAscii, 'gia the')) {
            return false;
        }

        // If user combines a clear technical cultivation/pest/salinity question (not just crop name),
        // let agronomy RAG handle it rather than swallowing it as a pure price question.
        $hasPureCultivationAsk = self::containsAnyKeyword($questionAscii, [
            'do man', 'ph dat', 'bon phan', 'phun thuoc', 'sau benh', 'benh dom nau',
            'than thu', 'xi mu', 'chong den', 'siet nuoc', 'tia canh', 'bao trai',
            'thu hoach sau', 'cach trong', 'ky thuat trong', 'ky thuat cham soc',
        ]);
        if ($hasPureCultivationAsk) {
            return false;
        }

        // Strip non-price compounds ("đánh giá", "giá trị", "giá thể", "rệp sáp giả" / "sáp giả")
        // BEFORE checking crop-price or generic "giá ... bao nhiêu" patterns (supports accented & unaccented).
        $cleaned = preg_replace(
            '/(?:^|[^a-z0-9])(?:danh gia|gia tri|gia tang|gia the|gia cong|rep sap gia|sap gia)(?:$|[^a-z0-9])/',
            ' ',
            $questionAscii
        ) ?? $questionAscii;

        if (self::containsAnyKeyword($cleaned, self::MARKET_PRICE_PHRASES)) {
            return true;
        }

        // Diacritic guard: if the raw query has Vietnamese diacritics and uses "giả" (pseudo/false)
        // without ever mentioning "giá" (price), do not fire generic ASCII "gia" price patterns.
        $lowerRaw = mb_strtolower(trim($rawQuestion));
        $hasDiacritics = $lowerRaw !== '' && $lowerRaw !== self::normalizeAscii($lowerRaw);
        $isNonPriceGiaOnly = $hasDiacritics
            && ! VietnamAgronomyLexicon::matchesUnicodeWordBoundary($lowerRaw, 'giá')
            && VietnamAgronomyLexicon::matchesUnicodeWordBoundary($lowerRaw, 'giả');

        if ($isNonPriceGiaOnly) {
            return false;
        }

        // Patterns like "thanh long giá hôm nay", "sầu riêng giá Ri6", "giá xoài hiện nay", "giá bán ... bao nhiêu"
        $hasCropPricePattern = (bool) preg_match(
            '/(?:^|[^a-z0-9])gia\s+(?:thanh long|sau rieng|xoai|buoi|lua|mit|chom chom|nhan|cam|dua|ri6|monthong|musang king|cat hoa loc|cat chu|st25)(?:$|[^a-z0-9])/',
            $cleaned
        );
        if ($hasCropPricePattern) {
            return true;
        }

        // "giá ... hôm nay / hiện nay / bao nhiêu / một ký / 1 kg / thu mua / thương lái"
        if (self::matchesWordBoundary($cleaned, 'gia')) {
            return (bool) preg_match(
                '/(?:^|[^a-z0-9])(?:hom nay|hien nay|bao nhieu|mot ky|1\s*ky|1\s*kg|mot kg|thu mua|thuong lai|thi truong|tai vuon|mien tay|tien giang|ben tre|dong thap|vinh long|can tho|tien)(?:$|[^a-z0-9])/',
                $cleaned
            );
        }

        return false;
    }

    /**
     * Evaluate whether retrieved verified chunks actually cover the specific technical detail asked
     * (and whether a strict chemical/pesticide/dosage/PHI safety guard must be enforced).
     *
     * @param array<string, mixed> $lexiconAnalysis
     * @param array<int, array<string, mixed>> $evidenceItems
     * @return array{coverageGap: bool, coverageGapNote: string, pesticideSafetyGuard: bool}
     */
    private static function analyzeCoverageAndSafety(
        string $questionAscii,
        array $lexiconAnalysis,
        array $evidenceItems,
        string $groundingText
    ): array {
        $groundingAscii = self::normalizeAscii($groundingText);
        // Inspect ONLY actual chunk titles + bodies (excluding `Nguồn:` citation titles) when checking
        // whether a requested farming procedure is truly covered in retrieved documents.
        $contentPieces = [];
        $presentTopics = [];
        foreach ($evidenceItems as $item) {
            $tk = (string) ($item['topicKey'] ?? ($item['topic_key'] ?? ''));
            if ($tk !== '') {
                $presentTopics[$tk] = true;
            }
            $piece = trim(((string) ($item['title'] ?? '')) . ' ' . ((string) ($item['content'] ?? '')));
            if ($piece !== '') {
                $contentPieces[] = $piece;
            }
        }
        $contentOnlyAscii = count($contentPieces) > 0
            ? self::normalizeAscii(implode(' ', $contentPieces))
            : $groundingAscii;

        $missingParts = [];

        // 1. Pesticide / fungicide / PGR / dosage / concentration / PHI safety guard (GĐ8.6a Req #3)
        // Note: Pure organic/lime fertilizer questions ("bón phân hữu cơ", "bón vôi") are NOT chemical pesticides.
        $mentionsPesticideOrPgr = self::containsAnyKeyword($questionAscii, self::PESTICIDE_DOSAGE_CUES)
            || (
                self::containsAnyKeyword($questionAscii, ['tri bang cach nao', 'tri benh', 'diet sau', 'dac tri', 'lieu luong', 'pha bao nhieu'])
                && self::containsAnyKeyword($questionAscii, ['dom nau', 'tac ke', 'than thu', 'ray bong', 'xi mu', 'thoi than', 'phytophthora', 'sau duc', 'ruoi duc', 'bo tri', 'rep sap', 'benh', 'sau'])
            );

        $pesticideSafetyGuard = false;
        if ($mentionsPesticideOrPgr) {
            $mentionsPaclo = self::matchesWordBoundary($questionAscii, 'paclobutrazol') || self::matchesWordBoundary($questionAscii, 'pbz');
            $hasPacloInDocs = self::matchesWordBoundary($contentOnlyAscii, 'paclobutrazol');
            $hasChemicalDosageInDocs = (bool) preg_match(
                '/(?:^|[^a-z0-9])(?:\d+(?:[.,]\d+)?\s*(?:ml|g|gr|cc|ppm)\s*\/\s*(?:l|lit|binh|ha)|ngay\s+cach\s+ly|thoi\s+gian\s+cach\s+ly|hoat\s+chat)(?:$|[^a-z0-9])/',
                $contentOnlyAscii
            );

            if (($mentionsPaclo && ! $hasPacloInDocs) || ! $hasChemicalDosageInDocs) {
                $pesticideSafetyGuard = true;
                $missingParts[] = $mentionsPaclo
                    ? 'hoạt chất và liều lượng xử lý Paclobutrazol'
                    : 'danh mục thuốc BVTV, hoạt chất, liều lượng pha hoặc thời gian cách ly';
            }
        }

        // 2. Lighting / bud-thinning / water-stress forcing protocols — covers BOTH procedure/how-to AND quantitative duration queries
        $asksProcedureCue = self::containsAnyKeyword(
            $questionAscii,
            ['quy trinh', 'cach', 'ky thuat', 'huong dan', 'nhu the nao', 'ra sao', 'the nao', 'luu y', 'xu ly']
        );

        if (self::containsAnyKeyword($questionAscii, ['chong den', 'thap den', 'den trai vu'])) {
            $asksLightingDuration = self::containsAnyKeyword(
                $questionAscii,
                ['may tieng', 'bao nhieu tieng', 'bao nhieu gio', 'may gio', 'bao lau', 'may dem', 'keo dai']
            );
            $asksLightingProcedure = $asksProcedureCue || ! $asksLightingDuration;
            $hasLightingProcedureInDocs = self::containsAnyKeyword(
                $contentOnlyAscii,
                ['chong den', 'thap den', 'bong den', 'den led', 'den compact', 'chieu sang']
            );
            $hasLightingHoursInDocs = (bool) preg_match('/\d+\s*(?:gio|tieng|dem)/', $contentOnlyAscii);

            if ($asksLightingProcedure && ! $hasLightingProcedureInDocs) {
                $missingParts[] = 'quy trình chong đèn xử lý ra hoa trái vụ';
            }
            if ($asksLightingDuration && ! $hasLightingHoursInDocs) {
                $missingParts[] = 'thời lượng chong đèn chi tiết (số giờ/đêm và số đêm kéo dài)';
            }
        }

        if (self::containsAnyKeyword($questionAscii, ['tia nu', 'ra nu', 'xu ly ra nu', 'thu phan'])) {
            $hasBudOrPollinationInDocs = self::containsAnyKeyword(
                $contentOnlyAscii,
                ['tia nu', 'ra nu', 'giu 1 - 2 nu', 'chon giu 1', 'thu phan']
            );
            if (! $hasBudOrPollinationInDocs) {
                $missingParts[] = 'quy trình tỉa nụ, ra nụ và thụ phấn';
            }
        }

        if (self::containsAnyKeyword($questionAscii, ['siet nuoc', 'cat nuoc', 'tao kho han'])) {
            $asksWaterStressDays = self::containsAnyKeyword($questionAscii, ['may ngay', 'bao nhieu ngay', 'bao lau']);
            $asksWaterStressProcedure = $asksProcedureCue || ! $asksWaterStressDays;
            $hasWaterStressProcedureInDocs = self::containsAnyKeyword(
                $contentOnlyAscii,
                ['siet nuoc', 'cat nuoc', 'tao kho han', 'rut can nuoc', 'ngung tuoi']
            );
            $hasWaterStressDaysInDocs = (bool) preg_match(
                '/(?:siet nuoc|cat nuoc|ngung tuoi).{0,40}\d+\s*ngay|\d+\s*ngay.{0,30}(?:siet nuoc|cat nuoc|ngung tuoi)/',
                $contentOnlyAscii
            );

            if ($asksWaterStressProcedure && ! $hasWaterStressProcedureInDocs) {
                $missingParts[] = 'quy trình xiết nước tạo khô hạn xử lý ra hoa';
            }
            if ($asksWaterStressDays && ! $hasWaterStressDaysInDocs) {
                $missingParts[] = 'số ngày siết nước tạo khô hạn định lượng';
            }
        }

        // 3. Fertilizer NPK ratio / dosage gap (ONLY when <documents> lacks NPK or kg/cây figures!)
        if (
            self::containsAnyKeyword($questionAscii, ['npk', 'ty le', 'lieu luong bon', 'bon bao nhieu'])
            && ! preg_match('/\b\d+\s*-\s*\d+\s*-\s*\d+\b|\d+\s*(?:-\s*\d+\s*)?(?:kg|g)\s*\/\s*(?:cay|ha|cong)/', $groundingAscii)
        ) {
            $missingParts[] = 'tỷ lệ NPK và định mức bón phân định lượng';
        }

        // 4. Pest / disease dedicated protocol gap (when crop has 0 dedicated pest/disease chunks or only high-level mention)
        $isPestOrDiseaseQuery = in_array('pest_disease', (array) ($lexiconAnalysis['intents'] ?? []), true);
        if ($isPestOrDiseaseQuery && ! isset($presentTopics['diseases_pathology']) && ! isset($presentTopics['pests_insects'])) {
            $missingParts[] = 'phác đồ phòng trừ sâu bệnh chuyên sâu và danh mục thuốc đặc trị';
        }

        // 5. Zero-chunk specialized topics (planting_density, physiological_disorders, standards_output_safety)
        if (
            self::containsAnyKeyword($questionAscii, ['mat do', 'khoang cach trong'])
            && ! isset($presentTopics['planting_density'])
            && ! preg_match('/\d+(?:[.,]\d+)?\s*(?:x|×)\s*\d+(?:[.,]\d+)?\s*m|\d+\s*cay\s*\/\s*ha/', $groundingAscii)
        ) {
            $missingParts[] = 'mật độ và khoảng cách trồng chi tiết';
        }

        if (
            self::containsAnyKeyword($questionAscii, ['suong com', 'nut trai', 'rung trai sinh ly', 'chay mui'])
            && ! isset($presentTopics['physiological_disorders'])
        ) {
            $missingParts[] = 'quy trình xử lý rối loạn sinh lý chuyên sâu';
        }

        $uniqueMissing = array_values(array_unique($missingParts));

        return [
            'coverageGap' => count($uniqueMissing) > 0,
            'coverageGapNote' => implode('; ', $uniqueMissing),
            'pesticideSafetyGuard' => $pesticideSafetyGuard,
        ];
    }

    /**
     * Detect strong non-agronomy questions (programming, math, study, translation, daily life, self-intro).
     */
    private static function hasStrongNonAgronomySignal(string $questionAscii, string $cleanQuestion): bool
    {
        if (self::containsAnyKeyword($questionAscii, self::NON_AGRONOMY_KEYWORDS)) {
            return true;
        }

        if (preg_match('/\b\d+(?:[.,]\d+)?\s*(?:[\*x×÷\/+\-=])\s*\d+(?:[.,]\d+)?\b/u', $cleanQuestion)) {
            return true;
        }

        return false;
    }

    /**
     * Detect whether a message is a pure short verification/challenge turn (e.g. "chắc ko", "sai rồi",
     * "đúng không", "căn cứ vào đâu") containing NO new crop or technical topic.
     *
     * Diacritic-safe: "căn cứ" is matched with diacritics when present so "cần củ giống" NEVER false-matches.
     */
    private static function isPureVerificationChallenge(
        string $rawQuestion,
        string $questionAscii,
        ?bool $hasExplicitAgronomyOverride = null
    ): bool {
        $trimmed = trim($rawQuestion);
        if ($trimmed === '' || $questionAscii === '') {
            return false;
        }

        // Pure verification/challenge turns are short utterances without a new substantive topic
        $words = preg_split('/\s+/u', trim($questionAscii)) ?: [];
        if (count($words) > 8 || mb_strlen($trimmed) > 48) {
            return false;
        }

        if ($hasExplicitAgronomyOverride === true) {
            return false;
        }

        if ($hasExplicitAgronomyOverride === null) {
            $matchedCrop = self::findPublishedCropInText($questionAscii, $trimmed);
            $staticCrop = SouthernAgronomyKnowledgeBase::findMatchingProfileKey($trimmed);
            $unverifiedCrop = $matchedCrop === null
                && self::containsAnyKeyword($questionAscii, self::UNVERIFIED_SPECIFIC_CROPS);
            $lex = VietnamAgronomyLexicon::analyze($trimmed, $matchedCrop?->slug);

            if (
                $matchedCrop instanceof Crop
                || $staticCrop !== null
                || $unverifiedCrop
                || (bool) ($lex['hasAgronomySignal'] ?? false)
                || self::containsAnyKeyword($questionAscii, self::GENERAL_AGRONOMY_TERMS)
                || self::containsAnyKeyword($questionAscii, self::TECHNICAL_AGRONOMY_OVERRIDE_TERMS)
            ) {
                return false;
            }
        }

        // Diacritic-safe check for "căn cứ" vs homograph "cần củ" ("cần củ giống")
        $lowerUtf8 = mb_strtolower($trimmed);
        $hasDiacritics = $lowerUtf8 !== $questionAscii;
        if ($hasDiacritics) {
            if (
                VietnamAgronomyLexicon::matchesUnicodeWordBoundary($lowerUtf8, 'căn cứ')
                || VietnamAgronomyLexicon::matchesUnicodeWordBoundary($lowerUtf8, 'căn cứ vào đâu')
                || VietnamAgronomyLexicon::matchesUnicodeWordBoundary($lowerUtf8, 'cơ sở nào')
            ) {
                return true;
            }
        } elseif (self::containsAnyKeyword($questionAscii, ['can cu vao dau', 'co so nao'])) {
            return true;
        }

        return self::containsAnyKeyword($questionAscii, [
            'chac ko', 'chac khong', 'chac chan', 'chac chua', 'co chac',
            'dung ko', 'dung khong', 'co dung', 'that ko', 'that khong', 'thiet ko', 'thiet khong',
            'sai roi', 'sai nha', 'hinh nhu sai', 'khong dung', 'ko dung',
            'nham roi', 'co nham', 'bi nham',
            'lay o dau', 'nguon nao', 'tu nguon nao', 'tai sao lai vay', 'sao lai vay',
        ]);
    }

    /**
     * Evaluate whether an ambiguous follow-up message continues an immediately preceding agronomy turn.
     * For consecutive short verification/challenge turns ("chắc ko" -> "sai rồi"), walks back past
     * trailing challenge-only turns to anchor on the nearest substantive topic turn (never skipping
     * past a non-agronomy substantive turn like "tôi tên gì" into an older crop turn).
     *
     * @param array<int, array{question?: string, summary?: string}> $history
     * @return array{
     *   isAgronomy: bool,
     *   matchedMySqlCrop: ?Crop,
     *   staticCropText: ?string,
     *   intents: array<int, string>,
     *   isPureChallenge: bool,
     *   anchorQuestion: string
     * }
     */
    private static function inspectAgronomyFollowUp(
        string $questionAscii,
        array $history,
        string $rawQuestion = '',
        bool $hasExplicitAgronomy = false
    ): array {
        $empty = [
            'isAgronomy' => false,
            'matchedMySqlCrop' => null,
            'staticCropText' => null,
            'intents' => [],
            'isPureChallenge' => false,
            'anchorQuestion' => '',
        ];

        $turns = array_values(array_filter($history, static fn ($t): bool => is_array($t)));
        if (count($turns) === 0) {
            return $empty;
        }

        $isPureChallenge = self::isPureVerificationChallenge(
            $rawQuestion !== '' ? $rawQuestion : $questionAscii,
            $questionAscii,
            $hasExplicitAgronomy
        );

        // Locate the nearest substantive topic turn by walking backward over consecutive challenge-only turns
        $anchorTurn = null;
        $anchorIndex = -1;
        for ($i = count($turns) - 1; $i >= 0; $i--) {
            $candidate = $turns[$i];
            $candQ = trim((string) ($candidate['question'] ?? ''));
            $candQAscii = self::normalizeAscii($candQ);
            if ($candQ !== '' && self::isPureVerificationChallenge($candQ, $candQAscii)) {
                continue;
            }
            $anchorTurn = $candidate;
            $anchorIndex = $i;
            break;
        }

        if (! is_array($anchorTurn)) {
            return $empty;
        }

        $lastQuestion = trim((string) ($anchorTurn['question'] ?? ''));
        $lastSummary = trim((string) ($anchorTurn['summary'] ?? ''));
        $lastCombined = trim($lastQuestion . ' ' . $lastSummary);
        if ($lastCombined === '') {
            return $empty;
        }

        $lastAscii = self::normalizeAscii($lastCombined);
        $lastQuestionAscii = self::normalizeAscii($lastQuestion);

        if (
            self::hasStrongNonAgronomySignal($lastQuestionAscii, $lastQuestion)
            && ! self::containsAnyKeyword($lastQuestionAscii, self::GENERAL_AGRONOMY_TERMS)
            && self::findPublishedCropInText($lastQuestionAscii, $lastQuestion) === null
        ) {
            return $empty;
        }

        $lastCrop = self::findPublishedCropInText($lastAscii, $lastCombined);
        $lastStaticKey = SouthernAgronomyKnowledgeBase::findMatchingProfileKey($lastCombined);
        // Inherit intents ONLY from the user's prior question (never from bot summary side-bullets like "nấm bệnh")
        $lastQuestionIntents = VietnamAgronomyLexicon::detectIntentsDiacriticSafe(mb_strtolower($lastQuestion), $lastQuestionAscii);
        $lastSummaryIntents = VietnamAgronomyLexicon::detectIntentsDiacriticSafe(mb_strtolower($lastSummary), self::normalizeAscii($lastSummary));
        $lastWasAgronomy = $lastCrop instanceof Crop
            || $lastStaticKey !== null
            || count($lastQuestionIntents) > 0
            || count($lastSummaryIntents) > 0
            || self::containsAnyKeyword($lastAscii, self::GENERAL_AGRONOMY_TERMS);

        if (! $lastWasAgronomy) {
            return $empty;
        }

        // Multi-turn agronomy follow-up crop inheritance (e.g. C1 Xoài -> C2 "Vậy bón lúc nào?" -> C3 "Liều lượng bao nhiêu?"):
        // Walk backward within the contiguous agronomy block ONLY; stop immediately on any non-agronomy turn boundary.
        $lastIntents = $lastQuestionIntents;
        if ($lastCrop === null && $lastStaticKey === null && $anchorIndex > 0) {
            for ($j = $anchorIndex - 1; $j >= 0; $j--) {
                $prev = $turns[$j];
                $prevQ = trim((string) ($prev['question'] ?? ''));
                $prevSummary = trim((string) ($prev['summary'] ?? ''));
                $prevCombined = trim($prevQ . ' ' . $prevSummary);
                if ($prevCombined === '') {
                    continue;
                }

                $prevQAscii = self::normalizeAscii($prevQ);
                if ($prevQ !== '' && self::isPureVerificationChallenge($prevQ, $prevQAscii)) {
                    continue;
                }

                if (
                    self::hasStrongNonAgronomySignal($prevQAscii, $prevQ)
                    && ! self::containsAnyKeyword($prevQAscii, self::GENERAL_AGRONOMY_TERMS)
                    && self::findPublishedCropInText($prevQAscii, $prevQ) === null
                ) {
                    break;
                }

                $prevAscii = self::normalizeAscii($prevCombined);
                $prevCrop = self::findPublishedCropInText($prevAscii, $prevCombined);
                $prevStatic = SouthernAgronomyKnowledgeBase::findMatchingProfileKey($prevCombined);
                $prevQIntents = VietnamAgronomyLexicon::detectIntentsDiacriticSafe(mb_strtolower($prevQ), $prevQAscii);
                $prevWasAgronomy = $prevCrop instanceof Crop
                    || $prevStatic !== null
                    || count($prevQIntents) > 0
                    || self::containsAnyKeyword($prevAscii, self::GENERAL_AGRONOMY_TERMS);

                if (! $prevWasAgronomy) {
                    break;
                }

                if (count($lastIntents) === 0 && count($prevQIntents) > 0) {
                    $lastIntents = $prevQIntents;
                }
                if ($prevCrop instanceof Crop) {
                    $lastCrop = $prevCrop;
                    break;
                }
                if ($prevStatic !== null) {
                    $lastStaticKey = $prevStatic;
                    break;
                }
            }
        }

        $hasContinuationCue = self::containsAnyKeyword($questionAscii, [
            'thi sao', 'con neu', 'neu', 'vay thi', 'vay bon', 'vay phun', 'vay tuoi', 'vay cat',
            'bon luc nao', 'bon khi nao', 'lieu luong',
            'tiep theo', 'dot tiep', 'con gi', 'them gi', 'co nen', 'xu ly', 'phong', 'tri',
            'khi nao', 'luc nao', 'bao gio', 'bao lau', 'con bao lau', 'bao nhieu',
            'keo dai', 'troi nang', 'troi mua', 'nang nong', 'gio lon', 'suong muoi',
            'cach lam', 'cu the', 'chi tiet', 'giai thich them', 'luu y', 'khac phuc',
            'the nao', 'ra sao', 'giai doan sau', 'ngoai ra', 'benh nao', 'sau nao',
        ]);

        $followUpLexicon = VietnamAgronomyLexicon::analyze($rawQuestion !== '' ? $rawQuestion : $questionAscii);
        $hasAgronomySignal = $followUpLexicon['hasAgronomySignal']
            || self::containsAnyKeyword($questionAscii, self::TECHNICAL_AGRONOMY_OVERRIDE_TERMS);

        if (! $hasContinuationCue && ! $hasAgronomySignal && ! $isPureChallenge) {
            return $empty;
        }

        // If the current follow-up explicitly asks about fertilization/dosage without pest/disease cues,
        // do NOT carry over a prior pest_disease intent onto a nutrition question.
        $isNutritionFollowUp = (
            VietnamAgronomyLexicon::matchesUnicodeWordBoundary(mb_strtolower($rawQuestion), 'bón')
            || self::containsAnyKeyword($questionAscii, ['bon luc nao', 'bon khi nao', 'vay bon', 'lieu luong', 'bon phan', 'phan bon'])
        ) && ! in_array('pest_disease', $followUpLexicon['intents'], true);

        if ($isNutritionFollowUp) {
            $lastIntents = array_values(array_unique(array_merge(
                array_values(array_filter($lastIntents, static fn (string $intent): bool => $intent !== 'pest_disease')),
                ['growth_stage']
            )));
        }

        return [
            'isAgronomy' => true,
            'matchedMySqlCrop' => $lastCrop,
            'staticCropText' => $lastStaticKey !== null ? $lastQuestion : null,
            'intents' => $lastIntents,
            'isPureChallenge' => $isPureChallenge,
            'anchorQuestion' => $lastQuestion,
        ];
    }

    /**
     * Detect casual self-intro/social turns or MEKAGREEN platform UI questions that contain NO crop or technical cues.
     *
     * @param array<string, mixed> $preAnalysis
     */
    private static function isCasualOrPlatformOnlyQuery(
        string $questionAscii,
        ?Crop $matchedFromQuestion,
        ?string $staticCropMentionedInQuestion,
        bool $mentionsUnverifiedSpecificCrop,
        array $preAnalysis
    ): bool {
        if (
            $matchedFromQuestion instanceof Crop
            || $staticCropMentionedInQuestion !== null
            || $mentionsUnverifiedSpecificCrop
            || (bool) ($preAnalysis['hasAgronomySignal'] ?? false)
            || self::containsAnyKeyword($questionAscii, self::TECHNICAL_AGRONOMY_OVERRIDE_TERMS)
        ) {
            return false;
        }

        return self::containsAnyKeyword($questionAscii, self::CASUAL_OR_PLATFORM_PHRASES);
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
            $rag = self::retrieve($cropName, $question !== '' ? $question : "Kỹ thuật canh tác {$cropName}");

            return $rag['sources'];
        } catch (Throwable) {
            return [];
        }
    }

    /**
     * Match a published MySQL Crop inside text with diacritic-safe guards for homographs
     * (prevents "nguyên nhân" matching "Nhãn" and "dưa hấu/dưa leo" matching "Dừa xiêm").
     */
    private static function findPublishedCropInText(string $normalizedText, string $rawUtf8 = ''): ?Crop
    {
        if ($normalizedText === '') {
            return null;
        }
        $lowerUtf8 = mb_strtolower(trim($rawUtf8));
        $hasDiacritics = $lowerUtf8 !== '' && $lowerUtf8 !== $normalizedText;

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
                $slug = (string) $crop->slug;
                $nameUtf8 = mb_strtolower(trim((string) $crop->common_name));
                $nameAscii = self::normalizeAscii((string) $crop->common_name);
                $slugPlain = str_replace('-', ' ', strtolower($slug));
                $score = 0;

                // Diacritic-sensitive homograph protection:
                // - "nhãn" (longan) vs "nhân" (nguyên nhân, thương nhân, tác nhân)
                // - "dừa" (coconut) vs "dưa" (dưa hấu, dưa leo, dưa lưới)
                if ($slug === 'nhan') {
                    if ($hasDiacritics) {
                        if (VietnamAgronomyLexicon::matchesUnicodeWordBoundary($lowerUtf8, 'nhãn')) {
                            $score = max($score, 26);
                        }
                    } elseif (self::matchesWordBoundary($normalizedText, 'cay nhan') || self::matchesWordBoundary($normalizedText, 'vuon nhan') || $normalizedText === 'nhan') {
                        $score = max($score, 24);
                    }
                } elseif ($slug === 'dua-xiem') {
                    if ($hasDiacritics) {
                        if (VietnamAgronomyLexicon::matchesUnicodeWordBoundary($lowerUtf8, 'dừa xiêm')) {
                            $score = max($score, 28);
                        } elseif (VietnamAgronomyLexicon::matchesUnicodeWordBoundary($lowerUtf8, 'dừa')) {
                            $score = max($score, 24);
                        }
                    } elseif (self::matchesWordBoundary($normalizedText, 'dua xiem')) {
                        $score = max($score, 28);
                    }
                } else {
                    if ($nameAscii !== '' && self::matchesWordBoundary($normalizedText, $nameAscii)) {
                        $score = max($score, 20 + strlen($nameAscii));
                    }
                    if ($slugPlain !== '' && self::matchesWordBoundary($normalizedText, $slugPlain)) {
                        $score = max($score, 18 + strlen($slugPlain));
                    }
                    if ($hasDiacritics && $nameUtf8 !== '' && VietnamAgronomyLexicon::matchesUnicodeWordBoundary($lowerUtf8, $nameUtf8)) {
                        $score = max($score, 22 + strlen($nameAscii));
                    }
                }

                $aliases = self::CROP_ALIASES[$slug] ?? [];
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
     * @param array<int, string> $keywords
     */
    private static function containsAnyKeyword(string $haystackAscii, array $keywords): bool
    {
        foreach ($keywords as $kw) {
            if ($kw !== '' && self::matchesWordBoundary($haystackAscii, $kw)) {
                return true;
            }
        }

        return false;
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
}
