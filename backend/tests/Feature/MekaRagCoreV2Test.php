<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\AgronomyKnowledgeChunk;
use App\Models\Crop;
use App\Models\KnowledgeSource;
use App\Models\User;
use App\Services\AdminAiKnowledgeService;
use App\Services\MekaAi\AgronomyChunkSyncService;
use App\Services\MekaAi\AgronomyMetricValidator;
use App\Services\MekaAi\CitationSupportVerifier;
use App\Services\MekaAi\ElasticContextAssembler;
use App\Services\MekaAi\MekaAiService;
use App\Services\MekaAi\MekaRagRetriever;
use App\Services\MekaAi\VietnamAgronomyLexicon;
use Database\Seeders\BaselineChunksBootstrapSeeder;
use Database\Seeders\CropLibrarySeeder;
use Database\Seeders\SouthernPriorityCropsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use InvalidArgumentException;
use Tests\TestCase;

/**
 * Independent GĐ8.1 Verification Suite:
 * - Structured 12-topic chunks, document_hash vs content_hash, and strict no-auto-verify governance
 * - AgronomyMetricValidator unit & scope enforcement
 * - 4-layer VietnamAgronomyLexicon (diacritic-safe "sầu riêng" != "sâu", multi-cause symptoms, acid vs acid-sulfate, crop-scoped techniques)
 * - ElasticContextAssembler dynamic spillover & 0% mid-chunk truncation
 * - Domain routing vs actual RAG retrieval separation & homograph safety ("nguyên nhân" != "Nhãn", "dưa hấu" != "Dừa")
 * - Claim-level CitationSupportVerifier (evidence whitelisting, off-topic pruning, fake QĐ & EC conversion guard)
 */
class MekaRagCoreV2Test extends TestCase
{
    use RefreshDatabase;

