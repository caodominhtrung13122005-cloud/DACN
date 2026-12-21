<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\AdministrativeUnit;
use App\Models\BuyerProfile;
use App\Models\Crop;
use App\Models\CropCategory;
use App\Models\CropSeason;
use App\Models\FarmerProfile;
use App\Models\HarvestListing;
use App\Models\KnowledgeSource;
use App\Models\ProductionArea;
use App\Models\User;
use App\Services\MekaAi\MekaAiService;
use App\Support\SqlLikeEscape;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Mockery;
use RuntimeException;
use Tests\TestCase;

class StabilizationPhase2SecurityTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $farmer;
    private User $buyer;
    private Crop $verifiedCrop;
    private ProductionArea $area;

    protected function setUp(): void
    {
        parent::setUp();

        AdministrativeUnit::firstOrCreate(
            ['code' => '82'],
            ['name' => 'Tỉnh Đồng Tháp', 'level' => 'PROVINCE', 'parent_code' => null]
        );
        AdministrativeUnit::firstOrCreate(
            ['code' => '82001'],
            ['name' => 'Xã Mỹ Xương', 'level' => 'COMMUNE', 'parent_code' => '82']
        );
        AdministrativeUnit::firstOrCreate(
            ['code' => '86'],
            ['name' => 'Tỉnh Vĩnh Long', 'level' => 'PROVINCE', 'parent_code' => null]
        );

        $this->admin = User::create([
            'full_name' => 'Admin Phase 2',
            'email' => 'admin.p2@mekagreen.test',
            'phone' => '0900112200',
            'password' => Hash::make('Password123!'),
            'role' => 'ADMIN',
            'status' => 'ACTIVE',
        ]);

        $this->farmer = User::create([
            'full_name' => 'Farmer Phase 2',
            'email' => 'farmer.p2@mekagreen.test',
            'phone' => '0900112201',
            'password' => Hash::make('Password123!'),
            'role' => 'FARMER',
            'status' => 'ACTIVE',
        ]);
        FarmerProfile::create([
            'user_id' => $this->farmer->id,
            'farm_name' => 'Vườn Xoài Bí Mật P2',
            'contact_person' => 'Nông dân P2',
            'phone_contact' => '0900112201',
            'commune_code' => '82001',
            'address_detail' => 'Ấp 1, Xã Mỹ Xương',
        ]);

        $this->buyer = User::create([
            'full_name' => 'Buyer Phase 2',
            'email' => 'buyer.p2@mekagreen.test',
            'phone' => '0900112202',
            'password' => Hash::make('Password123!'),
            'role' => 'BUYER',
            'status' => 'ACTIVE',
        ]);
        BuyerProfile::create([
            'user_id' => $this->buyer->id,
            'company_name' => 'Công ty Thu Mua P2',
            'buyer_type' => 'WHOLESALER',
            'commune_code' => '82001',
            'address_detail' => 'Cao Lãnh',
        ]);

        $cat = CropCategory::firstOrCreate(
            ['key' => 'fruit'],
            ['name' => 'Cây ăn trái', 'slug' => 'cay-an-trai', 'display_order' => 1]
        );

        $this->verifiedCrop = Crop::create([
            'category_id' => $cat->id,
            'code' => 'XOAI_P2',
            'common_name' => 'Xoài cát Hòa Lộc',
            'scientific_name' => 'Mangifera indica',
            'slug' => 'xoai-cat-hoa-loc-p2',
            'short_description' => 'Mô tả ngắn Xoài cát Hòa Lộc kiểm thử Phase 2.',
            'authoring_status' => 'verified',
            'is_public' => true,
            'reviewed_by' => 'Agronomist QA',
            'reviewed_at' => now(),
        ]);

        KnowledgeSource::create([
            'code' => 'SRC_P2_01',
            'title' => 'Quy trình canh tác Xoài cát Hòa Lộc Nam Bộ',
            'author_organization' => 'Viện Cây ăn quả miền Nam',
            'publisher' => 'Cục Trồng trọt - Bộ NN&PTNT',
            'legal_decision_no' => '115/QĐ-TT-VPPN',
        ]);

        $this->area = ProductionArea::create([
            'farmer_id' => $this->farmer->id,
            'commune_code' => '82001',
            'name' => 'Vườn Xoài P2',
            'area_value' => 1.50,
            'area_unit' => 'ha',
            'exact_latitude' => 10.451234,
            'exact_longitude' => 105.631234,
            'is_gps_public' => false,
            'is_stats_public' => false,
            'status' => 'ACTIVE',
        ]);
    }

    // =========================================================================
    // P2-01: Meka AI Error Sanitization & Log Redaction
    // =========================================================================

    public function test_p2_01_meka_ai_missing_api_key_returns_safe_503(): void
    {
        $farmer = User::create([
            'full_name' => 'Farmer Sec 503',
            'phone' => '0983' . random_int(100000, 999999),
            'password' => bcrypt('Secret@12345'),
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'status' => 'ACTIVE',
        ]);

        $emptyKeyService = new class extends MekaAiService {
            protected function resolveConfig(?string $override, string $configKey, string $envKey, string $default = ''): string
            {
                return $envKey === 'OPENAI_API_KEY' ? '' : parent::resolveConfig($override, $configKey, $envKey, $default);
            }
        };
        $this->app->instance(MekaAiService::class, $emptyKeyService);

        $resMissingKey = $this->actingAs($farmer, 'sanctum')->postJson('/api/farming/ai-assistant', [
            'crop_name' => 'Xoài',
            'question' => 'Cách phòng bệnh thán thư?',
        ]);
        $resMissingKey->assertStatus(503)
            ->assertJsonPath('success', false);
        $this->assertStringNotContainsString('OPENAI_API_KEY', $resMissingKey->getContent());
        $this->assertStringNotContainsString('.env', $resMissingKey->getContent());
    }

    public function test_p2_01_meka_ai_timeout_returns_safe_504_without_curl_leak(): void
    {
        $farmer = User::create([
            'full_name' => 'Farmer Sec 504',
            'phone' => '0984' . random_int(100000, 999999),
            'password' => bcrypt('Secret@12345'),
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'status' => 'ACTIVE',
        ]);

        $timeoutMock = Mockery::mock(MekaAiService::class);
        $timeoutMock->shouldReceive('handleChat')->once()
            ->andThrow(new RuntimeException('cURL error 28: Operation timed out after 40000 ms', 504));
        $this->app->instance(MekaAiService::class, $timeoutMock);

        $resTimeout = $this->actingAs($farmer, 'sanctum')->postJson('/api/farming/ai-assistant', [
            'crop_name' => 'Xoài',
            'question' => 'Kiểm tra timeout',
        ]);
        $resTimeout->assertStatus(504)
            ->assertJsonPath('success', false);
        $this->assertStringNotContainsString('cURL', $resTimeout->getContent());
        $this->assertStringNotContainsString('40000', $resTimeout->getContent());
    }

    public function test_p2_01_meka_ai_disconnect_and_fatal_never_leak_secrets(): void
    {
        $farmer = User::create([
            'full_name' => 'Farmer Sec 502',
            'phone' => '0985' . random_int(100000, 999999),
            'password' => bcrypt('Secret@12345'),
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'status' => 'ACTIVE',
        ]);

        $disconnectMock = Mockery::mock(MekaAiService::class);
        $disconnectMock->shouldReceive('handleChat')->once()
            ->andThrow(new RuntimeException('Could not resolve host: aiplatform.googleapis.com Bearer sk-secret1234567890', 502));
        $this->app->instance(MekaAiService::class, $disconnectMock);

        $resDisconnect = $this->actingAs($farmer, 'sanctum')->postJson('/api/farming/ai-assistant', [
            'crop_name' => 'Xoài',
            'question' => 'Kiểm tra mất kết nối',
        ]);
        $resDisconnect->assertStatus(502)
            ->assertJsonPath('success', false);
        $this->assertStringNotContainsString('sk-secret', $resDisconnect->getContent());
        $this->assertStringNotContainsString('googleapis', $resDisconnect->getContent());
    }

    public function test_p2_01_meka_ai_unexpected_error_returns_safe_500(): void
    {
        $farmer = User::create([
            'full_name' => 'Farmer Sec 500',
            'phone' => '0986' . random_int(100000, 999999),
            'password' => bcrypt('Secret@12345'),
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'status' => 'ACTIVE',
        ]);

        $unexpectedMock = Mockery::mock(MekaAiService::class);
        $unexpectedMock->shouldReceive('handleChat')->once()
            ->andThrow(new \Error('Internal fatal AQ.abcdef1234567890'));
        $this->app->instance(MekaAiService::class, $unexpectedMock);

        $resFatal = $this->actingAs($farmer, 'sanctum')->postJson('/api/farming/ai-assistant', [
            'crop_name' => 'Xoài',
            'question' => 'Kiểm tra lỗi không mong muốn',
        ]);
        $resFatal->assertStatus(500)
            ->assertJsonPath('success', false);
        $this->assertStringNotContainsString('AQ.abcdef', $resFatal->getContent());
    }

    public function test_p2_01_log_redaction_strips_bearer_and_api_keys(): void
    {
        $raw = 'Authorization: Bearer sk-proj-1234567890abcdef x-goog-api-key: AQ.AbCdEf1234567890 ?key=AIzaSySecretKey1234567890';
        $redacted = MekaAiService::redactSensitiveText($raw);

        $this->assertStringNotContainsString('sk-proj-1234567890abcdef', $redacted);
        $this->assertStringNotContainsString('AQ.AbCdEf1234567890', $redacted);
        $this->assertStringNotContainsString('AIzaSySecretKey1234567890', $redacted);
        $this->assertStringContainsString('[REDACTED', $redacted);
    }

    // =========================================================================
    // P2-02: LIKE Wildcard Escaping & Vietnamese Search Preservation
    // =========================================================================

    public function test_p2_02_sql_like_escape_helper_and_endpoints_block_wildcards_while_preserving_vietnamese(): void
    {
        $this->assertSame('100\\%\\_test\\\\ok', SqlLikeEscape::escape('100%_test\\ok'));
        $this->assertNull(SqlLikeEscape::contains('   '));
        $this->assertSame('%Xoài%', SqlLikeEscape::contains('  Xoài  '));

        $this->getJson('/api/crops?q=%25')->assertStatus(200)->assertJsonCount(0, 'data');
        $this->getJson('/api/crops?q=_')->assertStatus(200)->assertJsonCount(0, 'data');
        $allPublicCropsCount = count($this->getJson('/api/crops?q=')->assertStatus(200)->json('data'));
        $this->assertGreaterThanOrEqual(1, $allPublicCropsCount);

        // Vietnamese accented & scientific search still matches
        $this->assertGreaterThanOrEqual(
            1,
            count($this->getJson('/api/crops?q=' . urlencode('Xoài cát'))->assertStatus(200)->json('data'))
        );
        $this->assertGreaterThanOrEqual(
            1,
            count($this->getJson('/api/crops?q=Mangifera')->assertStatus(200)->json('data'))
        );

        // Admin crops & knowledge sources: `%` and `_` must NOT match everything
        Sanctum::actingAs($this->admin);
        $this->getJson('/api/admin/crops?q=%25')->assertStatus(200)->assertJsonCount(0, 'data');
        $this->getJson('/api/admin/knowledge-sources?q=%25')->assertStatus(200)->assertJsonCount(0, 'data');
        $this->assertGreaterThanOrEqual(
            1,
            count($this->getJson('/api/admin/knowledge-sources?q=' . urlencode('Xoài cát'))->assertStatus(200)->json('data'))
        );
    }

    // =========================================================================
    // P2-04: Option B Map Consent & Privacy Across Guest, Farmer, Buyer
    // =========================================================================

    public function test_p2_04_option_b_map_enforces_consent_for_all_roles_while_buyer_list_keeps_approved_supplies(): void
    {
        $verifiedSeason = CropSeason::create([
            'production_area_id' => $this->area->id,
            'crop_id' => $this->verifiedCrop->id,
            'crop_name' => 'Xoài cát Hòa Lộc',
            'variety' => 'Cát Hòa Lộc',
            'category' => 'fruit',
            'season_name' => 'Vụ Xoài P2',
            'start_date' => '2026-06-01',
            'expected_harvest_start' => '2026-12-10',
            'expected_harvest_end' => '2026-12-25',
            'status' => 'ACTIVE',
            'is_stats_public' => false,
        ]);

        $refSeason = CropSeason::create([
            'production_area_id' => $this->area->id,
            'crop_id' => null,
            'crop_name' => 'Măng cụt Lái Thiêu',
            'variety' => 'Lái Thiêu',
            'category' => 'fruit',
            'season_name' => 'Vụ Măng cụt P2',
            'start_date' => '2026-06-01',
            'expected_harvest_start' => '2026-12-15',
            'expected_harvest_end' => '2026-12-28',
            'status' => 'ACTIVE',
            'is_stats_public' => false,
        ]);

        // 1. Consented + Approved (verified crop)
        $consentedVerified = new HarvestListing();
        $consentedVerified->forceFill([
            'code' => 'HL-P2-001',
            'trace_code' => 'TRC-P2-001',
            'farmer_id' => $this->farmer->id,
            'crop_season_id' => $verifiedSeason->id,
            'expected_harvest_date' => '2026-12-15',
            'expected_quantity_kg' => 3000,
            'packaging_spec' => 'Thùng carton 10kg',
            'status' => HarvestListing::STATUS_AVAILABLE,
            'moderation_status' => HarvestListing::MODERATION_APPROVED,
            'published_at' => now(),
            'is_public_map_consented' => true,
        ])->save();

        // 2. Unconsented + Approved (reference crop)
        $unconsentedRef = new HarvestListing();
        $unconsentedRef->forceFill([
            'code' => 'HL-P2-002',
            'trace_code' => 'TRC-P2-002',
            'farmer_id' => $this->farmer->id,
            'crop_season_id' => $refSeason->id,
            'expected_harvest_date' => '2026-12-20',
            'expected_quantity_kg' => 2000,
            'packaging_spec' => 'Rổ nhựa 15kg',
            'status' => HarvestListing::STATUS_AVAILABLE,
            'moderation_status' => HarvestListing::MODERATION_APPROVED,
            'published_at' => now(),
            'is_public_map_consented' => false,
        ])->save();

        // 3. Pending (even with consent = true) -> NEVER visible anywhere
        $pendingListing = new HarvestListing();
        $pendingListing->forceFill([
            'code' => 'HL-P2-003',
            'trace_code' => 'TRC-P2-003',
            'farmer_id' => $this->farmer->id,
            'crop_season_id' => $verifiedSeason->id,
            'expected_harvest_date' => '2026-12-25',
            'expected_quantity_kg' => 9000,
            'packaging_spec' => 'Thùng carton 10kg',
            'status' => HarvestListing::STATUS_AVAILABLE,
            'moderation_status' => HarvestListing::MODERATION_PENDING,
            'published_at' => null,
            'is_public_map_consented' => true,
        ])->save();

        // Verify ALL 3 roles (Guest, Farmer, Buyer) on /api/public/map/stats see ONLY the 1 consented approved listing (3000 kg)
        $actors = [null, $this->farmer, $this->buyer];
        foreach ($actors as $actor) {
            app('auth')->forgetGuards();
            $req = $actor ? $this->actingAs($actor, 'sanctum') : $this;

            $res = $req->getJson('/api/public/map/stats?province_code=82');
            $res->assertStatus(200)
                ->assertJsonPath('data.provinces.0.published_supply_stats.approved_listings_count', 1)
                ->assertJsonPath('data.provinces.0.published_supply_stats.published_available_quantity_kg', '3000.00');

            // Zero GPS / phone / farmer identity leak
            $raw = $res->getContent();
            $this->assertStringNotContainsString('10.451234', $raw);
            $this->assertStringNotContainsString('105.631234', $raw);
            $this->assertStringNotContainsString('0900112201', $raw);
            $this->assertStringNotContainsString('Vườn Xoài Bí Mật P2', $raw);

            // Verified crop_id filter matches consented verified crop
            $req->getJson('/api/public/map/stats?province_code=82&crop_id=' . $this->verifiedCrop->id)
                ->assertStatus(200)
                ->assertJsonPath('data.provinces.0.published_supply_stats.approved_listings_count', 1);

            // Reference crop_name filter returns 0 while unconsented
            $req->getJson('/api/public/map/stats?province_code=82&crop_name=' . urlencode('Măng cụt Lái Thiêu'))
                ->assertStatus(200)
                ->assertJsonCount(0, 'data.provinces');
        }

        // Buyer private list /api/buyer/approved-supplies MUST STILL see BOTH approved listings (consented + unconsented), excluding PENDING
        app('auth')->forgetGuards();
        Sanctum::actingAs($this->buyer);
        $this->getJson('/api/buyer/approved-supplies')
            ->assertStatus(200)
            ->assertJsonCount(2, 'data');

        // Enable consent on reference crop -> reference crop_name filter now discloses cleanly
        $unconsentedRef->forceFill(['is_public_map_consented' => true])->save();
        $this->getJson('/api/public/map/stats?province_code=82&crop_name=' . urlencode('Măng cụt Lái Thiêu'))
            ->assertStatus(200)
            ->assertJsonPath('data.provinces.0.published_supply_stats.approved_listings_count', 1)
            ->assertJsonPath('data.provinces.0.published_supply_stats.published_available_quantity_kg', '2000.00');

        // Revoke consent on verified crop -> immediately removed from public map, still visible on Buyer approved list
        $consentedVerified->forceFill(['is_public_map_consented' => false])->save();
        $this->getJson('/api/public/map/stats?province_code=82&crop_id=' . $this->verifiedCrop->id)
            ->assertStatus(200)
            ->assertJsonCount(0, 'data.provinces');

        $this->getJson('/api/buyer/approved-supplies')
            ->assertStatus(200)
            ->assertJsonCount(2, 'data');
    }

    // =========================================================================
    // P2-05: CORS Whitelist & Sanctum 24-Hour PAT TTL
    // =========================================================================

    public function test_p2_05_cors_allows_whitelisted_origin_and_blocks_untrusted_origin(): void
    {
        $allowed = $this->withHeaders([
            'Origin' => 'http://localhost:5173',
            'Access-Control-Request-Method' => 'GET',
        ])->options('/api/crops');

        $allowed->assertHeader('Access-Control-Allow-Origin', 'http://localhost:5173');
        $allowed->assertHeader('Access-Control-Allow-Credentials', 'true');

        $disallowed = $this->withHeaders([
            'Origin' => 'https://untrusted-origin.example',
            'Access-Control-Request-Method' => 'GET',
        ])->options('/api/crops');

        $disallowed->assertHeaderMissing('Access-Control-Allow-Origin');
    }

    public function test_p2_05_sanctum_pat_expires_after_24_hours_while_valid_token_works(): void
    {
        $this->assertSame(1440, config('sanctum.expiration'));

        $freshToken = $this->farmer->createToken('qa-fresh-pat');
        $this->withHeader('Authorization', 'Bearer ' . $freshToken->plainTextToken)
            ->getJson('/api/me')
            ->assertStatus(200)
            ->assertJsonPath('user.id', $this->farmer->id);

        // Age the PAT beyond 24 hours (25 hours old) -> must be rejected with 401
        DB::table('personal_access_tokens')
            ->where('id', $freshToken->accessToken->id)
            ->update(['created_at' => now()->subHours(25)]);

        app('auth')->forgetGuards();

        $this->withHeader('Authorization', 'Bearer ' . $freshToken->plainTextToken)
            ->getJson('/api/me')
            ->assertStatus(401);
    }
}
