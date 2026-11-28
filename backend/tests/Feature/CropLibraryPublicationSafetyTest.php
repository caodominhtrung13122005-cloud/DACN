<?php

namespace Tests\Feature;

use App\Models\Crop;
use App\Models\CropCategory;
use App\Models\CropGrowthStage;
use App\Models\KnowledgeSource;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class CropLibraryPublicationSafetyTest extends TestCase
{
    private CropCategory $fruitCategory;
    private CropCategory $foodCategory;
    private User $ownerUser;
    private KnowledgeSource $mangoSource;

    protected function setUp(): void
    {
        parent::setUp();

        // Run isolated schema migrations for test suite
        $this->setUpSchema();
        $this->seedFixtureData();
    }

    private function setUpSchema(): void
    {
        // 1. Users table (needed for publication_approved_by FK)
        if (! Schema::hasTable('users')) {
            Schema::create('users', function (Blueprint $table) {
                $table->id();
                $table->string('phone', 20)->unique();
                $table->string('email', 150)->nullable()->unique();
                $table->string('password', 255);
                $table->string('role', 20)->default('FARMER');
                $table->string('account_type', 20)->nullable();
                $table->string('full_name', 100);
                $table->string('status', 20)->default('ACTIVE');
                $table->rememberToken();
                $table->timestamps();
            });
        }

        // 2. Crop Categories
        if (! Schema::hasTable('crop_categories')) {
            Schema::create('crop_categories', function (Blueprint $table) {
                $table->id();
                $table->string('key', 50)->unique();
                $table->string('name', 100);
                $table->string('slug', 100)->unique();
                $table->text('description')->nullable();
                $table->string('icon_name', 50)->nullable();
                $table->unsignedSmallInteger('display_order')->default(0);
                $table->timestamps();
            });
        }

        // 3. Knowledge Sources
        if (! Schema::hasTable('knowledge_sources')) {
            Schema::create('knowledge_sources', function (Blueprint $table) {
                $table->id();
                $table->string('code', 50)->unique();
                $table->string('title', 255);
                $table->string('author_organization', 200);
                $table->string('publisher', 200);
                $table->string('legal_decision_no', 100)->nullable();
                $table->string('url', 255)->nullable();
                $table->date('accessed_at')->nullable();
                $table->string('scope', 150)->default('SOUTHERN_VIETNAM_ONLY');
                $table->json('supported_topics')->nullable();
                $table->json('unsupported_topics')->nullable();
                $table->timestamps();
            });
        }

        // 4. Crops Table
        if (! Schema::hasTable('crops')) {
            Schema::create('crops', function (Blueprint $table) {
                $table->id();
                $table->string('code', 50)->unique();
                $table->string('slug', 100)->unique();
                $table->string('common_name', 150);
                $table->string('scientific_name', 150)->nullable();
                $table->foreignId('category_id')->constrained('crop_categories')->onDelete('restrict');
                $table->text('short_description');
                $table->text('soil_requirements')->nullable();
                $table->text('climate_requirements')->nullable();
                $table->string('regional_suitability', 255)->default('Nam Bộ');
                $table->string('authoring_status', 30)->default('draft');
                $table->string('reviewed_by', 150)->nullable();
                $table->timestamp('reviewed_at')->nullable();
                $table->string('reviewer_organization', 200)->nullable();
                $table->boolean('is_public')->default(false);
                $table->foreignId('publication_approved_by')->nullable()->constrained('users')->onDelete('set null');
                $table->timestamp('publication_approved_at')->nullable();
                $table->text('publication_notes')->nullable();
                $table->timestamps();
            });
        }

        // 5. Crop Growth Stages
        if (! Schema::hasTable('crop_growth_stages')) {
            Schema::create('crop_growth_stages', function (Blueprint $table) {
                $table->id();
                $table->foreignId('crop_id')->constrained('crops')->onDelete('cascade');
                $table->string('stage_code', 50);
                $table->string('stage_name', 100);
                $table->unsignedSmallInteger('order_index')->default(0);
                $table->string('approximate_duration_days', 50)->nullable();
                $table->text('description')->nullable();
                $table->json('key_care_tasks')->nullable();
                $table->json('sensitive_issues')->nullable();
                $table->timestamps();
            });
        }

        // 6. Crop Knowledge Sources (Pivot)
        if (! Schema::hasTable('crop_knowledge_sources')) {
            Schema::create('crop_knowledge_sources', function (Blueprint $table) {
                $table->id();
                $table->foreignId('crop_id')->constrained('crops')->onDelete('cascade');
                $table->foreignId('knowledge_source_id')->constrained('knowledge_sources')->onDelete('cascade');
                $table->timestamps();
                $table->unique(['crop_id', 'knowledge_source_id'], 'uq_crop_knowledge_source');
            });
        }
    }

    private function seedFixtureData(): void
    {
        // Clean existing test records
        DB::table('crop_knowledge_sources')->delete();
        DB::table('crop_growth_stages')->delete();
        DB::table('crops')->delete();
        DB::table('knowledge_sources')->delete();
        DB::table('crop_categories')->delete();
        DB::table('users')->delete();

        // 1. Create Human Owner User
        $this->ownerUser = User::create([
            'phone' => '0999888777',
            'email' => 'owner@mekagreen.vn',
            'password' => Hash::make('secretpassword'),
            'role' => 'ADMIN',
            'full_name' => 'Human Owner',
            'status' => 'ACTIVE',
        ]);

        // 2. Create Categories
        $this->fruitCategory = CropCategory::create([
            'key' => 'fruit',
            'name' => 'Cây ăn trái',
            'slug' => 'cay-an-trai',
            'description' => 'Các loại cây ăn trái chủ lực vùng Nam Bộ.',
            'icon_name' => 'Apple',
            'display_order' => 1,
        ]);

        $this->foodCategory = CropCategory::create([
            'key' => 'food_crop',
            'name' => 'Cây lương thực',
            'slug' => 'cay-luong-thuc',
            'description' => 'Lúa nước và các loại ngũ cốc Nam Bộ.',
            'icon_name' => 'Wheat',
            'display_order' => 2,
        ]);

        // 3. Create Valid Knowledge Source
        $this->mangoSource = KnowledgeSource::create([
            'code' => 'src-ctump-2023-mango',
            'title' => 'Sổ tay Kỹ thuật Canh tác Xoài Cát Hòa Lộc Đồng bằng Sông Cửu Long',
            'author_organization' => 'Trường Đại học Cần Thơ - Khoa Nông nghiệp',
            'publisher' => 'NXB Nông Nghiệp',
            'legal_decision_no' => 'QĐ-1234/QĐ-BNN-TT',
            'url' => 'https://example.vn/tai-lieu-xoai-2023',
            'scope' => 'SOUTHERN_VIETNAM_ONLY',
            'supported_topics' => ['soil', 'pruning', 'fertilizing'],
        ]);

        // 4. Create Standard Approved Crop (Xoài Cát Hòa Lộc)
        $approvedMango = Crop::create([
            'code' => 'crop-xoai',
            'slug' => 'xoai-cat-hoa-loc',
            'common_name' => 'Xoài Cát Hòa Lộc',
            'scientific_name' => 'Mangifera indica L.',
            'category_id' => $this->fruitCategory->id,
            'short_description' => 'Giống xoài đặc sản trứ danh vùng Đồng Tháp và Tiền Giang.',
            'soil_requirements' => 'Đất phù sa cổ ven sông Tiền, thoát nước tốt.',
            'climate_requirements' => 'Nhiệt đới gió mùa Nam Bộ, có mùa khô rõ rệt.',
            'regional_suitability' => 'Đồng Tháp, Tiền Giang, An Giang',
            'authoring_status' => 'verified',
            'reviewed_by' => 'Viện Cây Ăn Quả Miền Nam (SOFRI)',
            'reviewed_at' => now()->subDays(5),
            'reviewer_organization' => 'SOFRI',
            'is_public' => true,
            'publication_approved_by' => $this->ownerUser->id,
            'publication_approved_at' => now()->subDays(2),
            'publication_notes' => 'Đã thẩm định đầy đủ nguồn gốc và hướng dẫn kỹ thuật.',
        ]);

        // Add growth stage to approved mango
        CropGrowthStage::create([
            'crop_id' => $approvedMango->id,
            'stage_code' => 'stage-phat-dot',
            'stage_name' => 'Phát triển đọt non',
            'order_index' => 1,
            'approximate_duration_days' => '20-25 ngày',
            'description' => 'Cơi đọt phát triển sau tỉa cành tạo tán.',
            'key_care_tasks' => ['Tưới đủ ẩm', 'Phòng ngừa rầy bông xoài'],
        ]);

        // Attach knowledge source
        $approvedMango->sources()->attach($this->mangoSource->id);

        // 5. Create DRAFT Crop (Lúa nước - Chưa công bố)
        Crop::create([
            'code' => 'crop-lua-nuoc',
            'slug' => 'lua-nuoc',
            'common_name' => 'Lúa nước',
            'scientific_name' => 'Oryza sativa L.',
            'category_id' => $this->foodCategory->id,
            'short_description' => 'Bản thảo lúa nước đang biên soạn.',
            'authoring_status' => 'draft',
            'reviewed_by' => null,
            'reviewed_at' => null,
            'is_public' => false,
            'publication_approved_by' => null,
        ]);

        // 6. Create SOURCE_CHECKED Crop (Thanh long - Chưa được thẩm định)
        Crop::create([
            'code' => 'crop-thanh-long',
            'slug' => 'thanh-long-ruot-do',
            'common_name' => 'Thanh long ruột đỏ',
            'scientific_name' => 'Hylocereus costaricensis',
            'category_id' => $this->fruitCategory->id,
            'short_description' => 'Đã đối chiếu tài liệu nguồn nhưng chưa có chuyên gia thẩm định.',
            'authoring_status' => 'source_checked',
            'reviewed_by' => null,
            'reviewed_at' => null,
            'is_public' => false,
            'publication_approved_by' => null,
        ]);

        // 7. Create VERIFIED but UNAPPROVED Crop (Sầu riêng - Chưa có Owner Approval)
        Crop::create([
            'code' => 'crop-sau-rieng',
            'slug' => 'sau-rieng-ri6',
            'common_name' => 'Sầu riêng Ri6',
            'scientific_name' => 'Durio zibethinus L.',
            'category_id' => $this->fruitCategory->id,
            'short_description' => 'Đã thẩm định chuyên môn nhưng Human Owner chưa cho phép xuất bản.',
            'authoring_status' => 'verified',
            'reviewed_by' => 'Sở NN&PTNT Tiền Giang',
            'reviewed_at' => now()->subDays(10),
            'is_public' => false, // STRICT GATE: is_public is false!
            'publication_approved_by' => null,
        ]);

        // 8. Create VERIFIED but MISSING REVIEWER METADATA (Lỗi dữ liệu)
        Crop::create([
            'code' => 'crop-cam-sanh',
            'slug' => 'cam-sanh-tam-binh',
            'common_name' => 'Cam sành Tam Bình',
            'scientific_name' => 'Citrus nobilis',
            'category_id' => $this->fruitCategory->id,
            'short_description' => 'Bản ghi bị khuyết thiếu người thẩm định.',
            'authoring_status' => 'verified',
            'reviewed_by' => null, // Defective: missing reviewer!
            'reviewed_at' => null,
            'is_public' => true,   // Tampered flag, but must still be blocked!
        ]);
    }

    /**
     * Test 1: Category listing endpoint returns accurate Southern categories.
     */
    public function test_categories_endpoint_returns_correct_data(): void
    {
        $response = $this->getJson('/api/crop-categories');

        $response->assertStatus(200)
            ->assertJsonPath('scope', 'SOUTHERN_VIETNAM_ONLY')
            ->assertJsonPath('total', 2)
            ->assertJsonFragment(['key' => 'fruit', 'name' => 'Cây ăn trái'])
            ->assertJsonFragment(['key' => 'food_crop', 'name' => 'Cây lương thực']);
    }

    /**
     * Test 2: Public Crop API strictly returns ONLY verified, Owner-approved crops.
     */
    public function test_public_crops_api_strictly_returns_only_approved_crops(): void
    {
        $response = $this->getJson('/api/crops');

        $response->assertStatus(200);

        $data = $response->json('data');

        // Out of 5 seeded crops, exactly 1 satisfies all Publication Gate criteria
        $this->assertCount(1, $data);
        $this->assertEquals('Xoài Cát Hòa Lộc', $data[0]['common_name']);
        $this->assertEquals('xoai-cat-hoa-loc', $data[0]['slug']);
        $this->assertEquals('verified', $data[0]['status']);
    }

    /**
     * Test 3: Draft crop is blocked from listing and returns 404 on direct detail.
     */
    public function test_draft_crop_is_blocked_from_listing_and_detail(): void
    {
        $listResponse = $this->getJson('/api/crops');
        $listResponse->assertJsonMissing(['slug' => 'lua-nuoc']);

        $detailResponse = $this->getJson('/api/crops/lua-nuoc');
        $detailResponse->assertStatus(404)
            ->assertJsonFragment(['message' => 'Không tìm thấy thông tin cây trồng hoặc nội dung chưa được phê duyệt công bố.']);
    }

    /**
     * Test 4: Source_checked crop is blocked from listing and returns 404 on direct detail.
     */
    public function test_source_checked_crop_is_blocked_from_listing_and_detail(): void
    {
        $listResponse = $this->getJson('/api/crops');
        $listResponse->assertJsonMissing(['slug' => 'thanh-long-ruot-do']);

        $detailResponse = $this->getJson('/api/crops/thanh-long-ruot-do');
        $detailResponse->assertStatus(404);
    }

    /**
     * Test 5: Verified crop WITHOUT Human Owner approval (is_public=false) is blocked.
     */
    public function test_verified_crop_without_owner_approval_is_blocked(): void
    {
        $listResponse = $this->getJson('/api/crops');
        $listResponse->assertJsonMissing(['slug' => 'sau-rieng-ri6']);

        $detailResponse = $this->getJson('/api/crops/sau-rieng-ri6');
        $detailResponse->assertStatus(404);
    }

    /**
     * Test 6: Verified crop with missing reviewer metadata is blocked by scopePublished().
     */
    public function test_verified_crop_with_missing_reviewer_metadata_is_blocked(): void
    {
        $listResponse = $this->getJson('/api/crops');
        $listResponse->assertJsonMissing(['slug' => 'cam-sanh-tam-binh']);

        $detailResponse = $this->getJson('/api/crops/cam-sanh-tam-binh');
        $detailResponse->assertStatus(404);
    }

    /**
     * Test 7: Public detail view returns enriched data including growth stages and sources.
     */
    public function test_approved_crop_detail_returns_enriched_public_data(): void
    {
        $response = $this->getJson('/api/crops/xoai-cat-hoa-loc');

        $response->assertStatus(200)
            ->assertJsonPath('data.common_name', 'Xoài Cát Hòa Lộc')
            ->assertJsonPath('data.category.key', 'fruit')
            ->assertJsonCount(1, 'data.growth_stages')
            ->assertJsonPath('data.growth_stages.0.stage_name', 'Phát triển đọt non')
            ->assertJsonCount(1, 'data.sources')
            ->assertJsonPath('data.sources.0.code', 'src-ctump-2023-mango');
    }

    /**
     * Test 8: Public API strictly omits internal draft and review notes fields.
     */
    public function test_public_api_resource_strictly_omits_internal_fields(): void
    {
        $response = $this->getJson('/api/crops/xoai-cat-hoa-loc');

        $response->assertStatus(200);

        // Internal fields must never be exposed publicly
        $response->assertJsonMissing(['publication_notes']);
        $response->assertJsonMissing(['publication_approved_by']);
        $response->assertJsonMissing(['authoring_status']);
    }

    /**
     * Test 9: Unique constraints on slug and code are strictly enforced.
     */
    public function test_unique_constraints_enforced_on_code_and_slug(): void
    {
        $this->expectException(QueryException::class);

        // Attempt to create duplicate slug
        Crop::create([
            'code' => 'crop-xoai-duplicate',
            'slug' => 'xoai-cat-hoa-loc', // Duplicate!
            'common_name' => 'Xoài Trùng Slug',
            'category_id' => $this->fruitCategory->id,
            'short_description' => 'Test',
        ]);
    }

    /**
     * Test 10: Foreign key constraint on category_id is enforced.
     */
    public function test_foreign_key_constraint_enforced_on_category(): void
    {
        $this->expectException(QueryException::class);

        // Attempt to create crop with non-existent category_id 99999
        Crop::create([
            'code' => 'crop-orphan',
            'slug' => 'crop-orphan-slug',
            'common_name' => 'Cây Không Danh Mục',
            'category_id' => 99999, // Does not exist!
            'short_description' => 'Test orphan',
        ]);
    }

    /**
     * Test 11: Category filtering and search parameters function accurately.
     */
    public function test_search_and_category_filtering(): void
    {
        // Filter by category key 'fruit' -> matches Xoài
        $resFruit = $this->getJson('/api/crops?category=fruit');
        $resFruit->assertStatus(200)->assertJsonCount(1, 'data');

        // Filter by category key 'food_crop' -> 0 approved crops
        $resFood = $this->getJson('/api/crops?category=food_crop');
        $resFood->assertStatus(200)->assertJsonCount(0, 'data');

        // Search by keyword 'Hòa Lộc' -> matches
        $resSearch = $this->getJson('/api/crops?q=Hòa+Lộc');
        $resSearch->assertStatus(200)->assertJsonCount(1, 'data');

        // Search by keyword 'Không Tồn Tại' -> 0 matches
        $resNotFound = $this->getJson('/api/crops?q=KhongTonTai123');
        $resNotFound->assertStatus(200)->assertJsonCount(0, 'data');
    }

    /**
     * Test 12: Empty state returns clean, graceful JSON response when zero crops are approved.
     */
    public function test_empty_state_returns_clean_response(): void
    {
        // Unpublish the only approved crop
        Crop::where('code', 'crop-xoai')->update(['is_public' => false]);

        $response = $this->getJson('/api/crops');

        $response->assertStatus(200)
            ->assertJsonCount(0, 'data')
            ->assertJsonPath('meta.publication_gate', 'ENFORCED');
    }
}

