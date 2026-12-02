<?php

namespace Tests\Feature;

use App\Models\AdministrativeUnit;
use App\Models\BuyerDemand;
use App\Models\Crop;
use App\Models\CropCategory;
use App\Models\KnowledgeSource;
use App\Models\ProductionArea;
use App\Models\User;
use App\Services\MekaAi\AgronomyContextHelper;
use Database\Seeders\CropLibrarySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class AdminCropLibraryApiTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $farmer;
    private User $buyer;
    private User $suspendedAdmin;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::create([
            'phone' => '0900000101',
            'email' => 'admin.crops@mekagreen.vn',
            'password' => Hash::make('Password123!'),
            'role' => 'ADMIN',
            'full_name' => 'Quản trị Thư viện',
            'status' => 'ACTIVE',
        ]);

        $this->farmer = User::create([
            'phone' => '0900000102',
            'email' => 'farmer.crops@mekagreen.vn',
            'password' => Hash::make('Password123!'),
            'role' => 'FARMER',
            'full_name' => 'Nông dân Kiểm thử',
            'status' => 'ACTIVE',
        ]);

        $this->buyer = User::create([
            'phone' => '0900000103',
            'email' => 'buyer.crops@mekagreen.vn',
            'password' => Hash::make('Password123!'),
            'role' => 'BUYER',
            'full_name' => 'Thương nhân Kiểm thử',
            'status' => 'ACTIVE',
        ]);

        $this->suspendedAdmin = User::create([
            'phone' => '0900000104',
            'email' => 'suspended.admin@mekagreen.vn',
            'password' => Hash::make('Password123!'),
            'role' => 'ADMIN',
            'full_name' => 'Admin Tạm khóa',
            'status' => 'SUSPENDED',
        ]);
    }

    public function test_non_admin_and_unauthenticated_users_are_blocked_from_admin_crop_endpoints(): void
    {
        $this->seed(CropLibrarySeeder::class);
        $crop = Crop::firstOrFail();

        // Guest -> 401
        $this->getJson('/api/admin/crops')->assertStatus(401);
        $this->postJson('/api/admin/crops', [])->assertStatus(401);
        $this->postJson("/api/admin/crops/{$crop->id}/publish")->assertStatus(401);

        // Farmer -> 403
        $this->actingAs($this->farmer)
            ->getJson('/api/admin/crops')
            ->assertStatus(403);

        $this->actingAs($this->farmer)
            ->postJson('/api/admin/knowledge-sources', [])
            ->assertStatus(403);

        // Buyer -> 403
        $this->actingAs($this->buyer)
            ->getJson('/api/admin/crop-categories')
            ->assertStatus(403);

        $this->actingAs($this->buyer)
            ->postJson("/api/admin/crops/{$crop->id}/publish")
            ->assertStatus(403);

        // Suspended Admin -> 403
        $this->actingAs($this->suspendedAdmin)
            ->getJson('/api/admin/crops')
            ->assertStatus(403);
    }

    public function test_crop_library_seeder_seeds_three_verified_source_backed_crops_immediately_readable(): void
    {
        $this->seed(CropLibrarySeeder::class);
        $this->seed(CropLibrarySeeder::class); // idempotent second run

        $this->assertEquals(6, CropCategory::count());
        $this->assertEquals(6, KnowledgeSource::count());
        $this->assertEquals(3, Crop::count());

        // Guest immediately sees Xoài, Sầu riêng, Lúa nước without waiting for manual Admin approval
        $this->getJson('/api/crops')
            ->assertStatus(200)
            ->assertJsonCount(3, 'data')
            ->assertJsonFragment(['slug' => 'xoai'])
            ->assertJsonFragment(['slug' => 'sau-rieng'])
            ->assertJsonFragment(['slug' => 'lua-nuoc']);

        // Each seeded crop has verified growth stages and official sources
        $this->getJson('/api/crops/xoai')
            ->assertStatus(200)
            ->assertJsonCount(5, 'data.growth_stages')
            ->assertJsonCount(3, 'data.sources');

        $this->getJson('/api/crops/sau-rieng')
            ->assertStatus(200)
            ->assertJsonCount(4, 'data.growth_stages')
            ->assertJsonCount(2, 'data.sources')
            ->assertJsonFragment(['legal_decision_no' => 'Quyết định số 116/QĐ-TT-VPPN ngày 20/03/2023']);

        $this->getJson('/api/crops/lua-nuoc')
            ->assertStatus(200)
            ->assertJsonCount(4, 'data.growth_stages')
            ->assertJsonCount(1, 'data.sources')
            ->assertJsonFragment(['legal_decision_no' => 'Quyết định số 145/QĐ-TT-CLT ngày 27/03/2024']);
    }

    public function test_simplified_admin_publish_enforces_content_source_and_explicit_confirmation_with_auto_audit(): void
    {
        $this->seed(CropLibrarySeeder::class);
        $fruitCategory = CropCategory::where('key', 'fruit')->firstOrFail();

        // 1. Admin creates a verified knowledge source
        $sourceRes = $this->actingAs($this->admin)->postJson('/api/admin/knowledge-sources', [
            'code' => 'src-sofri-test-buoi',
            'title' => 'Quy trình canh tác Bưởi da xanh vùng ĐBSCL (Kiểm thử)',
            'author_organization' => 'Viện Cây ăn quả miền Nam (SOFRI)',
            'publisher' => 'Cục Trồng trọt',
            'legal_decision_no' => 'QĐ-TEST-2026',
            'url' => 'https://sofri.org.vn/tai-lieu-buoi-da-xanh',
            'scope' => 'SOUTHERN_VIETNAM_ONLY',
            'supported_topics' => ['Lên liếp thoát nước', 'Tỉa cành tạo tán'],
        ]);
        $sourceRes->assertStatus(201);
        $sourceId = (int) $sourceRes->json('data.id');

        // 2. Trying to publish immediately WITHOUT agronomy content -> 422
        $this->actingAs($this->admin)->postJson('/api/admin/crops', [
            'common_name' => 'Bưởi da xanh',
            'category_id' => $fruitCategory->id,
            'short_description' => 'Cây ăn trái có múi trồng phổ biến tại Bến Tre và Tiền Giang.',
            'source_ids' => [$sourceId],
            'is_public' => true,
            'source_verified_confirmed' => true,
        ])->assertStatus(422);

        // 3. Trying to publish WITH content & source BUT WITHOUT explicit Admin source-check confirmation -> 422
        // Proves attaching a source alone is NOT treated as verified knowledge!
        $this->actingAs($this->admin)->postJson('/api/admin/crops', [
            'common_name' => 'Bưởi da xanh',
            'category_id' => $fruitCategory->id,
            'short_description' => 'Cây ăn trái có múi trồng phổ biến tại Bến Tre và Tiền Giang.',
            'soil_requirements' => 'Đất phù sa tơi xốp, thoát nước tốt.',
            'source_ids' => [$sourceId],
            'is_public' => true,
            'source_verified_confirmed' => false,
        ])->assertStatus(422);

        // 4. Saving as draft (`is_public = false`) succeeds and stays hidden from Guest
        $draftRes = $this->actingAs($this->admin)->postJson('/api/admin/crops', [
            'common_name' => 'Bưởi da xanh',
            'category_id' => $fruitCategory->id,
            'short_description' => 'Cây ăn trái có múi trồng phổ biến tại Bến Tre và Tiền Giang.',
            'soil_requirements' => 'Đất phù sa tơi xốp, thoát nước tốt.',
            'source_ids' => [$sourceId],
            'is_public' => false,
        ]);
        $draftRes->assertStatus(201)->assertJsonPath('data.is_public', false);
        $cropId = (int) $draftRes->json('data.id');
        $this->getJson('/api/crops/buoi-da-xanh')->assertStatus(404);

        // 5. Trying to publish draft via /publish WITHOUT confirmation -> 422
        $this->actingAs($this->admin)
            ->postJson("/api/admin/crops/{$cropId}/publish", [
                'source_verified_confirmed' => false,
            ])
            ->assertStatus(422);

        // 6. Publishing in 1 step WITH confirmation -> auto-stamps reviewer & approval metadata from acting Admin
        $publishRes = $this->actingAs($this->admin)
            ->postJson("/api/admin/crops/{$cropId}/publish", [
                'source_verified_confirmed' => true,
                'publication_notes' => 'Đã kiểm tra đúng tài liệu nguồn.',
            ]);

        $publishRes->assertStatus(200)
            ->assertJsonPath('data.is_public', true)
            ->assertJsonPath('data.authoring_status', 'verified')
            ->assertJsonPath('data.reviewed_by', $this->admin->full_name)
            ->assertJsonPath('data.publication_approved_by', $this->admin->id);

        $this->assertNotNull($publishRes->json('data.reviewed_at'));
        $this->assertNotNull($publishRes->json('data.publication_approved_at'));

        // Guest immediately sees it
        $this->getJson('/api/crops/buoi-da-xanh')
            ->assertStatus(200)
            ->assertJsonPath('data.common_name', 'Bưởi da xanh');

        // Map options immediately include it
        $this->getJson('/api/public/map/options')
            ->assertStatus(200)
            ->assertJsonFragment(['slug' => 'buoi-da-xanh']);

        // 7. Hiding removes from public view cleanly
        $this->actingAs($this->admin)
            ->postJson("/api/admin/crops/{$cropId}/unpublish")
            ->assertStatus(200)
            ->assertJsonPath('data.is_public', false);

        $this->getJson('/api/crops/buoi-da-xanh')->assertStatus(404);
    }

    public function test_farmer_and_buyer_custom_durian_matching_behavior_and_diacritic_boundary(): void
    {
        $province = AdministrativeUnit::create([
            'code' => '82',
            'name' => 'Tỉnh Đồng Tháp',
            'level' => 'PROVINCE',
            'parent_code' => null,
            'is_active' => true,
        ]);
        $commune = AdministrativeUnit::create([
            'code' => '82001',
            'name' => 'Xã Mỹ Xương',
            'level' => 'COMMUNE',
            'parent_code' => $province->code,
            'is_active' => true,
        ]);
        $area = ProductionArea::create([
            'farmer_id' => $this->farmer->id,
            'name' => 'Vườn Sầu riêng Mỹ Xương',
            'commune_code' => $commune->code,
            'area_value' => 2.0,
            'area_unit' => 'ha',
            'status' => 'ACTIVE',
            'is_stats_public' => true,
        ]);

        // 1. Farmer creates a CUSTOM Sầu riêng season (`crop_id = null`)
        $seasonRes = $this->actingAs($this->farmer)->postJson('/api/farmer/seasons', [
            'production_area_id' => $area->id,
            'crop_id' => null,
            'season_name' => 'Vụ Sầu riêng Ri6 2026',
            'crop_name' => 'Sầu riêng',
            'variety' => 'Ri6',
            'category' => 'fruit',
            'start_date' => '2026-10-01',
            'expected_harvest_start' => '2026-12-15',
            'expected_harvest_end' => '2027-01-15',
            'expected_yield_kg' => 5000,
            'status' => 'ACTIVE',
            'is_stats_public' => true,
        ]);
        $seasonRes->assertStatus(201)->assertJsonPath('data.crop_id', null);
        $seasonId = (int) $seasonRes->json('data.id');

        // 2. Buyer creates a CUSTOM Sầu riêng demand with different casing & extra spaces
        $demandExactRes = $this->actingAs($this->buyer)->postJson('/api/buyer/demands', [
            'title' => 'Thu mua Sầu riêng Ri6 tại Đồng Tháp',
            'crop_id' => null,
            'crop_name' => '  sầu   riêng  ',
            'category' => 'fruit',
            'variety' => 'Ri6',
            'required_quantity_kg' => 4500,
            'needed_from_date' => '2026-12-10',
            'needed_to_date' => '2027-01-20',
            'province_code' => $province->code,
        ]);
        $demandExactRes->assertStatus(201);
        $demandExactId = (int) $demandExactRes->json('data.id');

        // 3. Buyer creates another CUSTOM demand WITHOUT Vietnamese diacritics ("Sau rieng")
        $demandNoAccentRes = $this->actingAs($this->buyer)->postJson('/api/buyer/demands', [
            'title' => 'Thu mua Sau rieng khong dau',
            'crop_id' => null,
            'crop_name' => 'Sau rieng',
            'category' => 'fruit',
            'variety' => 'Ri6',
            'required_quantity_kg' => 4000,
            'needed_from_date' => '2026-12-10',
            'needed_to_date' => '2027-01-20',
            'province_code' => $province->code,
        ]);
        $demandNoAccentRes->assertStatus(201);
        $demandNoAccentId = (int) $demandNoAccentRes->json('data.id');

        // Approve both demands so OutputMatchingService evaluates them
        BuyerDemand::whereIn('id', [$demandExactId, $demandNoAccentId])->update([
            'moderation_status' => BuyerDemand::MODERATION_APPROVED,
            'published_at' => now(),
        ]);

        // 4. Verify OutputMatchingService result for Farmer
        $matchRes = $this->actingAs($this->farmer)
            ->getJson("/api/farmer/output-matches?crop_season_id={$seasonId}");

        $matchRes->assertStatus(200);
        $matches = $matchRes->json('data');

        // Accented CUSTOM ("Sầu riêng" vs "  sầu   riêng  ") MATCHES accurately with high score (95/100)
        $matchedIds = array_map(fn (array $m) => (int) $m['buyer_demand']['id'], $matches);
        $this->assertContains($demandExactId, $matchedIds);
        $exactMatch = collect($matches)->firstWhere('buyer_demand.id', $demandExactId);
        $this->assertSame(40, $exactMatch['score_breakdown']['crop']); // 35 exact crop + 5 matching variety
        $this->assertSame('HIGH', $exactMatch['match_level']);

        // Verified limitation: diacritic mismatch ("Sầu riêng" vs "Sau rieng") does NOT match currently
        $this->assertNotContains($demandNoAccentId, $matchedIds);
    }

    public function test_meka_ai_grounding_syncs_published_mysql_crops_and_excludes_drafts(): void
    {
        $this->seed(CropLibrarySeeder::class);
        $fruitCategory = CropCategory::where('key', 'fruit')->firstOrFail();

        // 1. Seeded published crop ("Xoài") is immediately grounded in Meka AI context with stages & official sources
        $mangoGrounding = AgronomyContextHelper::buildVerifiedCropGrounding('Xoài', 'Phòng bệnh thán thư khi xoài ra hoa');
        $this->assertStringContainsString('Hồ sơ cây trồng đã thẩm định trong Thư viện MEKAGREEN (Xoài', $mangoGrounding);
        $this->assertStringContainsString('Bệnh thán thư trên xoài', $mangoGrounding);
        $this->assertStringContainsString('115/QĐ-TT-VPPN', $mangoGrounding);

        // 2. Draft (unpublished) crop created by Admin MUST NOT leak into Meka AI grounding
        $draftCrop = Crop::create([
            'code' => 'crop-mit-thai-nhap-thu',
            'category_id' => $fruitCategory->id,
            'slug' => 'mit-thai-nhap-thu',
            'common_name' => 'Mít Thái',
            'short_description' => 'Mô tả bản nháp nội bộ chưa thẩm định.',
            'soil_requirements' => 'Đất thử nghiệm chưa duyệt.',
            'is_public' => false,
            'authoring_status' => 'draft',
        ]);

        $draftGrounding = AgronomyContextHelper::buildVerifiedCropGrounding('Mít Thái', 'Cách trồng Mít Thái');
        $this->assertStringNotContainsString('Mô tả bản nháp nội bộ chưa thẩm định', $draftGrounding);
        $this->assertStringNotContainsString('Hồ sơ cây trồng đã thẩm định trong Thư viện MEKAGREEN (Mít Thái', $draftGrounding);

        // 3. Once published by Admin, the newly published MySQL crop immediately grounds Meka AI
        $draftCrop->update([
            'is_public' => true,
            'authoring_status' => 'verified',
            'reviewed_by' => $this->admin->full_name,
            'reviewed_at' => now(),
            'publication_approved_by' => $this->admin->id,
            'publication_approved_at' => now(),
        ]);

        $publishedGrounding = AgronomyContextHelper::buildVerifiedCropGrounding('Mít Thái', 'Cách trồng Mít Thái');
        $this->assertStringContainsString('Hồ sơ cây trồng đã thẩm định trong Thư viện MEKAGREEN (Mít Thái', $publishedGrounding);
        $this->assertStringContainsString('Đất thử nghiệm chưa duyệt.', $publishedGrounding);
    }

    public function test_admin_can_update_knowledge_source_and_non_admins_are_blocked(): void
    {
        $this->seed(CropLibrarySeeder::class);
        $source = KnowledgeSource::where('code', 'src-mard-durian-362')->firstOrFail();

        // Guest -> 401; Farmer/Buyer -> 403
        $this->putJson("/api/admin/knowledge-sources/{$source->id}", [
            'title' => 'Tiêu đề cập nhật trái phép',
        ])->assertStatus(401);

        $this->actingAs($this->farmer)
            ->putJson("/api/admin/knowledge-sources/{$source->id}", [
                'title' => 'Tiêu đề cập nhật trái phép',
            ])
            ->assertStatus(403);

        $this->actingAs($this->buyer)
            ->putJson("/api/admin/knowledge-sources/{$source->id}", [
                'title' => 'Tiêu đề cập nhật trái phép',
            ])
            ->assertStatus(403);

        // Invalid URL -> 422
        $this->actingAs($this->admin)
            ->putJson("/api/admin/knowledge-sources/{$source->id}", [
                'url' => 'not-a-valid-url',
            ])
            ->assertStatus(422);

        // Non-existent source -> 404
        $this->actingAs($this->admin)
            ->putJson('/api/admin/knowledge-sources/999999', [
                'title' => 'Nguồn không tồn tại',
            ])
            ->assertStatus(404);

        // Valid Admin update persists & reflects on public crop detail endpoint
        $newUrl = 'https://chicucttbvtvhcm.gov.vn/trong-trot/quyet-dinh-ban-hanh-quy-trinh-tam-thoi-ky-thuat-cat-tia-hoa-qua-va-thu-hoach-sau-rieng-1601.html';
        $res = $this->actingAs($this->admin)
            ->putJson("/api/admin/knowledge-sources/{$source->id}", [
                'title' => 'Quy trình tạm thời kỹ thuật cắt tỉa hoa, quả và thu hoạch sầu riêng (Cập nhật)',
                'author_organization' => $source->author_organization,
                'publisher' => $source->publisher,
                'legal_decision_no' => 'Quyết định số 362/QĐ-TT-CCN ngày 09/10/2023',
                'url' => $newUrl,
                'accessed_at' => '2026-12-01',
            ]);

        $res->assertStatus(200)
            ->assertJsonPath('data.url', $newUrl)
            ->assertJsonPath('data.title', 'Quy trình tạm thời kỹ thuật cắt tỉa hoa, quả và thu hoạch sầu riêng (Cập nhật)');

        $this->getJson('/api/crops/sau-rieng')
            ->assertStatus(200)
            ->assertJsonFragment(['url' => $newUrl]);
    }
}
