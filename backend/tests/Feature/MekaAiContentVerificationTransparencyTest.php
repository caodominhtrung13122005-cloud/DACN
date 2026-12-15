<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Http\Controllers\Api\FarmingAiController;
use App\Models\AgronomyKnowledgeChunk;
use App\Models\Crop;
use App\Models\CropCategory;
use App\Models\KnowledgeSource;
use App\Models\User;
use App\Services\AdminAiKnowledgeService;
use App\Services\MekaAi\CitationSupportVerifier;
use App\Services\MekaAi\MekaAiResponseCache;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use ReflectionMethod;
use Tests\TestCase;

class MekaAiContentVerificationTransparencyTest extends TestCase
{
    use RefreshDatabase;

    private function createAdminUser(): User
    {
        return User::create([
            'full_name' => 'Quản trị viên Kiểm thử',
            'phone' => '090' . str_pad((string) random_int(1000000, 9999999), 7, '0', STR_PAD_LEFT),
            'email' => 'admin-gd810-' . uniqid() . '@mekagreen.local',
            'password' => bcrypt('password123'),
            'role' => 'ADMIN',
            'status' => 'ACTIVE',
        ]);
    }

    /**
     * @return array{crop: Crop, source: KnowledgeSource, chunk: AgronomyKnowledgeChunk}
     */
    private function seedVerifiedChunkFixture(): array
    {
        $category = CropCategory::firstOrCreate(
            ['key' => 'fruit'],
            [
                'slug' => 'cay-an-trai',
                'name' => 'Cây ăn trái',
                'sort_order' => 1,
            ]
        );

        $crop = Crop::firstOrCreate(
            ['slug' => 'xoai'],
            [
                'category_id' => $category->id,
                'code' => 'CROP-XOAI-TEST',
                'common_name' => 'Xoài',
                'scientific_name' => 'Mangifera indica',
                'short_description' => 'Cây ăn quả chủ lực Nam Bộ.',
                'publication_status' => 'PUBLISHED',
            ]
        );

        $source = KnowledgeSource::firstOrCreate(
            ['code' => 'src-sofri-general-mango'],
            [
                'title' => 'Quy trình kỹ thuật thâm canh tổng hợp cây xoài Nam Bộ',
                'author_organization' => 'Viện Cây ăn quả miền Nam (SOFRI)',
                'publisher' => 'Cục Trồng trọt — Bộ NN&PTNT',
                'legal_decision_no' => 'Quyết định số 115/QĐ-TT-VPPN',
                'url' => 'https://sofri.org.vn',
                'source_tier' => 'legal_decision',
                'verification_status' => 'verified',
            ]
        );

        $suffix = substr(uniqid(), -6);
        $content = 'Xoài Cát Hòa Lộc thu hoạch lúc 80 - 85 ngày sau nở hoa, cắt chừa cuống 5 - 10 cm.';
        $chunk = AgronomyKnowledgeChunk::create([
            'chunk_code' => 'xoai--gd810-test-' . $suffix,
            'crop_id' => $crop->id,
            'crop_slug' => 'xoai',
            'category_key' => 'fruit',
            'topic_key' => 'harvest_postharvest',
            'region_scope' => 'Nam Bộ',
            'intent_tags' => ['harvest_output'],
            'title' => 'Xoài — Thu hoạch & Sơ chế (Test)',
            'content' => $content,
            'search_text_ascii' => AgronomyKnowledgeChunk::buildSearchTextAscii('Xoài — Thu hoạch', $content, 'xoai', 'harvest_postharvest'),
            'knowledge_source_id' => $source->id,
            'source_section_ref' => 'Mục 7.1, Trang 11',
            'content_hash' => AgronomyKnowledgeChunk::computeContentHash('xoai', 'harvest_postharvest', $content),
            'version' => 1,
            'verification_status' => 'verified',
            'is_active' => true,
            'priority_weight' => 80,
        ]);

        return ['crop' => $crop, 'source' => $source, 'chunk' => $chunk];
    }

