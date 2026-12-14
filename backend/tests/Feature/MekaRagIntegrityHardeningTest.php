<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\AgronomyKnowledgeChunk;
use App\Models\Crop;
use App\Models\KnowledgeSource;
use App\Services\MekaAi\ChunkReranker;
use App\Services\MekaAi\MekaAiService;
use App\Services\MekaAi\MekaRagRetriever;
use Database\Seeders\BaselineChunksBootstrapSeeder;
use Database\Seeders\CropLibrarySeeder;
use Database\Seeders\SouthernPriorityCropsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

/**
 * GĐ8.2.2 — RAG Integrity & Citation Hardening Regression Suite.
 *
 * Covers the 3 MUST FIX defects identified in BAO_CAO_RAG_END_TO_END_AUDIT.md:
 * 1. MUST FIX 1: Prevent MekaRagRetriever fallback from bypassing Admin archive/unverify status.
 * 2. MUST FIX 2: Ensure CitationSupportVerifier runs on ALL response styles (including `short`)
 *    and preserves valid citations while flagging fake legal decisions & unsupported EC conversions.
 * 3. MUST FIX 3: Remove hardcoded 3-code whitelist for `__regional__` chunks in ChunkReranker.
 *
 * Strictly 0 real Gemini API calls / 0 quota consumed (uses mocked HTTP transport subclass).
 */
class MekaRagIntegrityHardeningTest extends TestCase
{
    use RefreshDatabase;

    private function seedBaselineRag(): void
    {
        Cache::flush();

        Crop::whereIn('code', [
            'crop-xoai', 'crop-sau-rieng', 'crop-lua-nuoc', 'crop-buoi-da-xanh',
            'crop-chom-chom', 'crop-mit-thai', 'crop-nhan', 'crop-thanh-long',
            'CROP-THANH-LONG', 'crop-dua-xiem', 'crop-cam-sanh',
        ])->orWhereIn('slug', [
            'xoai', 'sau-rieng', 'lua-nuoc', 'buoi-da-xanh', 'chom-chom',
            'mit-thai', 'nhan', 'thanh-long', 'dua-xiem', 'cam-sanh',
        ])->delete();

        $this->seed(CropLibrarySeeder::class);
        $this->seed(SouthernPriorityCropsSeeder::class);
        $this->seed(BaselineChunksBootstrapSeeder::class);
    }

    /**
     * Create a zero-network MekaAiService stub returning deterministic Gemini JSON text.
     */
    private function makeStubAiService(string $mockedJsonText): MekaAiService
    {
        return new class('test-key', 'https://generativelanguage.googleapis.com/v1beta/openai', 'gemini-3.5-flash', null, $mockedJsonText) extends MekaAiService {
            private string $mockedText;

            public function __construct(?string $apiKey, ?string $baseUrl, ?string $model, ?string $customSystemPrompt, string $mockedText)
            {
                parent::__construct($apiKey, $baseUrl, $model, $customSystemPrompt);
                $this->mockedText = $mockedText;
            }

            protected function requestNativeGenerateContent(string $endpoint, string $apiKey, array $payload, int $timeoutSeconds = 22): array
            {
                return [
                    'httpCode' => 200,
                    'rawResponse' => json_encode([
                        'candidates' => [[
                            'content' => [
                                'parts' => [['text' => $this->mockedText]],
                            ],
                        ]],
                    ], JSON_UNESCAPED_UNICODE),
                    'curlError' => '',
                    'retryAfterHeader' => null,
                ];
            }

            protected function getModelCooldownReason(string $provider, string $model): ?string
            {
                return null;
            }
        };
    }

    // =========================================================================
    // MUST FIX 1 — Fallback MUST NOT bypass Admin archive / unverify status
    // =========================================================================

    public function test_verified_crop_chunks_are_retrieved_normally_when_present(): void
    {
        $this->seedBaselineRag();

        $rag = MekaRagRetriever::retrieve(
            'Cây trồng Nam Bộ',
            'Ngưỡng độ mặn nước tưới khuyến cáo của bưởi da xanh là bao nhiêu?'
        );

        $this->assertTrue($rag['ragRetrieved']);
        $this->assertSame('tier1_verified', $rag['coverageTier']);
        $this->assertGreaterThan(0, $rag['chunkCount']);
        $this->assertContains('buoi-da-xanh--salinity-water-climate', array_column($rag['evidenceItems'], 'chunkCode'));
        $this->assertNotEmpty($rag['sources']);
    }

