<?php

namespace Tests\Feature;

use App\Models\CropSeason;
use App\Models\HarvestListing;
use App\Models\ProductionArea;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class BuyerPortalApiTest extends TestCase
{
    private User $farmer;
    private User $buyer1;
    private User $buyer2;
    private User $admin;

    private ProductionArea $area1;
    private ProductionArea $area2;
    private CropSeason $season1;
    private CropSeason $season2;

    protected function setUp(): void
    {
        parent::setUp();
        $this->cleanAll();
        $this->seedFixtures();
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

    private function seedFixtures(): void
    {
        DB::table('administrative_units')->insert([
            ['code' => '82', 'name' => 'Tỉnh Đồng Tháp', 'level' => 'PROVINCE', 'parent_code' => null],
            ['code' => '86', 'name' => 'Tỉnh Vĩnh Long', 'level' => 'PROVINCE', 'parent_code' => null],
            ['code' => '28405', 'name' => 'Xã Mỹ Đức Tây', 'level' => 'COMMUNE', 'parent_code' => '82'],
            ['code' => '29501', 'name' => 'Xã Hòa Ninh', 'level' => 'COMMUNE', 'parent_code' => '86'],
        ]);

        $this->farmer = User::create([
            'phone' => '0911222333',
            'password' => Hash::make('secret123'),
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Nguyễn Văn Nông',
            'status' => 'ACTIVE',
        ]);
        $this->buyer1 = User::create([
            'phone' => '0922333444',
            'email' => 'buyer1@portal.test',
            'password' => Hash::make('secret123'),
            'role' => 'BUYER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Lê Thương Nhân 1',
            'status' => 'ACTIVE',
        ]);
        $this->buyer2 = User::create([
            'phone' => '0922333555',
            'password' => Hash::make('secret123'),
            'role' => 'BUYER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Trần Thương Nhân 2',
            'status' => 'ACTIVE',
        ]);
        $this->admin = User::create([
            'phone' => '0999333444',
            'password' => Hash::make('secret123'),
            'role' => 'ADMIN',
            'account_type' => null,
            'full_name' => 'Admin Portal Test',
            'status' => 'ACTIVE',
        ]);

        DB::table('farmer_profiles')->insert([
            'user_id' => $this->farmer->id,
            'farm_name' => 'Vườn Sầu Riêng & Xoài Nam Bộ',
            'contact_person' => 'Chú Ba Vườn',
            'phone_contact' => '0911888777',
            'zalo_phone' => '0911666555',
            'facebook_url' => 'https://facebook.com/vuonnambo',
            'commune_code' => '28405',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $this->area1 = ProductionArea::create([
            'farmer_id' => $this->farmer->id,
            'commune_code' => '28405',
            'name' => 'Vườn Xoài Đồng Tháp',
            'area_value' => 2.50,
            'area_unit' => 'ha',
            'exact_latitude' => 10.3512345,
            'exact_longitude' => 105.9123456,
            'is_gps_public' => false,
            'farming_standard' => 'VietGAP',
            'status' => 'ACTIVE',
        ]);

        $this->area2 = ProductionArea::create([
            'farmer_id' => $this->farmer->id,
            'commune_code' => '29501',
            'name' => 'Vườn Sầu Riêng Vĩnh Long',
            'area_value' => 4.00,
            'area_unit' => 'ha',
            'exact_latitude' => 10.2512345,
            'exact_longitude' => 105.9823456,
            'is_gps_public' => false,
            'farming_standard' => 'GlobalGAP',
            'status' => 'ACTIVE',
        ]);

        $this->season1 = CropSeason::create([
            'production_area_id' => $this->area1->id,
            'season_name' => 'Vụ Xoài 2027',
            'crop_name' => 'Xoài',
            'variety' => 'Cát Hòa Lộc',
            'category' => 'FRUIT',
            'expected_yield_kg' => '9999.00',
            'start_date' => '2026-11-01',
            'expected_harvest_start' => '2027-02-10',
            'expected_harvest_end' => '2027-02-28',
            'status' => CropSeason::STATUS_ACTIVE,
        ]);

        $this->season2 = CropSeason::create([
            'production_area_id' => $this->area2->id,
            'season_name' => 'Vụ Sầu Riêng 2027',
            'crop_name' => 'Sầu riêng',
            'variety' => 'Ri6',
            'category' => 'FRUIT',
            'expected_yield_kg' => '15000.00',
            'start_date' => '2026-12-01',
            'expected_harvest_start' => '2027-05-01',
            'expected_harvest_end' => '2027-05-30',
            'status' => CropSeason::STATUS_ACTIVE,
        ]);
    }

    private function createAndApproveListing(CropSeason $season, string $qty, string $date): HarvestListing
    {
        Sanctum::actingAs($this->farmer);
        $id = (int) $this->postJson('/api/farmer/harvest-listings', [
            'crop_season_id' => $season->id,
            'expected_quantity_kg' => $qty,
            'expected_harvest_date' => $date,
            'packaging_spec' => 'Thùng 18kg',
            'reference_price' => '50.000 đ/kg',
        ])->assertStatus(201)->json('data.id');

        Sanctum::actingAs($this->admin);
        $this->postJson("/api/admin/harvest-listings/{$id}/approve")->assertStatus(200);

        return HarvestListing::findOrFail($id);
    }

    public function test_buyer_dashboard_returns_scoped_real_aggregates_and_blocks_non_buyers(): void
    {
        // Guest & non-buyers blocked
        $this->getJson('/api/buyer/dashboard')->assertStatus(401);
        Sanctum::actingAs($this->farmer);
        $this->getJson('/api/buyer/dashboard')->assertStatus(403);
        Sanctum::actingAs($this->admin);
        $this->getJson('/api/buyer/dashboard')->assertStatus(403);

        $listing = $this->createAndApproveListing($this->season1, '5000.00', '2027-02-20');

        // Buyer 1 creates 1 demand, 2 proposals (1 confirmed agreement 2000kg + 1 pending proposal 1000kg)
        Sanctum::actingAs($this->buyer1);
        $this->postJson('/api/buyer/demands', [
            'title' => 'Cần mua Xoài Đồng Tháp',
            'crop_name' => 'Xoài',
            'category' => 'fruit',
            'required_quantity_kg' => 3000,
            'province_code' => '82',
            'needed_from_date' => '2027-02-01',
            'needed_to_date' => '2027-03-01',
            'pickup_method' => 'AT_FARM',
        ])->assertStatus(201);

        $p1 = (int) $this->postJson('/api/buyer/proposals', [
            'listing_id' => $listing->id,
            'proposed_quantity_kg' => 2000,
            'proposed_price' => '48.000 đ/kg',
            'pickup_date' => '2027-02-21',
            'pickup_method' => 'AT_FARM',
        ])->assertStatus(201)->json('data.id');

        // Duplicate PENDING proposal by same Buyer on the same listing is blocked (409)
        $this->postJson('/api/buyer/proposals', [
            'listing_id' => $listing->id,
            'proposed_quantity_kg' => 1000,
            'proposed_price' => '47.000 đ/kg',
            'pickup_date' => '2027-02-22',
            'pickup_method' => 'AT_FARM',
        ])->assertStatus(409);

        // Buyer 2 also submits 1 proposal (must NEVER leak into Buyer 1's dashboard!)
        Sanctum::actingAs($this->buyer2);
        $this->postJson('/api/buyer/proposals', [
            'listing_id' => $listing->id,
            'proposed_quantity_kg' => 500,
            'proposed_price' => '49.000 đ/kg',
            'pickup_date' => '2027-02-23',
            'pickup_method' => 'AT_FARM',
        ])->assertStatus(201);

        // Farmer accepts P1 & both confirm -> 2000 kg committed
        Sanctum::actingAs($this->farmer);
        $agId = (int) $this->postJson("/api/farmer/proposals/{$p1}/accept")
            ->assertStatus(200)
            ->json('agreement.id');
        $this->postJson("/api/agreements/{$agId}/confirm")->assertStatus(200);

        Sanctum::actingAs($this->buyer1);
        $this->postJson("/api/agreements/{$agId}/confirm")->assertStatus(200);

        // Once P1 is ACCEPTED (no longer PENDING), Buyer 1 can legitimately submit a new PENDING proposal for remaining supply
        $this->postJson('/api/buyer/proposals', [
            'listing_id' => $listing->id,
            'proposed_quantity_kg' => 1000,
            'proposed_price' => '47.000 đ/kg',
            'pickup_date' => '2027-02-22',
            'pickup_method' => 'AT_FARM',
        ])->assertStatus(201);

        // Verify Buyer 1 dashboard strictly matches real data
        $dashRes = $this->getJson('/api/buyer/dashboard')
            ->assertStatus(200)
            ->assertJsonPath('data.demands.total', 1)
            ->assertJsonPath('data.demands.pending_moderation', 1)
            ->assertJsonPath('data.proposals.total', 2)
            ->assertJsonPath('data.proposals.pending', 1)
            ->assertJsonPath('data.proposals.accepted', 1)
            ->assertJsonPath('data.agreements.total', 1)
            ->assertJsonPath('data.agreements.confirmed', 1)
            ->assertJsonPath('data.agreements.active_count', 1)
            ->assertJsonPath('data.agreements.total_committed_quantity_kg', '2000.00')
            ->assertJsonPath('data.agreements.total_reserved_quantity_kg', '0.00')
            ->assertJsonCount(2, 'data.recent_proposals')
            ->assertJsonCount(1, 'data.recent_agreements');

        $json = (string) json_encode($dashRes->json());
        $this->assertStringNotContainsString('10.3512345', $json);
        $this->assertStringNotContainsString('0911888777', $json);

        // Buyer 2 dashboard sees ONLY Buyer 2's 1 proposal & 0 demands/agreements
        Sanctum::actingAs($this->buyer2);
        $this->getJson('/api/buyer/dashboard')
            ->assertStatus(200)
            ->assertJsonPath('data.demands.total', 0)
            ->assertJsonPath('data.proposals.total', 1)
            ->assertJsonPath('data.agreements.total', 0);
    }

    public function test_approved_supply_detail_and_expanded_filters_enforce_privacy_and_visibility(): void
    {
        $supply1 = $this->createAndApproveListing($this->season1, '2000.00', '2027-02-20');
        $supply2 = $this->createAndApproveListing($this->season2, '6000.00', '2027-05-15');

        // Create unapproved PENDING listing (must return 404 to Buyer)
        Sanctum::actingAs($this->farmer);
        $pendingId = (int) $this->postJson('/api/farmer/harvest-listings', [
            'crop_season_id' => $this->season1->id,
            'expected_quantity_kg' => 1500,
            'expected_harvest_date' => '2027-02-25',
            'packaging_spec' => 'Sọt 20kg',
        ])->assertStatus(201)->json('data.id');

        Sanctum::actingAs($this->buyer1);

        // Detail endpoint works for approved supply & hides private GPS / contact / expected_yield_kg
        $detailRes = $this->getJson("/api/buyer/approved-supplies/{$supply1->id}")
            ->assertStatus(200)
            ->assertJsonPath('data.id', $supply1->id)
            ->assertJsonPath('data.expected_quantity_kg', '2000.00')
            ->assertJsonPath('data.reserved_quantity_kg', '0.00')
            ->assertJsonPath('data.committed_quantity_kg', '0.00')
            ->assertJsonPath('data.available_quantity_kg', '2000.00')
            ->assertJsonPath('data.can_submit_proposal', true)
            ->assertJsonPath('data.location.is_gps_public', false);

        $detailJson = (string) json_encode($detailRes->json());
        $this->assertStringNotContainsString('10.3512345', $detailJson);
        $this->assertStringNotContainsString('105.9123456', $detailJson);
        $this->assertStringNotContainsString('0911888777', $detailJson);
        $this->assertStringNotContainsString('0911666555', $detailJson);
        $this->assertStringNotContainsString('vuonnambo', $detailJson);
        $this->assertStringNotContainsString('9999.00', $detailJson);

        // Pending listing or non-numeric id returns 404
        $this->getJson("/api/buyer/approved-supplies/{$pendingId}")->assertStatus(404);
        $this->getJson('/api/buyer/approved-supplies/abc')->assertStatus(404);

        // Expanded filters: min_quantity_kg & max_quantity_kg
        $this->getJson('/api/buyer/approved-supplies?min_quantity_kg=3000')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $supply2->id);

        $this->getJson('/api/buyer/approved-supplies?max_quantity_kg=2500')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $supply1->id);

        // Expanded filters: harvest_from + harvest_to
        $this->getJson('/api/buyer/approved-supplies?harvest_from=2027-02-01&harvest_to=2027-03-01')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $supply1->id);

        // Expanded filters: commune_code
        $this->getJson('/api/buyer/approved-supplies?commune_code=29501')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $supply2->id);
    }
}