    public function test_new_and_reviewed_chunks_default_to_unverified_content(): void
    {
        $admin = $this->createAdminUser();
        $fixture = $this->seedVerifiedChunkFixture();
        $chunk = $fixture['chunk'];

        $this->assertNull($chunk->content_verified_at);
        $this->assertNull($chunk->content_verified_by);
        $this->assertFalse($chunk->isContentVerified());

        // Simulating GĐ8.8b topic-only relabel + Admin verify: reviewed_by is populated,
        // but content_verified_at MUST remain NULL (never treated as original-document verified).
        $service = app(AdminAiKnowledgeService::class);
        $updated = $service->updateChunk($chunk->id, [
            'topic_key' => 'growth_stages',
        ], $admin);

        $v2Id = (int) $updated['chunk']['id'];
        $service->reviewChunk($v2Id, 'verify', 'Duyệt đổi nhãn nhóm', $admin);

        $v2 = AgronomyKnowledgeChunk::query()->findOrFail($v2Id);
        $this->assertSame('verified', $v2->verification_status);
        $this->assertSame($admin->id, $v2->reviewed_by);
        $this->assertNull($v2->content_verified_at);
        $this->assertNull($v2->content_verified_by);
        $this->assertFalse($v2->isContentVerified());
    }

    public function test_update_chunk_preserves_content_verification_on_label_change_and_resets_on_content_edit(): void
    {
        $admin = $this->createAdminUser();
        $fixture = $this->seedVerifiedChunkFixture();
        $chunk = $fixture['chunk'];

        $verifiedAt = now()->subDay()->startOfSecond();
        $chunk->update([
            'content_verified_at' => $verifiedAt,
            'content_verified_by' => $admin->id,
            'content_verified_by_name' => 'KS. Nguyễn Văn A',
            'content_verified_excerpt' => 'Xoài Cát Hòa Lộc thu hoạch từ 80 - 85 ngày sau nở hoa.',
        ]);

        $service = app(AdminAiKnowledgeService::class);

        // 1. Label-only change (topic_key + intent_tags) -> MUST PRESERVE content_verified_*
        $labelOnly = $service->updateChunk($chunk->id, [
            'topic_key' => 'standards_output_safety',
            'intent_tags' => ['harvest_output'],
        ], $admin);

        $labelV2 = AgronomyKnowledgeChunk::query()->findOrFail((int) $labelOnly['chunk']['id']);
        $this->assertTrue($labelV2->isContentVerified());
        $this->assertSame($verifiedAt->toIso8601String(), $labelV2->content_verified_at?->toIso8601String());
        $this->assertSame($admin->id, $labelV2->content_verified_by);
        $this->assertSame('KS. Nguyễn Văn A', $labelV2->content_verified_by_name);
        $this->assertSame('Xoài Cát Hòa Lộc thu hoạch từ 80 - 85 ngày sau nở hoa.', $labelV2->content_verified_excerpt);

        // 2. Content edit on the verified draft -> MUST RESET all 4 content_verified_* columns to NULL
        $contentEdit = $service->updateChunk($labelV2->id, [
            'content' => 'Xoài Cát Hòa Lộc thu hoạch lúc 82 - 88 ngày sau nở hoa, cắt chừa cuống 5 - 10 cm.',
        ], $admin);

        $editedChunk = AgronomyKnowledgeChunk::query()->findOrFail((int) $contentEdit['chunk']['id']);
        $this->assertFalse($editedChunk->isContentVerified());
        $this->assertNull($editedChunk->content_verified_at);
        $this->assertNull($editedChunk->content_verified_by);
        $this->assertNull($editedChunk->content_verified_by_name);
        $this->assertNull($editedChunk->content_verified_excerpt);
    }

