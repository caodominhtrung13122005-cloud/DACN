<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\AgronomyKnowledgeChunk;
use App\Models\Crop;
use App\Models\KnowledgeSource;
use App\Models\User;
use App\Services\MekaAi\MekaAiUsageTracker;
use App\Services\MekaAi\MekaRagRetriever;
use Database\Seeders\BaselineChunksBootstrapSeeder;
use Database\Seeders\CropLibrarySeeder;
use Database\Seeders\SouthernPriorityCropsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

/**
 * GĐ8.2 Admin AI Knowledge Center Feature Test Suite:
 * - RBAC: Guest 401, Farmer/Buyer 403, Suspended Admin 403, Active Admin 200
 * - Dashboard real MySQL stats (0 fake data)
 * - Source Management & Provenance Gate (blocks verify when incomplete)
 * - Chunk CRUD, Exact content_hash dedup, Jaccard near-duplicate warning, never auto-verified
 * - Non-destructive versioning on editing `verified` chunk + auto-archiving parent on v2 verify + Restore
 * - Strict retrieval isolation: draft/source_checked/archived chunks NEVER enter MekaRagRetriever::retrieve()
 * - 0-quota RAG Dry-Run Inspector: uses MekaRagRetriever directly, 0 Gemini calls, 0 usage counter increments
 */
class AdminAiKnowledgeApiTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $suspendedAdmin;
    private User $farmer;
    private User $buyer;

    protected function setUp(): void
    {
        parent::setUp();
        Cache::flush();

        $this->admin = User::create([
            'phone' => '0908880001',
            'email' => 'admin.aik@mekagreen.local',
            'password' => Hash::make('Password123!'),
            'role' => 'ADMIN',
            'full_name' => 'Quản trị Tri thức AI',
            'status' => 'ACTIVE',
        ]);

        $this->suspendedAdmin = User::create([
            'phone' => '0908880002',
            'email' => 'suspended.aik@mekagreen.local',
            'password' => Hash::make('Password123!'),
            'role' => 'ADMIN',
            'full_name' => 'Admin Tạm khóa',
            'status' => 'SUSPENDED',
        ]);

        $this->farmer = User::create([
            'phone' => '0908880003',
            'email' => 'farmer.aik@mekagreen.local',
            'password' => Hash::make('Password123!'),
            'role' => 'FARMER',
            'full_name' => 'Nông dân Kiểm thử',
            'status' => 'ACTIVE',
        ]);

        $this->buyer = User::create([
            'phone' => '0908880004',
            'email' => 'buyer.aik@mekagreen.local',
            'password' => Hash::make('Password123!'),
            'role' => 'BUYER',
            'full_name' => 'Thương nhân Kiểm thử',
            'status' => 'ACTIVE',
        ]);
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

    public function test_rbac_blocks_guest_farmer_buyer_and_suspended_admin_on_all_ai_knowledge_endpoints(): void
    {
        $endpoints = [
            ['GET', '/api/admin/ai-knowledge/dashboard', []],
            ['GET', '/api/admin/ai-knowledge/sources', []],
            ['GET', '/api/admin/ai-knowledge/chunks', []],
            ['POST', '/api/admin/ai-knowledge/chunks', ['crop_slug' => 'xoai', 'topic_key' => 'soil_land_prep', 'title' => 'Test title', 'content' => 'Nội dung test đủ 20 ký tự cho kiểm thử.']],
            ['POST', '/api/admin/ai-knowledge/dry-run', ['question' => 'Ngưỡng mặn bưởi da xanh?']],
        ];

        foreach ($endpoints as [$method, $uri, $payload]) {
            $this->json($method, $uri, $payload)->assertStatus(401);
            $this->actingAs($this->farmer)->json($method, $uri, $payload)->assertStatus(403);
            $this->actingAs($this->buyer)->json($method, $uri, $payload)->assertStatus(403);
            $this->actingAs($this->suspendedAdmin)->json($method, $uri, $payload)->assertStatus(403);
        }
    }

    public function test_dashboard_and_source_management_return_real_mysql_counts_and_enforce_provenance_audit(): void
    {
        $this->seedBaselineRag();

        $dash = $this->actingAs($this->admin)->getJson('/api/admin/ai-knowledge/dashboard');
        $dash->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.sources.total', KnowledgeSource::count())
            ->assertJsonPath('data.chunks.total', AgronomyKnowledgeChunk::count())
            ->assertJsonPath('data.chunks.verified_active', AgronomyKnowledgeChunk::verifiedActive()->count());

        $this->assertCount(12, $dash->json('data.by_topic'));

        // List & search sources (SQL LIKE wildcard safe)
        $list = $this->actingAs($this->admin)->getJson('/api/admin/ai-knowledge/sources?q=SOFRI&verification_status=verified');
        $list->assertStatus(200)->assertJsonPath('success', true);
        $this->assertGreaterThan(0, $list->json('meta.total'));

        // Source detail
        $firstSource = KnowledgeSource::firstOrFail();
        $this->actingAs($this->admin)
            ->getJson("/api/admin/ai-knowledge/sources/{$firstSource->id}")
            ->assertStatus(200)
            ->assertJsonPath('data.id', $firstSource->id)
            ->assertJsonPath('data.passes_provenance_audit', true);

        // Incomplete draft source MUST be rejected when Admin tries to verify it
        $incompleteSource = KnowledgeSource::create([
            'code' => 'src-incomplete-test',
            'title' => 'Tài liệu thiếu URL và QĐ',
            'author_organization' => 'Đơn vị nháp',
            'publisher' => 'Đơn vị nháp',
            'url' => null,
            'legal_decision_no' => null,
        ]);

        $this->actingAs($this->admin)
            ->postJson("/api/admin/ai-knowledge/sources/{$incompleteSource->id}/review", [
                'action' => 'verify',
                'reason' => 'Thử duyệt nguồn thiếu xuất xứ',
            ])
            ->assertStatus(422);

        $incompleteSource->refresh();
        $this->assertSame('draft', $incompleteSource->verification_status);

        // Valid draft source with URL passes verify and can then be archived with reason
        $validDraftSource = KnowledgeSource::create([
            'code' => 'src-valid-draft-test',
            'title' => 'Hướng dẫn kỹ thuật canh tác thực nghiệm',
            'author_organization' => 'Viện Cây ăn quả miền Nam (SOFRI)',
            'publisher' => 'SOFRI',
            'url' => 'https://sofri.org.vn/tai-lieu-test',
        ]);

        $this->actingAs($this->admin)
            ->postJson("/api/admin/ai-knowledge/sources/{$validDraftSource->id}/review", [
                'action' => 'verify',
                'reason' => 'Đã đối chiếu trang chính thức SOFRI.',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.verification_status', 'verified');

        $this->actingAs($this->admin)
            ->postJson("/api/admin/ai-knowledge/sources/{$validDraftSource->id}/review", [
                'action' => 'archive',
                'reason' => 'Thay thế bằng phiên bản mới hơn.',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.verification_status', 'archived');
    }

    public function test_chunk_crud_exact_dedup_near_duplicate_warning_and_unverified_retrieval_isolation(): void
    {
        $this->seedBaselineRag();
        $verifiedSource = KnowledgeSource::where('code', 'src-sofri-buoi-da-xanh')->firstOrFail();

        $uniqueMarker = 'KYTHUAT_DOC_QUYEN_GD82_TEST_9981';
        $content = "Hướng dẫn bổ sung cho vườn bưởi da xanh ở vùng phù sa cổ: {$uniqueMarker} cần theo dõi ẩm độ đất và thoát nước mương liếp liên tục trong mùa mưa lớn.";

        // 1. Create chunk -> strictly starts as `draft`, NEVER auto-verified!
        $createRes = $this->actingAs($this->admin)->postJson('/api/admin/ai-knowledge/chunks', [
            'crop_slug' => 'buoi-da-xanh',
            'topic_key' => 'soil_land_prep',
            'title' => 'Bưởi da xanh — Kiểm thử tạo mới chunk GĐ8.2',
            'content' => $content,
            'knowledge_source_id' => $verifiedSource->id,
            'source_section_ref' => 'Mục thử nghiệm',
            'priority_weight' => 99,
        ]);

        $createRes->assertStatus(201)
            ->assertJsonPath('data.verification_status', 'draft')
            ->assertJsonPath('data.version', 1)
            ->assertJsonPath('data.is_retrieval_eligible', false);

        $chunkId = (int) $createRes->json('data.id');

        // 2. Draft chunk MUST NOT leak into live MekaRagRetriever::retrieve()
        $ragWhileDraft = MekaRagRetriever::retrieve('Bưởi da xanh', "Kỹ thuật đất trồng {$uniqueMarker} cho bưởi da xanh?");
        $this->assertStringNotContainsString($uniqueMarker, $ragWhileDraft['groundingText']);

        // 3. Exact duplicate content_hash MUST be blocked with 422
        $this->actingAs($this->admin)->postJson('/api/admin/ai-knowledge/chunks', [
            'crop_slug' => 'buoi-da-xanh',
            'topic_key' => 'soil_land_prep',
            'title' => 'Tiêu đề khác nhưng nội dung trùng hệt',
            'content' => $content,
            'knowledge_source_id' => $verifiedSource->id,
        ])->assertStatus(422);

        // 4. Near-duplicate check (Jaccard >= 0.82) flags warning cleanly
        $nearContent = "Hướng dẫn bổ sung cho vườn bưởi da xanh ở vùng phù sa cổ: {$uniqueMarker} cần theo dõi ẩm độ đất và thoát nước mương liếp liên tục trong mùa mưa.";
        $dupRes = $this->actingAs($this->admin)->postJson('/api/admin/ai-knowledge/chunks/check-duplicates', [
            'crop_slug' => 'buoi-da-xanh',
            'topic_key' => 'soil_land_prep',
            'content' => $nearContent,
        ]);
        $dupRes->assertStatus(200)
            ->assertJsonPath('data.exact_duplicate', null);
        $this->assertNotEmpty($dupRes->json('data.near_duplicates'));
        $this->assertGreaterThanOrEqual(0.82, $dupRes->json('data.near_duplicates.0.similarity'));

        // 5. Move draft -> source_checked: STILL excluded from MekaRagRetriever!
        $this->actingAs($this->admin)
            ->postJson("/api/admin/ai-knowledge/chunks/{$chunkId}/review", [
                'action' => 'mark_source_checked',
                'reason' => 'Đã đối chiếu nguồn SOFRI.',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.verification_status', 'source_checked')
            ->assertJsonPath('data.is_retrieval_eligible', false);

        $ragWhileChecked = MekaRagRetriever::retrieve('Bưởi da xanh', "Kỹ thuật đất trồng {$uniqueMarker} cho bưởi da xanh?");
        $this->assertStringNotContainsString($uniqueMarker, $ragWhileChecked['groundingText']);

        // 6. Verify chunk -> NOW enters MekaRagRetriever!
        $this->actingAs($this->admin)
            ->postJson("/api/admin/ai-knowledge/chunks/{$chunkId}/review", [
                'action' => 'verify',
                'reason' => 'Đạt yêu cầu kiểm duyệt.',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.verification_status', 'verified')
            ->assertJsonPath('data.is_retrieval_eligible', true);

        $ragAfterVerify = MekaRagRetriever::retrieve('Bưởi da xanh', "Kỹ thuật đất trồng {$uniqueMarker} cho bưởi da xanh?");
        $this->assertStringContainsString($uniqueMarker, $ragAfterVerify['groundingText']);
    }

    public function test_non_destructive_versioning_supersede_on_verify_and_restore_history(): void
    {
        $this->seedBaselineRag();

        $v1 = AgronomyKnowledgeChunk::where('chunk_code', 'xoai--soil-land-prep')->firstOrFail();
        $v1OriginalContent = $v1->content;
        $this->assertSame('verified', $v1->verification_status);
        $this->assertSame(1, $v1->version);

        // 1. Editing verified v1 MUST NOT overwrite v1; it forks draft v2 with parent_chunk_id = v1.id
        $editRes = $this->actingAs($this->admin)->putJson("/api/admin/ai-knowledge/chunks/{$v1->id}", [
            'title' => $v1->title,
            'content' => $v1OriginalContent . ' Cập nhật bổ sung quản lý thoát nước mùa lũ GĐ8.2.',
        ]);

        $editRes->assertStatus(200)
            ->assertJsonPath('created_new_version', true)
            ->assertJsonPath('data.version', 2)
            ->assertJsonPath('data.verification_status', 'draft')
            ->assertJsonPath('data.parent_chunk_id', $v1->id);

        $v2Id = (int) $editRes->json('data.id');

        // v1 remains live & verified untouched while v2 is draft
        $v1->refresh();
        $this->assertSame('verified', $v1->verification_status);
        $this->assertSame($v1OriginalContent, $v1->content);

        // 2. Verifying v2 automatically archives superseded v1
        $this->actingAs($this->admin)
            ->postJson("/api/admin/ai-knowledge/chunks/{$v2Id}/review", [
                'action' => 'verify',
                'reason' => 'Duyệt phiên bản v2.',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.verification_status', 'verified');

        $v1->refresh();
        $this->assertSame('archived', $v1->verification_status);
        $this->assertFalse($v1->is_active);
        $this->assertNotNull($v1->archived_at);

        // 3. Version history endpoint exposes both v2 and v1 with before/after content
        $versionsRes = $this->actingAs($this->admin)->getJson("/api/admin/ai-knowledge/chunks/{$v2Id}/versions");
        $versionsRes->assertStatus(200)
            ->assertJsonPath('data.total_versions', 2)
            ->assertJsonPath('data.versions.0.version', 2)
            ->assertJsonPath('data.versions.1.version', 1);
        $this->assertSame($v1OriginalContent, $versionsRes->json('data.versions.0.previous_content'));

        // 4. Restoring archived v1 creates new draft v3 (never overwrites v2 directly!)
        $restoreRes = $this->actingAs($this->admin)->postJson("/api/admin/ai-knowledge/chunks/{$v1->id}/restore", [
            'reason' => 'Khôi phục nội dung chuẩn v1 để rà soát lại.',
        ]);
        $restoreRes->assertStatus(201)
            ->assertJsonPath('data.version', 3)
            ->assertJsonPath('data.verification_status', 'draft')
            ->assertJsonPath('data.content', $v1OriginalContent);
    }

    public function test_dry_run_inspector_uses_rag_v2_directly_with_zero_gemini_calls_and_zero_usage_increment(): void
    {
        $this->seedBaselineRag();

        $usageBefore = MekaAiUsageTracker::getDailySummary('gemini-3.5-flash');

        // Case 1: Verified agronomy query
        $res = $this->actingAs($this->admin)->postJson('/api/admin/ai-knowledge/dry-run', [
            'question' => 'Ngưỡng độ mặn nước tưới khuyến cáo của bưởi da xanh là bao nhiêu?',
            'max_chunks' => 4,
        ]);

        $res->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.routing.domain', 'agronomy')
            ->assertJsonPath('data.routing.rag_requested', true)
            ->assertJsonPath('data.routing.rag_retrieved', true)
            ->assertJsonPath('data.routing.coverage_tier', 'tier1_verified')
            ->assertJsonPath('data.routing.matched_crop_slug', 'buoi-da-xanh')
            ->assertJsonPath('data.empty_reason', null);

        $this->assertLessThanOrEqual(4, count($res->json('data.chunks')));
        $this->assertGreaterThan(0, count($res->json('data.chunks')));
        $this->assertNotContains('src-naec-plant-protection', array_column($res->json('data.sources'), 'id'));

        // Case 2: Non-agronomy query returns clear empty_reason & 0 chunks
        $generalRes = $this->actingAs($this->admin)->postJson('/api/admin/ai-knowledge/dry-run', [
            'question' => 'React là gì?',
            'crop_slug' => 'buoi-da-xanh',
        ]);
        $generalRes->assertStatus(200)
            ->assertJsonPath('data.routing.domain', 'general')
            ->assertJsonPath('data.routing.rag_retrieved', false)
            ->assertJsonCount(0, 'data.chunks');
        $this->assertNotEmpty($generalRes->json('data.empty_reason'));

        // Verify ZERO Gemini usage tracker increment & ZERO ai_conversations created!
        $usageAfter = MekaAiUsageTracker::getDailySummary('gemini-3.5-flash');
        $this->assertSame($usageBefore['outbound_attempts'], $usageAfter['outbound_attempts']);
        $this->assertSame($usageBefore['cache_hit'], $usageAfter['cache_hit']);
        $this->assertDatabaseCount('ai_conversations', 0);
    }
}
