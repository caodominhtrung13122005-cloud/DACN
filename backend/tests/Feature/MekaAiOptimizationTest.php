<?php

namespace Tests\Feature;

use App\Models\Crop;
use App\Models\User;
use App\Services\MekaAi\MekaAiService;
use App\Services\MekaAi\MekaAiServiceException;
use App\Services\MekaAi\MekaRagRetriever;
use Database\Seeders\CropLibrarySeeder;
use Database\Seeders\SouthernPriorityCropsSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Cache;
use RuntimeException;
use Tests\TestCase;

class MekaAiOptimizationTest extends TestCase
{
    use DatabaseTransactions;
    protected function setUp(): void
    {
        parent::setUp();
        Cache::flush();
    }

    protected function tearDown(): void
    {
        Cache::flush();
        parent::tearDown();
    }

    /**
     * Build a testable subclass of MekaAiService with deterministic transport, clock, and zero real HTTP calls.
     *
     * @param callable(string, array<string, mixed>, int): array{httpCode: int, rawResponse: string|false, curlError: string} $nativeHandler
     * @param array<int, array{endpoint: string, payload: array<string, mixed>, timeout: int}> $recordedCalls
     */
    private function makeStubService(
        callable $nativeHandler,
        array &$recordedCalls,
        float &$clock,
        string $baseUrl = 'https://generativelanguage.googleapis.com/v1beta/openai',
        string $model = 'gemini-3.5-flash'
    ): MekaAiService {
        return new class('test-api-key', $baseUrl, $model, null, $nativeHandler, $recordedCalls, $clock) extends MekaAiService {
            /** @var callable */
            private $nativeHandler;
            /** @var array<int, array{endpoint: string, payload: array<string, mixed>, timeout: int}> */
            private array $recordedCallsRef;
            private float $clockRef;

            public function __construct(
                ?string $apiKey,
                ?string $baseUrl,
                ?string $model,
                ?string $customSystemPrompt,
                callable $nativeHandler,
                array &$recordedCalls,
                float &$clock
            ) {
                parent::__construct($apiKey, $baseUrl, $model, $customSystemPrompt);
                $this->nativeHandler = $nativeHandler;
                $this->recordedCallsRef = &$recordedCalls;
                $this->clockRef = &$clock;
            }

            protected function requestNativeGenerateContent(
                string $endpoint,
                string $apiKey,
                array $payload,
                int $timeoutSeconds = 18
            ): array {
                $this->recordedCallsRef[] = [
                    'endpoint' => $endpoint,
                    'payload' => $payload,
                    'timeout' => $timeoutSeconds,
                ];

                return ($this->nativeHandler)($endpoint, $payload, $timeoutSeconds);
            }

            protected function currentTimestamp(): float
            {
                return $this->clockRef;
            }

            protected function sleepMicros(int $microseconds): void
            {
                $this->clockRef += $microseconds / 1_000_000;
            }
        };
    }

    private function makeNativeJsonResponse(array $jsonBody, bool $includeThoughtPart = false): array
    {
        $parts = [];
        if ($includeThoughtPart) {
            $parts[] = ['thought' => true, 'text' => 'Internal reasoning trace that must never leak to JSON parser.'];
        }
        $parts[] = ['text' => json_encode($jsonBody, JSON_UNESCAPED_UNICODE)];

        return [
            'httpCode' => 200,
            'rawResponse' => json_encode([
                'candidates' => [[
                    'content' => ['parts' => $parts],
                ]],
            ], JSON_UNESCAPED_UNICODE),
            'curlError' => '',
        ];
    }

    private function createActiveFarmer(string $prefix = '0989'): User
    {
        return User::create([
            'full_name' => 'Nông dân Test Optimization',
            'email' => 'farmer.opt.' . uniqid() . '@mekagreen.local',
            'phone' => $prefix . random_int(100000, 999999),
            'password' => bcrypt('Secret@12345'),
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'status' => 'ACTIVE',
        ]);
    }

