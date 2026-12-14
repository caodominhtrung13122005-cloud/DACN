<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\AgronomyKnowledgeChunk;
use App\Models\Crop;
use App\Models\User;
use App\Services\MekaAi\MekaAiErrorClassifier;
use App\Services\MekaAi\MekaAiResponseCache;
use App\Services\MekaAi\MekaAiService;
use App\Services\MekaAi\MekaAiServiceException;
use App\Services\MekaAi\MekaAiUsageTracker;
use Carbon\Carbon;
use Database\Seeders\BaselineChunksBootstrapSeeder;
use Database\Seeders\CropLibrarySeeder;
use Database\Seeders\SouthernPriorityCropsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

/**
 * GĐ8.1b Operational Hardening Verification Suite:
 * - Google `error.details` retryDelay parsing & 5-category error taxonomy (429 RPD, 429 RPM, 504, 500/503, other)
 * - Zero auto-retry on 429 RPD; bounded single retry on short 429 RPM (<=5s) and zero retry on long RPM (>5s)
 * - Safe Response Cache: hit/miss, question normalization, crop isolation, chunk_version auto-invalidation,
 *   never caching errors, strict privacy bypass on Farmer/Buyer/Workspace/Image/History turns
 * - Server-side Pacific Time (America/Los_Angeles) RPD counter with PT midnight rollover & warning threshold
 */
class MekaAiOperationalHardeningTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Cache::flush();
        Carbon::setTestNow();
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        Cache::flush();
        parent::tearDown();
    }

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

    /**
     * @param callable(string, array<string, mixed>, int): array{httpCode: int, rawResponse: string|false, curlError: string} $handler
     * @param array<int, array<string, mixed>> $calls
     */
    private function makeStubService(
        callable $handler,
        array &$calls,
        float &$clock,
        ?string $customSystemPrompt = null
    ): MekaAiService {
        return new class('test-key', 'https://generativelanguage.googleapis.com/v1beta/openai', 'gemini-3.5-flash', $customSystemPrompt, $handler, $calls, $clock) extends MekaAiService {
            /** @var callable */
            private $handler;
            /** @var array<int, array<string, mixed>> */
            private array $callsRef;
            private float $clockRef;

            public function __construct(
                ?string $apiKey,
                ?string $baseUrl,
                ?string $model,
                ?string $customSystemPrompt,
                callable $handler,
                array &$calls,
                float &$clock
            ) {
                parent::__construct($apiKey, $baseUrl, $model, $customSystemPrompt);
                $this->handler = $handler;
                $this->callsRef = &$calls;
                $this->clockRef = &$clock;
            }

            protected function requestNativeGenerateContent(
                string $endpoint,
                string $apiKey,
                array $payload,
                int $timeoutSeconds = 22
            ): array {
                $this->callsRef[] = [
                    'endpoint' => $endpoint,
                    'payload' => $payload,
                    'timeout' => $timeoutSeconds,
                ];

                return ($this->handler)($endpoint, $payload, $timeoutSeconds);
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

    private function makeSuccessJson(string $summary): array
    {
        $body = [
            'domain' => 'agronomy',
            'responseStyle' => 'medium',
            'includeReferences' => true,
            'summary' => $summary,
            'observedContext' => [],
            'careRecommendations' => ['Đo độ mặn trước khi tưới.'],
            'preventionMeasures' => [],
            'safetyDisclaimer' => 'Theo dõi nguồn nước tại vườn.',
            'usedEvidenceIds' => ['E1'],
            'claimCitations' => [],
        ];

        return [
            'httpCode' => 200,
            'rawResponse' => json_encode([
                'candidates' => [['content' => ['parts' => [['text' => json_encode($body, JSON_UNESCAPED_UNICODE)]]]]],
            ], JSON_UNESCAPED_UNICODE),
            'curlError' => '',
        ];
    }

    public function test_429_rpd_reads_retry_delay_never_auto_retries_and_formats_vietnamese_resume_time(): void
    {
        Carbon::setTestNow(Carbon::create(2026, 12, 14, 11, 40, 0, 'Asia/Ho_Chi_Minh'));

        $calls = [];
        $clock = 1000.0;
        $google429Rpd = [
            'httpCode' => 429,
            'rawResponse' => json_encode([
                'error' => [
                    'code' => 429,
                    'status' => 'RESOURCE_EXHAUSTED',
                    'message' => 'Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 20, model: gemini-3.6-flash. Please retry in 3h17m52s.',
                    'details' => [
                        [
                            '@type' => 'type.googleapis.com/google.rpc.QuotaFailure',
                            'violations' => [[
                                'quotaMetric' => 'generativelanguage.googleapis.com/generate_content_free_tier_requests',
                                'quotaId' => 'GenerateRequestsPerDayPerProjectPerModel-FreeTier',
                                'quotaDimensions' => ['location' => 'global', 'model' => 'gemini-3.6-flash'],
                                'quotaValue' => '20',
                            ]],
                        ],
                        [
                            '@type' => 'type.googleapis.com/google.rpc.RetryInfo',
                            'retryDelay' => '11872s',
                        ],
                    ],
                ],
            ], JSON_UNESCAPED_UNICODE),
            'curlError' => '',
        ];

        $service = $this->makeStubService(fn () => $google429Rpd, $calls, $clock);

        try {
            $service->handleChat([
                'crop_name' => 'Cây trồng Nam Bộ',
                'category_key' => 'fruit',
                'question' => 'Ngưỡng mặn bưởi da xanh bao nhiêu?',
            ]);
            $this->fail('Expected MekaAiServiceException for 429 RPD');
        } catch (MekaAiServiceException $e) {
            $this->assertSame(429, $e->getCode());
            $this->assertSame('DAILY_LIMIT_REACHED', $e->errorCode);
            $this->assertFalse($e->retryAllowed);
            $this->assertStringContainsString('3 giờ 18 phút', $e->getMessage());
            $this->assertStringContainsString('giờ Việt Nam', $e->getMessage());
            $this->assertStringNotContainsString('quotaId', $e->getMessage());
        }

        // Strict guarantee: ZERO auto-retry on 429 RPD
        $this->assertCount(1, $calls);

        // Verify server-side usage tracker recorded 429_RPD & observed google quota model string
        $summary = MekaAiUsageTracker::getDailySummary('gemini-3.5-flash');
        $this->assertSame(1, $summary['failed_429_rpd']);
        $this->assertSame('gemini-3.6-flash', $summary['last_observed_quota_model']);
        $this->assertSame(11872, $summary['last_retry_delay_seconds']);
    }

    public function test_429_rpm_with_short_retry_delay_retries_once_and_long_rpm_does_not_retry(): void
    {
        // Case 1: Short RPM retryDelay = 3s -> bounded max 1 auto-retry succeeds!
        $calls = [];
        $clock = 2000.0;
        $attemptNo = 0;

        $serviceShortRpm = $this->makeStubService(function () use (&$attemptNo) {
            $attemptNo++;
            if ($attemptNo === 1) {
                return [
                    'httpCode' => 429,
                    'rawResponse' => json_encode([
                        'error' => [
                            'message' => 'Rate limit per minute exceeded.',
                            'details' => [
                                [
                                    '@type' => 'type.googleapis.com/google.rpc.QuotaFailure',
                                    'violations' => [[
                                        'quotaId' => 'GenerateRequestsPerMinutePerProjectPerModel-FreeTier',
                                    ]],
                                ],
                                [
                                    '@type' => 'type.googleapis.com/google.rpc.RetryInfo',
                                    'retryDelay' => '3s',
                                ],
                            ],
                        ],
                    ]),
                    'curlError' => '',
                ];
            }

            return $this->makeSuccessJson('Thành công sau 1 lần thử lại RPM.');
        }, $calls, $clock);

        $res = $serviceShortRpm->handleChat([
            'crop_name' => 'Cây trồng Nam Bộ',
            'category_key' => 'other',
            'question' => 'Giải thích nhanh kỹ thuật lên liếp thoát nước?',
        ]);

        $this->assertSame('Thành công sau 1 lần thử lại RPM.', $res['summary']);
        $this->assertCount(2, $calls, 'Short RPM retryDelay <= 5s should retry exactly once.');
        $this->assertSame(2003.0, $clock, 'Sleep must honor retryDelay=3s.');

        // Case 2: Long RPM retryDelay = 42s -> must NOT auto-retry; must return retryAfterSeconds = 42
        Cache::flush();
        $callsLong = [];
        $clockLong = 3000.0;
        $serviceLongRpm = $this->makeStubService(fn () => [
            'httpCode' => 429,
            'rawResponse' => json_encode([
                'error' => [
                    'message' => 'Per minute quota exceeded.',
                    'details' => [
                        ['@type' => 'type.googleapis.com/google.rpc.RetryInfo', 'retryDelay' => '42s'],
                    ],
                ],
            ]),
            'curlError' => '',
        ], $callsLong, $clockLong);

        try {
            $serviceLongRpm->handleChat([
                'crop_name' => 'Cây trồng Nam Bộ',
                'category_key' => 'other',
                'question' => 'Hỏi về cách bón vôi cải tạo đất chua?',
            ]);
            $this->fail('Expected 429 RPM exception');
        } catch (MekaAiServiceException $e) {
            $this->assertSame(429, $e->getCode());
            $this->assertSame('RATE_LIMITED', $e->errorCode);
            $this->assertTrue($e->retryAllowed);
            $this->assertSame(42, $e->retryAfterSeconds);
        }

        $this->assertCount(1, $callsLong, 'Long RPM retryDelay > 5s must NOT auto-retry.');
    }

    public function test_504_timeout_and_500_503_errors_are_classified_and_never_cached(): void
    {
        // 504 timeout
        $calls = [];
        $clock = 4000.0;
        $service504 = $this->makeStubService(fn () => [
            'httpCode' => 0,
            'rawResponse' => false,
            'curlError' => 'Operation timed out after 22000 milliseconds',
        ], $calls, $clock);

        try {
            $service504->handleChat([
                'crop_name' => 'Cây trồng Nam Bộ',
                'category_key' => 'fruit',
                'question' => 'Cách chăm sóc xoài mùa mưa?',
            ]);
            $this->fail('Expected 504 timeout');
        } catch (MekaAiServiceException $e) {
            $this->assertSame(504, $e->getCode());
            $this->assertSame('TIMEOUT', $e->errorCode);
            $this->assertTrue($e->retryAllowed);
        }

        // 500 internal error
        Cache::flush();
        $calls500 = [];
        $service500 = $this->makeStubService(fn () => [
            'httpCode' => 500,
            'rawResponse' => json_encode(['error' => ['message' => 'Internal backend error sk-secret-123456789012']]),
            'curlError' => '',
        ], $calls500, $clock);

        try {
            $service500->handleChat([
                'crop_name' => 'Cây trồng Nam Bộ',
                'category_key' => 'fruit',
                'question' => 'Cách chăm sóc xoài mùa mưa?',
            ]);
            $this->fail('Expected 503 for upstream 500');
        } catch (MekaAiServiceException $e) {
            $this->assertSame(503, $e->getCode());
            $this->assertSame('SERVICE_ERROR', $e->errorCode);
            $this->assertStringNotContainsString('sk-secret', $e->getMessage());
        }

        $usage = MekaAiUsageTracker::getDailySummary('gemini-3.5-flash');
        $this->assertSame(1, $usage['failed_500_503']);
        $this->assertSame(0, $usage['cache_hit']);
    }

    public function test_response_cache_hits_normalized_question_isolates_crops_invalidates_on_chunk_change_and_bypasses_private_context(): void
    {
        $this->seedBaselineRag();

        $calls = [];
        $clock = 5000.0;
        $service = $this->makeStubService(function () use (&$calls) {
            return $this->makeSuccessJson('Phản hồi lượt #' . count($calls) . ' về độ mặn dưới 0,8‰ cho cây trồng.');
        }, $calls, $clock);

        // 1. First public request -> MISS (calls Gemini #1)
        $r1 = $service->handleChat([
            'crop_name' => 'Cây trồng Nam Bộ',
            'category_key' => 'fruit',
            'question' => 'Ngưỡng chịu mặn của Bưởi da xanh là bao nhiêu???',
        ]);
        $this->assertCount(1, $calls);

        // 2. Same question with different casing/spacing/punctuation -> CACHE HIT (0 Gemini calls!)
        $r2 = $service->handleChat([
            'crop_name' => 'Cây trồng Nam Bộ',
            'category_key' => 'fruit',
            'question' => '  ngưỡng chịu mặn của bưởi da xanh là bao nhiêu  ',
        ]);
        $this->assertCount(1, $calls, 'Normalized identical question must hit response cache.');
        $this->assertSame($r1['summary'], $r2['summary']);
        $this->assertNotSame($r1['requestId'], $r2['requestId']);

        $usageAfterHit = MekaAiUsageTracker::getDailySummary('gemini-3.5-flash');
        $this->assertSame(1, $usageAfterHit['success']);
        $this->assertSame(1, $usageAfterHit['cache_hit']);

        // 3. Different crop question -> MUST NOT collide (calls Gemini #2)
        $r3 = $service->handleChat([
            'crop_name' => 'Cây trồng Nam Bộ',
            'category_key' => 'fruit',
            'question' => 'Ngưỡng chịu mặn của Sầu riêng là bao nhiêu?',
        ]);
        $this->assertCount(2, $calls);
        $this->assertNotSame($r1['summary'], $r3['summary']);

        // 4. Privacy bypass: request with workspace_context or history MUST bypass cache even with same question!
        $service->handleChat([
            'crop_name' => 'Bưởi da xanh',
            'category_key' => 'fruit',
            'question' => 'Ngưỡng chịu mặn của Bưởi da xanh là bao nhiêu?',
            'workspace_context' => [
                'tool' => 'condition_check',
                'crop_name' => 'Bưởi da xanh',
                'metrics' => ['salinity_value' => '1.1', 'salinity_unit' => 'ppt'],
            ],
        ]);
        $this->assertCount(3, $calls, 'Request with workspace_context must bypass shared cache.');

        $farmer = User::create([
            'phone' => '0911112233',
            'email' => 'cache.farmer@mekagreen.local',
            'password' => Hash::make('Password123!'),
            'role' => 'FARMER',
            'full_name' => 'Nông dân Cache Test',
            'status' => 'ACTIVE',
        ]);
        $service->handleChat([
            'crop_name' => 'Bưởi da xanh',
            'category_key' => 'fruit',
            'question' => 'Ngưỡng chịu mặn của Bưởi da xanh là bao nhiêu?',
            'conversation_history' => [
                ['question' => 'Bưởi da xanh trồng pH mấy?', 'summary' => 'pH 5,5-6,5'],
            ],
        ], $farmer);
        $this->assertCount(4, $calls, 'Multi-turn history request must bypass shared cache.');

        // 5. Auto-invalidation when RAG chunk updates (chunk_version changes!)
        $chunk = AgronomyKnowledgeChunk::where('crop_slug', 'buoi-da-xanh')->firstOrFail();
        $chunk->version = ((int) $chunk->version) + 1;
        $chunk->save();

        $r4 = $service->handleChat([
            'crop_name' => 'Cây trồng Nam Bộ',
            'category_key' => 'fruit',
            'question' => 'Ngưỡng chịu mặn của Bưởi da xanh là bao nhiêu?',
        ]);
        $this->assertCount(5, $calls, 'Updating a RAG chunk must automatically invalidate cached answers via chunk_version.');
        $this->assertNotSame($r1['summary'], $r4['summary']);

        // 6. Explicit epoch invalidation works immediately too
        MekaAiResponseCache::invalidateAll();
        $service->handleChat([
            'crop_name' => 'Cây trồng Nam Bộ',
            'category_key' => 'fruit',
            'question' => 'Ngưỡng chịu mặn của Bưởi da xanh là bao nhiêu?',
        ]);
        $this->assertCount(6, $calls);
    }

    public function test_pacific_time_rpd_tracker_resets_at_pacific_midnight_not_utc_or_vietnam_time(): void
    {
        config(['services.meka_ai.rpd_reference_limit' => 20]);

        // 2026-12-14 07:30 UTC == 2026-12-13 23:30 PST (America/Los_Angeles) == 2026-12-14 14:30 VN
        $beforePtMidnight = Carbon::create(2026, 12, 14, 7, 30, 0, 'UTC');
        // 2026-12-14 08:05 UTC == 2026-12-14 00:05 PST (America/Los_Angeles) == 2026-12-14 15:05 VN
        $afterPtMidnight = Carbon::create(2026, 12, 14, 8, 5, 0, 'UTC');

        $this->assertSame('2026-12-13', MekaAiUsageTracker::resolvePacificDate($beforePtMidnight));
        $this->assertSame('2026-12-14', MekaAiUsageTracker::resolvePacificDate($afterPtMidnight));

        for ($i = 0; $i < 16; $i++) {
            MekaAiUsageTracker::recordSuccess('gemini-3.5-flash', $beforePtMidnight);
        }
        MekaAiUsageTracker::recordCacheHit('gemini-3.5-flash', $beforePtMidnight);

        $beforeSummary = MekaAiUsageTracker::getDailySummary('gemini-3.5-flash', $beforePtMidnight);
        $this->assertSame(16, $beforeSummary['success']);
        $this->assertSame(16, $beforeSummary['outbound_attempts']);
        $this->assertSame(1, $beforeSummary['cache_hit']);
        $this->assertTrue($beforeSummary['near_reference_limit'], '16/20 (80%) must trigger near_reference_limit flag.');
        $this->assertStringContainsString('không phải số liệu quota chính thức từ Google', $beforeSummary['disclaimer']);

        // After Pacific midnight -> fresh day counter starts at 0!
        $afterSummary = MekaAiUsageTracker::getDailySummary('gemini-3.5-flash', $afterPtMidnight);
        $this->assertSame(0, $afterSummary['outbound_attempts']);
        $this->assertSame(0, $afterSummary['success']);
        $this->assertFalse($afterSummary['near_reference_limit']);
    }

    public function test_retry_delay_duration_parser_supports_seconds_and_composite_formats(): void
    {
        $this->assertSame(11872, MekaAiErrorClassifier::parseDurationToSeconds('11872s'));
        $this->assertSame(46, MekaAiErrorClassifier::parseDurationToSeconds('45.2s'));
        $this->assertSame(11873, MekaAiErrorClassifier::parseDurationToSeconds('3h17m52.9s'));
        $this->assertSame(150, MekaAiErrorClassifier::parseDurationToSeconds('2m30s'));
        $this->assertNull(MekaAiErrorClassifier::parseDurationToSeconds('invalid'));
    }

    public function test_cache_key_isolates_system_prompt_and_growth_stage_and_never_shares_across_farmers_or_buyers(): void
    {
        $this->seedBaselineRag();

        $calls = [];
        $clock = 6000.0;
        $servicePromptA = $this->makeStubService(
            function () use (&$calls) {
                return $this->makeSuccessJson('Trả lời bản A #' . count($calls));
            },
            $calls,
            $clock,
            'System prompt version A'
        );

        // 1. Growth stage "Ra hoa" -> MISS (#1)
        $rFlowering = $servicePromptA->handleChat([
            'crop_name' => 'Cây trồng Nam Bộ',
            'category_key' => 'fruit',
            'growth_stage' => 'Ra hoa',
            'question' => 'Bưởi da xanh cần chăm sóc nước tưới như thế nào?',
        ]);
        $this->assertCount(1, $calls);

        // 2. Different growth stage "Thu hoạch" -> MUST MISS (#2)
        $rHarvest = $servicePromptA->handleChat([
            'crop_name' => 'Cây trồng Nam Bộ',
            'category_key' => 'fruit',
            'growth_stage' => 'Thu hoạch',
            'question' => 'Bưởi da xanh cần chăm sóc nước tưới như thế nào?',
        ]);
        $this->assertCount(2, $calls);
        $this->assertNotSame($rFlowering['summary'], $rHarvest['summary']);

        // 3. Different system prompt on same question & growth_stage -> MUST MISS (#3)
        $servicePromptB = $this->makeStubService(
            function () use (&$calls) {
                return $this->makeSuccessJson('Trả lời bản B #' . count($calls));
            },
            $calls,
            $clock,
            'System prompt version B'
        );
        $rPromptB = $servicePromptB->handleChat([
            'crop_name' => 'Cây trồng Nam Bộ',
            'category_key' => 'fruit',
            'growth_stage' => 'Ra hoa',
            'question' => 'Bưởi da xanh cần chăm sóc nước tưới như thế nào?',
        ]);
        $this->assertCount(3, $calls);
        $this->assertNotSame($rFlowering['summary'], $rPromptB['summary']);

        // 4. Farmer A, Farmer B, and Buyer asking identical question MUST bypass shared cache (#4, #5, #6)
        $farmerA = User::create([
            'phone' => '0912000101',
            'email' => 'farmer.a.cache@mekagreen.local',
            'password' => Hash::make('Password123!'),
            'role' => 'FARMER',
            'full_name' => 'Nông dân A',
            'status' => 'ACTIVE',
        ]);
        $farmerB = User::create([
            'phone' => '0912000102',
            'email' => 'farmer.b.cache@mekagreen.local',
            'password' => Hash::make('Password123!'),
            'role' => 'FARMER',
            'full_name' => 'Nông dân B',
            'status' => 'ACTIVE',
        ]);
        $buyer = User::create([
            'phone' => '0912000103',
            'email' => 'buyer.cache@mekagreen.local',
            'password' => Hash::make('Password123!'),
            'role' => 'BUYER',
            'full_name' => 'Thương nhân C',
            'status' => 'ACTIVE',
        ]);

        $servicePromptA->handleChat([
            'crop_name' => 'Cây trồng Nam Bộ',
            'category_key' => 'fruit',
            'growth_stage' => 'Ra hoa',
            'question' => 'Bưởi da xanh cần chăm sóc nước tưới như thế nào?',
        ], $farmerA);
        $this->assertCount(4, $calls, 'Farmer A must bypass shared public cache.');

        $servicePromptA->handleChat([
            'crop_name' => 'Cây trồng Nam Bộ',
            'category_key' => 'fruit',
            'growth_stage' => 'Ra hoa',
            'question' => 'Bưởi da xanh cần chăm sóc nước tưới như thế nào?',
        ], $farmerB);
        $this->assertCount(5, $calls, 'Farmer B must NOT receive Farmer A or public cached response.');

        $servicePromptA->handleChat([
            'crop_name' => 'Cây trồng Nam Bộ',
            'category_key' => 'fruit',
            'growth_stage' => 'Ra hoa',
            'question' => 'Bưởi da xanh cần chăm sóc nước tưới như thế nào?',
        ], $buyer);
        $this->assertCount(6, $calls, 'Buyer must bypass shared public cache.');
    }

    public function test_cache_invalidates_on_chunk_add_same_second_in_place_edit_and_delete(): void
    {
        $this->seedBaselineRag();

        // Freeze clock to exact second to prove same-second edits still invalidate cache fingerprint!
        $frozenNow = Carbon::create(2026, 12, 14, 13, 10, 0, 'Asia/Ho_Chi_Minh');
        Carbon::setTestNow($frozenNow);

        $calls = [];
        $clock = 7000.0;
        $service = $this->makeStubService(
            function () use (&$calls) {
                return $this->makeSuccessJson('Lượt gọi #' . count($calls));
            },
            $calls,
            $clock
        );

        $payload = [
            'crop_name' => 'Cây trồng Nam Bộ',
            'category_key' => 'fruit',
            'question' => 'Độ mặn tưới an toàn của bưởi da xanh là bao nhiêu?',
        ];

        // Baseline call -> MISS (#1), repeat -> HIT (#1)
        $service->handleChat($payload);
        $service->handleChat($payload);
        $this->assertCount(1, $calls);

        // 1. ADD new chunk for buoi-da-xanh -> MUST INVALIDATE (#2)
        $sourceId = AgronomyKnowledgeChunk::where('crop_slug', 'buoi-da-xanh')->value('knowledge_source_id');
        $cropId = Crop::where('slug', 'buoi-da-xanh')->value('id');
        $added = AgronomyKnowledgeChunk::create([
            'chunk_code' => 'buoi-da-xanh--cache-invalidation-test',
            'crop_id' => $cropId,
            'crop_slug' => 'buoi-da-xanh',
            'category_key' => 'fruit',
            'topic_key' => 'salinity_water_climate',
            'title' => 'Chunk test bổ sung',
            'content' => 'Nội dung bổ sung kiểm tra invalidation.',
            'search_text_ascii' => 'chunk test bo sung noi dung kiem tra invalidation',
            'knowledge_source_id' => $sourceId,
            'content_hash' => AgronomyKnowledgeChunk::computeContentHash('buoi-da-xanh', 'salinity_water_climate', 'Nội dung bổ sung kiểm tra invalidation.'),
            'verification_status' => 'verified',
            'is_active' => true,
        ]);

        $service->handleChat($payload);
        $this->assertCount(2, $calls, 'Adding a chunk must invalidate response cache.');

        // 2. SAME-SECOND IN-PLACE EDIT of content WITHOUT changing version or updated_at -> MUST INVALIDATE (#3)
        $added->content = 'Nội dung đã chỉnh sửa trong đúng cùng một giây.';
        $added->save();
        $service->handleChat($payload);
        $this->assertCount(3, $calls, 'Same-second content edit must invalidate response cache.');

        // 3. SAME-SECOND IN-PLACE EDIT of verification_status -> MUST INVALIDATE (#4)
        $added->verification_status = 'draft';
        $added->save();
        $service->handleChat($payload);
        $this->assertCount(4, $calls, 'Same-second verification_status edit must invalidate response cache.');

        // 4. DELETE chunk -> fingerprint MUST change immediately & deleting an original chunk MUST miss cache (#5)
        $pomeloCrop = Crop::where('slug', 'buoi-da-xanh')->firstOrFail();
        $verBeforeDeleteAdded = MekaAiResponseCache::resolveChunkVersion($pomeloCrop);
        $added->delete();
        $verAfterDeleteAdded = MekaAiResponseCache::resolveChunkVersion($pomeloCrop);
        $this->assertNotSame($verBeforeDeleteAdded, $verAfterDeleteAdded, 'Deleting added chunk must change chunk fingerprint.');

        $originalChunk = AgronomyKnowledgeChunk::where('crop_slug', 'buoi-da-xanh')->firstOrFail();
        $originalChunk->delete();
        $service->handleChat($payload);
        $this->assertCount(5, $calls, 'Deleting an existing baseline chunk must invalidate response cache and trigger fresh call.');
    }

    public function test_http_retry_after_header_precedence_and_rpd_no_retry_guarantee(): void
    {
        Carbon::setTestNow(Carbon::create(2026, 12, 14, 13, 15, 0, 'UTC'));

        // A. HTTP Retry-After (delta-seconds & HTTP-date) parser checks
        $this->assertSame(4, MekaAiErrorClassifier::parseRetryAfterHeader('4'));
        $httpDate = Carbon::now('UTC')->addSeconds(55)->toRfc7231String();
        $this->assertSame(55, MekaAiErrorClassifier::parseRetryAfterHeader($httpDate));

        // B. Combined JSON RetryInfo (2s) + HTTP Retry-After (35s) -> safer max = 35s (http_retry_after)
        $metaCombined = MekaAiErrorClassifier::extractGoogleErrorMetadata([
            'error' => [
                'message' => 'Rate limited.',
                'details' => [
                    ['@type' => 'type.googleapis.com/google.rpc.RetryInfo', 'retryDelay' => '2s'],
                ],
            ],
        ], 429, '35');
        $this->assertSame(35, $metaCombined['retryDelaySeconds']);
        $this->assertSame('http_retry_after', $metaCombined['retryDelaySource']);

        // C. 429 RPM with HTTP Retry-After: 4 (and NO JSON RetryInfo) -> retries once after 4s and succeeds!
        $calls = [];
        $clock = 8000.0;
        $attempt = 0;
        $serviceRpmHeader = $this->makeStubService(function () use (&$attempt) {
            $attempt++;
            if ($attempt === 1) {
                return [
                    'httpCode' => 429,
                    'rawResponse' => json_encode(['error' => ['message' => 'Too many requests per minute.']]),
                    'curlError' => '',
                    'retryAfterHeader' => '4',
                ];
            }

            return $this->makeSuccessJson('Thành công nhờ HTTP Retry-After 4s.');
        }, $calls, $clock);

        $res = $serviceRpmHeader->handleChat([
            'crop_name' => 'Cây trồng Nam Bộ',
            'category_key' => 'other',
            'question' => 'Tóm tắt ngắn nguyên tắc ủ phân hữu cơ?',
        ]);
        $this->assertSame('Thành công nhờ HTTP Retry-After 4s.', $res['summary']);
        $this->assertCount(2, $calls);
        $this->assertSame(8004.0, $clock);

        // D. 429 RPD with short HTTP Retry-After: 2 -> MUST NEVER auto-retry!
        Cache::flush();
        $callsRpd = [];
        $clockRpd = 9000.0;
        $serviceRpdHeader = $this->makeStubService(fn () => [
            'httpCode' => 429,
            'rawResponse' => json_encode([
                'error' => [
                    'message' => 'Daily free tier quota exceeded.',
                    'details' => [[
                        '@type' => 'type.googleapis.com/google.rpc.QuotaFailure',
                        'violations' => [['quotaId' => 'GenerateRequestsPerDayPerProjectPerModel-FreeTier']],
                    ]],
                ],
            ]),
            'curlError' => '',
            'retryAfterHeader' => '2',
        ], $callsRpd, $clockRpd);

        try {
            $serviceRpdHeader->handleChat([
                'crop_name' => 'Cây trồng Nam Bộ',
                'category_key' => 'other',
                'question' => 'Hỏi về cách tỉa cành tạo tán sau thu hoạch?',
            ]);
            $this->fail('Expected 429 RPD exception');
        } catch (MekaAiServiceException $e) {
            $this->assertSame(429, $e->getCode());
            $this->assertSame('DAILY_LIMIT_REACHED', $e->errorCode);
            $this->assertFalse($e->retryAllowed);
        }
        $this->assertCount(1, $callsRpd, '429 RPD must NEVER auto-retry even if HTTP Retry-After header is small.');
    }

    public function test_usage_tracker_multiprocess_concurrency_on_real_file_cache_has_zero_lost_updates(): void
    {
        if (! function_exists('proc_open')) {
            $this->markTestSkipped('proc_open is disabled in this PHP environment.');
        }

        $testModel = 'qa-concurrency-' . bin2hex(random_bytes(4));
        $workerCount = 8;
        $incrementsPerWorker = 5;
        $expectedTotal = $workerCount * $incrementsPerWorker;

        $bootstrap = base_path('vendor/autoload.php');
        $appFile = base_path('bootstrap/app.php');
        $workerCode = sprintf(
            'require %s; $app = require %s; $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap(); config(["cache.default" => "file"]); for ($i = 0; $i < %d; $i++) { App\Services\MekaAi\MekaAiUsageTracker::recordSuccess(%s); }',
            var_export($bootstrap, true),
            var_export($appFile, true),
            $incrementsPerWorker,
            var_export($testModel, true)
        );

        $procs = [];
        $descriptors = [
            0 => ['pipe', 'r'],
            1 => ['pipe', 'w'],
            2 => ['pipe', 'w'],
        ];

        for ($w = 0; $w < $workerCount; $w++) {
            $cmd = [PHP_BINARY, '-r', $workerCode];
            $proc = proc_open($cmd, $descriptors, $pipes, base_path());
            $this->assertIsResource($proc, "Failed to launch concurrent worker #{$w}");
            fclose($pipes[0]);
            $procs[] = ['proc' => $proc, 'stdout' => $pipes[1], 'stderr' => $pipes[2]];
        }

        foreach ($procs as $idx => $entry) {
            $stderr = stream_get_contents($entry['stderr']);
            fclose($entry['stdout']);
            fclose($entry['stderr']);
            $exitCode = proc_close($entry['proc']);
            $this->assertSame(0, $exitCode, "Concurrent worker #{$idx} failed: {$stderr}");
        }

        // Read back from the real `file` cache store (not test `array` driver)
        $originalDefault = config('cache.default');
        config(['cache.default' => 'file']);
        Cache::setDefaultDriver('file');
        try {
            $summary = MekaAiUsageTracker::getDailySummary($testModel);
            $this->assertSame($expectedTotal, $summary['success'], 'Zero lost updates required under parallel OS processes.');
            $this->assertSame($expectedTotal, $summary['outbound_attempts']);
        } finally {
            // Clean up isolated test cache key & lockfile
            $ptDate = MekaAiUsageTracker::resolvePacificDate();
            Cache::forget('meka_ai:usage_pt:v1:' . $testModel . ':' . $ptDate);
            Cache::forget('meka_ai:usage_pt_warned:v1:' . $testModel . ':' . $ptDate);
            @unlink(storage_path('framework/cache/locks/meka_ai_usage_' . md5($testModel . ':' . $ptDate) . '.lock'));
            config(['cache.default' => $originalDefault]);
            Cache::setDefaultDriver((string) $originalDefault);
        }
    }
}