    public function test_citation_verifier_applies_strict_all_verified_aggregation_per_source_card(): void
    {
        $source = [
            'id' => 'src-sofri-general-mango',
            'title' => 'Quy trình thâm canh cây xoài Nam Bộ',
            'organization' => 'SOFRI',
            'legalDecisionNo' => 'Quyết định số 115/QĐ-TT-VPPN',
        ];

        $payload = [
            'summary' => 'Thu hoạch xoài Cát Hòa Lộc ở 80 - 85 ngày sau nở hoa [E1] và bón phân hữu cơ 10 - 30 kg/cây [E2].',
            'observedContext' => [],
            'careRecommendations' => [],
            'preventionMeasures' => [],
            'usedEvidenceIds' => ['E1', 'E2'],
            'claimCitations' => [],
        ];

        $makeEvidence = static fn (bool $v1, bool $v2): array => [
            [
                'evidenceId' => 'E1',
                'title' => 'Thu hoạch xoài',
                'content' => 'Xoài Cát Hòa Lộc thu hoạch 80 - 85 ngày sau nở hoa, cắt cuống 5 - 10 cm.',
                'source' => $source,
                'contentVerified' => $v1,
            ],
            [
                'evidenceId' => 'E2',
                'title' => 'Bón phân xoài',
                'content' => 'Bón phân hữu cơ hoai mục 10 - 30 kg/cây sau thu hoạch.',
                'source' => $source,
                'contentVerified' => $v2,
            ],
        ];

        // Case A: BOTH chunks verified -> verified_original
        $allVerified = CitationSupportVerifier::verify($payload, $makeEvidence(true, true), 'tier1_verified');
        $this->assertCount(1, $allVerified['sources']);
        $this->assertSame('verified_original', $allVerified['sources'][0]['contentVerificationStatus']);

        // Case B: 1 verified + 1 unverified sharing same source card -> partially_verified (NOT verified_original!)
        $partial = CitationSupportVerifier::verify($payload, $makeEvidence(true, false), 'tier1_verified');
        $this->assertCount(1, $partial['sources']);
        $this->assertSame('partially_verified', $partial['sources'][0]['contentVerificationStatus']);

        // Case C: NONE verified -> unverified_reference
        $none = CitationSupportVerifier::verify($payload, $makeEvidence(false, false), 'tier1_verified');
        $this->assertCount(1, $none['sources']);
        $this->assertSame('unverified_reference', $none['sources'][0]['contentVerificationStatus']);
    }

    public function test_farming_ai_controller_normalize_sources_whitelists_content_verification_status(): void
    {
        $controller = app(FarmingAiController::class);
        $method = new ReflectionMethod(FarmingAiController::class, 'normalizeSources');
        $method->setAccessible(true);

        $normalized = $method->invoke($controller, [
            [
                'id' => 'src-1',
                'title' => 'Tài liệu 1',
                'organization' => 'SOFRI',
                'evidenceIds' => ['E1'],
                'contentVerificationStatus' => 'verified_original',
            ],
            [
                'id' => 'src-2',
                'title' => 'Tài liệu 2',
                'organization' => 'SOFRI',
                'contentVerificationStatus' => 'invalid_injected_status',
            ],
            [
                'id' => 'src-3',
                'title' => 'Tài liệu cũ không có field',
                'organization' => 'SOFRI',
            ],
        ]);

        $this->assertSame('verified_original', $normalized[0]['contentVerificationStatus']);
        $this->assertArrayNotHasKey('contentVerificationStatus', $normalized[1]);
        $this->assertArrayNotHasKey('contentVerificationStatus', $normalized[2]);
    }

    public function test_response_cache_fingerprint_changes_when_content_verified_at_changes_in_same_second(): void
    {
        $fixture = $this->seedVerifiedChunkFixture();
        $crop = $fixture['crop'];
        $chunk = $fixture['chunk'];

        $beforeVersion = MekaAiResponseCache::resolveChunkVersion($crop);

        // Update content_verified_at directly without changing updated_at (same-second guarantee)
        DB::table('agronomy_knowledge_chunks')
            ->where('id', $chunk->id)
            ->update(['content_verified_at' => now()->toDateTimeString()]);

        $afterVersion = MekaAiResponseCache::resolveChunkVersion($crop);

        $this->assertNotSame($beforeVersion, $afterVersion);
    }
}