    public function test_archived_and_unverified_crop_chunks_do_not_trigger_fallback_to_crop_profile_or_unverified_sources(): void
    {
        $this->seedBaselineRag();

        // Archive ALL chunks of `buoi-da-xanh` (and archive its knowledge source too)
        AgronomyKnowledgeChunk::where('crop_slug', 'buoi-da-xanh')->update([
            'verification_status' => 'archived',
            'is_active' => false,
            'archived_at' => now(),
        ]);

        // Also leave a draft chunk to verify non-verified chunks never sneak in
        $pomeloSource = KnowledgeSource::where('code', 'src-sofri-buoi-da-xanh')->firstOrFail();
        $pomeloSource->update(['verification_status' => 'archived']);

        $pomeloCrop = Crop::where('slug', 'buoi-da-xanh')->firstOrFail();
        AgronomyKnowledgeChunk::create([
            'chunk_code' => 'buoi-da-xanh--draft-pending-review',
            'crop_id' => $pomeloCrop->id,
            'crop_slug' => 'buoi-da-xanh',
            'category_key' => 'fruit',
            'topic_key' => 'overview_varieties',
            'title' => 'Bưởi da xanh — Bản nháp chờ duyệt',
            'content' => 'NOI_DUNG_BAN_NHAP_CHUA_DUOC_DUYET',
            'search_text_ascii' => 'buoi da xanh ban nhap cho duyet',
            'knowledge_source_id' => $pomeloSource->id,
            'content_hash' => AgronomyKnowledgeChunk::computeContentHash('buoi-da-xanh', 'overview_varieties', 'NOI_DUNG_BAN_NHAP_CHUA_DUOC_DUYET'),
            'verification_status' => 'draft',
            'is_active' => true,
        ]);

        // Ask a non-regional crop-specific question (pruning/overview) for `buoi-da-xanh`
        $rag = MekaRagRetriever::retrieve(
            'Bưởi da xanh',
            'Kỹ thuật tỉa cành tạo tán cho bưởi da xanh thực hiện thế nào?'
        );

        $this->assertFalse($rag['ragRetrieved'], 'Must NOT report ragRetrieved=true when all crop chunks are archived/draft.');
        $this->assertSame('tier2_unverified_fallback', $rag['coverageTier']);
        $this->assertSame(0, $rag['chunkCount']);
        $this->assertSame([], $rag['evidenceItems']);
        $this->assertSame([], $rag['sources'], 'Must NEVER resurrect archived crop->sources via fallback synthesis.');
        $this->assertStringNotContainsString('NOI_DUNG_BAN_NHAP_CHUA_DUOC_DUYET', $rag['groundingText']);
        $this->assertStringNotContainsString('buoi-da-xanh--overview', implode(',', array_column($rag['evidenceItems'], 'chunkCode')));
    }

    public function test_archived_regional_chunks_do_not_trigger_static_php_fallback(): void
    {
        $this->seedBaselineRag();

        // Archive ALL __regional__ chunks
        AgronomyKnowledgeChunk::where('crop_slug', AgronomyKnowledgeChunk::REGIONAL_CROP_SLUG)->update([
            'verification_status' => 'archived',
            'is_active' => false,
            'archived_at' => now(),
        ]);

        // Query strictly regional soil/salinity topics (no specific crop mentioned)
        $ragSalinity = MekaRagRetriever::retrieve(
            'Cây trồng Nam Bộ',
            'Hạn mặn ĐBSCL năm nay nên phân nhóm ngưỡng chịu mặn nước tưới thế nào?'
        );
        $this->assertFalse($ragSalinity['ragRetrieved'], 'Archived regional salinity chunks must NOT fall back to static PHP.');
        $this->assertSame('tier2_unverified_fallback', $ragSalinity['coverageTier']);
        $this->assertSame(0, $ragSalinity['chunkCount']);
        $this->assertSame([], $ragSalinity['sources']);

        $ragAcidSoil = MekaRagRetriever::retrieve(
            'Cây trồng Nam Bộ',
            'Đất phèn ở Đồng Tháp Mười xử lý ngập úng và rửa phèn thế nào?'
        );
        $this->assertFalse($ragAcidSoil['ragRetrieved'], 'Archived regional acid-sulfate chunks must NOT fall back to static PHP.');
        $this->assertSame(0, $ragAcidSoil['chunkCount']);
        $this->assertSame([], $ragAcidSoil['sources']);
    }