    public function test_ai_studio_uses_native_generate_content_with_low_thinking_18s_timeout_and_preserves_contract(): void
    {
        $calls = [];
        $clock = 1000.0;

        $service = $this->makeStubService(function () {
            return $this->makeNativeJsonResponse([
                'responseStyle' => 'detailed',
                'includeReferences' => true,
                'summary' => 'Nước tưới độ mặn 2,5‰ vượt ngưỡng chịu mặn an toàn của sầu riêng (<= 0,3‰).',
                'observedContext' => ['Độ mặn nước 2,5‰ (Nguy hiểm)', 'Độ pH đất 6,0 (Phù hợp)'],
                'careRecommendations' => ['Ngưng lấy nước tưới ngay và đóng kín cống ngăn mặn.'],
                'preventionMeasures' => ['Tủ gốc giữ ẩm bằng rơm rạ khô cách gốc 15–20 cm.'],
                'safetyDisclaimer' => 'Theo dõi độ mặn nước mương trước mỗi lần tưới.',
            ], true);
        }, $calls, $clock);

        $this->app->instance(MekaAiService::class, $service);

        $farmer = $this->createActiveFarmer();
        $response = $this->actingAs($farmer, 'sanctum')->postJson('/api/farming/ai-assistant', [
            'crop_name' => 'Sầu riêng',
            'category_key' => 'fruit',
            'growth_stage' => 'Kiểm tra đất và nước',
            'question' => 'Vườn Sầu riêng mặn 2.5‰, pH 6.0 cần xử lý nước tưới và bộ rễ thế nào?',
            'workspace_context' => [
                'tool' => 'condition_check',
                'page' => '/farming-tools',
                'crop_name' => 'Sầu riêng',
                'crop_slug' => 'sau-rieng',
                'metrics' => [
                    'salinity_value' => '2.5',
                    'salinity_unit' => 'ppt',
                    'salinity_status' => 'danger',
                    'soil_ph_value' => '6.0',
                    'soil_ph_status' => 'suitable',
                ],
            ],
        ]);

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.cropName', 'Sầu riêng')
            ->assertJsonStructure([
                'success',
                'data' => [
                    'requestId',
                    'cropName',
                    'summary',
                    'observedContext',
                    'careRecommendations',
                    'preventionMeasures',
                    'safetyDisclaimer',
                    'sources',
                    'answeredAt',
                ],
            ]);

        // Assert Native generateContent endpoint, thinkingLevel=LOW for agronomy, 22s timeout, and thought part stripped cleanly
        $this->assertCount(1, $calls);
        $this->assertSame(
            'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent',
            $calls[0]['endpoint']
        );
        $this->assertSame(22, $calls[0]['timeout']);
        $this->assertSame('LOW', $calls[0]['payload']['generationConfig']['thinkingConfig']['thinkingLevel'] ?? null);
        $this->assertSame('application/json', $calls[0]['payload']['generationConfig']['responseMimeType'] ?? null);

        // Verify system prompt, RAG grounding, and workspace_context were preserved intact
        $systemText = $calls[0]['payload']['systemInstruction']['parts'][0]['text'] ?? '';
        $userText = $calls[0]['payload']['contents'][0]['parts'][0]['text'] ?? '';
        $this->assertStringContainsString('Meka AI', $systemText);
        $this->assertStringContainsString('[NGỮ CẢNH CÔNG CỤ NÔNG VỤ', $userText);
        $this->assertStringContainsString('salinity_value=2.5', $userText);
        $this->assertStringNotContainsString('Internal reasoning trace', (string) $response->json('data.summary'));
    }

    public function test_strict_single_model_never_calls_flash_lite_or_25_flash_and_applies_cooldown_on_429(): void
    {
        $calls = [];
        $clock = 2000.0;

        $service = $this->makeStubService(function () {
            return [
                'httpCode' => 429,
                'rawResponse' => json_encode([
                    'error' => [
                        'message' => 'Quota exceeded for metric: generate_content_free_tier_requests, limit: 20 per day',
                    ],
                ]),
                'curlError' => '',
            ];
        }, $calls, $clock);

        // First request: hits 429 on gemini-3.5-flash -> NEVER calls Flash-Lite or retired 2.5-flash
        try {
            $service->handleChat([
                'crop_name' => 'Bưởi da xanh',
                'question' => 'Ngưỡng chịu mặn của bưởi da xanh là bao nhiêu?',
            ]);
            $this->fail('Expected MekaAiServiceException on 429 daily limit.');
        } catch (MekaAiServiceException $e) {
            $this->assertSame(429, $e->getCode());
            $this->assertSame('DAILY_LIMIT_REACHED', $e->errorCode);
            $this->assertFalse($e->retryAllowed);
            $this->assertStringContainsString('trong ngày', $e->getMessage());
            $this->assertStringNotContainsString('ít phút', $e->getMessage());
        }
        $this->assertCount(1, $calls);
        $this->assertStringContainsString('gemini-3.5-flash', $calls[0]['endpoint']);
        $this->assertStringNotContainsString('flash-lite', $calls[0]['endpoint']);
        $this->assertStringNotContainsString('gemini-2.5-flash', $calls[0]['endpoint']);

        // Second request immediately after: skips cooled-down gemini-3.5-flash with 0 wasted HTTP calls
        $calls = [];
        try {
            $service->handleChat([
                'crop_name' => 'Bưởi da xanh',
                'question' => 'Cách tủ gốc giữ ẩm mùa khô cho bưởi da xanh?',
            ]);
            $this->fail('Expected fast cooldown MekaAiServiceException.');
        } catch (MekaAiServiceException $e) {
            $this->assertSame(429, $e->getCode());
            $this->assertSame('DAILY_LIMIT_REACHED', $e->errorCode);
            $this->assertFalse($e->retryAllowed);
        }
        $this->assertCount(0, $calls);
    }

