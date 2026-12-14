<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\AdministrativeUnit;
use App\Models\AiMessage;
use App\Models\Crop;
use App\Models\ProductionArea;
use App\Models\User;
use App\Services\MekaAi\CitationSupportVerifier;
use App\Services\MekaAi\MekaAiService;
use App\Services\MekaAi\MekaRagRetriever;
use Database\Seeders\BaselineChunksBootstrapSeeder;
use Database\Seeders\CropLibrarySeeder;
use Database\Seeders\SouthernPriorityCropsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * GĐ8.4 Backend Regression Suite:
 * 1. Personal farm/account lookup queries ("tôi đang trồng 7 vùng à", "diện tích là bn", "tôi có mấy mùa vụ")
 *    NEVER trigger agronomy RAG or attach unrelated crop sources, while still passing <user_profile> to Gemini.
 * 2. Real technical cultivation questions (Thanh long, Sầu riêng, "kỹ thuật chăm sóc vùng trồng của tôi")
 *    still trigger RAG normally and emit backward-compatible `sources[].evidenceIds`.
 * 3. FarmingAiController persists and reloads `sources[].evidenceIds` cleanly in `ai_messages.response_json`.
 */
class MekaAiCitationAndProfileRoutingTest extends TestCase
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

    private function makeStubAiService(string $mockedJsonText, array &$capturedPrompts): MekaAiService
    {
        return new class('test-key', 'https://generativelanguage.googleapis.com/v1beta/openai', 'gemini-3.5-flash-lite', null, $mockedJsonText, $capturedPrompts) extends MekaAiService {
            private string $mockedText;
            private array $promptsRef;

            public function __construct(?string $apiKey, ?string $baseUrl, ?string $model, ?string $customSystemPrompt, string $mockedText, array &$promptsRef)
            {
                parent::__construct($apiKey, $baseUrl, $model, $customSystemPrompt);
                $this->mockedText = $mockedText;
                $this->promptsRef = &$promptsRef;
            }

            protected function requestNativeGenerateContent(string $endpoint, string $apiKey, array $payload, int $timeoutSeconds = 22): array
            {
                $this->promptsRef[] = (string) ($payload['contents'][0]['parts'][0]['text'] ?? '');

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

    public function test_personal_farm_profile_queries_skip_rag_inject_user_profile_and_return_zero_sources(): void
    {
        $this->seedBaselineRag();

        $province = AdministrativeUnit::firstOrCreate(
            ['code' => '83'],
            ['name' => 'Tỉnh Bến Tre', 'level' => 'PROVINCE', 'parent_code' => null]
        );
        $commune = AdministrativeUnit::firstOrCreate(
            ['code' => '28759'],
            ['name' => 'Xã Mỹ Thạnh An', 'level' => 'COMMUNE', 'parent_code' => $province->code]
        );

        $farmer = User::create([
            'full_name' => 'Nông dân Test GD84',
            'phone' => '0911223344',
            'email' => 'farmer.gd84@mekagreen.local',
            'password' => Hash::make('Secret!234'),
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'status' => 'ACTIVE',
        ]);

        ProductionArea::create([
            'farmer_id' => $farmer->id,
            'name' => 'Vườn Dừa Bến Tre',
            'commune_code' => $commune->code,
            'area_value' => 2.5,
            'area_unit' => 'ha',
            'status' => 'ACTIVE',
        ]);

        // Even while sidebar/dropdown has crop_name = "Thanh long" AND previous turn was Thanh long RAG!
        $queries = [
            'tôi đang trồng 7 vùng à',
            'diện tích là bn',
            'tôi có mấy vùng trồng đang hoạt động?',
            'vùng trồng của tôi rộng bao nhiêu ha?',
        ];

        foreach ($queries as $q) {
            $rag = MekaRagRetriever::retrieve('Thanh long', $q, 'fruit', [
                'history' => [
                    ['question' => 'Thanh long khi thu hoạch cần lưu ý gì?', 'summary' => 'Cắt gọn cuống sát cành.'],
                ],
            ]);

            $this->assertFalse($rag['usedRag'], "Query '{$q}' must NOT trigger agronomy RAG.");
            $this->assertTrue((bool) ($rag['isPersonalLookup'] ?? false), "Query '{$q}' must be classified as personal lookup.");
            $this->assertSame([], $rag['sources']);
            $this->assertSame([], $rag['evidenceItems']);
        }

        // End-to-end MekaAiService: even if model mistakenly replies domain="agronomy", sources MUST remain []
        // and prompt MUST contain <user_profile> (with Vườn Dừa Bến Tre) and ZERO <documents>!
        $capturedPrompts = [];
        $stubJson = (string) json_encode([
            'domain' => 'agronomy',
            'responseStyle' => 'short',
            'includeReferences' => true,
            'summary' => 'Theo hồ sơ của bạn trên MEKAGREEN, bạn hiện có 1 vùng trồng (Vườn Dừa Bến Tre, diện tích 2,5 ha).',
            'observedContext' => [],
            'careRecommendations' => [],
            'preventionMeasures' => [],
            'safetyDisclaimer' => '',
        ], JSON_UNESCAPED_UNICODE);

        $service = $this->makeStubAiService($stubJson, $capturedPrompts);
        $res = $service->handleChat([
            'crop_name' => 'Thanh long',
            'question' => 'tôi đang trồng 7 vùng à, diện tích là bn?',
            'bypass_cache' => true,
        ], $farmer);

        $this->assertCount(1, $capturedPrompts);
        $this->assertStringContainsString('<user_profile>', $capturedPrompts[0]);
        $this->assertStringContainsString('Vườn Dừa Bến Tre', $capturedPrompts[0]);
        $this->assertStringNotContainsString('<documents>', $capturedPrompts[0]);
        $this->assertSame([], $res['sources'], 'Personal profile answer must NEVER attach Thanh long SOFRI source.');
    }

    public function test_technical_questions_still_trigger_rag_and_persist_sources_with_evidence_ids(): void
    {
        $this->seedBaselineRag();

        // 1. Technical question mentioning "vùng trồng của tôi" STILL triggers RAG
        $ragTechFarmer = MekaRagRetriever::retrieve(
            'Thanh long',
            'Kiểm tra lại kỹ thuật chăm sóc phù hợp với vùng trồng của tôi.'
        );
        $this->assertTrue($ragTechFarmer['usedRag']);
        $this->assertTrue($ragTechFarmer['ragRetrieved']);
        $this->assertNotEmpty($ragTechFarmer['sources']);

        // 2. Durian & Dragon fruit technical questions STILL trigger RAG
        $ragDurian = MekaRagRetriever::retrieve('Cây trồng Nam Bộ', 'Sầu riêng bị xì mủ thân xử lý thế nào?');
        $this->assertTrue($ragDurian['usedRag']);
        $this->assertTrue($ragDurian['ragRetrieved']);

        // 3. Full controller flow: sources[].evidenceIds is returned AND persisted in ai_messages
        $farmer = User::create([
            'full_name' => 'Nông dân Thanh Long',
            'phone' => '0911223355',
            'email' => 'farmer.thanhlong@mekagreen.local',
            'password' => Hash::make('Secret!234'),
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'status' => 'ACTIVE',
        ]);
        Sanctum::actingAs($farmer);

        $capturedPrompts = [];
        $stubJson = (string) json_encode([
            'domain' => 'agronomy',
            'responseStyle' => 'medium',
            'includeReferences' => true,
            'summary' => 'Khi thu hoạch thanh long, cắt gọn cuống sát cành vào sáng sớm, tránh làm tổn thương cành mẹ [E1].',
            'observedContext' => ['Thu hoạch thanh long thương phẩm'],
            'careRecommendations' => ['Đặt trái vào sọt lót mềm tránh gãy tai và bầm vỏ [E1].'],
            'preventionMeasures' => ['Hạn chế tưới thừa nước sát ngày thu hoạch [E1].'],
            'safetyDisclaimer' => '',
            'usedEvidenceIds' => ['E1'],
            'claimCitations' => [
                ['claim' => 'Cắt gọn cuống sát cành, đặt vào sọt lót mềm tránh gãy tai', 'evidenceId' => 'E1'],
            ],
        ], JSON_UNESCAPED_UNICODE);

        $this->app->instance(MekaAiService::class, $this->makeStubAiService($stubJson, $capturedPrompts));

        $resp = $this->postJson('/api/farming/ai-assistant', [
            'crop_name' => 'Thanh long',
            'question' => 'Thanh long khi thu hoạch cần lưu ý kỹ thuật cắt trái và bảo quản thế nào?',
        ]);

        $resp->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.sources.0.id', 'src-sofri-thanh-long-304')
            ->assertJsonPath('data.sources.0.evidenceIds.0', 'E1');

        $this->assertStringContainsString('<documents>', $capturedPrompts[0]);

        $messageId = (int) $resp->json('data.messageId');
        $saved = AiMessage::findOrFail($messageId);
        $this->assertSame(['E1'], $saved->response_json['sources'][0]['evidenceIds'] ?? null);
    }

    public function test_followup_inheritance_two_way_and_casual_platform_separation(): void
    {
        $this->seedBaselineRag();

        $dragonFruitHistory = [
            [
                'question' => 'Thanh long khi thu hoạch cần lưu ý kỹ thuật cắt trái gì?',
                'summary' => 'Thu hoạch thanh long ở 28-35 ngày sau nở hoa, cắt gọn cuống sát cành vào sáng sớm.',
            ],
        ];

        // 1. Genuine short follow-ups MUST STILL inherit Thanh long RAG
        $shouldInherit = [
            'còn bao lâu nữa',
            'vậy bón lúc nào',
            'thì sao',
            'xử lý thế nào',
        ];

        foreach ($shouldInherit as $q) {
            $rag = MekaRagRetriever::retrieve('Cây trồng Nam Bộ', $q, 'other', [
                'history' => $dragonFruitHistory,
            ]);
            $this->assertTrue($rag['usedRag'], "Genuine follow-up '{$q}' MUST still inherit Thanh long RAG.");
            $this->assertSame('thanh-long', $rag['matchedMySqlCrop']?->slug, "Follow-up '{$q}' must resolve thanh-long.");
        }

        // 2. Casual remarks & MEKAGREEN platform questions MUST NOT inherit Thanh long or trigger crop RAG
        $shouldNotInherit = [
            'tôi là nông dân',
            'cảm ơn',
            'cái công cụ nông vụ là gì',
        ];

        foreach ($shouldNotInherit as $q) {
            $rag = MekaRagRetriever::retrieve('Thanh long', $q, 'fruit', [
                'history' => $dragonFruitHistory,
            ]);
            $this->assertFalse($rag['usedRag'], "Casual/platform query '{$q}' must NOT trigger agronomy RAG.");
            $this->assertSame([], $rag['sources'], "Casual/platform query '{$q}' must return empty sources.");
        }

        // 3. Casual self-intro paired with real technical crop question MUST STILL trigger RAG
        $mixedTech = MekaRagRetriever::retrieve(
            'Cây trồng Nam Bộ',
            'tôi là nông dân, thanh long bị sâu thì làm sao',
            'other',
            ['history' => $dragonFruitHistory]
        );
        $this->assertTrue($mixedTech['usedRag']);
        $this->assertSame('thanh-long', $mixedTech['matchedMySqlCrop']?->slug);
        $this->assertNotEmpty($mixedTech['evidenceItems']);
    }

    public function test_citation_verifier_phrase_filtering_preserves_agronomy_terms_and_rejects_generic_chat(): void
    {
        $rainTerms = CitationSupportVerifier::extractSubstantiveDomainTerms('mưa kéo dài nhiều ngày');
        $sluiceTerms = CitationSupportVerifier::extractSubstantiveDomainTerms('đóng cống ngăn mặn kịp thời');
        $harvestTerms = CitationSupportVerifier::extractSubstantiveDomainTerms('thu hoạch vào sáng sớm');
        $genericChatTerms = CitationSupportVerifier::extractSubstantiveDomainTerms('kế hoạch mùa vụ hôm nay');

        $this->assertContains('mua keo dai', $rainTerms);
        $this->assertContains('dong cong', $sluiceTerms);
        $this->assertContains('thu hoach', $harvestTerms);
        $this->assertSame([], $genericChatTerms);

        // Generic farmer greeting must NOT be validated against a Thanh long harvest chunk via substring/generic overlap
        $evidenceItems = [[
            'evidenceId' => 'E1',
            'content' => 'Giai đoạn thu hoạch thanh long 28-35 ngày sau nở hoa: cắt gọn cuống sát cành, đặt vào sọt lót mềm tránh gãy tai. Hạn chế tưới thừa nước để tránh nứt trái.',
            'source' => [
                'id' => 'src-sofri-thanh-long-304',
                'title' => 'Quy trình kỹ thuật canh tác thanh long kiểu giàn chữ T (T-Bar)',
                'organization' => 'SOFRI',
                'legalDecisionNo' => 'Quyết định số 304/QĐ-TT-CCN',
            ],
        ]];

        $verification = CitationSupportVerifier::verify([
            'summary' => 'Chào bạn. Rất vui được đồng hành cùng bạn. Với tư cách là nông dân, bạn cần tôi hỗ trợ vấn đề gì về kỹ thuật canh tác, quản lý vườn trồng hay cập nhật kế hoạch mùa vụ hôm nay?',
            'usedEvidenceIds' => [],
            'claimCitations' => [],
        ], $evidenceItems, 'tier1_verified');

        $this->assertSame([], $verification['sources']);
    }

    public function test_meka_ai_service_clears_sources_when_model_returns_general_without_citations(): void
    {
        $this->seedBaselineRag();

        $capturedPrompts = [];
        $stubGeneralJson = (string) json_encode([
            'domain' => 'general',
            'responseStyle' => 'short',
            'includeReferences' => false,
            'summary' => 'Chào bạn, rất vui hỗ trợ bạn hôm nay. Bạn muốn trao đổi về nội dung nào?',
            'observedContext' => [],
            'careRecommendations' => [],
            'preventionMeasures' => [],
            'safetyDisclaimer' => '',
            'usedEvidenceIds' => [],
            'claimCitations' => [],
        ], JSON_UNESCAPED_UNICODE);

        $service = $this->makeStubAiService($stubGeneralJson, $capturedPrompts);

        // Even if a prompt entered agronomy RAG (mentions "vườn"), when Gemini explicitly classifies as
        // pure general chat with zero care/prevention/citations/[E#], sources MUST stay empty.
        $res = $service->handleChat([
            'crop_name' => 'Thanh long',
            'question' => 'Mình mới ra thăm vườn xong, chào bạn nhé',
            'history' => [
                ['question' => 'Thanh long khi thu hoạch cần lưu ý gì?', 'summary' => 'Thu hoạch ở 28-35 ngày sau nở hoa.'],
            ],
        ]);

        $this->assertSame([], $res['sources']);
        $this->assertSame([], $res['careRecommendations']);
        $this->assertSame([], $res['preventionMeasures']);
    }
}