    // =========================================================================
    // MUST FIX 2 — CitationSupportVerifier runs on ALL responseStyle (incl. short)
    // =========================================================================

    public function test_short_agronomy_response_runs_citation_verifier_and_keeps_valid_sources(): void
    {
        $this->seedBaselineRag();

        $mockJson = (string) json_encode([
            'domain' => 'agronomy',
            'responseStyle' => 'short',
            'includeReferences' => true,
            'summary' => 'Theo khuyến cáo SOFRI trong MEKAGREEN, bưởi da xanh nên tưới nước có độ mặn an toàn ≤ 0,8‰ (g/L).',
            'observedContext' => ['Nên bị ẩn ở chế độ ngắn gọn'],
            'careRecommendations' => ['Nên bị ẩn ở chế độ ngắn gọn'],
            'preventionMeasures' => ['Nên bị ẩn ở chế độ ngắn gọn'],
            'safetyDisclaimer' => '',
            'usedEvidenceIds' => ['E1'],
            'claimCitations' => [
                ['claim' => 'Bưởi da xanh khuyến cáo nước tưới độ mặn an toàn ≤ 0,8‰', 'evidenceId' => 'E1'],
            ],
        ], JSON_UNESCAPED_UNICODE);

        $service = $this->makeStubAiService($mockJson);
        $result = $service->handleChat([
            'question' => 'Ngưỡng độ mặn nước tưới khuyến cáo của bưởi da xanh là bao nhiêu?',
            'bypass_cache' => true,
        ]);

        // Concise formatting preserved for `short`
        $this->assertSame([], $result['observedContext']);
        $this->assertSame([], $result['careRecommendations']);
        $this->assertSame([], $result['preventionMeasures']);

        // Valid verified sources MUST be preserved (not wiped!)
        $this->assertNotEmpty($result['sources'], 'Short agronomy response must keep verified supporting sources.');
        $this->assertContains('src-sofri-buoi-da-xanh', array_column($result['sources'], 'id'));
    }

    public function test_short_agronomy_response_catches_fake_legal_decision_and_unsupported_ec_conversion(): void
    {
        $this->seedBaselineRag();

        $mockJson = (string) json_encode([
            'domain' => 'agronomy',
            'responseStyle' => 'short',
            'includeReferences' => true,
            'summary' => 'Bưởi da xanh chịu mặn ≤ 0,8‰ theo QĐ 9999/QĐ-BNN; quy đổi nhanh 1 mS/cm = 0.64 ‰.',
            'observedContext' => [],
            'careRecommendations' => [],
            'preventionMeasures' => [],
            'safetyDisclaimer' => '',
            'usedEvidenceIds' => ['E1', 'E99'],
            'claimCitations' => [
                ['claim' => 'Bưởi da xanh chịu mặn 0,8‰', 'evidenceId' => 'E1'],
                ['claim' => 'QĐ 9999/QĐ-BNN', 'evidenceId' => 'E99'],
            ],
        ], JSON_UNESCAPED_UNICODE);

        $service = $this->makeStubAiService($mockJson);
        $result = $service->handleChat([
            'question' => 'Ngưỡng độ mặn nước tưới khuyến cáo của bưởi da xanh là bao nhiêu?',
            'bypass_cache' => true,
        ]);

        // CitationSupportVerifier MUST have run and flagged BOTH hallucinations!
        $this->assertStringContainsString('QĐ 9999/QĐ-BNN', $result['safetyDisclaimer']);
        $this->assertStringContainsString('EC (mS/cm)', $result['safetyDisclaimer']);

        // Only real verified source supporting 0,8‰ is kept; fake E99 dropped
        $this->assertCount(1, $result['sources']);
        $this->assertSame('src-sofri-buoi-da-xanh', $result['sources'][0]['id']);
    }