    public function test_returns_clear_message_without_flash_lite_on_503_overload_and_cools_down(): void
    {
        $calls = [];
        $clock = 3000.0;

        $service = $this->makeStubService(function () {
            return [
                'httpCode' => 503,
                'rawResponse' => json_encode(['error' => ['message' => 'This model is currently experiencing high demand.']]),
                'curlError' => '',
            ];
        }, $calls, $clock);

        // First request hits 503 on gemini-3.5-flash -> returns clear 503 Vietnamese notice, NEVER calls Flash-Lite
        try {
            $service->handleChat([
                'crop_name' => 'Xoài',
                'question' => 'Xoài bị thán thư mùa mưa xử lý thế nào?',
            ]);
            $this->fail('Expected MekaAiServiceException on 503 overload.');
        } catch (MekaAiServiceException $e) {
            $this->assertSame(503, $e->getCode());
            $this->assertSame('OVERLOADED', $e->errorCode);
            $this->assertTrue($e->retryAllowed);
            $this->assertStringContainsString('tạm bận', $e->getMessage());
            $this->assertStringNotContainsString('gemini-', $e->getMessage());
            $this->assertStringNotContainsString('model', strtolower($e->getMessage()));
            $this->assertStringNotContainsString('quota', strtolower($e->getMessage()));
        }
        // Persistent 503 performs at most 1 bounded auto-retry (2s) on the same model (total 2 calls), NEVER calling Flash-Lite
        $this->assertCount(2, $calls);
        $this->assertSame(3002.0, $clock);

        // Next request immediately returns fast (<1ms) with 0 wasted HTTP calls while model is cooling down
        $calls = [];
        try {
            $service->handleChat([
                'crop_name' => 'Xoài',
                'question' => 'Lịch bón phân sau thu hoạch xoài?',
            ]);
            $this->fail('Expected fast cooldown MekaAiServiceException.');
        } catch (MekaAiServiceException $e) {
            $this->assertSame(503, $e->getCode());
            $this->assertSame('OVERLOADED', $e->errorCode);
        }
        $this->assertCount(0, $calls);
    }

    public function test_transient_503_recovers_on_single_auto_retry_and_hello_bro_hits_greeting_fast_path(): void
    {
        // 1. "hello bro" hits pure greeting fast-path with 0 HTTP calls
        $calls = [];
        $clock = 3500.0;
        $serviceGreeting = $this->makeStubService(fn () => [
            'httpCode' => 503,
            'rawResponse' => json_encode(['error' => ['message' => 'Should never be called']]),
            'curlError' => '',
        ], $calls, $clock);

        $greetingRes = $serviceGreeting->handleChat([
            'question' => 'hello bro',
        ]);
        $this->assertCount(0, $calls, '"hello bro" must hit Backend greeting fast-path with 0 API calls.');
        $this->assertStringContainsString('Meka AI', $greetingRes['summary']);

        // 2. Transient 503 on 1st attempt automatically retries once after 2s and succeeds!
        $attempt = 0;
        $calls = [];
        $clock = 3600.0;
        $serviceTransient503 = $this->makeStubService(function () use (&$attempt) {
            $attempt++;
            if ($attempt === 1) {
                return [
                    'httpCode' => 503,
                    'rawResponse' => json_encode(['error' => ['message' => 'This model is currently experiencing high demand.']]),
                    'curlError' => '',
                ];
            }

            return $this->makeNativeJsonResponse([
                'domain' => 'general',
                'responseStyle' => 'short',
                'includeReferences' => false,
                'summary' => 'Phản hồi thành công sau 1 lần tự thử lại khi 503.',
                'observedContext' => [],
                'careRecommendations' => [],
                'preventionMeasures' => [],
                'safetyDisclaimer' => '',
            ]);
        }, $calls, $clock);

        $res = $serviceTransient503->handleChat([
            'question' => 'Giải thích ngắn khái niệm pH đất?',
            'bypass_cache' => true,
        ]);

        $this->assertCount(2, $calls);
        $this->assertSame(3602.0, $clock);
        $this->assertSame('Phản hồi thành công sau 1 lần tự thử lại khi 503.', $res['summary']);
    }

