<?php

namespace Tests\Feature;

use App\Models\CropSeason;
use App\Models\FarmingLog;
use App\Models\HarvestListing;
use App\Models\ProductionArea;
use App\Models\User;
use App\Services\MekaAi\AgronomyContextHelper;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class FarmerPortalAnalyticsApiTest extends TestCase
{
    private User $farmer;
    private User $otherFarmer;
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
        DB::table('farmer_reminders')->delete();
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
            'phone' => '0911777001',
            'password' => Hash::make('secret123'),
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Trần Văn Nông Dân',
            'status' => 'ACTIVE',
        ]);

        $this->otherFarmer = User::create([
            'phone' => '0911777002',
            'password' => Hash::make('secret123'),
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Lê Thị Nông Hộ Khác',
            'status' => 'ACTIVE',
        ]);

        $this->buyer = User::create([
            'phone' => '0911777003',
            'password' => Hash::make('secret123'),
            'role' => 'BUYER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Công ty Thu Mua ABC',
            'status' => 'ACTIVE',
        ]);

        $this->admin = User::create([
            'phone' => '0911777004',
            'password' => Hash::make('secret123'),
            'role' => 'ADMIN',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Quản trị viên',
            'status' => 'ACTIVE',
        ]);
    }

    public function test_dashboard_reports_and_calendar_require_farmer_role(): void
    {
        $this->getJson('/api/farmer/dashboard')->assertStatus(401);
        $this->getJson('/api/farmer/reports')->assertStatus(401);
        $this->getJson('/api/farmer/calendar')->assertStatus(401);

        Sanctum::actingAs($this->buyer);
        $this->getJson('/api/farmer/dashboard')->assertStatus(403);
        $this->getJson('/api/farmer/reports')->assertStatus(403);
        $this->getJson('/api/farmer/calendar')->assertStatus(403);

        Sanctum::actingAs($this->admin);
        $this->getJson('/api/farmer/dashboard')->assertStatus(403);
    }

    public function test_dashboard_and_reports_normalize_area_avoid_double_counting_and_isolate_farmer(): void
    {
        $today = CarbonImmutable::today();

        // Farmer 1: 2 areas (1.5 ha + 5000 m2 = 2.0 ha total)
        $areaA = ProductionArea::create([
            'farmer_id' => $this->farmer->id,
            'commune_code' => '28405',
            'name' => 'Vườn Bưởi Mỹ Đức Tây',
            'area_value' => '1.50',
            'area_unit' => 'ha',
            'exact_latitude' => 10.3512345,
            'exact_longitude' => 105.9123456,
            'status' => 'ACTIVE',
        ]);
        $areaB = ProductionArea::create([
            'farmer_id' => $this->farmer->id,
            'commune_code' => '28405',
            'name' => 'Ruộng Lúa Nếp 5000m2',
            'area_value' => '5000.00',
            'area_unit' => 'm2',
            'status' => 'ACTIVE',
        ]);

        // Farmer 2 area (must NEVER appear in Farmer 1 stats)
        $otherArea = ProductionArea::create([
            'farmer_id' => $this->otherFarmer->id,
            'commune_code' => '25401',
            'name' => 'Vườn Riêng Của Nông Dân Khác',
            'area_value' => '9.00',
            'area_unit' => 'ha',
            'status' => 'ACTIVE',
        ]);

        $seasonA1 = CropSeason::create([
            'production_area_id' => $areaA->id,
            'season_name' => 'Bưởi Xuân 2027',
            'crop_name' => 'Bưởi',
            'variety' => 'Da xanh',
            'category' => 'fruit',
            'expected_yield_kg' => '8000.00',
            'start_date' => $today->subDays(30)->format('Y-m-d'),
            'expected_harvest_start' => $today->addDays(10)->format('Y-m-d'),
            'expected_harvest_end' => $today->addDays(25)->format('Y-m-d'),
            'status' => 'ACTIVE',
        ]);
        // Second season on same areaA -> area must NOT be double counted
        $seasonA2 = CropSeason::create([
            'production_area_id' => $areaA->id,
            'season_name' => 'Bưởi Thu 2027',
            'crop_name' => 'Bưởi',
            'variety' => 'Da xanh',
            'category' => 'fruit',
            'expected_yield_kg' => '2000.00',
            'start_date' => $today->subDays(10)->format('Y-m-d'),
            'expected_harvest_start' => $today->addDays(40)->format('Y-m-d'),
            'expected_harvest_end' => $today->addDays(55)->format('Y-m-d'),
            'status' => 'PLANNING',
        ]);
        CropSeason::create([
            'production_area_id' => $otherArea->id,
            'season_name' => 'Vụ Ngoại Lai',
            'crop_name' => 'Sầu riêng',
            'variety' => 'Ri6',
            'category' => 'fruit',
            'expected_yield_kg' => '99999.00',
            'start_date' => $today->subDays(5)->format('Y-m-d'),
            'expected_harvest_start' => $today->addDays(15)->format('Y-m-d'),
            'expected_harvest_end' => $today->addDays(30)->format('Y-m-d'),
            'status' => 'ACTIVE',
        ]);

        // Active approved listing (5000 kg) + active pending listing (1000 kg) + cancelled pending listing (3000 kg)
        $activeApproved = new HarvestListing();
        $activeApproved->code = 'HL-F5-001';
        $activeApproved->trace_code = 'TR-F5-001';
        $activeApproved->crop_season_id = $seasonA1->id;
        $activeApproved->farmer_id = $this->farmer->id;
        $activeApproved->expected_quantity_kg = '5000.00';
        $activeApproved->committed_quantity_kg = '0.00';
        $activeApproved->reserved_quantity_kg = '0.00';
        $activeApproved->expected_harvest_date = $today->addDays(12)->format('Y-m-d');
        $activeApproved->harvest_window_days = 5;
        $activeApproved->packaging_spec = 'Sọt nhựa';
        $activeApproved->status = HarvestListing::STATUS_AVAILABLE;
        $activeApproved->moderation_status = HarvestListing::MODERATION_APPROVED;
        $activeApproved->published_at = now();
        $activeApproved->save();

        $activePending = new HarvestListing();
        $activePending->code = 'HL-F5-002';
        $activePending->trace_code = 'TR-F5-002';
        $activePending->crop_season_id = $seasonA2->id;
        $activePending->farmer_id = $this->farmer->id;
        $activePending->expected_quantity_kg = '1000.00';
        $activePending->committed_quantity_kg = '0.00';
        $activePending->reserved_quantity_kg = '0.00';
        $activePending->expected_harvest_date = $today->addDays(42)->format('Y-m-d');
        $activePending->harvest_window_days = 5;
        $activePending->packaging_spec = 'Thùng carton';
        $activePending->status = HarvestListing::STATUS_AVAILABLE;
        $activePending->moderation_status = HarvestListing::MODERATION_PENDING;
        $activePending->save();

        // CANCELLED listing that still has moderation_status=PENDING -> MUST NOT be counted as pending!
        $cancelledPending = new HarvestListing();
        $cancelledPending->code = 'HL-F5-003';
        $cancelledPending->trace_code = 'TR-F5-003';
        $cancelledPending->crop_season_id = $seasonA1->id;
        $cancelledPending->farmer_id = $this->farmer->id;
        $cancelledPending->expected_quantity_kg = '3000.00';
        $cancelledPending->committed_quantity_kg = '0.00';
        $cancelledPending->reserved_quantity_kg = '0.00';
        $cancelledPending->expected_harvest_date = $today->addDays(15)->format('Y-m-d');
        $cancelledPending->harvest_window_days = 5;
        $cancelledPending->packaging_spec = 'Tại vườn';
        $cancelledPending->status = HarvestListing::STATUS_CANCELLED;
        $cancelledPending->moderation_status = HarvestListing::MODERATION_PENDING;
        $cancelledPending->save();

        FarmingLog::create([
            'crop_season_id' => $seasonA1->id,
            'log_date' => $today->format('Y-m-d'),
            'activity_type' => FarmingLog::ACTIVITY_WATERING,
            'title' => 'Tưới nước buổi sáng',
            'description' => 'Tưới nhỏ giọt 30 phút.',
        ]);

        Sanctum::actingAs($this->farmer);

        // 1. Dashboard check
        $dashRes = $this->getJson('/api/farmer/dashboard')->assertStatus(200);
        $dashData = $dashRes->json('data');

        $this->assertEquals(2, $dashData['kpis']['production_areas']['total']);
        $this->assertEquals(2.0, (float) $dashData['kpis']['production_areas']['total_area_ha']);
        $this->assertEquals(2, $dashData['kpis']['seasons']['total']);
        $this->assertEquals('10000.00', $dashData['yield_output']['season_expected_yield_total_kg']);
        $this->assertEquals('6000.00', $dashData['yield_output']['listed_harvest_quantity_total_kg']);
        $this->assertTrue($dashData['yield_output']['double_counting_prevented']);
        // Actionable pending = 1 (excludes cancelledPending!)
        $this->assertEquals(3, $dashData['kpis']['harvest_listings']['total']);
        $this->assertEquals(1, $dashData['kpis']['harvest_listings']['pending']);
        $this->assertEquals(1, $dashData['kpis']['harvest_listings']['approved']);
        $this->assertEquals(1, $dashData['kpis']['harvest_listings']['cancelled']);

        // 2. Reports check (consistent with Dashboard!)
        $repRes = $this->getJson('/api/farmer/reports?months=6')->assertStatus(200);
        $repData = $repRes->json('data');

        $this->assertEquals(6, $repData['months']);
        $this->assertCount(6, $repData['monthly_series']);
        $this->assertEquals(2.0, (float) $repData['summary']['total_area_ha']);
        $this->assertEquals('10000.00', $repData['summary']['season_expected_yield_total_kg']);
        $this->assertEquals('6000.00', $repData['summary']['listed_harvest_quantity_total_kg']);
        $this->assertEquals(60.0, (float) $repData['summary']['supply_registration_rate_pct']);
        $this->assertEquals(1, $repData['summary']['listings_pending']);
        $this->assertEquals(1, $repData['summary']['farming_logs_count']);
        $this->assertTrue($repData['has_monthly_activity']);
        $this->assertCount(2, $repData['areas_breakdown']);

        // 3. Farmer harvest listings filter regression check
        $pendingFilterRes = $this->getJson('/api/farmer/harvest-listings?moderation_status=PENDING')->assertStatus(200);
        $this->assertCount(1, $pendingFilterRes->json('data'));
        $this->assertEquals('HL-F5-002', $pendingFilterRes->json('data.0.code'));
        $this->assertEquals(1, $pendingFilterRes->json('summary.pending'));
        $this->assertEquals(3, $pendingFilterRes->json('summary.total'));

        // Full history of CANCELLED listings MUST still be visible when querying status=CANCELLED
        $cancelledFilterRes = $this->getJson('/api/farmer/harvest-listings?status=CANCELLED')->assertStatus(200);
        $this->assertCount(1, $cancelledFilterRes->json('data'));
        $this->assertEquals('HL-F5-003', $cancelledFilterRes->json('data.0.code'));

        // 4. Calendar check
        $monthParam = $today->format('Y-m');
        $calRes = $this->getJson("/api/farmer/calendar?month={$monthParam}")->assertStatus(200);
        $calData = $calRes->json('data');
        $this->assertEquals($monthParam, $calData['month']);
        $eventTypes = array_column($calData['events'], 'type');
        $this->assertContains('FARMING_LOG', $eventTypes);
    }

    public function test_editing_season_or_area_does_not_reset_cancelled_or_closed_listings_to_pending(): void
    {
        $area = ProductionArea::create([
            'farmer_id' => $this->farmer->id,
            'commune_code' => '28405',
            'name' => 'Vườn Xoài Cát',
            'area_value' => '2.00',
            'area_unit' => 'ha',
            'farming_standard' => 'VietGAP',
            'status' => 'ACTIVE',
        ]);

        $season = CropSeason::create([
            'production_area_id' => $area->id,
            'season_name' => 'Xoài Chính Vụ',
            'crop_name' => 'Xoài',
            'variety' => 'Cát Hòa Lộc',
            'category' => 'fruit',
            'expected_yield_kg' => '5000.00',
            'start_date' => '2026-11-01',
            'expected_harvest_start' => '2027-02-01',
            'expected_harvest_end' => '2027-03-01',
            'status' => 'ACTIVE',
        ]);

        $activeListing = new HarvestListing();
        $activeListing->code = 'HL-ACT-1';
        $activeListing->trace_code = 'TR-ACT-1';
        $activeListing->crop_season_id = $season->id;
        $activeListing->farmer_id = $this->farmer->id;
        $activeListing->expected_quantity_kg = '1500.00';
        $activeListing->expected_harvest_date = '2027-02-10';
        $activeListing->harvest_window_days = 5;
        $activeListing->packaging_spec = 'Thùng xốp';
        $activeListing->status = HarvestListing::STATUS_AVAILABLE;
        $activeListing->moderation_status = HarvestListing::MODERATION_APPROVED;
        $activeListing->published_at = now();
        $activeListing->save();

        $cancelledListing = new HarvestListing();
        $cancelledListing->code = 'HL-CAN-1';
        $cancelledListing->trace_code = 'TR-CAN-1';
        $cancelledListing->crop_season_id = $season->id;
        $cancelledListing->farmer_id = $this->farmer->id;
        $cancelledListing->expected_quantity_kg = '1000.00';
        $cancelledListing->expected_harvest_date = '2027-02-15';
        $cancelledListing->harvest_window_days = 5;
        $cancelledListing->packaging_spec = 'Sọt nhựa';
        $cancelledListing->status = HarvestListing::STATUS_CANCELLED;
        $cancelledListing->moderation_status = HarvestListing::MODERATION_APPROVED;
        $cancelledListing->published_at = now();
        $cancelledListing->save();

        $closedListing = new HarvestListing();
        $closedListing->code = 'HL-CLS-1';
        $closedListing->trace_code = 'TR-CLS-1';
        $closedListing->crop_season_id = $season->id;
        $closedListing->farmer_id = $this->farmer->id;
        $closedListing->expected_quantity_kg = '800.00';
        $closedListing->expected_harvest_date = '2027-02-18';
        $closedListing->harvest_window_days = 5;
        $closedListing->packaging_spec = 'Thùng carton';
        $closedListing->status = HarvestListing::STATUS_CLOSED;
        $closedListing->moderation_status = HarvestListing::MODERATION_APPROVED;
        $closedListing->published_at = now();
        $closedListing->save();

        Sanctum::actingAs($this->farmer);

        // Edit substantive field on season (variety)
        $this->patchJson("/api/farmer/seasons/{$season->id}", [
            'variety' => 'Cát Chu',
        ])->assertStatus(200);

        $this->assertEquals(HarvestListing::MODERATION_PENDING, $activeListing->fresh()->moderation_status);
        $this->assertEquals(HarvestListing::MODERATION_APPROVED, $cancelledListing->fresh()->moderation_status);
        $this->assertEquals(HarvestListing::MODERATION_APPROVED, $closedListing->fresh()->moderation_status);

        // Re-approve active listing, then edit substantive field on production area (farming_standard)
        $activeListing->refresh();
        $activeListing->moderation_status = HarvestListing::MODERATION_APPROVED;
        $activeListing->published_at = now();
        $activeListing->save();

        $this->putJson("/api/farmer/production-areas/{$area->id}", [
            'name' => $area->name,
            'commune_code' => $area->commune_code,
            'area_value' => $area->area_value,
            'area_unit' => $area->area_unit,
            'farming_standard' => 'GlobalGAP',
            'status' => 'ACTIVE',
        ])->assertStatus(200);

        $this->assertEquals(HarvestListing::MODERATION_PENDING, $activeListing->fresh()->moderation_status);
        $this->assertEquals(HarvestListing::MODERATION_APPROVED, $cancelledListing->fresh()->moderation_status);
        $this->assertEquals(HarvestListing::MODERATION_APPROVED, $closedListing->fresh()->moderation_status);
    }

    public function test_meka_ai_personal_context_supports_owned_season_blocks_foreign_and_hides_gps(): void
    {
        $ownArea = ProductionArea::create([
            'farmer_id' => $this->farmer->id,
            'commune_code' => '28405',
            'name' => 'Vườn Sầu Riêng Ri6',
            'area_value' => '1.20',
            'area_unit' => 'ha',
            'exact_latitude' => 10.4567891,
            'exact_longitude' => 105.6543219,
            'farming_standard' => 'VietGAP',
            'status' => 'ACTIVE',
        ]);
        $ownSeason = CropSeason::create([
            'production_area_id' => $ownArea->id,
            'season_name' => 'Vụ Nghịch 2027',
            'crop_name' => 'Sầu riêng',
            'variety' => 'Ri6',
            'category' => 'fruit',
            'expected_yield_kg' => '4500.00',
            'start_date' => '2026-10-01',
            'expected_harvest_start' => '2027-03-01',
            'expected_harvest_end' => '2027-04-01',
            'status' => 'ACTIVE',
        ]);
        FarmingLog::create([
            'crop_season_id' => $ownSeason->id,
            'log_date' => '2026-12-01',
            'activity_type' => FarmingLog::ACTIVITY_FERTILIZING,
            'title' => 'Bón phân hữu cơ đợt 2',
            'description' => 'Bón gốc định kỳ.',
        ]);

        $otherArea = ProductionArea::create([
            'farmer_id' => $this->otherFarmer->id,
            'commune_code' => '25401',
            'name' => 'Vườn Bí Mật Người Khác',
            'area_value' => '5.00',
            'area_unit' => 'ha',
            'status' => 'ACTIVE',
        ]);
        $otherSeason = CropSeason::create([
            'production_area_id' => $otherArea->id,
            'season_name' => 'Mùa Vụ Bí Mật',
            'crop_name' => 'Mãng cầu',
            'variety' => 'Na',
            'category' => 'fruit',
            'start_date' => '2026-10-01',
            'expected_harvest_start' => '2027-02-01',
            'expected_harvest_end' => '2027-03-01',
            'status' => 'ACTIVE',
        ]);

        // Owned area & season included, exact GPS & phone excluded
        $ctxOwn = AgronomyContextHelper::buildFarmerPersonalContext($this->farmer, $ownArea->id, $ownSeason->id);
        $this->assertStringContainsString('Vườn Sầu Riêng Ri6', $ctxOwn);
        $this->assertStringContainsString('Vụ Nghịch 2027', $ctxOwn);
        $this->assertStringContainsString('Bón phân hữu cơ đợt 2', $ctxOwn);
        $this->assertStringNotContainsString('10.4567891', $ctxOwn);
        $this->assertStringNotContainsString('105.6543219', $ctxOwn);
        $this->assertStringNotContainsString('0911777001', $ctxOwn);

        // Foreign area & season strictly ignored
        $ctxForeign = AgronomyContextHelper::buildFarmerPersonalContext($this->farmer, $otherArea->id, $otherSeason->id);
        $this->assertStringNotContainsString('Vườn Bí Mật Người Khác', $ctxForeign);
        $this->assertStringNotContainsString('Mùa Vụ Bí Mật', $ctxForeign);
    }
}