    public function test_short_agronomy_response_prunes_unsupported_claim_sources_and_keeps_general_short_clean(): void
    {
        $this->seedBaselineRag();

        // Unsupported numeric claim (no overlap with retrieved pomelo salinity chunks, cites nonexistent E99)
        $mockUnsupported = (string) json_encode([
            'domain' => 'agronomy',
            'responseStyle' => 'short',
            'includeReferences' => true,
            'summary' => 'Phun liều lượng 475ml thuốc XYZ kết hợp 890g chất phụ gia mỗi bình 16 lít.',
            'observedContext' => [],
            'careRecommendations' => [],
            'preventionMeasures' => [],
            'safetyDisclaimer' => '',
            'usedEvidenceIds' => ['E99'],
            'claimCitations' => [
                ['claim' => 'Phun 475ml thuốc XYZ', 'evidenceId' => 'E99'],
            ],
        ], JSON_UNESCAPED_UNICODE);

        $serviceUnsupported = $this->makeStubAiService($mockUnsupported);
        $resUnsupported = $serviceUnsupported->handleChat([
            'question' => 'Ngưỡng độ mặn nước tưới khuyến cáo của bưởi da xanh là bao nhiêu?',
            'bypass_cache' => true,
        ]);

        // Unsupported claim MUST NOT be falsely backed by unrelated sources
        $this->assertSame([], $resUnsupported['sources']);

        // General non-agronomy short response remains completely clean (no sources, no agricultural disclaimer)
        $mockGeneral = (string) json_encode([
            'domain' => 'general',
            'responseStyle' => 'short',
            'includeReferences' => false,
            'summary' => '25 × 48 = 1.200.',
            'observedContext' => [],
            'careRecommendations' => [],
            'preventionMeasures' => [],
            'safetyDisclaimer' => '',
        ], JSON_UNESCAPED_UNICODE);

        $serviceGeneral = $this->makeStubAiService($mockGeneral);
        $resGeneral = $serviceGeneral->handleChat([
            'question' => '25 × 48 bằng bao nhiêu?',
            'bypass_cache' => true,
        ]);

        $this->assertSame([], $resGeneral['sources']);
        $this->assertSame('', $resGeneral['safetyDisclaimer']);
    }

    // =========================================================================
    // MUST FIX 3 — Remove hardcoded chunk_code whitelist for `__regional__` chunks
    // =========================================================================