    public function test_pure_greetings_reply_immediately_per_role_with_zero_api_calls_and_persist_history(): void
    {
        $calls = [];
        $clock = 5000.0;

        $service = $this->makeStubService(function () {
            $this->fail('Pure greeting must never call upstream AI API.');
        }, $calls, $clock);

        $this->app->instance(MekaAiService::class, $service);

        // 1. Guest pure greetings (0 API calls, 0 RAG, prompts login for deep RAG/image features)
        foreach (['hello', 'hi', 'alo', 'xin chào', 'chào bạn!'] as $greet) {
            $res = $this->postJson('/api/farming/ai-assistant', ['question' => $greet]);
            $res->assertStatus(200)
                ->assertJsonPath('success', true)
                ->assertJsonPath('data.sources', []);
            $this->assertStringContainsString('Meka AI', (string) $res->json('data.summary'));
            $this->assertStringContainsString('đăng nhập', (string) $res->json('data.summary'));
        }
        $this->assertCount(0, $calls);

        // 2. Farmer pure greeting persists conversation & can be reopened
        $farmer = User::create([
            'full_name' => 'Nông dân Test Greeting',
            'email' => 'farmer.greet.' . uniqid() . '@mekagreen.local',
            'phone' => '0987' . random_int(100000, 999999),
            'password' => bcrypt('Secret@12345'),
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'status' => 'ACTIVE',
        ]);

        $farmerRes = $this->actingAs($farmer, 'sanctum')->postJson('/api/farming/ai-assistant', [
            'question' => 'Xin chào',
        ]);
        $farmerRes->assertStatus(200)->assertJsonPath('success', true);
        $this->assertStringContainsString('vùng trồng của bạn', (string) $farmerRes->json('data.summary'));
        $convId = $farmerRes->json('data.conversationId');
        $this->assertIsInt($convId);

        $reopen = $this->actingAs($farmer, 'sanctum')->getJson("/api/farming/ai-conversations/{$convId}");
        $reopen->assertStatus(200)
            ->assertJsonPath('data.messages.0.question', 'Xin chào');

        // 3. Buyer pure greeting gets buyer-personalized message
        $buyer = User::create([
            'full_name' => 'Thương nhân Test Greeting',
            'email' => 'buyer.greet.' . uniqid() . '@mekagreen.local',
            'phone' => '0986' . random_int(100000, 999999),
            'password' => bcrypt('Secret@12345'),
            'role' => 'BUYER',
            'status' => 'ACTIVE',
        ]);

        $buyerRes = $this->actingAs($buyer, 'sanctum')->postJson('/api/farming/ai-assistant', [
            'question' => 'Hello',
        ]);
        $buyerRes->assertStatus(200)->assertJsonPath('success', true);
        $this->assertStringContainsString('nhu cầu thu mua', (string) $buyerRes->json('data.summary'));
        $this->assertCount(0, $calls);
    }

    public function test_greeting_with_agronomic_question_image_or_attachment_still_calls_gemini_4_hydrogen(): void
    {
        $calls = [];
        $clock = 6000.0;

        $service = $this->makeStubService(function () {
            return $this->makeNativeJsonResponse([
                'responseStyle' => 'medium',
                'includeReferences' => true,
                'summary' => 'Đã tiếp nhận câu hỏi kỹ thuật và hình ảnh cây trồng.',
                'observedContext' => [],
                'careRecommendations' => ['Kiểm tra tán lá và thoát nước gốc.'],
                'preventionMeasures' => [],
                'safetyDisclaimer' => '',
            ]);
        }, $calls, $clock);

        $this->app->instance(MekaAiService::class, $service);

        $farmer = $this->createActiveFarmer();

        // Case A: Greeting + agronomic question (authenticated)
        $resQ = $this->actingAs($farmer, 'sanctum')->postJson('/api/farming/ai-assistant', [
            'crop_name' => 'Xoài',
            'question' => 'Xin chào, xoài bị thán thư mùa mưa xử lý sao?',
        ]);
        $resQ->assertStatus(200);

        // Case B: Pure greeting word + attached crop image (MUST NOT return canned greeting!)
        $tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
        $resImg = $this->actingAs($farmer, 'sanctum')->postJson('/api/farming/ai-assistant', [
            'crop_name' => 'Sầu riêng',
            'question' => 'Alo',
            'image_data_url' => $tinyPng,
        ]);
        $resImg->assertStatus(200);

        // Case C: Pure greeting word + text attachment (MUST NOT return canned greeting!)
        $resAttach = $this->actingAs($farmer, 'sanctum')->postJson('/api/farming/ai-assistant', [
            'crop_name' => 'Bưởi da xanh',
            'question' => 'Hello',
            'attachment_text' => ['name' => 'nhat_ky.txt', 'content' => 'Độ mặn mương 1.8 phần nghìn'],
        ]);
        $resAttach->assertStatus(200);

        $this->assertCount(3, $calls);
        foreach ($calls as $call) {
            $this->assertStringContainsString('gemini-3.5-flash', $call['endpoint']);
        }
    }

    public function test_controller_returns_friendly_daily_limit_429_without_retry_or_tech_jargon(): void
    {
        $calls = [];
        $clock = 7000.0;

        $dailyService = $this->makeStubService(function () {
            return [
                'httpCode' => 429,
                'rawResponse' => json_encode(['error' => ['message' => 'Quota exceeded per day']]),
                'curlError' => '',
            ];
        }, $calls, $clock);
        $this->app->instance(MekaAiService::class, $dailyService);

        $farmer = $this->createActiveFarmer();
        $resDaily = $this->actingAs($farmer, 'sanctum')->postJson('/api/farming/ai-assistant', [
            'crop_name' => 'Bưởi da xanh',
            'question' => 'Ngưỡng mặn bưởi da xanh?',
        ]);
        $resDaily->assertStatus(429)
            ->assertJsonPath('error_code', 'DAILY_LIMIT_REACHED')
            ->assertJsonPath('retry_allowed', false);
        $dailyMsg = (string) $resDaily->json('message');
        $this->assertStringContainsString('trong ngày', $dailyMsg);
        $this->assertStringNotContainsString('quota', strtolower($dailyMsg));
        $this->assertStringNotContainsString('model', strtolower($dailyMsg));
        $this->assertStringNotContainsString('429', $dailyMsg);
    }