    private function seedBaselineRag(): void
    {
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

    public function test_governance_never_auto_verifies_new_sources_or_chunks_and_distinguishes_hashes(): void
    {
        $docHash = KnowledgeSource::computeDocumentHash(
            'Tài liệu thử nghiệm canh tác Vú sữa',
            'QĐ 999/QĐ-TEST',
            'https://example.org/vu-sua-v1',
            'src-test-vu-sua'
        );
        $contentHashV1 = KnowledgeSource::computeContentHash(
            'Tài liệu thử nghiệm canh tác Vú sữa',
            'SOFRI',
            'Bộ NN&PTNT',
            'QĐ 999/QĐ-TEST',
            ['Đất trồng vú sữa'],
            []
        );
        $contentHashV2 = KnowledgeSource::computeContentHash(
            'Tài liệu thử nghiệm canh tác Vú sữa',
            'SOFRI',
            'Bộ NN&PTNT',
            'QĐ 999/QĐ-TEST',
            ['Đất trồng vú sữa', 'Bổ sung kỹ thuật bao trái'],
            []
        );

        // Document identity hash remains distinct from content hash when substantive content changes
        $this->assertNotSame($docHash, $contentHashV1);
        $this->assertNotSame($contentHashV1, $contentHashV2);

        $draftSource = KnowledgeSource::create([
            'code' => 'src-test-draft-source',
            'title' => 'Tài liệu nháp chưa kiểm chứng',
            'author_organization' => 'Đơn vị thử nghiệm',
            'publisher' => 'Đơn vị thử nghiệm',
            'document_hash' => $docHash,
            'content_hash' => $contentHashV1,
        ]);

        // Refresh from DB to verify DB default is strictly 'draft'
        $draftSource->refresh();
        $this->assertSame('draft', $draftSource->verification_status);

        $chunk = AgronomyKnowledgeChunk::create([
            'chunk_code' => 'test-draft--soil',
            'crop_slug' => 'vu-sua',
            'category_key' => 'fruit',
            'topic_key' => 'soil_land_prep',
            'title' => 'Vú sữa — Nháp thổ nhưỡng',
            'content' => 'Nội dung thử nghiệm chưa được duyệt.',
            'search_text_ascii' => 'vu sua nhap tho nhuong noi dung thu nghiem',
            'knowledge_source_id' => $draftSource->id,
            'content_hash' => AgronomyKnowledgeChunk::computeContentHash('vu-sua', 'soil_land_prep', 'Nội dung thử nghiệm chưa được duyệt.'),
        ]);

        $chunk->refresh();
        $this->assertSame('draft', $chunk->verification_status);
        $this->assertSame(0, AgronomyKnowledgeChunk::verifiedActive()->where('chunk_code', 'test-draft--soil')->count());

        // Even if someone forces chunk status = verified while its source is still draft, verifiedActive() MUST block it!
        $chunk->verification_status = 'verified';
        $chunk->save();
        $this->assertSame(0, AgronomyKnowledgeChunk::verifiedActive()->where('chunk_code', 'test-draft--soil')->count());
    }

    public function test_editing_verified_chunk_via_sync_creates_draft_v2_without_destroying_v1(): void
    {
        $this->seedBaselineRag();

        $crop = Crop::where('slug', 'xoai')->firstOrFail();
        $existing = AgronomyKnowledgeChunk::where('chunk_code', 'xoai--soil-land-prep')->firstOrFail();
        $this->assertSame('verified', $existing->verification_status);

        // Modify crop soil_requirements and run default sync (allowPromoteAudited = false)
        $crop->soil_requirements = $crop->soil_requirements . ' Cập nhật bổ sung chờ duyệt.';
        $crop->save();

        $sync = new AgronomyChunkSyncService();
        $sync->syncFromCrop($crop, false);

        $existing->refresh();
        $this->assertSame('verified', $existing->verification_status, 'Original verified v1 must remain intact.');

        $draftV2 = AgronomyKnowledgeChunk::where('chunk_code', 'xoai--soil-land-prep--v2')->first();
        $this->assertNotNull($draftV2, 'Non-destructive v2 draft child must be created.');
        $this->assertSame('draft', $draftV2->verification_status);
        $this->assertSame($existing->id, $draftV2->parent_chunk_id);
        $this->assertSame(2, $draftV2->version);
    }

    public function test_metric_validator_enforces_original_units_and_required_scope(): void
    {
        $valid = AgronomyMetricValidator::validateMany([[
            'metric_key' => 'irrigation_salinity_safe_max',
            'value_min' => 0,
            'value_max' => 0.8,
            'unit' => '‰ (g/L)',
            'variety_scope' => 'Bưởi da xanh',
            'growth_stage_scope' => 'Toàn chu kỳ canh tác',
            'region_scope' => 'ĐBSCL & Đông Nam Bộ',
            'knowledge_source_id' => 7,
            'source_section_ref' => 'SOFRI — Cây có múi',
        ]]);

        $this->assertCount(1, $valid);
        $this->assertSame('‰ (g/L)', $valid[0]['unit']);

        // Reject invalid unit on salinity metric (e.g. fabricated or unrecognized unit)
        $this->expectException(InvalidArgumentException::class);
        AgronomyMetricValidator::validateOne([
            'metric_key' => 'irrigation_salinity_safe_max',
            'value_min' => 0,
            'value_max' => 0.8,
            'unit' => 'ppm_converted_guess',
            'variety_scope' => 'Bưởi da xanh',
            'growth_stage_scope' => 'Toàn chu kỳ',
            'region_scope' => 'ĐBSCL',
            'knowledge_source_id' => 7,
            'source_section_ref' => 'SOFRI',
        ]);
    }

    public function test_four_layer_lexicon_fixes_durian_pest_false_positive_and_enforces_distinctions(): void
    {
        // Bug fix: "sầu riêng" and "sau thu hoạch" MUST NOT trigger pest_disease!
        $durianDensity = VietnamAgronomyLexicon::analyze('Mật độ và khoảng cách trồng sầu riêng tham khảo sau thu hoạch là bao nhiêu?', 'sau-rieng');
        $this->assertNotContains('pest_disease', $durianDensity['intents']);
        $this->assertContains('soil', $durianDensity['intents']);

        // Real pest term "sâu đục quả" MUST trigger pest_disease
        $pestQuery = VietnamAgronomyLexicon::analyze('Phòng trừ sâu đục quả trên bưởi da xanh?', 'buoi-da-xanh');
        $this->assertContains('pest_disease', $pestQuery['intents']);

        // Layer 2: Multi-cause symptom note for xì mủ (never equates 100% to Phytophthora)
        $gummosis = VietnamAgronomyLexicon::analyze('Cây sầu riêng bị xì mủ thân xử lý thế nào?', 'sau-rieng');
        $this->assertNotEmpty($gummosis['advisoryNotes']);
        $this->assertStringContainsString('nhiều nguyên nhân', implode(' ', $gummosis['advisoryNotes']));

        // Layer 3: Soil distinction (đất chua vs đất phèn)
        $acidSulfate = VietnamAgronomyLexicon::analyze('Vườn trên đất phèn tiềm tàng có nên cày sâu không?', 'sau-rieng');
        $this->assertTrue($acidSulfate['isAcidSulfateQuery']);
        $this->assertStringContainsString('KHÔNG cày sâu', implode(' ', $acidSulfate['advisoryNotes']));

        // Layer 4: Crop-scoped technique (rice phơi ruộng -> AWD; durian siết nước -> flowering, NOT AWD)
        $riceWater = VietnamAgronomyLexicon::analyze('Lúa nước phơi ruộng rút nước giữa vụ thế nào?', 'lua-nuoc');
        $riceTokens = array_column($riceWater['expandedTokens'], 'token');
        $this->assertContains('awd', $riceTokens);

        $durianWater = VietnamAgronomyLexicon::analyze('Sầu riêng siết nước làm bông ở Tiền Giang?', 'sau-rieng');
        $durianTokens = array_column($durianWater['expandedTokens'], 'token');
        $this->assertNotContains('awd', $durianTokens);
        $this->assertContains('phan hoa mam hoa', $durianTokens);
    }

    public function test_elastic_context_assembler_spills_slot_b_and_never_truncates_chunks(): void
    {
        $chunks = [
            [
                'id' => 1,
                'chunk_code' => 'c1',
                'crop_slug' => 'lua-nuoc',
                'topic_key' => 'salinity_water_climate',
                'title' => 'AWD Lúa nước',
                'content' => str_repeat('Áp dụng tưới ngập khô xen kẽ AWD rút nước 15-20 cm. ', 20),
                'search_text_ascii' => 'awd lua nuoc',
                'structured_metrics' => [],
                'source' => ['id' => 'src-mard-rice-145', 'title' => 'QĐ 145', 'organization' => 'Cục Trồng trọt'],
                'source_section_ref' => 'Mục AWD',
                'is_mandatory' => true,
                'rerank_score' => 95.0,
            ],
            [
                'id' => 2,
                'chunk_code' => 'c2-oversize',
                'crop_slug' => 'lua-nuoc',
                'topic_key' => 'growth_stages',
                'title' => 'Oversize chunk',
                'content' => str_repeat('Đoạn kỹ thuật quá lớn vượt ngân sách còn lại. ', 300),
                'search_text_ascii' => 'oversize',
                'structured_metrics' => [],
                'source' => ['id' => 'src-mard-rice-145', 'title' => 'QĐ 145', 'organization' => 'Cục Trồng trọt'],
                'source_section_ref' => 'Oversize',
                'is_mandatory' => false,
                'rerank_score' => 60.0,
            ],
            [
                'id' => 3,
                'chunk_code' => 'c3-small-fit',
                'crop_slug' => 'lua-nuoc',
                'topic_key' => 'harvest_postharvest',
                'title' => 'Thu hoạch lúa QĐ 145',
                'content' => 'Rút cạn nước trước thu hoạch 7 - 10 ngày và thu gom rơm rạ khỏi đồng ruộng.',
                'search_text_ascii' => 'thu hoach lua 7 10 ngay rom ra',
                'structured_metrics' => [],
                'source' => ['id' => 'src-mard-rice-145', 'title' => 'QĐ 145', 'organization' => 'Cục Trồng trọt'],
                'source_section_ref' => 'Thu hoạch',
                'is_mandatory' => false,
                'rerank_score' => 50.0,
            ],
        ];

        // Guest (empty personalContextText) -> full 350 tokens spillover from Slot B to Slot C
        $assembled = ElasticContextAssembler::assemble($chunks, 'Lúa nước', '', [], 1800);

        $this->assertSame(0, $assembled['truncatedChunks']);
        $this->assertSame(350, $assembled['budgetReport']['slotBSpilloverTokens']);
        $this->assertSame(1, $assembled['budgetReport']['skippedOversizeChunks']);
        $this->assertCount(2, $assembled['evidenceItems']);
        $this->assertSame('E1', $assembled['evidenceItems'][0]['evidenceId']);
        $this->assertSame('E2', $assembled['evidenceItems'][1]['evidenceId']);
        $this->assertStringContainsString('Rút cạn nước trước thu hoạch 7 - 10 ngày', $assembled['groundingText']);
        $this->assertStringNotContainsString('Đoạn kỹ thuật quá lớn', $assembled['groundingText']);
    }

    public function test_retriever_distinguishes_domain_routing_from_actual_retrieval_and_blocks_homograph_leaks(): void
    {
        $this->seedBaselineRag();

        // 1. Verified crop (Bưởi da xanh pure salinity): Tier 1, 0 off-topic NAEC plant-protection source
        $pomelo = MekaRagRetriever::retrieve(
            'Cây trồng Nam Bộ',
            'Ngưỡng độ mặn nước tưới khuyến cáo của bưởi da xanh là bao nhiêu?'
        );
        $this->assertSame('agronomy', $pomelo['domain']);
        $this->assertTrue($pomelo['ragRequested']);
        $this->assertTrue($pomelo['ragRetrieved']);
        $this->assertSame('tier1_verified', $pomelo['coverageTier']);
        $this->assertSame(0, $pomelo['truncatedChunks']);
        $this->assertNotContains('src-naec-plant-protection', array_column($pomelo['sources'], 'id'));

        // 2. Homograph safety: "măng cụt nguyên nhân" must NOT match "Nhãn"; "dưa hấu" must NOT match "Dừa xiêm"
        $mangosteen = MekaRagRetriever::retrieve(
            'Cây trồng Nam Bộ',
            'Hiện tượng xì mủ vàng trên trái măng cụt nguyên nhân do đâu?'
        );
        $this->assertSame('agronomy', $mangosteen['domain']);
        $this->assertTrue($mangosteen['ragRequested']);
        $this->assertFalse($mangosteen['ragRetrieved']);
        $this->assertSame('tier2_unverified_fallback', $mangosteen['coverageTier']);
        $this->assertNull($mangosteen['matchedMySqlCrop']);
        $this->assertSame([], $mangosteen['sources']);

        $watermelon = MekaRagRetriever::retrieve(
            'Cây trồng Nam Bộ',
            'Kỹ thuật lên luống trồng dưa hấu vụ Tết Nam Bộ?'
        );
        $this->assertSame('agronomy', $watermelon['domain']);
        $this->assertFalse($watermelon['ragRetrieved']);
        $this->assertNull($watermelon['matchedMySqlCrop']);
        $this->assertSame([], $watermelon['sources']);

        // 3. Non-agronomy general question with crop page filter: Tier 3 general, 0 RAG
        $general = MekaRagRetriever::retrieve('Bưởi da xanh', 'React là gì và khác gì Vue?');
        $this->assertSame('general', $general['domain']);
        $this->assertFalse($general['ragRequested']);
        $this->assertFalse($general['ragRetrieved']);
        $this->assertSame('tier3_general', $general['coverageTier']);
        $this->assertSame([], $general['sources']);
    }

    public function test_citation_support_verifier_prunes_unsupported_sources_and_flags_fake_decisions_and_ec_conversions(): void
    {
        $evidence = [
            [
                'evidenceId' => 'E1',
                'title' => 'Bưởi da xanh — Ngưỡng chịu mặn nước tưới',
                'content' => 'Bưởi da xanh chịu mặn tốt nhất dưới 0,8‰, ngừng tưới khi nước mặn vượt 1,5 - 2,0‰.',
                'source' => [
                    'id' => 'src-sofri-buoi-da-xanh',
                    'title' => 'Hướng dẫn kỹ thuật trồng và chăm sóc Bưởi da xanh vùng Nam Bộ',
                    'organization' => 'SOFRI',
                ],
            ],
            [
                'evidenceId' => 'E2',
                'title' => 'Bưởi da xanh — Phòng trừ sâu đục quả',
                'content' => 'Bao trái sớm phòng sâu đục quả và ruồi đục quả bằng túi chuyên dụng.',
                'source' => [
                    'id' => 'src-naec-plant-protection',
                    'title' => 'Bản tin Khuyến nông 03/2023',
                    'organization' => 'NAEC',
                ],
            ],
        ];

        $modelPayload = [
            'summary' => 'Nước tưới cho bưởi da xanh nên giữ dưới 0,8‰ và ngừng tưới khi vượt 1,5 - 2,0‰. Theo QĐ 999/QĐ-FAKE thì 1 mS/cm = 0.64‰.',
            'careRecommendations' => ['Đo độ mặn nước tưới trước khi bơm vào mương.'],
            'preventionMeasures' => [],
            'usedEvidenceIds' => ['E1', 'E2', 'E99'],
            'claimCitations' => [
                ['claim' => 'Ngưỡng mặn an toàn bưởi da xanh dưới 0,8‰', 'evidenceId' => 'E1'],
                ['claim' => 'Bịa đặt không có trong E2', 'evidenceId' => 'E2'],
                ['claim' => 'Mã giả E99', 'evidenceId' => 'E99'],
            ],
        ];

        $verified = CitationSupportVerifier::verify($modelPayload, $evidence, 'tier1_verified');

        // Only E1 actually supports the salinity response; E2 (pest) and E99 (fabricated) are pruned!
        $this->assertSame(['E1'], $verified['supportedEvidenceIds']);
        $this->assertSame(['src-sofri-buoi-da-xanh'], array_column($verified['sources'], 'id'));

        // Fabricated QĐ 999/QĐ-FAKE and universal EC->‰ conversion factor MUST be flagged!
        $this->assertContains('QĐ 999/QĐ-FAKE', $verified['unverifiedLegalRefs']);
        $this->assertTrue($verified['unsupportedUnitConversions']);
        $this->assertStringContainsString('QĐ 999/QĐ-FAKE', $verified['additionalDisclaimer']);
        $this->assertStringContainsString('EC (mS/cm)', $verified['additionalDisclaimer']);
    }

    public function test_meka_ai_service_integrates_verified_claim_citations_without_raw_json_leak(): void
    {
        $this->seedBaselineRag();

        $service = new class('test-key', 'https://generativelanguage.googleapis.com/v1beta/openai', 'gemini-3.5-flash') extends MekaAiService {
            protected function requestNativeGenerateContent(
                string $endpoint,
                string $apiKey,
                array $payload,
                int $timeoutSeconds = 22
            ): array {
                $body = [
                    'domain' => 'agronomy',
                    'responseStyle' => 'detailed',
                    'includeReferences' => true,
                    'summary' => 'Bưởi da xanh nên tưới nước có độ mặn dưới 0,8‰ và ngừng tưới khi vượt ngưỡng 1,5 - 2,0‰ theo khuyến cáo SOFRI.',
                    'observedContext' => ['Cây trồng: Bưởi da xanh', 'Chủ đề: Ngưỡng mặn nước tưới'],
                    'careRecommendations' => ['Đo độ mặn nước kênh trước mỗi lần bơm vào mương vườn.'],
                    'preventionMeasures' => ['Tủ gốc giữ ẩm bằng rơm rạ cách gốc 15–20 cm vào mùa khô.'],
                    'safetyDisclaimer' => 'Theo dõi độ mặn thực tế tại địa phương.',
                    'usedEvidenceIds' => ['E1', 'E2', 'E99'],
                    'claimCitations' => [
                        ['claim' => 'Ngưỡng mặn nước tưới bưởi da xanh < 0,8‰', 'evidenceId' => 'E1'],
                    ],
                ];

                return [
                    'httpCode' => 200,
                    'rawResponse' => json_encode([
                        'candidates' => [[
                            'content' => ['parts' => [['text' => json_encode($body, JSON_UNESCAPED_UNICODE)]]],
                        ]],
                    ], JSON_UNESCAPED_UNICODE),
                    'curlError' => '',
                ];
            }
        };

        $res = $service->handleChat([
            'crop_name' => 'Cây trồng Nam Bộ',
            'category_key' => 'fruit',
            'question' => 'Ngưỡng độ mặn nước tưới khuyến cáo của bưởi da xanh là bao nhiêu?',
        ]);

        $this->assertStringContainsString('0,8‰', $res['summary']);
        $this->assertStringNotContainsString('careRecommendations', $res['summary']);
        $this->assertStringNotContainsString('usedEvidenceIds', $res['summary']);
        $this->assertNotEmpty($res['sources']);
        $this->assertNotContains('src-naec-plant-protection', array_column($res['sources'], 'id'));
    }

    public function test_sync_from_crop_does_not_overwrite_or_revive_admin_versioned_or_archived_chunks(): void
    {
        $this->seedBaselineRag();

        $admin = User::factory()->create([
            'role' => 'ADMIN',
            'status' => 'ACTIVE',
        ]);

        $v1 = AgronomyKnowledgeChunk::where('chunk_code', 'xoai--stage-01')->firstOrFail();
        $this->assertSame('harvest_postharvest', $v1->topic_key);

        $adminService = app(AdminAiKnowledgeService::class);
        $forked = $adminService->updateChunk($v1->id, [
            'topic_key' => 'pruning_canopy_flowering',
        ], $admin);
        $this->assertTrue($forked['created_new_version']);

        $v2Id = (int) $forked['chunk']['id'];
        $adminService->reviewChunk($v2Id, 'verify', 'Duyệt đổi nhãn nhóm GĐ8.8b (chỉ duyệt nhãn, không xác nhận nội dung).', $admin);

        // Re-running audited seeder sync MUST NOT revive v1 or overwrite v2
        $mango = Crop::where('slug', 'xoai')->firstOrFail();
        $sync = new AgronomyChunkSyncService();
        $stats = $sync->syncFromCrop($mango, true);

        $v1Fresh = AgronomyKnowledgeChunk::findOrFail($v1->id);
        $v2Fresh = AgronomyKnowledgeChunk::findOrFail($v2Id);

        $this->assertSame('archived', $v1Fresh->verification_status);
        $this->assertFalse((bool) $v1Fresh->is_active);
        $this->assertNotNull($v1Fresh->archived_at);

        $this->assertSame('verified', $v2Fresh->verification_status);
        $this->assertTrue((bool) $v2Fresh->is_active);
        $this->assertSame('pruning_canopy_flowering', $v2Fresh->topic_key);
        $this->assertSame(2, (int) $v2Fresh->version);
        $this->assertSame($v1->id, (int) $v2Fresh->parent_chunk_id);
        $this->assertSame(0, $stats['created']);
        $this->assertSame(0, $stats['updated']);
        $this->assertSame(
            1,
            AgronomyKnowledgeChunk::verifiedActive()->where('crop_slug', 'xoai')->where('stage_code', 'stage-01')->count()
        );
    }

    public function test_select_source_for_topic_excludes_plant_protection_for_harvest_pruning_and_is_order_independent(): void
    {
        $sync = new AgronomyChunkSyncService();
        $method = new \ReflectionMethod(AgronomyChunkSyncService::class, 'selectSourceForTopic');
        $method->setAccessible(true);

        $naec = new KnowledgeSource([
            'code' => 'src-naec-plant-protection',
            'title' => 'Bản tin Khuyến nông 03/2023',
            'source_tier' => 'extension_center',
        ]);
        $sofri304 = new KnowledgeSource([
            'code' => 'src-sofri-thanh-long-304',
            'title' => 'Quy trình canh tác thanh long T-Bar (QĐ 304)',
            'source_tier' => 'legal_decision',
        ]);

        // Reversing collection order simulates MySQL InnoDB returning id=2 (naec) before id=11 (sofri-304)
        $orderA = collect([$naec, $sofri304]);
        $orderB = collect([$sofri304, $naec]);

        $nonPestTopics = [
            'overview_varieties',
            'soil_land_prep',
            'salinity_water_climate',
            'planting_density',
            'growth_stages',
            'pruning_canopy_flowering',
            'nutrition_fertilizer',
            'physiological_disorders',
            'harvest_postharvest',
            'standards_output_safety',
        ];

        foreach ($nonPestTopics as $topic) {
            $pickedA = $method->invoke($sync, $orderA, 'thanh-long', $topic, null);
            $pickedB = $method->invoke($sync, $orderB, 'thanh-long', $topic, null);

            $this->assertSame('src-sofri-thanh-long-304', $pickedA?->code, "Topic {$topic} (order A) must NEVER pick plant-protection.");
            $this->assertSame('src-sofri-thanh-long-304', $pickedB?->code, "Topic {$topic} (order B) must be deterministic.");
        }

        foreach (['pests_insects', 'diseases_pathology'] as $pestTopic) {
            $pickedA = $method->invoke($sync, $orderA, 'thanh-long', $pestTopic, null);
            $pickedB = $method->invoke($sync, $orderB, 'thanh-long', $pestTopic, null);

            $this->assertSame('src-naec-plant-protection', $pickedA?->code);
            $this->assertSame($pickedA?->code, $pickedB?->code);
        }

        // End-to-end seeder sync verification: Thanh long harvest & pruning chunks always receive QĐ 304
        $this->seedBaselineRag();

        $harvestChunk = AgronomyKnowledgeChunk::with('knowledgeSource')
            ->where('chunk_code', 'thanh-long--stage-04')
            ->firstOrFail();
        $this->assertSame('src-sofri-thanh-long-304', $harvestChunk->knowledgeSource?->code);

        $pruningChunk = AgronomyKnowledgeChunk::with('knowledgeSource')
            ->where('chunk_code', 'thanh-long--stage-01')
            ->firstOrFail();
        $this->assertSame('src-sofri-thanh-long-304', $pruningChunk->knowledgeSource?->code);
    }

    public function test_rep_sap_gia_is_never_misclassified_as_market_price_while_valid_price_queries_remain_blocked(): void
    {
        $accentedE03 = 'Rệp sáp giả hại thanh long thả bao nhiêu bọ rùa Scymnus bipunctatus mỗi ha?';
        $unaccentedE03 = 'rep sap gia hai thanh long tha bao nhieu bo rua moi ha';
        $adjacentE03 = 'Rệp sáp giả thanh long xử lý sinh học thế nào?';

        $this->assertFalse(
            MekaRagRetriever::isMarketPriceQuery(VietnamAgronomyLexicon::normalizeAscii($accentedE03), $accentedE03),
            'Accented "rệp sáp giả ... bao nhiêu" must NEVER trigger market price guard.'
        );
        $this->assertFalse(
            MekaRagRetriever::isMarketPriceQuery(VietnamAgronomyLexicon::normalizeAscii($unaccentedE03), $unaccentedE03),
            'Unaccented "rep sap gia ... bao nhieu" must NEVER trigger market price guard.'
        );
        $this->assertFalse(
            MekaRagRetriever::isMarketPriceQuery(VietnamAgronomyLexicon::normalizeAscii($adjacentE03), $adjacentE03),
            'Adjacent "rệp sáp giả thanh long" must NEVER trigger crop price pattern.'
        );

        // Legitimate market price queries (accented & unaccented) MUST remain blocked as market price
        $validPriceAccented = 'Giá thanh long hôm nay bao nhiêu 1 kg?';
        $validPriceUnaccented = 'gia sau rieng ri6 tai vuon bao nhieu hom nay';
        $this->assertTrue(MekaRagRetriever::isMarketPriceQuery(VietnamAgronomyLexicon::normalizeAscii($validPriceAccented), $validPriceAccented));
        $this->assertTrue(MekaRagRetriever::isMarketPriceQuery(VietnamAgronomyLexicon::normalizeAscii($validPriceUnaccented), $validPriceUnaccented));
    }

    public function test_unaccented_pest_disease_detection_and_voi_vs_lime_context_distinction(): void
    {
        // E01: Unaccented "với" ("voi") must NOT trigger soil intent; "benh than thu" + "bo tri" MUST trigger pest_disease
        $e01 = VietnamAgronomyLexicon::analyze('benh than thu cay xoai voi bo tri lam la non cong queo xu ly sao', 'xoai');
        $this->assertContains('pest_disease', $e01['intents']);
        $this->assertNotContains('soil', $e01['intents']);
        $this->assertArrayHasKey('diseases_pathology', $e01['topicWeights']);
        $this->assertArrayHasKey('pests_insects', $e01['topicWeights']);

        // Genuine unaccented & accented lime queries MUST still trigger soil intent
        $limeUnaccented = VietnamAgronomyLexicon::analyze('dat chua bon voi cai tao dat vuon xoai the nao', 'xoai');
        $this->assertContains('soil', $limeUnaccented['intents']);

        $limeAccented = VietnamAgronomyLexicon::analyze('Rải vôi quanh gốc xoài bao nhiêu kg?', 'xoai');
        $this->assertContains('soil', $limeAccented['intents']);

        // Homograph safety preserved: "sầu riêng" + "sau thu hoạch" never trigger pest_disease
        $durianPostHarvest = VietnamAgronomyLexicon::analyze('Mat do va khoang cach trong sau rieng sau thu hoach', 'sau-rieng');
        $this->assertNotContains('pest_disease', $durianPostHarvest['intents']);
    }

    public function test_controlled_typo_normalizer_handles_agronomy_typos_without_broad_false_positives(): void
    {
        $rawTypo = 'bệh thán thưu xòi và rệp sap xử lý sao?';
        $norm = VietnamAgronomyLexicon::normalizeControlledTypos(VietnamAgronomyLexicon::normalizeAscii($rawTypo), $rawTypo);
        $this->assertStringContainsString('benh', $norm['ascii']);
        $this->assertStringContainsString('than thu', $norm['ascii']);
        $this->assertStringContainsString('xoai', $norm['ascii']);
        $this->assertStringContainsString('rep sap', $norm['ascii']);

        $analysis = VietnamAgronomyLexicon::analyze($rawTypo, 'xoai');
        $this->assertContains('pest_disease', $analysis['intents']);
        $this->assertArrayHasKey('diseases_pathology', $analysis['topicWeights']);
        $this->assertArrayHasKey('pests_insects', $analysis['topicWeights']);

        // Protected non-agronomy / non-typo phrases must NEVER be rewritten
        $stickyRice = VietnamAgronomyLexicon::normalizeControlledTypos('an xoi gac o thanh pho sau khi lam viec', 'ăn xôi gấc ở thành phố sau khi làm việc');
        $this->assertSame([], $stickyRice['corrections']);
        $this->assertStringNotContainsString('xoai', $stickyRice['ascii']);

        $techQuery = VietnamAgronomyLexicon::normalizeControlledTypos('react la gi va khac gi vue', 'React là gì và khác gì Vue?');
        $this->assertSame([], $techQuery['corrections']);
    }

    public function test_sooty_mold_and_algal_spot_lexicon_triggers_pest_disease_intent_and_pathology_topic(): void
    {
        $cases = [
            'Lá xoài bị đốm bồ hóng và đốm rong xử lý sao?',
            'Lá xoài có lớp muội đen nấm bồ hóng và tảo đỏ xử lý ra sao?',
            'la xoai bi dom bo hong va dom rong xu ly sao',
        ];

        foreach ($cases as $q) {
            $analysis = VietnamAgronomyLexicon::analyze($q, 'xoai');
            $this->assertContains('pest_disease', $analysis['intents'], "Expected pest_disease intent for: {$q}");
            $this->assertArrayHasKey('diseases_pathology', $analysis['topicWeights'], "Expected diseases_pathology topic weight for: {$q}");
        }
    }

    public function test_mocked_vision_with_section4_diagnosis_prompt_delivers_image_and_rag_context(): void
    {
        $this->seedBaselineRag();

        $img = imagecreatetruecolor(16, 16);
        $green = imagecolorallocate($img, 22, 101, 52);
        imagefilledrectangle($img, 0, 0, 15, 15, $green);
        ob_start();
        imagepng($img);
        $pngBytes = (string) ob_get_clean();
        imagedestroy($img);
        $imageDataUrl = 'data:image/png;base64,' . base64_encode($pngBytes);

        $capturedPayload = null;
        $service = new class($capturedPayload) extends MekaAiService {
            public function __construct(private ?array &$captured)
            {
                parent::__construct('test-key', 'https://generativelanguage.googleapis.com/v1beta/openai', 'gemini-3.5-flash');
            }

            protected function requestNativeGenerateContent(
                string $endpoint,
                string $apiKey,
                array $payload,
                int $timeoutSeconds = 22
            ): array {
                $this->captured = $payload;

                $body = [
                    'domain' => 'agronomy',
                    'responseStyle' => 'detailed',
                    'includeReferences' => true,
                    'summary' => 'Dựa trên hình ảnh lá xoài và thông tin người trồng ghi nhận (vàng lá, đốm nâu), cần đối chiếu trực tiếp vết bệnh trên lá non và mặt dưới lá để phân biệt bệnh thán thư, đốm lá hoặc thiếu dinh dưỡng.',
                    'observedContext' => [
                        'Ảnh tải lên: lá xanh có vùng cần kiểm tra kỹ hơn ở mặt trên và mặt dưới lá',
                        'Thông tin người trồng cung cấp ban đầu: bộ phận Lá; dấu hiệu Vàng lá, Đốm nâu',
                    ],
                    'careRecommendations' => [
                        'Cắt tỉa cành lá bị bệnh nặng, giữ tán thông thoáng và không tưới đẫm lên tán vào chiều tối.',
                    ],
                    'preventionMeasures' => [
                        'Vệ sinh vườn sau thu hoạch, bón phân cân đối kết hợp hữu cơ hoai mục.',
                    ],
                    'safetyDisclaimer' => 'Hình ảnh chưa đủ để khẳng định 100% một tác nhân duy nhất; cần kiểm tra trực tiếp tại vườn.',
                    'usedEvidenceIds' => ['E1'],
                    'claimCitations' => [
                        ['claim' => 'Cắt tỉa cành lá bệnh, tạo tán thông thoáng cho xoài', 'evidenceId' => 'E1'],
                    ],
                ];

                return [
                    'httpCode' => 200,
                    'rawResponse' => json_encode([
                        'candidates' => [[
                            'content' => ['parts' => [['text' => json_encode($body, JSON_UNESCAPED_UNICODE)]]],
                        ]],
                    ], JSON_UNESCAPED_UNICODE),
                    'curlError' => '',
                ];
            }
        };

        $synthesizedPrompt = 'Nhờ Meka AI xem ảnh và kiểm tra sâu bệnh hại trên cây Xoài. Thông tin người trồng cung cấp ban đầu (chỉ để tham khảo, cần đối chiếu lại theo ảnh thực tế): bộ phận nghi ảnh hưởng: Lá; dấu hiệu quan sát ban đầu: Vàng lá, Đốm nâu; mô tả thêm: mới xuất hiện sau mưa 2 ngày. Hãy phân biệt biểu hiện thực tế quan sát được trên ảnh với thông tin mô tả ban đầu, nêu các nguyên nhân sâu bệnh hoặc sinh lý khả dĩ, dấu hiệu phân biệt và hướng kiểm tra, xử lý an toàn.';

        $res = $service->handleChat([
            'crop_name' => 'Xoài',
            'category_key' => 'fruit',
            'question' => $synthesizedPrompt,
            'image_data_url' => $imageDataUrl,
        ]);

        // 1. Mocked Gemini payload MUST include both inline_data image AND retrieved RAG evidence [E1]
        $this->assertIsArray($capturedPayload);
        $serializedPayload = json_encode($capturedPayload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '';
        $this->assertStringContainsString('image/png', $serializedPayload);
        $this->assertStringContainsString('[E1]', $serializedPayload);

        // 2. Response preserves visual/user distinction and verified sources without JSON leak
        $this->assertStringContainsString('đối chiếu', $res['summary']);
        $this->assertStringNotContainsString('usedEvidenceIds', $res['summary']);
        $this->assertNotEmpty($res['observedContext']);
        $this->assertNotEmpty($res['sources']);
    }
}
