<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\AgronomyKnowledgeChunk;
use App\Models\Crop;
use App\Services\MekaAi\AgronomyContextHelper;
use App\Services\MekaAi\MekaAiService;
use App\Services\MekaAi\MekaRagRetriever;
use Database\Seeders\BaselineChunksBootstrapSeeder;
use Database\Seeders\CropLibrarySeeder;
use Database\Seeders\SouthernPriorityCropsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

/**
 * Verification suite for short confirmation/challenge follow-up turns ("chắc ko", "sai rồi"):
 * - Casual topic anchoring (never drifts back to earlier crop turns or fabricates grounding)
 * - Consecutive challenge turns after technical answers (walks back to nearest substantive topic turn)
 * - Topic switch overrides ("sai rồi, tôi hỏi sầu riêng mà" switches to Sầu riêng)
 * - Homograph & mixed-intent safety ("cần củ giống", "tưới vậy đúng không")
 */
class MekaAiChallengeFollowUpTest extends TestCase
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

    private function makeStubAiService(callable $responseFactory, array &$capturedPayloads): MekaAiService
    {
        return new class('test-key', 'https://generativelanguage.googleapis.com/v1beta/openai', 'gemini-3.5-flash-lite', null, $responseFactory, $capturedPayloads) extends MekaAiService {
            private $factory;
            private array $payloadsRef;

            public function __construct(?string $apiKey, ?string $baseUrl, ?string $model, ?string $customSystemPrompt, callable $factory, array &$payloadsRef)
            {
                parent::__construct($apiKey, $baseUrl, $model, $customSystemPrompt);
                $this->factory = $factory;
                $this->payloadsRef = &$payloadsRef;
            }

            protected function requestNativeGenerateContent(string $endpoint, string $apiKey, array $payload, int $timeoutSeconds = 22): array
            {
                $this->payloadsRef[] = $payload;
                $promptText = (string) ($payload['contents'][0]['parts'][0]['text'] ?? '');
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

    public function test_casual_challenge_turns_stay_general_and_anchor_on_latest_non_agronomy_turn(): void
    {
        $this->seedBaselineRag();

        $historyBeforeChacKo = [
            ['question' => 'Chong đèn thanh long trái vụ thắp mấy tiếng mỗi đêm?', 'summary' => 'Tài liệu hiện có chưa hướng dẫn chi tiết thời lượng chong đèn thanh long.'],
            ['question' => 'tôi tên trung', 'summary' => 'Chào Trung, Meka AI có thể hỗ trợ gì cho bạn?'],
            ['question' => 'tôi tên gì', 'summary' => 'Tên của bạn là Trung.'],
        ];

        $ragChacKo = MekaRagRetriever::retrieve('Thanh long', 'chắc ko', 'fruit', ['history' => $historyBeforeChacKo]);
        $this->assertFalse($ragChacKo['usedRag']);
        $this->assertSame('general', $ragChacKo['domain']);
        $this->assertSame([], $ragChacKo['sources']);

        // Consecutive challenge ("chắc ko" -> "sai rồi") must walk back to "tôi tên gì" (non-agronomy) and STOP — NEVER leap into Thanh long!
        $historyBeforeSaiRoi = array_merge($historyBeforeChacKo, [
            ['question' => 'chắc ko', 'summary' => 'Đúng, ở lượt trước bạn có giới thiệu tên là Trung.'],
        ]);

        $ragSaiRoi = MekaRagRetriever::retrieve('Thanh long', 'sai rồi', 'fruit', ['history' => $historyBeforeSaiRoi]);
        $this->assertFalse($ragSaiRoi['usedRag']);
        $this->assertSame('general', $ragSaiRoi['domain']);
        $this->assertSame([], $ragSaiRoi['sources']);

        // Verify formatted history explicitly marks the latest turn and system prompt forbids fabricating agronomy grounding
        $historyText = AgronomyContextHelper::buildHistoryContext(['conversation_history' => $historyBeforeChacKo]);
        $this->assertStringContainsString('[Lượt 3 — GẦN NHẤT]', $historyText);
        $this->assertStringContainsString('- Người dùng: tôi tên gì', $historyText);
        $this->assertStringNotContainsString('Meka AI đã gợi ý:', $historyText);

        $captured = [];
        $service = $this->makeStubAiService(
            fn () => '{"domain":"general","summary":"Ở tin trước bạn có giới thiệu tên là Trung. Nếu bạn muốn đổi cách gọi, hãy cho tôi biết tên đúng."}',
            $captured
        );

        $res = $service->handleChat([
            'crop_name' => 'Thanh long',
            'question' => 'chắc ko',
            'conversation_history' => $historyBeforeChacKo,
        ]);

        $this->assertSame([], $res['sources']);
        $systemText = (string) ($captured[0]['systemInstruction']['parts'][0]['text'] ?? '');
        $this->assertStringContainsString('CHỈ bám vào lượt [GẦN NHẤT]', $systemText);
        $this->assertStringContainsString('Không bịa căn cứ', $systemText);
    }

    public function test_consecutive_challenges_after_technical_turn_anchor_on_nearest_substantive_agronomy_question(): void
    {
        $this->seedBaselineRag();

        $harvestQuestion = 'Xoài Cát Hòa Lộc thu hoạch lúc bao nhiêu ngày sau nở hoa?';
        $historyTurn1 = [
            ['question' => $harvestQuestion, 'summary' => 'Xoài Cát Hòa Lộc thu hoạch từ 80 - 85 ngày sau nở hoa, cắt cuống dài 5 - 10 cm.'],
        ];

        // 1st challenge: "chắc ko"
        $rag1 = MekaRagRetriever::retrieve('Cây trồng Nam Bộ', 'chắc ko', 'other', ['history' => $historyTurn1]);
        $this->assertTrue($rag1['usedRag']);
        $this->assertSame('Xoài', $rag1['resolvedCropName']);
        $this->assertGreaterThan(0, $rag1['chunkCount']);
        $this->assertSame('xoai--stage-05', $rag1['evidenceItems'][0]['chunkCode'] ?? null);

        // 2nd consecutive challenge: "sai rồi" (must skip "chắc ko" and still anchor on harvestQuestion!)
        $historyTurn2 = array_merge($historyTurn1, [
            ['question' => 'chắc ko', 'summary' => 'Theo tài liệu hiện có trên MEKAGREEN, xoài Cát Hòa Lộc thu hoạch lúc 80 - 85 ngày sau nở hoa.'],
        ]);

        $rag2 = MekaRagRetriever::retrieve('Cây trồng Nam Bộ', 'sai rồi', 'other', ['history' => $historyTurn2]);
        $this->assertTrue($rag2['usedRag']);
        $this->assertSame('Xoài', $rag2['resolvedCropName']);
        $this->assertGreaterThan(0, $rag2['chunkCount']);
        $this->assertSame('xoai--stage-05', $rag2['evidenceItems'][0]['chunkCode'] ?? null);

        // Also verify coverageGap stays preserved when challenging a gap answer (Thanh long lighting after #104 archived)
        AgronomyKnowledgeChunk::query()
            ->where('crop_slug', 'thanh-long')
            ->where('chunk_code', 'like', 'thanh-long--stage-02%')
            ->update(['verification_status' => 'archived', 'is_active' => false, 'archived_at' => now()]);

        $gapHistory = [
            ['question' => 'Chong đèn thanh long trái vụ thắp mấy tiếng mỗi đêm?', 'summary' => 'Tài liệu hiện có trong MEKAGREEN chưa hướng dẫn chi tiết về thời lượng chong đèn thanh long.'],
        ];
        $ragGapChallenge = MekaRagRetriever::retrieve('Thanh long', 'chắc ko', 'fruit', ['history' => $gapHistory]);
        $this->assertTrue($ragGapChallenge['usedRag']);
        $this->assertTrue((bool) $ragGapChallenge['coverageGap']);
        $this->assertStringContainsString('thời lượng chong đèn chi tiết', (string) $ragGapChallenge['coverageGapNote']);
    }

    public function test_disagreement_with_new_crop_switches_immediately_to_new_crop(): void
    {
        $this->seedBaselineRag();

        $history = [
            ['question' => 'Xoài Cát Hòa Lộc thu hoạch lúc bao nhiêu ngày sau nở hoa?', 'summary' => 'Xoài Cát Hòa Lộc thu hoạch 80 - 85 ngày sau nở hoa.'],
            ['question' => 'chắc ko', 'summary' => 'Theo tài liệu hiện có, xoài Cát Hòa Lộc thu hoạch 80 - 85 ngày sau nở hoa.'],
        ];

        $rag = MekaRagRetriever::retrieve('Xoài', 'sai rồi, tôi hỏi sầu riêng mà', 'fruit', ['history' => $history]);
        $this->assertTrue($rag['usedRag']);
        $this->assertSame('Sầu riêng', $rag['resolvedCropName']);
        $this->assertSame('sau-rieng', $rag['matchedMySqlCrop']?->slug);
        $this->assertNotEmpty($rag['evidenceItems']);
        $this->assertStringStartsWith('sau-rieng--', (string) ($rag['evidenceItems'][0]['chunkCode'] ?? ''));
    }

    public function test_homograph_and_mixed_agronomy_phrases_are_not_misclassified_as_pure_challenge(): void
    {
        $this->seedBaselineRag();

        // 1. "cần củ giống" must NEVER false-match "căn cứ" (ASCII "can cu") as a pure verification challenge
        $historyAfterMango = [
            ['question' => 'Xoài Cát Hòa Lộc thu hoạch lúc bao nhiêu ngày sau nở hoa?', 'summary' => 'Xoài Cát Hòa Lộc thu hoạch 80 - 85 ngày sau nở hoa.'],
        ];
        $ragCuGiong = MekaRagRetriever::retrieve('Cây trồng Nam Bộ', 'cần củ giống', 'other', ['history' => $historyAfterMango]);
        $this->assertTrue($ragCuGiong['usedRag']);
        // Must NOT anchor/overwrite query with Xoài's harvest stage as if user had asked "căn cứ vào đâu"
        $this->assertNotSame('xoai--stage-05', $ragCuGiong['evidenceItems'][0]['chunkCode'] ?? null);

        // Standalone "cần củ giống" without history still runs as agronomy (not treated as non-agronomy challenge)
        $ragCuGiongStandalone = MekaRagRetriever::retrieve('Cây trồng Nam Bộ', 'cần củ giống', 'other', ['history' => []]);
        $this->assertTrue($ragCuGiongStandalone['usedRag']);

        // 2. "tưới vậy đúng không" contains "tưới" (watering intent) -> must NOT be treated as a pure challenge
        //    overwriting search with prior harvest question; it inherits Xoài crop but searches for watering/salinity!
        $ragTuoi = MekaRagRetriever::retrieve('Xoài', 'tưới vậy đúng không', 'fruit', ['history' => $historyAfterMango]);
        $this->assertTrue($ragTuoi['usedRag']);
        $this->assertSame('Xoài', $ragTuoi['resolvedCropName']);
        $this->assertSame('xoai--salinity-water-climate', $ragTuoi['evidenceItems'][0]['chunkCode'] ?? null);

        // 3. GĐ8.4b regression guard: casual/platform sentences after agronomy turn MUST STILL stay general
        foreach (['tôi là nông dân', 'cảm ơn', 'cái công cụ nông vụ là gì'] as $casualQ) {
            $ragCasual = MekaRagRetriever::retrieve('Xoài', $casualQ, 'fruit', ['history' => $historyAfterMango]);
            $this->assertFalse($ragCasual['usedRag'], "'{$casualQ}' must NOT inherit agronomy RAG.");
            $this->assertSame([], $ragCasual['sources']);
        }
    }

    public function test_multiturn_agronomy_followup_preserves_crop_without_inheriting_pest_intent_from_bot_summary(): void
    {
        $this->seedBaselineRag();

        // C1: Xoài post-harvest care (bot summary incidentally mentions nấm bệnh/thán thư)
        $c1Summary = 'Sau thu hoạch xoài cần tỉa cành, bón vôi 1 - 5 kg/cây sau tỉa cành 1 - 2 ngày, bón phân hữu cơ 10 - 30 kg/cây và vệ sinh tàn dư để diệt nguồn nấm bệnh thán thư.';
        $historyAfterC1 = [
            ['question' => 'Sau thu hoạch xoài cần chăm sóc và tỉa cành thế nào?', 'summary' => $c1Summary],
        ];

        // C2: "Vậy bón lúc nào?" -> must inherit Xoài, MUST NOT inherit pest_disease from C1 summary, MUST NOT fire pest coverageGap
        $ragC2 = MekaRagRetriever::retrieve('Cây trồng Nam Bộ', 'Vậy bón lúc nào?', 'other', ['history' => $historyAfterC1]);
        $this->assertTrue($ragC2['usedRag']);
        $this->assertSame('Xoài', $ragC2['resolvedCropName']);
        $this->assertSame('xoai', $ragC2['matchedMySqlCrop']?->slug);
        $this->assertGreaterThan(0, $ragC2['chunkCount']);
        $this->assertNotContains('pest_disease', $ragC2['intents']);
        $this->assertFalse((bool) $ragC2['coverageGap'], 'Nutrition follow-up C2 must not trigger spurious pest_disease coverageGap.');

        // C3: "Liều lượng bao nhiêu?" after C2 (C2 question & summary do NOT repeat "xoài")
        $historyAfterC2 = array_merge($historyAfterC1, [
            ['question' => 'Vậy bón lúc nào?', 'summary' => 'Nên bón vôi sau khi cắt tỉa cành từ 1 - 2 ngày.'],
        ]);

        $ragC3 = MekaRagRetriever::retrieve('Cây trồng Nam Bộ', 'Liều lượng bao nhiêu?', 'other', ['history' => $historyAfterC2]);
        $this->assertTrue($ragC3['usedRag']);
        $this->assertSame('Xoài', $ragC3['resolvedCropName']);
        $this->assertSame('xoai', $ragC3['matchedMySqlCrop']?->slug);
        $this->assertGreaterThan(0, $ragC3['chunkCount']);
        $this->assertNotEmpty($ragC3['sources']);
        $this->assertNotContains('pest_disease', $ragC3['intents']);
        $this->assertFalse((bool) $ragC3['coverageGap']);

        // Boundary isolation: MUST NOT steal an older crop across a non-agronomy turn
        $historyCrossBoundary = [
            ['question' => 'Thanh long trồng trên đất pH bao nhiêu?', 'summary' => 'Thanh long thích hợp đất thoát nước tốt pH 5,5 - 6,5.'],
            ['question' => 'Giải thích sự khác nhau giữa HTTP GET và HTTP POST?', 'summary' => 'HTTP GET dùng lấy dữ liệu còn HTTP POST gửi dữ liệu trong body.'],
            ['question' => 'Bón vôi lúc nào?', 'summary' => 'Bón vôi sau khi tỉa cành 1 - 2 ngày.'],
        ];
        $ragBoundary = MekaRagRetriever::retrieve('Cây trồng Nam Bộ', 'Liều lượng bao nhiêu?', 'other', ['history' => $historyCrossBoundary]);
        $this->assertNull($ragBoundary['matchedMySqlCrop'], 'Multi-turn walk-back must stop at non-agronomy turn boundary.');

        // Topic switch inside agronomy chain: inherits nearest crop (Xoài), not older Sầu riêng
        $historySwitchedCrop = [
            ['question' => 'Sầu riêng chịu mặn bao nhiêu?', 'summary' => 'Sầu riêng rất nhạy cảm với mặn.'],
            ['question' => 'Sau thu hoạch xoài cần chăm sóc thế nào?', 'summary' => 'Tỉa cành, bón vôi và phân hữu cơ.'],
            ['question' => 'Vậy bón lúc nào?', 'summary' => 'Bón vôi sau khi tỉa cành 1 - 2 ngày.'],
        ];
        $ragSwitched = MekaRagRetriever::retrieve('Cây trồng Nam Bộ', 'Liều lượng bao nhiêu?', 'other', ['history' => $historySwitchedCrop]);
        $this->assertSame('xoai', $ragSwitched['matchedMySqlCrop']?->slug);
    }

    public function test_orphan_evidence_tags_are_stripped_when_sources_empty_and_preserved_when_sources_valid(): void
    {
        $this->seedBaselineRag();

        // 1. When sources = [] (unpublished crop tier2_unverified_fallback), strip orphan [E1]/[E2, E3] cleanly without mangling numbers
        $capturedEmpty = [];
        $serviceEmpty = $this->makeStubAiService(
            fn () => json_encode([
                'domain' => 'agronomy',
                'responseStyle' => 'medium',
                'summary' => 'Liều lượng bón vôi tham khảo là 1 - 5 kg/cây [E1] và hữu cơ 10 - 30 kg/cây [E2, E3].',
                'careRecommendations' => ['Bón sau tỉa cành 1 - 2 ngày [E1][E2].'],
                'preventionMeasures' => ['Giữ thoát nước tốt [E3].'],
                'safetyDisclaimer' => 'Cần đo pH trước khi bón [E1].',
                'usedEvidenceIds' => ['E1'],
                'claimCitations' => [],
            ], JSON_UNESCAPED_UNICODE),
            $capturedEmpty
        );

        $resEmpty = $serviceEmpty->handleChat([
            'crop_name' => 'Kiwi',
            'question' => 'Kỹ thuật bón phân cho cây kiwi thế nào?',
            'bypass_cache' => true,
        ]);

        $this->assertSame([], $resEmpty['sources']);
        $this->assertSame('Liều lượng bón vôi tham khảo là 1 - 5 kg/cây và hữu cơ 10 - 30 kg/cây.', $resEmpty['summary']);
        $this->assertSame(['Bón sau tỉa cành 1 - 2 ngày.'], $resEmpty['careRecommendations']);
        $this->assertSame(['Giữ thoát nước tốt.'], $resEmpty['preventionMeasures']);
        $this->assertDoesNotMatchRegularExpression('/\[\s*E\d+/i', (string) $resEmpty['safetyDisclaimer']);

        // 2. When sources[] is valid, preserve inline [E1] citation
        $capturedValid = [];
        $serviceValid = $this->makeStubAiService(
            fn () => json_encode([
                'domain' => 'agronomy',
                'responseStyle' => 'medium',
                'summary' => 'Xoài Cát Hòa Lộc thu hoạch từ 80 - 85 ngày sau nở hoa và cắt cuống dài 5 - 10 cm [E1].',
                'careRecommendations' => [],
                'preventionMeasures' => [],
                'safetyDisclaimer' => '',
                'usedEvidenceIds' => ['E1'],
                'claimCitations' => [],
            ], JSON_UNESCAPED_UNICODE),
            $capturedValid
        );

        $resValid = $serviceValid->handleChat([
            'crop_name' => 'Cây trồng Nam Bộ',
            'question' => 'Xoài Cát Hòa Lộc thu hoạch lúc bao nhiêu ngày sau nở hoa và cắt cuống dài bao nhiêu cm?',
            'bypass_cache' => true,
        ]);

        $this->assertNotEmpty($resValid['sources']);
        $this->assertStringContainsString('[E1]', (string) $resValid['summary']);
    }
}