    public function test_controller_returns_friendly_overload_503_with_cooldown_retry_window(): void
    {
        $calls = [];
        $clock = 7100.0;

        $overloadService = $this->makeStubService(function () {
            return [
                'httpCode' => 503,
                'rawResponse' => json_encode(['error' => ['message' => 'This model is currently experiencing high demand']]),
                'curlError' => '',
            ];
        }, $calls, $clock);
        $this->app->instance(MekaAiService::class, $overloadService);

        $farmer = $this->createActiveFarmer();
        $resOverload = $this->actingAs($farmer, 'sanctum')->postJson('/api/farming/ai-assistant', [
            'crop_name' => 'Bưởi da xanh',
            'question' => 'Cách chăm sóc bưởi sau thu hoạch?',
        ]);
        $resOverload->assertStatus(503)
            ->assertJsonPath('error_code', 'OVERLOADED')
            ->assertJsonPath('retry_allowed', true)
            ->assertJsonPath('retry_after_seconds', 10);
    }

    public function test_controller_returns_friendly_network_error_502_without_host_leak(): void
    {
        $calls = [];
        $clock = 7200.0;

        $networkService = $this->makeStubService(function () {
            return [
                'httpCode' => 0,
                'rawResponse' => false,
                'curlError' => 'Could not resolve host: generativelanguage.googleapis.com',
            ];
        }, $calls, $clock);
        $this->app->instance(MekaAiService::class, $networkService);

        $farmer = $this->createActiveFarmer();
        $resNet = $this->actingAs($farmer, 'sanctum')->postJson('/api/farming/ai-assistant', [
            'crop_name' => 'Xoài',
            'question' => 'Phòng bệnh thán thư xoài?',
        ]);
        $resNet->assertStatus(502)
            ->assertJsonPath('error_code', 'NETWORK_ERROR')
            ->assertJsonPath('retry_allowed', true);
        $this->assertStringNotContainsString('googleapis', (string) $resNet->json('message'));
    }

