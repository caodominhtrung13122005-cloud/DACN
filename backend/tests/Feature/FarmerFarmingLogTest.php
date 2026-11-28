<?php

namespace Tests\Feature;

use App\Models\CropSeason;
use App\Models\FarmingLog;
use App\Models\ProductionArea;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class FarmerFarmingLogTest extends TestCase
{
    private User $farmerA;
    private User $farmerB;
    private User $suspendedFarmer;
    private User $buyer;
    private User $admin;

    private ProductionArea $areaA1;
    private ProductionArea $areaA2;
    private ProductionArea $areaB;

    private CropSeason $seasonPlanning;
    private CropSeason $seasonActive;
    private CropSeason $seasonHarvesting;
    private CropSeason $seasonCompleted;
    private CropSeason $seasonCancelled;
    private CropSeason $seasonB;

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
            [
                'code' => '82',
                'name' => 'Tỉnh Đồng Tháp',
                'level' => 'PROVINCE',
                'parent_code' => null,
            ],
            [
                'code' => '28405',
                'name' => 'Xã Mỹ Đức Tây',
                'level' => 'COMMUNE',
                'parent_code' => '82',
            ],
        ]);

        $this->farmerA = User::create([
            'phone' => '0901100001',
            'password' => Hash::make('secret123'),
            'role' => 'FARMER',
            'full_name' => 'Nông dân A',
            'status' => 'ACTIVE',
        ]);

        $this->farmerB = User::create([
            'phone' => '0901100002',
            'password' => Hash::make('secret123'),
            'role' => 'FARMER',
            'full_name' => 'Nông dân B',
            'status' => 'ACTIVE',
        ]);

        $this->suspendedFarmer = User::create([
            'phone' => '0901100003',
            'password' => Hash::make('secret123'),
            'role' => 'FARMER',
            'full_name' => 'Nông dân bị khóa',
            'status' => 'SUSPENDED',
        ]);

        $this->buyer = User::create([
            'phone' => '0902100001',
            'password' => Hash::make('secret123'),
            'role' => 'BUYER',
            'full_name' => 'Thương nhân 1',
            'status' => 'ACTIVE',
        ]);

        $this->admin = User::create([
            'phone' => '0909100001',
            'password' => Hash::make('secret123'),
            'role' => 'ADMIN',
            'full_name' => 'Quản trị viên',
            'status' => 'ACTIVE',
        ]);

        $this->areaA1 = ProductionArea::create([
            'farmer_id' => $this->farmerA->id,
            'commune_code' => '28405',
            'name' => 'Vườn Xoài A1',
            'area_value' => 2.50,
            'area_unit' => 'ha',
            'exact_latitude' => 10.3512345,
            'exact_longitude' => 105.9123456,
            'is_gps_public' => false,
            'farming_standard' => 'VietGAP',
            'status' => 'ACTIVE',
        ]);

        $this->areaA2 = ProductionArea::create([
            'farmer_id' => $this->farmerA->id,
            'commune_code' => '28405',
            'name' => 'Vườn Bưởi A2',
            'area_value' => 1.20,
            'area_unit' => 'ha',
            'status' => 'ACTIVE',
        ]);

        $this->areaB = ProductionArea::create([
            'farmer_id' => $this->farmerB->id,
            'commune_code' => '28405',
            'name' => 'Vườn Sầu Riêng B',
            'area_value' => 3.00,
            'area_unit' => 'ha',
            'status' => 'ACTIVE',
        ]);

        $this->seasonPlanning = CropSeason::create([
            'production_area_id' => $this->areaA1->id,
            'season_name' => 'Vụ Xoài Lập Kế Hoạch',
            'crop_name' => 'Xoài',
            'variety' => 'Cát Chu',
            'category' => 'FRUIT',
            'start_date' => '2026-10-01',
            'expected_harvest_start' => '2027-02-01',
            'expected_harvest_end' => '2027-02-25',
            'status' => CropSeason::STATUS_PLANNING,
        ]);

        $this->seasonActive = CropSeason::create([
            'production_area_id' => $this->areaA1->id,
            'season_name' => 'Vụ Xoài Đang Canh Tác',
            'crop_name' => 'Xoài',
            'variety' => 'Hòa Lộc',
            'category' => 'FRUIT',
            'start_date' => '2026-09-01',
            'expected_harvest_start' => '2027-01-10',
            'expected_harvest_end' => '2027-01-30',
            'status' => CropSeason::STATUS_ACTIVE,
        ]);

        $this->seasonHarvesting = CropSeason::create([
            'production_area_id' => $this->areaA2->id,
            'season_name' => 'Vụ Bưởi Đang Thu Hoạch',
            'crop_name' => 'Bưởi',
            'variety' => 'Da xanh',
            'category' => 'FRUIT',
            'start_date' => '2026-06-01',
            'expected_harvest_start' => '2026-11-01',
            'expected_harvest_end' => '2026-12-01',
            'status' => CropSeason::STATUS_HARVESTING,
        ]);

        $this->seasonCompleted = CropSeason::create([
            'production_area_id' => $this->areaA1->id,
            'season_name' => 'Vụ Xoài Đã Hoàn Thành',
            'crop_name' => 'Xoài',
            'variety' => 'Cát Chu',
            'category' => 'FRUIT',
            'start_date' => '2026-01-01',
            'expected_harvest_start' => '2026-04-01',
            'expected_harvest_end' => '2026-04-20',
            'status' => CropSeason::STATUS_COMPLETED,
        ]);

        $this->seasonCancelled = CropSeason::create([
            'production_area_id' => $this->areaA1->id,
            'season_name' => 'Vụ Xoài Đã Hủy',
            'crop_name' => 'Xoài',
            'variety' => 'Cát Chu',
            'category' => 'FRUIT',
            'start_date' => '2026-02-01',
            'expected_harvest_start' => '2026-05-01',
            'expected_harvest_end' => '2026-05-20',
            'status' => CropSeason::STATUS_CANCELLED,
        ]);

        $this->seasonB = CropSeason::create([
            'production_area_id' => $this->areaB->id,
            'season_name' => 'Vụ Sầu Riêng B',
            'crop_name' => 'Sầu riêng',
            'variety' => 'Ri6',
            'category' => 'FRUIT',
            'start_date' => '2026-09-01',
            'expected_harvest_start' => '2027-02-01',
            'expected_harvest_end' => '2027-02-20',
            'status' => CropSeason::STATUS_ACTIVE,
        ]);
    }

    public function test_farmer_full_crud_lifecycle_and_no_private_gps_leak(): void
    {
        Sanctum::actingAs($this->farmerA);

        // Create (all 6 valid activity types supported; start with FERTILIZING)
        $createRes = $this->postJson('/api/farmer/farming-logs', [
            'crop_season_id' => $this->seasonActive->id,
            'log_date' => '2026-11-10',
            'activity_type' => 'FERTILIZING',
            'title' => '  Bón phân hữu cơ đợt 1  ',
            'description' => '  Bón 2kg phân hữu cơ vi sinh mỗi gốc, tưới ẩm đều.  ',
        ]);

        $createRes->assertStatus(201)
            ->assertJsonPath('data.crop_season_id', $this->seasonActive->id)
            ->assertJsonPath('data.log_date', '2026-11-10')
            ->assertJsonPath('data.activity_type', 'FERTILIZING')
            ->assertJsonPath('data.title', 'Bón phân hữu cơ đợt 1')
            ->assertJsonPath('data.crop_season.season_name', 'Vụ Xoài Đang Canh Tác')
            ->assertJsonPath('data.production_area.name', 'Vườn Xoài A1')
            ->assertJsonPath('data.production_area.commune_name', 'Xã Mỹ Đức Tây')
            ->assertJsonPath('data.production_area.province_name', 'Tỉnh Đồng Tháp')
            ->assertJsonMissingPath('data.production_area.exact_latitude')
            ->assertJsonMissingPath('data.production_area.exact_longitude');

        $logId = (int) $createRes->json('data.id');

        // Show
        $this->getJson("/api/farmer/farming-logs/{$logId}")
            ->assertStatus(200)
            ->assertJsonPath('data.id', $logId)
            ->assertJsonPath('data.title', 'Bón phân hữu cơ đợt 1');

        // Update (also verifies UPDATED_AT = null works without SQL error on farming_logs)
        $updateRes = $this->putJson("/api/farmer/farming-logs/{$logId}", [
            'crop_season_id' => $this->seasonHarvesting->id,
            'log_date' => '2026-11-15',
            'activity_type' => 'HARVESTING',
            'title' => 'Thu hoạch tỉa đợt đầu',
            'description' => 'Cắt trái đạt độ chín sinh lý, đóng sọt tại vườn.',
        ]);

        $updateRes->assertStatus(200)
            ->assertJsonPath('data.crop_season_id', $this->seasonHarvesting->id)
            ->assertJsonPath('data.log_date', '2026-11-15')
            ->assertJsonPath('data.activity_type', 'HARVESTING')
            ->assertJsonPath('data.title', 'Thu hoạch tỉa đợt đầu');

        // Delete
        $this->deleteJson("/api/farmer/farming-logs/{$logId}")
            ->assertStatus(200);

        $this->assertDatabaseMissing('farming_logs', ['id' => $logId]);
        $this->getJson("/api/farmer/farming-logs/{$logId}")->assertStatus(404);
    }

    public function test_season_status_rules_for_planning_active_harvesting_completed_and_cancelled(): void
    {
        Sanctum::actingAs($this->farmerA);

        $today = CarbonImmutable::today()->format('Y-m-d');
        $yesterday = CarbonImmutable::today()->subDay()->format('Y-m-d');
        $tomorrow = CarbonImmutable::today()->addDay()->format('Y-m-d');

        // PLANNING, ACTIVE, HARVESTING allowed
        foreach ([$this->seasonPlanning, $this->seasonActive, $this->seasonHarvesting] as $idx => $season) {
            $this->postJson('/api/farmer/farming-logs', [
                'crop_season_id' => $season->id,
                'log_date' => $today,
                'activity_type' => FarmingLog::ACTIVITY_TYPES[$idx],
                'title' => "Nhật ký mùa vụ {$season->status}",
                'description' => 'Ghi chép thực địa chuẩn.',
            ])->assertStatus(201);
        }

        // COMPLETED allows historical date (<= today)
        $completedLogRes = $this->postJson('/api/farmer/farming-logs', [
            'crop_season_id' => $this->seasonCompleted->id,
            'log_date' => $yesterday,
            'activity_type' => 'OTHER',
            'title' => 'Ghi bổ sung tổng kết vụ',
            'description' => 'Vệ sinh vườn sau thu hoạch.',
        ]);
        $completedLogRes->assertStatus(201);
        $completedLogId = (int) $completedLogRes->json('data.id');

        // COMPLETED rejects future date (> today) on create
        $this->postJson('/api/farmer/farming-logs', [
            'crop_season_id' => $this->seasonCompleted->id,
            'log_date' => $tomorrow,
            'activity_type' => 'WATERING',
            'title' => 'Nhật ký tương lai trên vụ hoàn thành',
            'description' => 'Không được phép lưu.',
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['log_date']);

        // COMPLETED rejects future date (> today) on update
        $this->patchJson("/api/farmer/farming-logs/{$completedLogId}", [
            'log_date' => $tomorrow,
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['log_date']);

        // CANCELLED rejects creating new log
        $this->postJson('/api/farmer/farming-logs', [
            'crop_season_id' => $this->seasonCancelled->id,
            'log_date' => $today,
            'activity_type' => 'WEEDING',
            'title' => 'Nhật ký trên vụ đã hủy',
            'description' => 'Phải bị từ chối.',
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['crop_season_id']);

        // CANCELLED rejects moving existing log into cancelled season
        $this->patchJson("/api/farmer/farming-logs/{$completedLogId}", [
            'crop_season_id' => $this->seasonCancelled->id,
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['crop_season_id']);
    }

    public function test_filters_and_chronological_ordering_strictly_scoped_to_owner(): void
    {
        $logA1 = FarmingLog::create([
            'crop_season_id' => $this->seasonActive->id,
            'log_date' => '2026-11-05',
            'activity_type' => 'WATERING',
            'title' => 'Tưới nhỏ giọt sáng',
            'description' => 'Tưới 45 phút.',
        ]);

        $logA2 = FarmingLog::create([
            'crop_season_id' => $this->seasonActive->id,
            'log_date' => '2026-11-18',
            'activity_type' => 'PEST_CONTROL',
            'title' => 'Kiểm tra sâu đục trái',
            'description' => 'Phun chế phẩm sinh học.',
        ]);

        $logA3 = FarmingLog::create([
            'crop_season_id' => $this->seasonHarvesting->id,
            'log_date' => '2026-11-12',
            'activity_type' => 'HARVESTING',
            'title' => 'Thu hoạch bưởi đợt 1',
            'description' => 'Phân loại tại vườn.',
        ]);

        // Farmer B's log must never leak into Farmer A's list
        $logB = FarmingLog::create([
            'crop_season_id' => $this->seasonB->id,
            'log_date' => '2026-11-20',
            'activity_type' => 'WATERING',
            'title' => 'Nhật ký của Nông dân B',
            'description' => 'Riêng tư của B.',
        ]);

        Sanctum::actingAs($this->farmerA);

        // Default ordering: log_date DESC, id DESC; excludes Farmer B
        $allRes = $this->getJson('/api/farmer/farming-logs')
            ->assertStatus(200)
            ->assertJsonPath('meta.total', 3);

        $ids = collect($allRes->json('data'))->pluck('id')->all();
        $this->assertSame([$logA2->id, $logA3->id, $logA1->id], $ids);
        $this->assertNotContains($logB->id, $ids);

        // Filter by crop_season_id
        $this->getJson('/api/farmer/farming-logs?crop_season_id=' . $this->seasonActive->id)
            ->assertStatus(200)
            ->assertJsonPath('meta.total', 2);

        // Filter by production_area_id
        $this->getJson('/api/farmer/farming-logs?production_area_id=' . $this->areaA2->id)
            ->assertStatus(200)
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.id', $logA3->id);

        // Filter by activity_type
        $this->getJson('/api/farmer/farming-logs?activity_type=PEST_CONTROL')
            ->assertStatus(200)
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.id', $logA2->id);

        // Filter by date range
        $this->getJson('/api/farmer/farming-logs?from_date=2026-11-10&to_date=2026-11-15')
            ->assertStatus(200)
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.id', $logA3->id);
    }

    public function test_idor_protection_blocks_cross_farmer_access_and_reassignment(): void
    {
        $logA = FarmingLog::create([
            'crop_season_id' => $this->seasonActive->id,
            'log_date' => '2026-11-10',
            'activity_type' => 'WATERING',
            'title' => 'Nhật ký riêng của A',
            'description' => 'Chi tiết của A.',
        ]);

        $logB = FarmingLog::create([
            'crop_season_id' => $this->seasonB->id,
            'log_date' => '2026-11-10',
            'activity_type' => 'WATERING',
            'title' => 'Nhật ký riêng của B',
            'description' => 'Chi tiết của B.',
        ]);

        Sanctum::actingAs($this->farmerB);

        // Farmer B cannot view, update, or delete Farmer A's log
        $this->getJson("/api/farmer/farming-logs/{$logA->id}")->assertStatus(403);
        $this->putJson("/api/farmer/farming-logs/{$logA->id}", [
            'title' => 'Cố sửa trộm',
        ])->assertStatus(403);
        $this->deleteJson("/api/farmer/farming-logs/{$logA->id}")->assertStatus(403);

        // Farmer B cannot create a log attached to Farmer A's season
        $this->postJson('/api/farmer/farming-logs', [
            'crop_season_id' => $this->seasonActive->id,
            'log_date' => '2026-11-10',
            'activity_type' => 'FERTILIZING',
            'title' => 'Gán trộm mùa vụ A',
            'description' => 'Phải bị chặn 403.',
        ])->assertStatus(403);

        // Farmer B cannot reassign own log onto Farmer A's season
        $this->patchJson("/api/farmer/farming-logs/{$logB->id}", [
            'crop_season_id' => $this->seasonActive->id,
        ])->assertStatus(403);

        $this->assertDatabaseHas('farming_logs', [
            'id' => $logA->id,
            'title' => 'Nhật ký riêng của A',
        ]);
        $this->assertDatabaseHas('farming_logs', [
            'id' => $logB->id,
            'crop_season_id' => $this->seasonB->id,
        ]);
    }

    public function test_role_authentication_suspended_and_validation_guards(): void
    {
        $logA = FarmingLog::create([
            'crop_season_id' => $this->seasonActive->id,
            'log_date' => '2026-11-10',
            'activity_type' => 'WATERING',
            'title' => 'Nhật ký A',
            'description' => 'Ghi chú A.',
        ]);

        // Unauthenticated -> 401
        $this->getJson('/api/farmer/farming-logs')->assertStatus(401);
        $this->postJson('/api/farmer/farming-logs', [])->assertStatus(401);

        // BUYER -> 403
        Sanctum::actingAs($this->buyer);
        $this->getJson('/api/farmer/farming-logs')->assertStatus(403);
        $this->postJson('/api/farmer/farming-logs', [
            'crop_season_id' => $this->seasonActive->id,
            'log_date' => '2026-11-10',
            'activity_type' => 'WATERING',
            'title' => 'Buyer test',
            'description' => 'Blocked.',
        ])->assertStatus(403);
        $this->deleteJson("/api/farmer/farming-logs/{$logA->id}")->assertStatus(403);

        // ADMIN -> 403 on farmer-only endpoint
        Sanctum::actingAs($this->admin);
        $this->getJson('/api/farmer/farming-logs')->assertStatus(403);

        // SUSPENDED Farmer -> 403
        Sanctum::actingAs($this->suspendedFarmer);
        $this->getJson('/api/farmer/farming-logs')->assertStatus(403);

        // Validation errors -> 422
        Sanctum::actingAs($this->farmerA);
        $this->postJson('/api/farmer/farming-logs', [
            'crop_season_id' => $this->seasonActive->id,
            'log_date' => '10/11/2026', // invalid format
            'activity_type' => 'INVALID_TYPE',
            'title' => '   ', // blank after trim
            'description' => '',
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['log_date', 'activity_type', 'title', 'description']);

        // Non-existent season -> 404
        $this->postJson('/api/farmer/farming-logs', [
            'crop_season_id' => 999999,
            'log_date' => '2026-11-10',
            'activity_type' => 'WATERING',
            'title' => 'Mùa vụ không tồn tại',
            'description' => 'Chi tiết.',
        ])->assertStatus(404);

        // Invalid path id -> 404
        $this->getJson('/api/farmer/farming-logs/not-a-number')->assertStatus(404);
    }
}
