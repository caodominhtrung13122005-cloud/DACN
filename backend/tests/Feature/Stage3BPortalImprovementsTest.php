<?php

namespace Tests\Feature;

use App\Models\BuyerDemand;
use App\Models\CropSeason;
use App\Models\HarvestListing;
use App\Models\ProductionArea;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class Stage3BPortalImprovementsTest extends TestCase
{
    private User $farmer;
    private User $buyer;
    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->cleanAll();
        RateLimiter::clear('0971110001|127.0.0.1');
        RateLimiter::clear('0971110002|127.0.0.1');
        RateLimiter::clear('0971110003|127.0.0.1');

        DB::table('administrative_units')->insert([
            ['code' => '82', 'name' => 'Tỉnh Đồng Tháp', 'level' => 'PROVINCE', 'parent_code' => null],
            ['code' => '28405', 'name' => 'Xã Mỹ Đức Tây', 'level' => 'COMMUNE', 'parent_code' => '82'],
        ]);

        $this->farmer = User::create([
            'phone' => '0971110001',
            'password' => Hash::make('OldPass123!'),
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Nông Dân 3B',
            'status' => 'ACTIVE',
        ]);

        $this->buyer = User::create([
            'phone' => '0971110002',
            'password' => Hash::make('OldPass123!'),
            'role' => 'BUYER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Thương Nhân 3B',
            'status' => 'ACTIVE',
        ]);

        $this->admin = User::create([
            'phone' => '0971110003',
            'password' => Hash::make('OldPass123!'),
            'role' => 'ADMIN',
            'account_type' => null,
            'full_name' => 'Quản Trị 3B',
            'status' => 'ACTIVE',
        ]);

        DB::table('farmer_profiles')->insert([
            'user_id' => $this->farmer->id,
            'farm_name' => 'Vườn Xoài 3B',
            'contact_person' => 'Nông Dân 3B',
            'phone_contact' => '0971110001',
            'commune_code' => '28405',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        DB::table('buyer_profiles')->insert([
            'user_id' => $this->buyer->id,
            'company_name' => 'Công ty Thu Mua 3B',
            'buyer_type' => 'WHOLESALER',
            'commune_code' => '28405',
            'address_detail' => 'Ấp 1, Xã Mỹ Đức Tây',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    protected function tearDown(): void
    {
        $this->cleanAll();
        parent::tearDown();
    }

    private function cleanAll(): void
    {
        DB::table('moderation_logs')->delete();
        DB::table('contact_access_logs')->delete();
        DB::table('procurement_agreements')->delete();
        DB::table('purchase_proposals')->delete();
        DB::table('farming_log_photos')->delete();
        DB::table('farming_logs')->delete();
        DB::table('harvest_listings')->delete();
        DB::table('buyer_demands')->delete();
        DB::table('crop_seasons')->delete();
        DB::table('production_area_documents')->delete();
        DB::table('production_areas')->delete();
        DB::table('farmer_profiles')->delete();
        DB::table('buyer_profiles')->delete();
        DB::table('administrative_units')->whereNotNull('parent_code')->delete();
        DB::table('administrative_units')->delete();
        DB::table('users')->delete();
    }

    public function test_change_password_requires_authentication(): void
    {
        $this->postJson('/api/change-password', [
            'current_password' => 'OldPass123!',
            'password' => 'NewPass123!',
            'password_confirmation' => 'NewPass123!',
        ])->assertStatus(401);
    }

    public function test_change_password_validates_current_password_and_rules(): void
    {
        Sanctum::actingAs($this->farmer);

        // Wrong current password
        $this->postJson('/api/change-password', [
            'current_password' => 'WrongPass!',
            'password' => 'NewPass123!',
            'password_confirmation' => 'NewPass123!',
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['current_password']);

        // Too short & mismatched confirmation
        $this->postJson('/api/change-password', [
            'current_password' => 'OldPass123!',
            'password' => 'short',
            'password_confirmation' => 'other',
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['password']);

        // Same as current password
        $this->postJson('/api/change-password', [
            'current_password' => 'OldPass123!',
            'password' => 'OldPass123!',
            'password_confirmation' => 'OldPass123!',
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['password']);
    }

    public function test_change_password_succeeds_for_all_three_roles_and_blocks_suspended(): void
    {
        foreach ([$this->farmer, $this->buyer, $this->admin] as $account) {
            Sanctum::actingAs($account);

            $this->postJson('/api/change-password', [
                'current_password' => 'OldPass123!',
                'password' => 'NewSecurePass123!',
                'password_confirmation' => 'NewSecurePass123!',
            ])->assertStatus(200);

            $account->refresh();
            $this->assertTrue(Hash::check('NewSecurePass123!', $account->password));
            $this->assertFalse(Hash::check('OldPass123!', $account->password));
        }

        // Suspended account cannot change password
        $this->farmer->update(['status' => 'SUSPENDED']);
        Sanctum::actingAs($this->farmer->fresh());

        $this->postJson('/api/change-password', [
            'current_password' => 'NewSecurePass123!',
            'password' => 'AnotherPass123!',
            'password_confirmation' => 'AnotherPass123!',
        ])->assertStatus(403)
            ->assertJsonPath('code', 'ACCOUNT_SUSPENDED');
    }

    public function test_change_password_works_with_stateful_spa_cookie_session_transient_token(): void
    {
        // Authenticate via real stateful SPA web guard (attaches Sanctum TransientToken with no ->id)
        $this->actingAs($this->farmer, 'web');

        $this->withHeaders([
            'Referer' => 'http://localhost:3000',
            'Origin' => 'http://localhost:3000',
        ])->postJson('/api/change-password', [
            'current_password' => 'OldPass123!',
            'password' => 'SpaCookiePass123!',
            'password_confirmation' => 'SpaCookiePass123!',
        ])->assertStatus(200)
            ->assertJsonPath('message', 'Đổi mật khẩu thành công.');

        $this->farmer->refresh();
        $this->assertTrue(Hash::check('SpaCookiePass123!', $this->farmer->password));
    }

    public function test_crop_season_blocked_on_inactive_production_area_and_exposes_total_listings_count(): void
    {
        $activeArea = ProductionArea::create([
            'farmer_id' => $this->farmer->id,
            'name' => 'Vườn Đang Hoạt Động',
            'commune_code' => '28405',
            'area_value' => 2.5,
            'area_unit' => 'ha',
            'farming_standard' => 'VietGAP',
            'status' => 'ACTIVE',
            'is_stats_public' => false,
        ]);

        $inactiveArea = ProductionArea::create([
            'farmer_id' => $this->farmer->id,
            'name' => 'Vườn Tạm Ngưng',
            'commune_code' => '28405',
            'area_value' => 1.2,
            'area_unit' => 'ha',
            'farming_standard' => 'Thường',
            'status' => 'INACTIVE',
            'is_stats_public' => false,
        ]);

        Sanctum::actingAs($this->farmer);

        // Creating season on INACTIVE area -> 422
        $this->postJson('/api/farmer/seasons', [
            'production_area_id' => $inactiveArea->id,
            'season_name' => 'Vụ Xoài Trên Vườn Ngưng',
            'crop_name' => 'Xoài',
            'variety' => 'Cát Hòa Lộc',
            'category' => 'fruit',
            'start_date' => '2026-12-01',
            'expected_harvest_start' => '2027-03-01',
            'expected_harvest_end' => '2027-04-01',
            'status' => 'PLANNING',
        ])->assertStatus(422);

        // Create on ACTIVE area -> 201
        $createRes = $this->postJson('/api/farmer/seasons', [
            'production_area_id' => $activeArea->id,
            'season_name' => 'Vụ Xoài Hợp Lệ',
            'crop_name' => 'Xoài',
            'variety' => 'Cát Hòa Lộc',
            'category' => 'fruit',
            'start_date' => '2026-12-01',
            'expected_harvest_start' => '2027-03-01',
            'expected_harvest_end' => '2027-04-01',
            'status' => 'ACTIVE',
        ])->assertStatus(201);

        $seasonId = $createRes->json('data.id');

        // Moving season to INACTIVE area -> 422
        $this->putJson("/api/farmer/seasons/{$seasonId}", [
            'production_area_id' => $inactiveArea->id,
        ])->assertStatus(422);

        // Attach a CANCELLED harvest listing -> total_listings_count = 1, active_listings_count = 0
        HarvestListing::forceCreate([
            'code' => 'HL-3B-CANCEL-001',
            'trace_code' => 'TR-3B-CANCEL-001',
            'crop_season_id' => $seasonId,
            'farmer_id' => $this->farmer->id,
            'expected_quantity_kg' => 1000,
            'committed_quantity_kg' => 0,
            'reserved_quantity_kg' => 0,
            'expected_harvest_date' => '2027-03-10',
            'harvest_window_days' => 5,
            'packaging_spec' => 'Thùng 10kg',
            'moderation_status' => 'APPROVED',
            'status' => 'CANCELLED',
            'is_public_map_consented' => false,
        ]);

        $this->getJson('/api/farmer/seasons')
            ->assertStatus(200)
            ->assertJsonPath('data.0.harvest_output_summary.active_listings_count', 0)
            ->assertJsonPath('data.0.harvest_output_summary.total_listings_count', 1);

        // Delete season still blocked with 422 (respecting ON DELETE RESTRICT)
        $this->deleteJson("/api/farmer/seasons/{$seasonId}")
            ->assertStatus(422);
    }

    public function test_admin_harvest_listing_resource_exposes_public_map_consent_flag(): void
    {
        $area = ProductionArea::create([
            'farmer_id' => $this->farmer->id,
            'name' => 'Vườn Consent Test',
            'commune_code' => '28405',
            'area_value' => 2.0,
            'area_unit' => 'ha',
            'farming_standard' => 'VietGAP',
            'status' => 'ACTIVE',
            'is_stats_public' => false,
        ]);

        $season = CropSeason::create([
            'production_area_id' => $area->id,
            'season_name' => 'Vụ Consent',
            'crop_name' => 'Sầu riêng',
            'variety' => 'Ri6',
            'category' => 'fruit',
            'start_date' => '2026-11-01',
            'expected_harvest_start' => '2027-04-01',
            'expected_harvest_end' => '2027-05-01',
            'status' => 'ACTIVE',
            'is_stats_public' => false,
        ]);

        HarvestListing::forceCreate([
            'code' => 'HL-3B-CONSENT-001',
            'trace_code' => 'TR-3B-CONSENT-001',
            'crop_season_id' => $season->id,
            'farmer_id' => $this->farmer->id,
            'expected_quantity_kg' => 2500,
            'committed_quantity_kg' => 0,
            'reserved_quantity_kg' => 0,
            'expected_harvest_date' => '2027-04-15',
            'harvest_window_days' => 5,
            'packaging_spec' => 'Sọt 20kg',
            'moderation_status' => 'PENDING',
            'status' => 'AVAILABLE',
            'is_public_map_consented' => true,
        ]);

        Sanctum::actingAs($this->admin);

        $this->getJson('/api/admin/harvest-listings?moderation_status=PENDING')
            ->assertStatus(200)
            ->assertJsonPath('data.0.is_public_map_consented', true)
            ->assertJsonPath('data.0.public_stats_consent', true);
    }

    public function test_buyer_dashboard_approved_open_demands_excludes_expired_demands(): void
    {
        // Active open approved demand (valid until future)
        BuyerDemand::forceCreate([
            'code' => 'BD-3B-ACTIVE-001',
            'buyer_id' => $this->buyer->id,
            'title' => 'Thu mua Xoài còn hạn',
            'category' => 'fruit',
            'crop_name' => 'Xoài',
            'variety' => 'Cát Hòa Lộc',
            'required_quantity_kg' => 3000,
            'province_code' => '82',
            'needed_from_date' => now()->subDays(2)->toDateString(),
            'needed_to_date' => now()->addDays(15)->toDateString(),
            'pickup_method' => 'AT_FARM',
            'moderation_status' => 'APPROVED',
            'status' => 'OPEN',
        ]);

        // Expired open approved demand (needed_to_date in the past)
        BuyerDemand::forceCreate([
            'code' => 'BD-3B-EXPIRED-001',
            'buyer_id' => $this->buyer->id,
            'title' => 'Thu mua Xoài quá hạn',
            'category' => 'fruit',
            'crop_name' => 'Xoài',
            'variety' => 'Cát Chu',
            'required_quantity_kg' => 2000,
            'province_code' => '82',
            'needed_from_date' => now()->subDays(20)->toDateString(),
            'needed_to_date' => now()->subDays(1)->toDateString(),
            'pickup_method' => 'AT_FARM',
            'moderation_status' => 'APPROVED',
            'status' => 'OPEN',
        ]);

        Sanctum::actingAs($this->buyer);

        $this->getJson('/api/buyer/dashboard')
            ->assertStatus(200)
            ->assertJsonPath('data.demands.total', 2)
            ->assertJsonPath('data.demands.approved_open', 1);
    }
}