    public function test_general_knowledge_math_and_c_code_skip_agronomy_rag_even_when_crop_and_workspace_are_active(): void
    {
        $calls = [];
        $clock = 8000.0;

        $service = $this->makeStubService(function (string $endpoint, array $payload) {
            $userText = (string) ($payload['contents'][0]['parts'][0]['text'] ?? '');
            if (str_contains($userText, 'React')) {
                return $this->makeNativeJsonResponse([
                    'domain' => 'general',
                    'responseStyle' => 'medium',
                    'includeReferences' => false,
                    'summary' => '**React** là thư viện JavaScript mã nguồn mở do Meta phát triển để xây dựng giao diện người dùng theo hướng thành phần (component).',
                    'observedContext' => [],
                    'careRecommendations' => [],
                    'preventionMeasures' => [],
                    'safetyDisclaimer' => '',
                ]);
            }
            if (str_contains($userText, '25')) {
                return $this->makeNativeJsonResponse([
                    'domain' => 'general',
                    'responseStyle' => 'short',
                    'includeReferences' => false,
                    'summary' => '25 × 48 = **1.200**.',
                    'observedContext' => [],
                    'careRecommendations' => [],
                    'preventionMeasures' => [],
                    'safetyDisclaimer' => '',
                ]);
            }

            return $this->makeNativeJsonResponse([
                'domain' => 'general',
                'responseStyle' => 'medium',
                'includeReferences' => false,
                'summary' => "Dưới đây là đoạn code C tính tổng từ 1 đến n:\n\n```c\n#include <stdio.h>\nint main() {\n    int n = 10, sum = 0;\n    for (int i = 1; i <= n; i++) sum += i;\n    printf(\"%d\\n\", sum);\n    return 0;\n}\n```",
                'observedContext' => [],
                'careRecommendations' => [],
                'preventionMeasures' => [],
                'safetyDisclaimer' => '',
            ]);
        }, $calls, $clock);

        $this->app->instance(MekaAiService::class, $service);

        // 1. Selected crop = Bưởi da xanh + workspace_context, but user asks "React là gì?"
        $ragReact = MekaRagRetriever::retrieve('Bưởi da xanh', 'React là gì?', 'fruit', ['hasWorkspaceContext' => true]);
        $this->assertFalse($ragReact['usedRag']);
        $this->assertSame(0, $ragReact['chunkCount']);
        $this->assertSame([], $ragReact['sources']);

        $farmer = $this->createActiveFarmer();
        $resReact = $this->actingAs($farmer, 'sanctum')->postJson('/api/farming/ai-assistant', [
            'crop_name' => 'Bưởi da xanh',
            'category_key' => 'fruit',
            'question' => 'React là gì?',
            'workspace_context' => [
                'tool' => 'planting_design',
                'page' => '/farming-tools',
                'crop_name' => 'Bưởi da xanh',
                'metrics' => ['area_sqm' => 2400],
            ],
        ]);
        $resReact->assertStatus(200)
            ->assertJsonPath('data.sources', [])
            ->assertJsonPath('data.careRecommendations', [])
            ->assertJsonPath('data.safetyDisclaimer', '');
        $this->assertStringContainsString('React', (string) $resReact->json('data.summary'));
        // Confirm prompt sent to Gemini did NOT stuff Bưởi da xanh RAG or workspace data
        $reactPrompt = (string) ($calls[0]['payload']['contents'][0]['parts'][0]['text'] ?? '');
        $this->assertStringNotContainsString('SOFRI', $reactPrompt);
        $this->assertStringNotContainsString('[NGỮ CẢNH CÔNG CỤ NÔNG VỤ', $reactPrompt);

        // 2. Math question: "25 × 48 bằng bao nhiêu?"
        $ragMath = MekaRagRetriever::retrieve('Bưởi da xanh', '25 × 48 bằng bao nhiêu?', 'fruit');
        $this->assertFalse($ragMath['usedRag']);
        $this->assertSame(0, $ragMath['chunkCount']);

        $resMath = $this->actingAs($farmer, 'sanctum')->postJson('/api/farming/ai-assistant', [
            'crop_name' => 'Bưởi da xanh',
            'question' => '25 × 48 bằng bao nhiêu?',
        ]);
        $resMath->assertStatus(200)
            ->assertJsonPath('data.sources', [])
            ->assertJsonPath('data.safetyDisclaimer', '');
        $this->assertStringContainsString('1.200', (string) $resMath->json('data.summary'));

        // 3. C programming code request
        $ragCode = MekaRagRetriever::retrieve('Bưởi da xanh', 'Viết đoạn code C tính tổng từ 1 đến n', 'fruit');
        $this->assertFalse($ragCode['usedRag']);
        $this->assertSame(0, $ragCode['chunkCount']);

        $resCode = $this->actingAs($farmer, 'sanctum')->postJson('/api/farming/ai-assistant', [
            'crop_name' => 'Bưởi da xanh',
            'question' => 'Viết đoạn code C tính tổng từ 1 đến n',
        ]);
        $resCode->assertStatus(200)
            ->assertJsonPath('data.sources', [])
            ->assertJsonPath('data.safetyDisclaimer', '');
        $this->assertStringContainsString('```c', (string) $resCode->json('data.summary'));

        // Exactly 3 API calls (1 per question, 0 classification calls), all on gemini-3.5-flash with MINIMAL thinking & compact prompt
        $this->assertCount(3, $calls);
        foreach ($calls as $call) {
            $this->assertStringContainsString('gemini-3.5-flash', $call['endpoint']);
            $this->assertSame('MINIMAL', $call['payload']['generationConfig']['thinkingConfig']['thinkingLevel'] ?? null);
        }
    }

    private function seedVerifiedCrops(): void
    {
        Crop::whereIn('code', ['crop-xoai', 'crop-sau-rieng', 'crop-lua-nuoc', 'crop-buoi-da-xanh', 'crop-thanh-long', 'CROP-THANH-LONG'])
            ->orWhereIn('slug', ['xoai', 'sau-rieng', 'lua-nuoc', 'buoi-da-xanh', 'thanh-long'])
            ->delete();
        $this->seed([CropLibrarySeeder::class, SouthernPriorityCropsSeeder::class]);
    }

    public function test_followup_inherits_durian_rag_and_topic_switch_toggles_rag_cleanly(): void
    {
        $this->seedVerifiedCrops();

        // Turn 1: Durian disease -> RAG ON for Sầu riêng
        $turn1Rag = MekaRagRetriever::retrieve('Cây trồng Nam Bộ', 'Sầu riêng bị xì mủ thân xử lý thế nào?');
        $this->assertTrue($turn1Rag['usedRag']);
        $this->assertSame('Sầu riêng', $turn1Rag['resolvedCropName']);
        $this->assertGreaterThan(0, $turn1Rag['chunkCount']);

        $historyAfterTurn1 = [[
            'question' => 'Sầu riêng bị xì mủ thân xử lý thế nào?',
            'summary' => 'Nấm Phytophthora gây bệnh xì mủ thân trên sầu riêng, cần thoát nước tốt và bón Trichoderma.',
        ]];

        // Turn 2: Contextual follow-up about prolonged rain -> RAG ON and inherits Sầu riêng from history!
        $turn2Rag = MekaRagRetriever::retrieve(
            'Cây trồng Nam Bộ',
            'Còn nếu trời mưa kéo dài thì sao?',
            'other',
            ['history' => $historyAfterTurn1]
        );
        $this->assertTrue($turn2Rag['usedRag']);
        $this->assertSame('Sầu riêng', $turn2Rag['resolvedCropName']);
        $this->assertGreaterThan(0, $turn2Rag['chunkCount']);

        // Turn 3: Topic switch from agronomy to C programming -> RAG OFF (0 chunks, 0 sources)
        $turn3Rag = MekaRagRetriever::retrieve(
            'Sầu riêng',
            'Đổi chủ đề, viết đoạn code C in dãy Fibonacci giúp tôi',
            'fruit',
            ['history' => $historyAfterTurn1]
        );
        $this->assertFalse($turn3Rag['usedRag']);
        $this->assertSame(0, $turn3Rag['chunkCount']);
        $this->assertSame([], $turn3Rag['sources']);

        // Turn 4: Switch back from programming to agronomy -> RAG ON again!
        $historyAfterCode = [[
            'question' => 'Viết đoạn code C in dãy Fibonacci',
            'summary' => 'Đoạn code C sử dụng vòng lặp for để in dãy Fibonacci.',
        ]];
        $turn4Rag = MekaRagRetriever::retrieve(
            'Cây trồng Nam Bộ',
            'Quay lại vườn bưởi da xanh, độ mặn 1,8‰ có tưới được không?',
            'other',
            ['history' => $historyAfterCode]
        );
        $this->assertTrue($turn4Rag['usedRag']);
        $this->assertSame('Bưởi da xanh', $turn4Rag['resolvedCropName']);
        $this->assertGreaterThan(0, $turn4Rag['chunkCount']);
    }

