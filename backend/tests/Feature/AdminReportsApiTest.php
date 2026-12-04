<?php

namespace Tests\Feature;

use App\Models\BuyerDemand;
use App\Models\CropSeason;
use App\Models\HarvestListing;
use App\Models\ProcurementAgreement;
use App\Models\ProductionArea;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminReportsApiTest extends TestCase
{
    private User $farmer;
    private User $buyer;
    private User $admin;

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
        DB::table('personal_access_tokens')->delete();
        DB::table('administrative_units')->whereNotNull('parent_code')->delete();
        DB::table('administrative_units')->delete();
        DB::table('users')->delete();
    }

    private function seedFixtures(): void
    {
        DB::table('administrative_units')->insert([
            ['code' => '82', 'name' => 'Tỉnh Đồng Tháp', 'level' => 'PROVINCE', 'parent_code' => null],
            ['code' => '80', 'name' => 'Tỉnh Tây Ninh', 'level' => 'PROVINCE', 'parent_code' => null],
            ['code' => '28405', 'name' => 'Xã Mỹ Đức Tây', 'level' => 'COMMUNE', 'parent_code' => '82'],
            ['code' => '25401', 'name' => 'Xã Thạnh Đức', 'level' => 'COMMUNE', 'parent_code' => '80'],
        ]);

        $this->farmer = User::create([
            'phone' => '0911555001',
            'password' => Hash::make('secret123'),
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Nguyễn Văn Báo Cáo',
            'status' => 'ACTIVE',
        ]);

        $this->buyer = User::create([
            'phone' => '0922555001',
            'password' => Hash::make('secret123'),
            'role' => 'BUYER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Trần Thị Thu Mua',
            'status' => 'ACTIVE',
        ]);

        $this->admin = User::create([
            'phone' => '0999555001',
            'password' => Hash::make('secret123'),
            'role' => 'ADMIN',
            'account_type' => null,
            'full_name' => 'Quản trị viên Báo cáo',
            'status' => 'ACTIVE',
        ]);

        DB::table('farmer_profiles')->insert([
            'user_id' => $this->farmer->id,
            'farm_name' => 'Vườn Báo Cáo Bí Mật',
            'contact_person' => 'Chú Ba Báo Cáo',
            'phone_contact' => '0911999888',
            'zalo_phone' => '0911777666',
            'commune_code' => '28405',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        DB::table('buyer_profiles')->insert([
            'user_id' => $this->buyer->id,
            'company_name' => 'Công ty Báo Cáo',
            'buyer_type' => 'PURCHASING_COMPANY',
            'commune_code' => '25401',
            'address_detail' => '200 QL22',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    public function test_reports_endpoint_enforces_admin_only_authorization(): void
    {
        $this->getJson('/api/admin/reports')->assertStatus(401);

        Sanctum::actingAs($this->farmer);
        $this->getJson('/api/admin/reports')->assertStatus(403);

        Sanctum::actingAs($this->buyer);
        $this->getJson('/api/admin/reports')->assertStatus(403);

        Sanctum::actingAs($this->admin);
        $this->getJson('/api/admin/reports?months=99')->assertStatus(422);
        $this->getJson('/api/admin/reports?months=6')->assertStatus(200);
    }

    public function test_reports_accurately_normalizes_area_avoids_double_counting_and_matches_dashboard_and_pending_queue(): void
    {
        // Area 1: 2.50 ha (ACTIVE, Dong Thap) with exact private GPS
        $areaHa = ProductionArea::create([
            'farmer_id' => $this->farmer->id,
            'commune_code' => '28405',
            'name' => 'Vườn Xoài 1',
            'area_value' => 2.50,
            'area_unit' => 'ha',
            'exact_latitude' => 10.4567891,
            'exact_longitude' => 105.6543219,
            'is_gps_public' => false,
            'is_stats_public' => false,
            'status' => ProductionArea::STATUS_ACTIVE,
        ]);

        // Area 2: 5000 m2 = 0.50 ha (ACTIVE, Tay Ninh)
        $areaM2 = ProductionArea::create([
            'farmer_id' => $this->farmer->id,
            'commune_code' => '25401',
            'name' => 'Vườn Bưởi 2',
            'area_value' => 5000.00,
            'area_unit' => 'm2',
            'is_gps_public' => false,
            'is_stats_public' => false,
            'status' => ProductionArea::STATUS_ACTIVE,
        ]);

        // Area 3: 10.00 ha (INACTIVE -> must NOT be added to total_area_ha)
        ProductionArea::create([
            'farmer_id' => $this->farmer->id,
            'commune_code' => '28405',
            'name' => 'Vườn Tạm Ngưng',
            'area_value' => 10.00,
            'area_unit' => 'ha',
            'status' => ProductionArea::STATUS_INACTIVE,
        ]);

        // Two non-cancelled Mango seasons on the SAME 2.50 ha area (must NOT double-count 2.50 ha -> 5.00 ha!)
        $season1 = CropSeason::create([
            'production_area_id' => $areaHa->id,
            'season_name' => 'Vụ Xoài 1',
            'crop_name' => 'Xoài',
            'variety' => 'Cát Hòa Lộc',
            'category' => 'fruit',
            'expected_yield_kg' => '5000.00',
            'start_date' => '2026-10-01',
            'expected_harvest_start' => '2027-02-10',
            'expected_harvest_end' => '2027-03-05',
            'status' => CropSeason::STATUS_ACTIVE,
        ]);

        $season2 = CropSeason::create([
            'production_area_id' => $areaHa->id,
            'season_name' => 'Vụ Xoài 2',
            'crop_name' => 'Xoài',
            'variety' => 'Cát Chu',
            'category' => 'fruit',
            'expected_yield_kg' => '3000.00',
            'start_date' => '2026-11-01',
            'expected_harvest_start' => '2027-03-10',
            'expected_harvest_end' => '2027-04-05',
            'status' => CropSeason::STATUS_PLANNING,
        ]);

        // One Pomelo season on the 5000 m2 (0.50 ha) area
        CropSeason::create([
            'production_area_id' => $areaM2->id,
            'season_name' => 'Vụ Bưởi 1',
            'crop_name' => 'Bưởi',
            'variety' => 'Da Xanh',
            'category' => 'fruit',
            'expected_yield_kg' => '2000.00',
            'start_date' => '2026-11-05',
            'expected_harvest_start' => '2027-02-15',
            'expected_harvest_end' => '2027-03-15',
            'status' => CropSeason::STATUS_HARVESTING,
        ]);

        // One CANCELLED season (must NOT count in non_cancelled_total or crop_structure)
        CropSeason::create([
            'production_area_id' => $areaM2->id,
            'season_name' => 'Vụ Đã Hủy',
            'crop_name' => 'Sầu riêng',
            'variety' => 'Ri6',
            'category' => 'fruit',
            'expected_yield_kg' => '1000.00',
            'start_date' => '2026-10-15',
            'expected_harvest_start' => '2027-02-01',
            'expected_harvest_end' => '2027-02-28',
            'status' => CropSeason::STATUS_CANCELLED,
        ]);

        // Listings:
        // 1) PENDING + AVAILABLE (actionable = 1, registered = 4000 kg)
        DB::table('harvest_listings')->insert([
            'code' => 'HL-ACT-001',
            'trace_code' => 'TRC-ACT-001',
            'farmer_id' => $this->farmer->id,
            'crop_season_id' => $season1->id,
            'expected_quantity_kg' => 4000.00,
            'committed_quantity_kg' => 0,
            'reserved_quantity_kg' => 0,
            'expected_harvest_date' => '2027-02-15',
            'harvest_window_days' => 5,
            'packaging_spec' => 'Thùng 10kg',
            'status' => HarvestListing::STATUS_AVAILABLE,
            'moderation_status' => HarvestListing::MODERATION_PENDING,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        // 2) PENDING + CANCELLED (must NOT appear in pending KPI or PENDING queue!)
        DB::table('harvest_listings')->insert([
            'code' => 'HL-CAN-002',
            'trace_code' => 'TRC-CAN-002',
            'farmer_id' => $this->farmer->id,
            'crop_season_id' => $season2->id,
            'expected_quantity_kg' => 9000.00,
            'committed_quantity_kg' => 0,
            'reserved_quantity_kg' => 0,
            'expected_harvest_date' => '2027-02-20',
            'harvest_window_days' => 5,
            'packaging_spec' => 'Thùng 10kg',
            'status' => HarvestListing::STATUS_CANCELLED,
            'moderation_status' => HarvestListing::MODERATION_PENDING,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        // 3) PENDING + CLOSED (must NOT appear in pending KPI or PENDING queue!)
        DB::table('harvest_listings')->insert([
            'code' => 'HL-CLS-003',
            'trace_code' => 'TRC-CLS-003',
            'farmer_id' => $this->farmer->id,
            'crop_season_id' => $season2->id,
            'expected_quantity_kg' => 2500.00,
            'committed_quantity_kg' => 0,
            'reserved_quantity_kg' => 0,
            'expected_harvest_date' => '2027-02-22',
            'harvest_window_days' => 5,
            'packaging_spec' => 'Thùng 10kg',
            'status' => HarvestListing::STATUS_CLOSED,
            'moderation_status' => HarvestListing::MODERATION_PENDING,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        // 4) APPROVED + AVAILABLE (approved = 1, registered += 3000 kg, approved_supply = 3000 kg)
        $approvedListingId = DB::table('harvest_listings')->insertGetId([
            'code' => 'HL-APP-004',
            'trace_code' => 'TRC-APP-004',
            'farmer_id' => $this->farmer->id,
            'crop_season_id' => $season1->id,
            'expected_quantity_kg' => 3000.00,
            'committed_quantity_kg' => 0,
            'reserved_quantity_kg' => 0,
            'expected_harvest_date' => '2027-02-25',
            'harvest_window_days' => 5,
            'packaging_spec' => 'Thùng 10kg',
            'status' => HarvestListing::STATUS_AVAILABLE,
            'moderation_status' => HarvestListing::MODERATION_APPROVED,
            'published_at' => now(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        // Buyer Demands:
        // 1) PENDING + OPEN (actionable = 1)
        DB::table('buyer_demands')->insert([
            'code' => 'BD-OPN-001',
            'buyer_id' => $this->buyer->id,
            'title' => 'Cần mua Xoài',
            'crop_name' => 'Xoài',
            'category' => 'fruit',
            'required_quantity_kg' => 2000.00,
            'province_code' => '82',
            'needed_from_date' => '2027-02-01',
            'needed_to_date' => '2027-03-01',
            'pickup_method' => BuyerDemand::PICKUP_AT_FARM,
            'status' => BuyerDemand::STATUS_OPEN,
            'moderation_status' => BuyerDemand::MODERATION_PENDING,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        // 2) PENDING + CANCELLED & 3) PENDING + FULFILLED (must NOT appear in pending KPI or PENDING queue!)
        foreach ([
            ['BD-CAN-002', BuyerDemand::STATUS_CANCELLED],
            ['BD-FUL-003', BuyerDemand::STATUS_FULFILLED],
        ] as [$code, $st]) {
            DB::table('buyer_demands')->insert([
                'code' => $code,
                'buyer_id' => $this->buyer->id,
                'title' => "Nhu cầu {$code}",
                'crop_name' => 'Bưởi',
                'category' => 'fruit',
                'required_quantity_kg' => 1500.00,
                'province_code' => '80',
                'needed_from_date' => '2027-02-01',
                'needed_to_date' => '2027-03-01',
                'pickup_method' => BuyerDemand::PICKUP_NEGOTIABLE,
                'status' => $st,
                'moderation_status' => BuyerDemand::MODERATION_PENDING,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }

        // Proposal + Confirmed Agreement (1500 kg committed)
        $proposalId = DB::table('purchase_proposals')->insertGetId([
            'listing_id' => $approvedListingId,
            'buyer_id' => $this->buyer->id,
            'farmer_id' => $this->farmer->id,
            'proposed_quantity_kg' => 1500.00,
            'proposed_price' => '35.000 đ/kg',
            'pickup_date' => '2027-02-25',
            'pickup_method' => 'AT_FARM',
            'status' => 'ACCEPTED',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        DB::table('procurement_agreements')->insert([
            'code' => 'PA-RPT-001',
            'proposal_id' => $proposalId,
            'listing_id' => $approvedListingId,
            'farmer_id' => $this->farmer->id,
            'buyer_id' => $this->buyer->id,
            'agreed_crop_name' => 'Xoài',
            'agreed_variety' => 'Cát Hòa Lộc',
            'agreed_quantity_kg' => 1500.00,
            'agreed_price' => '35.000 đ/kg',
            'agreed_packaging' => 'Thùng 10kg',
            'agreed_pickup_date' => '2027-02-25',
            'agreed_pickup_method' => 'AT_FARM',
            'status' => ProcurementAgreement::STATUS_CONFIRMED,
            'farmer_confirmed_at' => now(),
            'buyer_confirmed_at' => now(),
            'confirmed_at' => now(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        Sanctum::actingAs($this->admin);

        // 1. Verify Pending Queues exclude CANCELLED / CLOSED / FULFILLED, while ALL still returns all records
        $this->getJson('/api/admin/harvest-listings?moderation_status=PENDING')
            ->assertStatus(200)
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.code', 'HL-ACT-001');

        $this->getJson('/api/admin/harvest-listings?moderation_status=ALL')
            ->assertStatus(200)
            ->assertJsonPath('meta.total', 4);

        $this->getJson('/api/admin/buyer-demands?moderation_status=PENDING')
            ->assertStatus(200)
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.code', 'BD-OPN-001');

        $this->getJson('/api/admin/buyer-demands?moderation_status=ALL')
            ->assertStatus(200)
            ->assertJsonPath('meta.total', 3);

        // 2. Verify Dashboard KPI and Reports API return IDENTICAL core numbers
        $dashRes = $this->getJson('/api/admin/dashboard')->assertStatus(200);
        $reportRes = $this->getJson('/api/admin/reports?months=6')->assertStatus(200);

        $dashRes
            ->assertJsonPath('data.moderation.pending_listings', 1)
            ->assertJsonPath('data.moderation.approved_listings', 1)
            ->assertJsonPath('data.moderation.pending_demands', 1)
            ->assertJsonPath('data.moderation.total_pending', 2);

        $reportRes
            ->assertJsonPath('data.period_months', 6)
            ->assertJsonPath('data.accounts.total_managed', 2)
            ->assertJsonPath('data.moderation.pending_listings', $dashRes->json('data.moderation.pending_listings'))
            ->assertJsonPath('data.moderation.approved_listings', $dashRes->json('data.moderation.approved_listings'))
            ->assertJsonPath('data.moderation.pending_demands', $dashRes->json('data.moderation.pending_demands'))
            ->assertJsonPath('data.moderation.total_pending', $dashRes->json('data.moderation.total_pending'))
            ->assertJsonPath('data.connections.total_committed_quantity_kg', $dashRes->json('data.connections.total_committed_quantity_kg'))
            // Cultivation math verification (2.50 ha + 5000 m2 [0.50 ha] = 3.00 ha; INACTIVE 10 ha excluded; zero multi-season double count)
            ->assertJsonPath('data.cultivation.active_areas_count', 2)
            ->assertJsonPath('data.cultivation.inactive_areas_count', 1)
            ->assertJsonPath('data.cultivation.total_area_ha', '3.00')
            ->assertJsonPath('data.cultivation.total_seasons_non_cancelled', 3)
            ->assertJsonPath('data.cultivation.seasons_by_status.CANCELLED', 1)
            ->assertJsonPath('data.cultivation.registered_supply_kg', '7000.00')
            ->assertJsonPath('data.cultivation.approved_supply_kg', '3000.00')
            // Crop structure: Mango has 2 seasons on 1 distinct active area (2.50 ha, NOT 5.00 ha!)
            ->assertJsonPath('data.cultivation.crop_structure.0.crop_name', 'Xoài')
            ->assertJsonPath('data.cultivation.crop_structure.0.seasons_count', 2)
            ->assertJsonPath('data.cultivation.crop_structure.0.active_areas_count', 1)
            ->assertJsonPath('data.cultivation.crop_structure.0.area_ha', '2.50')
            // Monthly trends array has exact length 6
            ->assertJsonCount(6, 'data.monthly_trends');

        // 3. Privacy guard: ZERO private phone / Zalo / exact GPS leaked in /api/admin/reports
        $encoded = (string) json_encode($reportRes->json());
        $this->assertStringNotContainsString('0911999888', $encoded);
        $this->assertStringNotContainsString('0911777666', $encoded);
        $this->assertStringNotContainsString('10.4567891', $encoded);
        $this->assertStringNotContainsString('105.6543219', $encoded);
        $this->assertStringNotContainsString('Vườn Báo Cáo Bí Mật', $encoded);
    }
}