    public function test_new_verified_regional_chunks_without_hardcoded_codes_are_ranked_and_retrieved(): void
    {
        $this->seedBaselineRag();

        $verifiedSource = KnowledgeSource::where('code', 'src-sofri-salinity-guide')->firstOrFail();
        $soilSource = KnowledgeSource::where('code', 'src-sofri-clrri-flood-acid-soil')->firstOrFail();

        // Create brand-new verified regional chunks with custom codes NOT in the old 3 hardcoded names
        $customSalinityContent = 'Hướng dẫn bổ sung 2026 về đo độ mặn nước tưới vùng cửa sông Tiền và sông Hậu: khi nước ròng độ mặn thấp hơn nước lớn, cần đo bằng khúc xạ kế ở tầng nước giữa kênh trước khi bơm vào mương vườn.';
        AgronomyKnowledgeChunk::create([
            'chunk_code' => 'regional--custom-admin-salinity-2026',
            'crop_id' => null,
            'crop_slug' => AgronomyKnowledgeChunk::REGIONAL_CROP_SLUG,
            'category_key' => 'regional',
            'topic_key' => 'salinity_water_climate',
            'title' => 'Quy trình đo mặn tầng nước giữa kênh ĐBSCL (bổ sung 2026)',
            'content' => $customSalinityContent,
            'search_text_ascii' => AgronomyKnowledgeChunk::buildSearchTextAscii(
                'Quy trình đo mặn tầng nước giữa kênh ĐBSCL (bổ sung 2026)',
                $customSalinityContent,
                AgronomyKnowledgeChunk::REGIONAL_CROP_SLUG,
                'salinity_water_climate',
                null,
                ['salinity_water']
            ),
            'intent_tags' => ['salinity_water'],
            'knowledge_source_id' => $verifiedSource->id,
            'source_section_ref' => 'Phụ lục đo mặn 2026',
            'content_hash' => AgronomyKnowledgeChunk::computeContentHash(
                AgronomyKnowledgeChunk::REGIONAL_CROP_SLUG,
                'salinity_water_climate',
                $customSalinityContent
            ),
            'verification_status' => 'verified',
            'is_active' => true,
            'priority_weight' => 92,
        ]);

        $customAcidContent = 'Hướng dẫn bổ sung 2026 rửa phèn vùng Đồng Tháp Mười: giữ mực nước mương hợp lý tránh phơi đáy mương gây oxy hóa tầng pyrit sinh phèn hoạt động.';
        AgronomyKnowledgeChunk::create([
            'chunk_code' => 'regional--custom-admin-acid-sulfate-2026',
            'crop_id' => null,
            'crop_slug' => AgronomyKnowledgeChunk::REGIONAL_CROP_SLUG,
            'category_key' => 'regional',
            'topic_key' => 'soil_land_prep',
            'title' => 'Quản lý mực nước mương tránh oxy hóa pyrit đất phèn (2026)',
            'content' => $customAcidContent,
            'search_text_ascii' => AgronomyKnowledgeChunk::buildSearchTextAscii(
                'Quản lý mực nước mương tránh oxy hóa pyrit đất phèn (2026)',
                $customAcidContent,
                AgronomyKnowledgeChunk::REGIONAL_CROP_SLUG,
                'soil_land_prep',
                null,
                ['soil']
            ),
            'intent_tags' => ['soil'],
            'knowledge_source_id' => $soilSource->id,
            'source_section_ref' => 'Phụ lục đất phèn 2026',
            'content_hash' => AgronomyKnowledgeChunk::computeContentHash(
                AgronomyKnowledgeChunk::REGIONAL_CROP_SLUG,
                'soil_land_prep',
                $customAcidContent
            ),
            'verification_status' => 'verified',
            'is_active' => true,
            'priority_weight' => 90,
        ]);

        // 1. Custom verified regional salinity chunk MUST be retrieved!
        $ragSalinity = MekaRagRetriever::retrieve(
            'Bưởi da xanh',
            'Cách đo độ mặn nước tưới tầng nước giữa kênh bằng khúc xạ kế cho bưởi da xanh khi hạn mặn?'
        );
        $this->assertTrue($ragSalinity['ragRetrieved']);
        $this->assertContains(
            'regional--custom-admin-salinity-2026',
            array_column($ragSalinity['evidenceItems'], 'chunkCode'),
            'New verified regional salinity chunk with custom chunk_code must be ranked and retrieved.'
        );

        // 2. Custom verified regional acid-sulfate chunk MUST be retrieved (and NOT leak into pure salinity)!
        $ragAcid = MekaRagRetriever::retrieve(
            'Cây trồng Nam Bộ',
            'Cách rửa phèn và quản lý mực nước mương tránh oxy hóa pyrit đất phèn vùng Đồng Tháp Mười?'
        );
        $this->assertTrue($ragAcid['ragRetrieved']);
        $this->assertContains(
            'regional--custom-admin-acid-sulfate-2026',
            array_column($ragAcid['evidenceItems'], 'chunkCode'),
            'New verified regional acid-sulfate chunk with custom chunk_code must be ranked and retrieved.'
        );
        $this->assertNotContains(
            'regional--custom-admin-salinity-2026',
            array_column($ragAcid['evidenceItems'], 'chunkCode'),
            'Salinity regional chunk must not leak into a pure acid-sulfate soil query.'
        );
    }