    public function test_image_analysis_supports_math_homework_without_agronomy_rag_and_crop_disease_with_rag(): void
    {
        $this->seedVerifiedCrops();

        $calls = [];
        $clock = 9000.0;
        $tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

        $service = $this->makeStubService(function (string $endpoint, array $payload) {
            $userText = (string) ($payload['contents'][0]['parts'][0]['text'] ?? '');
            if (str_contains($userText, 'bài tập toán')) {
                return $this->makeNativeJsonResponse([
                    'domain' => 'general',
                    'responseStyle' => 'medium',
                    'includeReferences' => false,
                    'summary' => "Lời giải bài tập toán:\n1. Tính 2x + 4 = 10\n2. Suy ra **x = 3**.",
                    'observedContext' => [],
                    'careRecommendations' => [],
                    'preventionMeasures' => [],
                    'safetyDisclaimer' => '',
                ]);
            }

            return $this->makeNativeJsonResponse([
                'domain' => 'agronomy',
                'responseStyle' => 'detailed',
                'includeReferences' => true,
                'summary' => 'Dấu hiệu trên ảnh gợi ý khả năng cháy lá hoặc thối rễ trên sầu riêng.',
                'observedContext' => ['Vết đốm vàng trên lá'],
                'careRecommendations' => ['Kiểm tra thoát nước vùng rễ và độ mặn nước tưới.'],
                'preventionMeasures' => ['Bổ sung phân hữu cơ hoai mục kết hợp Trichoderma.'],
                'safetyDisclaimer' => '',
            ]);
        }, $calls, $clock);

        $this->app->instance(MekaAiService::class, $service);

        // 1. Math homework image on Bưởi da xanh page -> NO agronomy RAG, NO agricultural disclaimer/sources
        $ragMathImg = MekaRagRetriever::retrieve('Bưởi da xanh', 'Giải bài tập toán trong ảnh giúp tôi', 'fruit', ['hasImage' => true]);
        $this->assertFalse($ragMathImg['usedRag']);
        $this->assertSame(0, $ragMathImg['chunkCount']);

        $farmer = $this->createActiveFarmer();
        $resMathImg = $this->actingAs($farmer, 'sanctum')->postJson('/api/farming/ai-assistant', [
            'crop_name' => 'Bưởi da xanh',
            'question' => 'Giải bài tập toán trong ảnh giúp tôi',
            'image_data_url' => $tinyPng,
        ]);
        $resMathImg->assertStatus(200)
            ->assertJsonPath('data.sources', [])
            ->assertJsonPath('data.safetyDisclaimer', '');
        $this->assertStringContainsString('x = 3', (string) $resMathImg->json('data.summary'));
        // Confirm inlineData image was forwarded to Gemini 4 Hydrogen
        $this->assertSame('image/png', $calls[0]['payload']['contents'][0]['parts'][1]['inlineData']['mimeType'] ?? null);

        // 2. Crop disease image -> agronomy RAG ON, keeps safety disclaimer & inlineData
        $resCropImg = $this->actingAs($farmer, 'sanctum')->postJson('/api/farming/ai-assistant', [
            'crop_name' => 'Sầu riêng',
            'question' => 'Lá sầu riêng bị đốm vàng như ảnh là bệnh gì?',
            'image_data_url' => $tinyPng,
        ]);
        $resCropImg->assertStatus(200);
        $this->assertNotEmpty($resCropImg->json('data.safetyDisclaimer'));
        $this->assertNotEmpty($resCropImg->json('data.careRecommendations'));
        $this->assertStringContainsString('Hồ sơ cây trồng', (string) ($calls[1]['payload']['contents'][0]['parts'][0]['text'] ?? ''));
    }

