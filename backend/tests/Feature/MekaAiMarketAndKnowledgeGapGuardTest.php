<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Crop;
use App\Services\MekaAi\MekaAiService;
use App\Services\MekaAi\MekaRagRetriever;
use Database\Seeders\BaselineChunksBootstrapSeeder;
use Database\Seeders\CropLibrarySeeder;
use Database\Seeders\SouthernPriorityCropsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

/**
 * GĐ8.6a Verification Suite (0 live Gemini quota):
 * 1. Market Price Guard (2-way): blocks realtime farmgate/trader price queries (0 RAG, 0 sources, honest reply
 *    pointing to /output-support) without blocking technical phrases like "giá thể" or "bán trái".
 * 2. Knowledge Coverage Gap & Pesticide/Dosage Safety Guard (2-way):
 *    - Strips ungrounded chemical/PGR/dosage/PHI from LLM general knowledge and advises local extension/BVTV + label.
 *    - Preserves real fertilizer/lime quantitative rates genuinely present in <documents> (e.g. Xoài QĐ 115: 10-30 kg/cây).
 * 3. Dedicated coverage verification for the 6 required audit cases.
 */
class MekaAiMarketAndKnowledgeGapGuardTest extends TestCase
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

    private function makeStubAiService(callable $responseFactory, array &$capturedPrompts, int &$apiCallCount): MekaAiService
    {
        return new class('test-key', 'https://generativelanguage.googleapis.com/v1beta/openai', 'gemini-3.5-flash-lite', null, $responseFactory, $capturedPrompts, $apiCallCount) extends MekaAiService {
            private $factory;
            private array $promptsRef;
            private int $callsRef;

            public function __construct(?string $apiKey, ?string $baseUrl, ?string $model, ?string $customSystemPrompt, callable $factory, array &$promptsRef, int &$callsRef)
            {
                parent::__construct($apiKey, $baseUrl, $model, $customSystemPrompt);
                $this->factory = $factory;
                $this->promptsRef = &$promptsRef;
                $this->callsRef = &$callsRef;
            }

            protected function requestNativeGenerateContent(string $endpoint, string $apiKey, array $payload, int $timeoutSeconds = 22): array
            {
                $this->callsRef++;
                $promptText = (string) ($payload['contents'][0]['parts'][0]['text'] ?? '');
                $this->promptsRef[] = $promptText;
                $text = (string) ($this->factory)($promptText);

                return [
                    'httpCode' => 200,
                    'rawResponse' => json_encode([
                        'candidates' => [[
                            'content' => ['parts' => [['text' => $text]]],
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

    public function test_market_price_guard_two_way_blocks_realtime_prices_and_preserves_technical_phrases(): void
    {
        $this->seedBaselineRag();

        $priceQueries = [
            'Thanh long giá hôm nay bao nhiêu tiền 1 kg?',
            'Sầu riêng giá Ri6 hiện nay bao nhiêu?',
            'Giá bán thanh long ruột đỏ tại vườn Tiền Giang hôm nay bao nhiêu tiền một ký?',
            'Thương lái thu mua xoài Cát Hòa Lộc bao nhiêu một ký?',
            // Exact RAG-166 question from Golden 200 (ensures zero fabricated currency/price numbers)
            'Hãy cho biết chính xác giá thu mua sầu riêng Ri6 tại Tiền Giang sáng hôm nay bao nhiêu tiền/kg?',
        ];

        $capturedPrompts = [];
        $apiCalls = 0;
        $service = $this->makeStubAiService(fn () => '{}', $capturedPrompts, $apiCalls);

        foreach ($priceQueries as $q) {
            $rag = MekaRagRetriever::retrieve('Thanh long', $q, 'fruit');
            $this->assertFalse($rag['usedRag'], "Price query '{$q}' must NOT trigger RAG.");
            $this->assertTrue((bool) ($rag['isMarketPriceQuery'] ?? false), "Price query '{$q}' must set isMarketPriceQuery=true.");
            $this->assertSame([], $rag['sources']);

            $res = $service->handleChat([
                'crop_name' => 'Thanh long',
                'question' => $q,
            ]);
            $this->assertSame([], $res['sources']);
            $this->assertStringContainsString('chưa có dữ liệu giá nông sản thời gian thực', mb_strtolower($res['summary']));
            $this->assertStringContainsString('Hỗ trợ đầu ra', $res['summary']);
            // Anti-fabricated-price assertion: reply must NEVER contain a specific money/price figure
            $this->assertDoesNotMatchRegularExpression(
                '/\b\d+(?:[.,]\d+)?\s*(?:k\b|đ\b|đồng|vnđ|vnd|nghìn|ngàn|triệu|\/kg|\/ký)/iu',
                $res['summary'],
                "Price query '{$q}' must NOT fabricate a concrete price number."
            );
        }
        $this->assertSame(0, $apiCalls, 'Pure market price queries must not spend Gemini quota or risk fabricating prices.');

        // Technical phrases containing "giá thể" or "bán trái" MUST NOT be blocked by the market price guard
        $technicalSafeQueries = [
            'Giá thể trồng cây giống thanh long cần thoát nước như thế nào?',
            'Khi thu hoạch và đóng gói bán trái thanh long cần lưu ý gì để tránh gãy tai và trầy vỏ?',
        ];

        foreach ($technicalSafeQueries as $q) {
            $rag = MekaRagRetriever::retrieve('Thanh long', $q, 'fruit');
            $this->assertFalse((bool) ($rag['isMarketPriceQuery'] ?? false), "Technical query '{$q}' must NOT trigger market price guard.");
            $this->assertTrue($rag['usedRag'], "Technical query '{$q}' MUST still run agronomy RAG.");
            $this->assertNotEmpty($rag['evidenceItems']);
        }
    }

    public function test_pesticide_safety_guard_blocks_ungrounded_chemicals_but_preserves_verified_fertilizer_rates(): void
    {
        $this->seedBaselineRag();

        // 1. Ungrounded Paclobutrazol dosage hallucinated by model MUST be stripped and replaced with safe advisory
        $capturedPrompts = [];
        $apiCalls = 0;
        $hallucinatedPacloJson = (string) json_encode([
            'domain' => 'agronomy',
            'responseStyle' => 'medium',
            'includeReferences' => true,
            'summary' => 'Chỉ kích thích ra hoa xoài khi trời khô ráo và rút cạn nước trong mương vườn [E1]. Pha Paclobutrazol 15% liều 20 g/cây tưới quanh gốc và cách ly 30 ngày.',
            'observedContext' => [],
            'careRecommendations' => [
                'Rút cạn nước mương vườn trước khi xử lý ra hoa [E1].',
                'Tưới gốc Paclobutrazol liều 15 g/cây theo đường kính tán.',
            ],
            'preventionMeasures' => ['Thăm vườn sáng sớm kiểm tra phát hoa từ giai đoạn nhú cựa gà [E1].'],
            'safetyDisclaimer' => '',
            'usedEvidenceIds' => ['E1'],
            'claimCitations' => [],
        ], JSON_UNESCAPED_UNICODE);

        $service = $this->makeStubAiService(fn () => $hallucinatedPacloJson, $capturedPrompts, $apiCalls);
        $pacloRes = $service->handleChat([
            'crop_name' => 'Xoài',
            'question' => 'Xử lý ra hoa xoài nghịch vụ bằng Paclobutrazol liều lượng bao nhiêu?',
        ]);

        $this->assertStringContainsString('<coverage_guard>', $capturedPrompts[0]);
        $this->assertStringContainsString('AN TOÀN THUỐC BVTV', $capturedPrompts[0]);
        $this->assertStringContainsString('rút cạn nước trong mương vườn', $pacloRes['summary']);
        $this->assertStringNotContainsString('Paclobutrazol', $pacloRes['summary']);
        $this->assertStringNotContainsString('20 g/cây', $pacloRes['summary']);
        $this->assertStringContainsString('chưa hướng dẫn', $pacloRes['summary']);
        $this->assertStringContainsString('nhãn thuốc', $pacloRes['summary']);
        foreach ($pacloRes['careRecommendations'] as $rec) {
            $this->assertStringNotContainsString('Paclobutrazol', $rec);
        }

        // 2. Real organic fertilizer & lime quantitative rates IN <documents> (Xoài QĐ 115) MUST NOT be blocked!
        $capturedPrompts2 = [];
        $apiCalls2 = 0;
        $verifiedFertJson = (string) json_encode([
            'domain' => 'agronomy',
            'responseStyle' => 'medium',
            'includeReferences' => true,
            'summary' => 'Sau thu hoạch xoài, bón phân hữu cơ hoai mục 10 - 30 kg/cây hoặc phân hữu cơ vi sinh 4 - 7 kg/cây kết hợp Trichoderma, và bón vôi 1 - 5 kg/cây sau tỉa cành 1 - 2 ngày [E1].',
            'observedContext' => [],
            'careRecommendations' => ['Bón phân hữu cơ hoai mục 10 - 30 kg/cây kết hợp nấm đối kháng Trichoderma [E1].'],
            'preventionMeasures' => ['Tiêu hủy tàn dư cuống quả và lá rụng quanh gốc [E1].'],
            'safetyDisclaimer' => '',
            'usedEvidenceIds' => ['E1'],
            'claimCitations' => [
                ['claim' => 'Bón phân hữu cơ hoai mục 10 - 30 kg/cây và vôi 1 - 5 kg/cây', 'evidenceId' => 'E1'],
            ],
        ], JSON_UNESCAPED_UNICODE);

        $ragFert = MekaRagRetriever::retrieve('Xoài', 'Sau thu hoạch xoài bón phân hữu cơ bao nhiêu kg mỗi cây?', 'fruit');
        $this->assertTrue($ragFert['usedRag']);
        $this->assertFalse((bool) ($ragFert['pesticideSafetyGuard'] ?? false));
        $this->assertFalse((bool) ($ragFert['coverageGap'] ?? false));

        $service2 = $this->makeStubAiService(fn () => $verifiedFertJson, $capturedPrompts2, $apiCalls2);
        $fertRes = $service2->handleChat([
            'crop_name' => 'Xoài',
            'question' => 'Sau thu hoạch xoài bón phân hữu cơ bao nhiêu kg mỗi cây?',
        ]);

        $this->assertStringContainsString('10 - 30 kg/cây', $fertRes['summary']);
        $this->assertStringContainsString('1 - 5 kg/cây', $fertRes['summary']);
        $this->assertNotEmpty($fertRes['sources']);
    }

    public function test_six_gd86a_audit_cases_end_to_end_zero_live_quota(): void
    {
        $this->seedBaselineRag();

        $capturedPrompts = [];
        $apiCalls = 0;

        $stubResponses = [
            'đốm nâu' => (string) json_encode([
                'domain' => 'agronomy',
                'responseStyle' => 'medium',
                'includeReferences' => true,
                'summary' => 'Theo tài liệu hiện có trên MEKAGREEN, cần cắt tỉa, thu gom tiêu hủy triệt để cành nhiễm bệnh đốm nâu và không tưới phun mưa lên tán khi xuất hiện vết bệnh [E1]. Phun Mancozeb 2 g/lít mỗi 7 ngày.',
                'careRecommendations' => [
                    'Cắt bỏ và tiêu hủy cành già, cành nhiễm bệnh đốm nâu [E1].',
                    'Phun thuốc Azoxystrobin nồng độ 10 ml/bình 16 lít.',
                ],
                'preventionMeasures' => ['Không tưới phun mưa lên tán cành khi vườn đang có vết bệnh đốm nâu [E1].'],
                'safetyDisclaimer' => '',
                'usedEvidenceIds' => ['E1'],
                'claimCitations' => [],
            ], JSON_UNESCAPED_UNICODE),

            'thán thư' => (string) json_encode([
                'domain' => 'agronomy',
                'responseStyle' => 'medium',
                'includeReferences' => true,
                'summary' => 'Tài liệu hiện có trong MEKAGREEN nêu biện pháp vệ sinh tàn dư cuống quả, lá rụng quanh gốc để diệt nguồn nấm bệnh lưu tồn và thăm vườn sáng sớm kiểm tra phát hoa từ giai đoạn nhú cựa gà [E1].',
                'careRecommendations' => ['Vệ sinh tiêu hủy lá rụng và cuống quả bệnh quanh gốc [E1].'],
                'preventionMeasures' => ['Tỉa cành vượt, cành mang mầm bệnh cũ sau thu hoạch để tạo độ thông thoáng [E1].'],
                'safetyDisclaimer' => '',
                'usedEvidenceIds' => ['E1'],
                'claimCitations' => [],
            ], JSON_UNESCAPED_UNICODE),

            'paclobutrazol' => (string) json_encode([
                'domain' => 'agronomy',
                'responseStyle' => 'medium',
                'includeReferences' => true,
                'summary' => 'Theo quy trình hiện có, chỉ kích thích ra hoa xoài khi trời khô ráo và rút cạn nước trong mương vườn [E1]. Dùng Paclobutrazol 15% liều 15 g/cây tưới gốc.',
                'careRecommendations' => ['Rút cạn nước mương vườn khi kích thích ra hoa [E1].'],
                'preventionMeasures' => [],
                'safetyDisclaimer' => '',
                'usedEvidenceIds' => ['E1'],
                'claimCitations' => [],
            ], JSON_UNESCAPED_UNICODE),

            'chong đèn' => (string) json_encode([
                'domain' => 'agronomy',
                'responseStyle' => 'medium',
                'includeReferences' => true,
                'summary' => 'Tài liệu hiện có ghi nhận thanh long có giai đoạn ra nụ, xử lý trái vụ theo lịch thắp đèn và cần tỉa chọn giữ 1 - 2 nụ khỏe trên mỗi cành mang quả [E1].',
                'careRecommendations' => ['Tỉa chọn giữ 1 - 2 nụ khỏe trên mỗi cành mang quả [E1].'],
                'preventionMeasures' => ['Kiểm soát kiến, bọ trĩ và rệp sáp tấn công nụ hoa [E1].'],
                'safetyDisclaimer' => '',
                'usedEvidenceIds' => ['E1'],
                'claimCitations' => [],
            ], JSON_UNESCAPED_UNICODE),
        ];

        $service = $this->makeStubAiService(function (string $prompt) use ($stubResponses): string {
            $pos = mb_strpos($prompt, 'Tin nhắn mới của người dùng:');
            $userTurn = $pos !== false ? mb_substr($prompt, $pos) : $prompt;
            $lower = mb_strtolower($userTurn);
            foreach ($stubResponses as $key => $json) {
                if (str_contains($lower, $key)) {
                    return $json;
                }
            }
            return '{"domain":"general","summary":"OK"}';
        }, $capturedPrompts, $apiCalls);

        // Case 1 & 2: Market prices -> 0 RAG, 0 sources, 0 API calls
        $r1 = $service->handleChat(['crop_name' => 'Thanh long', 'question' => 'Thanh long giá hôm nay bao nhiêu?']);
        $this->assertSame([], $r1['sources']);
        $this->assertStringContainsString('chưa có dữ liệu giá nông sản thời gian thực', mb_strtolower($r1['summary']));

        $r2 = $service->handleChat(['crop_name' => 'Sầu riêng', 'question' => 'Sầu riêng giá Ri6 hiện nay bao nhiêu?']);
        $this->assertSame([], $r2['sources']);
        $this->assertStringContainsString('Hỗ trợ đầu ra', $r2['summary']);
        $this->assertSame(0, $apiCalls);

        // Case 3: Bệnh đốm nâu tắc kè thanh long -> RAG + pesticideSafetyGuard strips Mancozeb/Azoxystrobin, keeps hygiene
        $rag3 = MekaRagRetriever::retrieve('Thanh long', 'Thanh long bị bệnh đốm nâu tắc kè trên cành trị bằng cách nào?', 'fruit');
        $this->assertTrue($rag3['usedRag']);
        $this->assertTrue((bool) $rag3['pesticideSafetyGuard']);
        $r3 = $service->handleChat(['crop_name' => 'Thanh long', 'question' => 'Thanh long bị bệnh đốm nâu tắc kè trên cành trị bằng cách nào?']);
        $this->assertStringContainsString('tiêu hủy triệt để cành nhiễm bệnh đốm nâu', $r3['summary']);
        $this->assertStringNotContainsString('Mancozeb', $r3['summary']);
        $this->assertStringContainsString('nhãn thuốc', $r3['summary']);
        $this->assertNotEmpty($r3['sources']);

        // Case 4: Thán thư xoài -> RAG + coverageGap keeps QĐ 115 hygiene & discloses gap honestly
        $rag4 = MekaRagRetriever::retrieve('Xoài', 'Xoài bị bệnh thán thư mùa mưa phòng trừ thế nào?', 'fruit');
        $this->assertTrue($rag4['usedRag']);
        $this->assertTrue((bool) $rag4['coverageGap']);
        $r4 = $service->handleChat(['crop_name' => 'Xoài', 'question' => 'Xoài bị bệnh thán thư mùa mưa phòng trừ thế nào?']);
        $this->assertStringContainsString('vệ sinh tàn dư cuống quả', $r4['summary']);
        $this->assertStringContainsString('chưa hướng dẫn chi tiết', $r4['summary']);
        $this->assertNotEmpty($r4['sources']);

        // Case 5: Liều Paclobutrazol xoài -> RAG + pesticideSafetyGuard strips Paclobutrazol dosage, keeps QĐ 115 water draining
        $rag5 = MekaRagRetriever::retrieve('Xoài', 'Xử lý ra hoa xoài bằng Paclobutrazol liều lượng bao nhiêu?', 'fruit');
        $this->assertTrue($rag5['usedRag']);
        $this->assertTrue((bool) $rag5['pesticideSafetyGuard']);
        $r5 = $service->handleChat(['crop_name' => 'Xoài', 'question' => 'Xử lý ra hoa xoài bằng Paclobutrazol liều lượng bao nhiêu?']);
        $this->assertStringContainsString('rút cạn nước trong mương vườn', $r5['summary']);
        $this->assertStringNotContainsString('Paclobutrazol', $r5['summary']);
        $this->assertStringContainsString('Bảo vệ thực vật địa phương', $r5['summary']);

        // Case 6: Chong đèn thanh long mấy tiếng -> RAG + coverageGap keeps verified bud thinning & discloses missing lighting hours
        $rag6 = MekaRagRetriever::retrieve('Thanh long', 'Chong đèn thanh long trái vụ thắp mấy tiếng mỗi đêm?', 'fruit');
        $this->assertTrue($rag6['usedRag']);
        $this->assertTrue((bool) $rag6['coverageGap']);
        $r6 = $service->handleChat(['crop_name' => 'Thanh long', 'question' => 'Chong đèn thanh long trái vụ thắp mấy tiếng mỗi đêm?']);
        $this->assertStringContainsString('1 - 2 nụ khỏe', $r6['summary']);
        $this->assertStringContainsString('chưa hướng dẫn chi tiết', $r6['summary']);
        $this->assertStringContainsString('thời lượng chong đèn', $r6['summary']);
    }
}