    public function test_unverified_or_archived_custom_regional_chunks_are_excluded_from_retrieval_and_reranker(): void
    {
        $this->seedBaselineRag();

        $verifiedSource = KnowledgeSource::where('code', 'src-sofri-salinity-guide')->firstOrFail();

        $secretDraft = 'REGIONAL_DRAFT_MARKER_9911 đo độ mặn nước tưới thử nghiệm chưa duyệt';
        AgronomyKnowledgeChunk::create([
            'chunk_code' => 'regional--custom-draft-9911',
            'crop_id' => null,
            'crop_slug' => AgronomyKnowledgeChunk::REGIONAL_CROP_SLUG,
            'category_key' => 'regional',
            'topic_key' => 'salinity_water_climate',
            'title' => 'Regional Draft Chưa Duyệt',
            'content' => $secretDraft,
            'search_text_ascii' => AgronomyKnowledgeChunk::normalizeAscii($secretDraft),
            'intent_tags' => ['salinity_water'],
            'knowledge_source_id' => $verifiedSource->id,
            'content_hash' => AgronomyKnowledgeChunk::computeContentHash('__regional__', 'salinity_water_climate', $secretDraft),
            'verification_status' => 'draft',
            'is_active' => true,
            'priority_weight' => 99,
        ]);

        $secretArchived = 'REGIONAL_ARCHIVED_MARKER_9922 đo độ mặn nước tưới đã lưu trữ';
        AgronomyKnowledgeChunk::create([
            'chunk_code' => 'regional--custom-archived-9922',
            'crop_id' => null,
            'crop_slug' => AgronomyKnowledgeChunk::REGIONAL_CROP_SLUG,
            'category_key' => 'regional',
            'topic_key' => 'salinity_water_climate',
            'title' => 'Regional Archived',
            'content' => $secretArchived,
            'search_text_ascii' => AgronomyKnowledgeChunk::normalizeAscii($secretArchived),
            'intent_tags' => ['salinity_water'],
            'knowledge_source_id' => $verifiedSource->id,
            'content_hash' => AgronomyKnowledgeChunk::computeContentHash('__regional__', 'salinity_water_climate', $secretArchived),
            'verification_status' => 'archived',
            'is_active' => false,
            'archived_at' => now(),
            'priority_weight' => 99,
        ]);

        // 1. Retriever excludes both draft and archived custom regional chunks
        $rag = MekaRagRetriever::retrieve(
            'Cây trồng Nam Bộ',
            'Đo độ mặn nước tưới hạn mặn REGIONAL_DRAFT_MARKER_9911 REGIONAL_ARCHIVED_MARKER_9922'
        );
        $codes = array_column($rag['evidenceItems'], 'chunkCode');
        $this->assertNotContains('regional--custom-draft-9911', $codes);
        $this->assertNotContains('regional--custom-archived-9922', $codes);

        // 2. Direct ChunkReranker defense-in-depth rejects non-verified/inactive candidates if metadata is present
        $reranked = ChunkReranker::rank(
            [
                [
                    'id' => 991,
                    'chunk_code' => 'regional--direct-draft-test',
                    'crop_slug' => '__regional__',
                    'topic_key' => 'salinity_water_climate',
                    'title' => 'Draft regional',
                    'content' => 'Đo độ mặn nước tưới',
                    'search_text_ascii' => 'do do man nuoc tuoi',
                    'intent_tags' => ['salinity_water'],
                    'structured_metrics' => [],
                    'source' => ['id' => 'src-sofri-salinity-guide', 'title' => 'SOFRI', 'organization' => 'SOFRI'],
                    'source_tier' => 'research_institute',
                    'priority_weight' => 99,
                    'fulltext_score' => 5.0,
                    'verification_status' => 'draft',
                    'is_active' => true,
                ],
                [
                    'id' => 992,
                    'chunk_code' => 'regional--direct-archived-test',
                    'crop_slug' => '__regional__',
                    'topic_key' => 'salinity_water_climate',
                    'title' => 'Archived regional',
                    'content' => 'Đo độ mặn nước tưới',
                    'search_text_ascii' => 'do do man nuoc tuoi',
                    'intent_tags' => ['salinity_water'],
                    'structured_metrics' => [],
                    'source' => ['id' => 'src-sofri-salinity-guide', 'title' => 'SOFRI', 'organization' => 'SOFRI'],
                    'source_tier' => 'research_institute',
                    'priority_weight' => 99,
                    'fulltext_score' => 5.0,
                    'verification_status' => 'archived',
                    'is_active' => false,
                ],
            ],
            null,
            ['do', 'man'],
            ['intents' => ['salinity_water'], 'topicWeights' => ['salinity_water_climate' => 1.0], 'expandedTokens' => [], 'isSalinityQuery' => true]
        );
        $this->assertSame([], $reranked, 'ChunkReranker must reject candidates marked draft or archived.');
    }
}