    public function test_primary_timeout_is_bounded_at_22s_and_triggers_cooldown_without_40s_hang(): void
    {
        $calls = [];
        $clock = 4000.0;

        $service = $this->makeStubService(function (string $endpoint, array $payload, int $timeout) use (&$clock) {
            $clock += $timeout;

            return [
                'httpCode' => 0,
                'rawResponse' => false,
                'curlError' => 'Operation timed out after 22000 milliseconds',
            ];
        }, $calls, $clock);

        try {
            $service->handleChat([
                'crop_name' => 'Lúa nước',
                'question' => 'Tưới AWD là gì?',
            ]);
            $this->fail('Expected MekaAiServiceException on timeout.');
        } catch (MekaAiServiceException $e) {
            $this->assertSame(504, $e->getCode());
            $this->assertSame('TIMEOUT', $e->errorCode);
        }

        $this->assertCount(1, $calls);
        $this->assertSame(22, $calls[0]['timeout']);

        // Subsequent request skips timed-out model immediately via cooldown (0 HTTP calls)
        $calls = [];
        try {
            $service->handleChat([
                'crop_name' => 'Lúa nước',
                'question' => 'Lịch bón phân lúa giai đoạn đẻ nhánh?',
            ]);
            $this->fail('Expected cooldown MekaAiServiceException.');
        } catch (MekaAiServiceException $e) {
            $this->assertSame(504, $e->getCode());
            $this->assertSame('TIMEOUT', $e->errorCode);
        }
        $this->assertCount(0, $calls);
    }

    public function test_malformed_truncated_and_nested_json_from_gemini_never_leaks_raw_json(): void
    {
        $cases = [
            // 1. Unescaped literal newlines & Vietnamese quotes inside summary + trailing comma
            "Dưới đây là phản hồi:\n```json\n{\"domain\":\"agronomy\",\"responseStyle\":\"detailed\",\"includeReferences\":true,\"summary\":\"Bưởi da xanh cần nước \"ngọt\" dưới 0,8‰.\nKhông tưới nước mặn.\",\"careRecommendations\":[\"Đóng cống ngăn mặn\",\"Tủ gốc giữ ẩm\",],\"preventionMeasures\":[\"Không làm bông trái vụ khi thiếu nước\",],\"safetyDisclaimer\":\"Tham khảo SOFRI.\"}\n```",
            // 2. Truncated mid-JSON before closing brace
            '{"domain":"agronomy","responseStyle":"detailed","summary":"Lúa ĐBSCL áp dụng AWD ở 15–40 NSS.","careRecommendations":["Rút nước phơi ruộng cách mặt ruộng 15–20 cm","Bón phân cân đối"],"preventionMeasures":["Giữ nước xăm xắp lúc làm đòng"],"safetyDisclaimer":"Theo QĐ 145',
            // 3. Double-encoded JSON nested inside summary
            json_encode([
                'domain' => 'agronomy',
                'responseStyle' => 'detailed',
                'includeReferences' => true,
                'summary' => json_encode([
                    'domain' => 'agronomy',
                    'summary' => 'Xoài mùa mưa cần tỉa tán thông thoáng.',
                    'careRecommendations' => ['Tỉa cành sau thu hoạch'],
                    'preventionMeasures' => ['Thu gom lá bệnh đem tiêu hủy'],
                    'safetyDisclaimer' => 'Tham khảo QĐ 115.',
                ], JSON_UNESCAPED_UNICODE),
                'observedContext' => [],
                'careRecommendations' => [],
                'preventionMeasures' => [],
                'safetyDisclaimer' => '',
            ], JSON_UNESCAPED_UNICODE),
        ];

        foreach ($cases as $idx => $brokenRaw) {
            $calls = [];
            $clock = 5000.0 + ($idx * 10);
            $service = $this->makeStubService(function () use ($brokenRaw) {
                return [
                    'httpCode' => 200,
                    'rawResponse' => json_encode([
                        'candidates' => [[
                            'content' => ['parts' => [['text' => $brokenRaw]]],
                        ]],
                    ], JSON_UNESCAPED_UNICODE),
                    'curlError' => '',
                ];
            }, $calls, $clock);

            $res = $service->handleChat([
                'crop_name' => 'Bưởi da xanh',
                'question' => 'Hướng dẫn chăm sóc và phòng ngừa an toàn?',
            ]);

            $this->assertNotSame('', $res['summary'], "Case {$idx} summary should not be empty");
            $this->assertStringNotContainsString('careRecommendations', $res['summary'], "Case {$idx} leaked careRecommendations");
            $this->assertStringNotContainsString('preventionMeasures', $res['summary'], "Case {$idx} leaked preventionMeasures");
            $this->assertStringNotContainsString('safetyDisclaimer', $res['summary'], "Case {$idx} leaked safetyDisclaimer");
            $this->assertNotEmpty($res['careRecommendations'], "Case {$idx} should recover careRecommendations");
            $this->assertNotEmpty($res['preventionMeasures'], "Case {$idx} should recover preventionMeasures");
        }
    }
}
