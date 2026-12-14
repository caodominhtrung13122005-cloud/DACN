<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\AdministrativeUnit;
use App\Models\AiMessage;
use App\Models\Crop;
use App\Models\ProductionArea;
use App\Models\User;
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
}
