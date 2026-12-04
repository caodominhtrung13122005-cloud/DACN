<?php

namespace Tests\Feature;

use App\Models\BuyerDemand;
use App\Models\Crop;
use App\Models\CropCategory;
use App\Models\ModerationLog;
use App\Models\ProductionArea;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class BuyerDemandAndMatchingTest extends TestCase
{
    private string $provinceCode = 'BD82';
    private string $otherProvinceCode = 'BD83';
    private string $communeCode = 'BD28405';
    private string $otherCommuneCode = 'BD28501';

    /** @var array<int, string> */
    private array $createdAdminUnits = [];
    /** @var array<int, int> */
    private array $createdUserIds = [];
    /** @var array<int, int> */
    private array $createdAreaIds = [];
    /** @var array<int, int> */
    private array $createdSeasonIds = [];
    /** @var array<int, int> */
    private array $createdListingIds = [];
    /** @var array<int, int> */
    private array $createdDemandIds = [];
    /** @var array<int, int> */
    private array $createdCropIds = [];
    /** @var array<int, int> */
    private array $createdCategoryIds = [];

    private int $seq = 0;

    protected function setUp(): void
    {
        parent::setUp();

        $this->ensureAdminUnit($this->provinceCode, 'Tỉnh Đồng Tháp Test', 'PROVINCE', null);
        $this->ensureAdminUnit($this->otherProvinceCode, 'Tỉnh Bến Tre Test', 'PROVINCE', null);
        $this->ensureAdminUnit($this->communeCode, 'Xã Mỹ Đức Tây Test', 'COMMUNE', $this->provinceCode);
        $this->ensureAdminUnit($this->otherCommuneCode, 'Xã Phú Phụng Test', 'COMMUNE', $this->otherProvinceCode);
    }

    protected function tearDown(): void
    {
        if ($this->createdDemandIds !== []) {
            DB::table('moderation_logs')
                ->where('target_type', ModerationLog::TARGET_BUYER_DEMAND)
                ->whereIn('target_id', $this->createdDemandIds)
                ->delete();
            DB::table('buyer_demands')->whereIn('id', $this->createdDemandIds)->delete();
        }
        if ($this->createdListingIds !== []) {
            DB::table('moderation_logs')
                ->where('target_type', ModerationLog::TARGET_HARVEST_LISTING)
                ->whereIn('target_id', $this->createdListingIds)
                ->delete();
            DB::table('harvest_listings')->whereIn('id', $this->createdListingIds)->delete();
        }
        if ($this->createdSeasonIds !== []) {
            DB::table('harvest_listings')->whereIn('crop_season_id', $this->createdSeasonIds)->delete();
            DB::table('crop_seasons')->whereIn('id', $this->createdSeasonIds)->delete();
        }
        if ($this->createdAreaIds !== []) {
            DB::table('crop_seasons')->whereIn('production_area_id', $this->createdAreaIds)->delete();
            DB::table('production_areas')->whereIn('id', $this->createdAreaIds)->delete();
        }
        if ($this->createdCropIds !== []) {
            DB::table('crops')->whereIn('id', $this->createdCropIds)->delete();
        }
        if ($this->createdCategoryIds !== []) {
            DB::table('crop_categories')->whereIn('id', $this->createdCategoryIds)->delete();
        }
        if ($this->createdUserIds !== []) {
            DB::table('moderation_logs')->whereIn('admin_id', $this->createdUserIds)->delete();
            DB::table('buyer_demands')->whereIn('buyer_id', $this->createdUserIds)->delete();
            DB::table('farmer_profiles')->whereIn('user_id', $this->createdUserIds)->delete();
            DB::table('buyer_profiles')->whereIn('user_id', $this->createdUserIds)->delete();
            DB::table('users')->whereIn('id', $this->createdUserIds)->delete();
        }
        foreach (array_reverse($this->createdAdminUnits) as $code) {
            DB::table('administrative_units')->where('code', $code)->delete();
        }

        parent::tearDown();
    }

    private function ensureAdminUnit(string $code, string $name, string $level, ?string $parent): void
    {
        if (! DB::table('administrative_units')->where('code', $code)->exists()) {
            DB::table('administrative_units')->insert([
                'code' => $code,
                'name' => $name,
                'level' => $level,
                'parent_code' => $parent,
                'centroid_latitude' => $level === 'COMMUNE' ? 10.4200000 : null,
                'centroid_longitude' => $level === 'COMMUNE' ? 105.9800000 : null,
            ]);
            $this->createdAdminUnits[] = $code;
        }
    }

    private function createUser(string $role, string $status = 'ACTIVE'): User
    {
        $this->seq++;
        do {
            $phone = '096' . str_pad((string) random_int(1000000, 9999999), 7, '0', STR_PAD_LEFT);
        } while (User::where('phone', $phone)->exists());

        $user = User::create([
            'phone' => $phone,
            'password' => Hash::make('Secret@123'),
            'role' => $role,
            'account_type' => $role === 'ADMIN' ? null : ($role === 'FARMER' ? 'INDIVIDUAL' : null),
            'full_name' => "Test {$role} {$this->seq}",
            'status' => $status,
        ]);
        $this->createdUserIds[] = $user->id;

        return $user;
    }

    private function createPublishedCrop(string $name = 'Xoài Cát Hòa Lộc'): Crop
    {
        $this->seq++;
        $cat = CropCategory::create([
            'key' => 'fruit_bd_' . $this->seq . '_' . random_int(10, 99),
            'name' => 'Cây ăn trái',
            'slug' => 'fruit-bd-' . $this->seq . '-' . random_int(100, 999),
            'display_order' => 1,
        ]);
        $this->createdCategoryIds[] = $cat->id;

        $crop = Crop::create([
            'code' => 'CROP_BD_' . $this->seq . '_' . random_int(100, 999),
            'slug' => 'crop-bd-' . $this->seq . '-' . random_int(100, 999),
            'common_name' => $name,
            'category_id' => $cat->id,
            'short_description' => 'Cây trồng kiểm chuẩn Nam Bộ.',
            'authoring_status' => 'verified',
            'reviewed_by' => 'Chuyên gia kiểm duyệt',
            'reviewed_at' => now(),
            'is_public' => true,
        ]);
        $this->createdCropIds[] = $crop->id;

        return $crop;
    }

    public function test_database_constraints_and_triggers_protect_buyer_demands(): void
    {
        $farmer = $this->createUser('FARMER');
        $buyer = $this->createUser('BUYER');

        // 1. Trigger rejects FARMER user as buyer_id
        try {
            DB::table('buyer_demands')->insert([
                'code' => 'BD-TRG-1-' . random_int(100, 999),
                'buyer_id' => $farmer->id,
                'title' => 'Test sai vai trò',
                'crop_name' => 'Xoài',
                'category' => 'fruit',
                'required_quantity_kg' => 1000,
                'needed_from_date' => now()->addDays(10)->toDateString(),
                'needed_to_date' => now()->addDays(20)->toDateString(),
            ]);
            $this->fail('Expected QueryException for non-BUYER buyer_id.');
        } catch (QueryException $e) {
            $this->assertStringContainsString('buyer_demands.buyer_id must reference a BUYER user', $e->getMessage());
        }

        // 2. Trigger rejects commune_code not belonging to province_code
        try {
            DB::table('buyer_demands')->insert([
                'code' => 'BD-TRG-2-' . random_int(100, 999),
                'buyer_id' => $buyer->id,
                'title' => 'Sai phân cấp hành chính',
                'crop_name' => 'Xoài',
                'category' => 'fruit',
                'required_quantity_kg' => 1000,
                'province_code' => $this->provinceCode,
                'commune_code' => $this->otherCommuneCode,
                'needed_from_date' => now()->addDays(10)->toDateString(),
                'needed_to_date' => now()->addDays(20)->toDateString(),
            ]);
            $this->fail('Expected QueryException for mismatched province/commune.');
        } catch (QueryException $e) {
            $this->assertStringContainsString('commune_code must belong to the specified province_code', $e->getMessage());
        }

        // 3. CHECK rejects PENDING demand with non-null published_at
        $this->expectException(QueryException::class);
        DB::table('buyer_demands')->insert([
            'code' => 'BD-CHK-1-' . random_int(100, 999),
            'buyer_id' => $buyer->id,
            'title' => 'Vi phạm moderation published check',
            'crop_name' => 'Xoài',
            'category' => 'fruit',
            'required_quantity_kg' => 1000,
            'moderation_status' => 'PENDING',
            'published_at' => now(),
            'needed_from_date' => now()->addDays(10)->toDateString(),
            'needed_to_date' => now()->addDays(20)->toDateString(),
        ]);
    }

    public function test_buyer_demand_lifecycle_rbac_idor_moderation_and_remoderation(): void
    {
        $buyerA = $this->createUser('BUYER');
        $buyerB = $this->createUser('BUYER');
        $farmer = $this->createUser('FARMER');
        $admin = $this->createUser('ADMIN');
        $suspendedBuyer = $this->createUser('BUYER', 'SUSPENDED');

        // Guests & non-buyers & suspended buyers rejected
        $this->getJson('/api/buyer/demands')->assertStatus(401);
        Sanctum::actingAs($farmer);
        $this->postJson('/api/buyer/demands', [])->assertStatus(403);
        Sanctum::actingAs($suspendedBuyer);
        $this->getJson('/api/buyer/demands')->assertStatus(403);

        // Buyer A creates demand; spoofed moderation_status/buyer_id ignored -> strictly PENDING & OPEN
        Sanctum::actingAs($buyerA);
        $from = now()->addDays(10)->toDateString();
        $to = now()->addDays(30)->toDateString();

        $createRes = $this->postJson('/api/buyer/demands', [
            'buyer_id' => $buyerB->id,
            'moderation_status' => 'APPROVED',
            'published_at' => now()->toIso8601String(),
            'title' => 'Thu mua Xoài Cát Hòa Lộc vụ Hè',
            'crop_name' => 'Xoài Cát Hòa Lộc',
            'variety' => 'Cát Hòa Lộc',
            'category' => 'fruit',
            'required_quantity_kg' => 5000,
            'commune_code' => $this->communeCode,
            'needed_from_date' => $from,
            'needed_to_date' => $to,
            'quality_requirements' => 'Trái >= 350g, sạch mẫu mã VietGAP',
            'pickup_method' => 'AT_FARM',
            'reference_price' => '45.000 - 50.000 đ/kg',
        ])
            ->assertStatus(201)
            ->assertJsonPath('data.buyer_id', $buyerA->id)
            ->assertJsonPath('data.province_code', $this->provinceCode)
            ->assertJsonPath('data.status', 'OPEN')
            ->assertJsonPath('data.moderation_status', 'PENDING')
            ->assertJsonPath('data.published_at', null);

        $demandId = (int) $createRes->json('data.id');
        $this->createdDemandIds[] = $demandId;

        // IDOR: Buyer B cannot view, update, or delete Buyer A's demand
        Sanctum::actingAs($buyerB);
        $this->getJson("/api/buyer/demands/{$demandId}")->assertStatus(403);
        $this->putJson("/api/buyer/demands/{$demandId}", ['title' => 'Hack'])->assertStatus(403);
        $this->deleteJson("/api/buyer/demands/{$demandId}")->assertStatus(403);

        // Non-admin cannot moderate
        $this->postJson("/api/admin/buyer-demands/{$demandId}/approve")->assertStatus(403);
        Sanctum::actingAs($farmer);
        $this->postJson("/api/admin/buyer-demands/{$demandId}/approve")->assertStatus(403);

        // Unapproved demand MUST NOT be visible to Farmer
        $this->getJson('/api/farmer/buyer-demands')
            ->assertStatus(200)
            ->assertJsonMissing(['id' => $demandId]);

        // Admin rejects first without reason -> 422, then rejects with reason -> REJECTED + audit log
        Sanctum::actingAs($admin);
        $this->postJson("/api/admin/buyer-demands/{$demandId}/reject", [])->assertStatus(422);
        $this->postJson("/api/admin/buyer-demands/{$demandId}/reject", [
            'reason' => 'Cần ghi rõ quy cách đóng sọt thu mua.',
        ])
            ->assertStatus(200)
            ->assertJsonPath('demand.moderation_status', 'REJECTED')
            ->assertJsonPath('demand.published_at', null);

        $this->assertDatabaseHas('moderation_logs', [
            'admin_id' => $admin->id,
            'target_type' => ModerationLog::TARGET_BUYER_DEMAND,
            'target_id' => $demandId,
            'action' => ModerationLog::ACTION_REJECT_DEMAND,
        ]);

        // Buyer updates substantive field -> returns to PENDING; Admin approves -> APPROVED & visible to Farmer
        Sanctum::actingAs($buyerA);
        $this->putJson("/api/buyer/demands/{$demandId}", [
            'quality_requirements' => 'Trái >= 350g, đóng sọt nhựa lót xốp',
        ])
            ->assertStatus(200)
            ->assertJsonPath('data.moderation_status', 'PENDING');

        Sanctum::actingAs($admin);
        $this->postJson("/api/admin/buyer-demands/{$demandId}/approve", [
            'reason' => 'Đủ thông tin khu vực, sản lượng và tiêu chuẩn thu mua.',
        ])
            ->assertStatus(200)
            ->assertJsonPath('demand.moderation_status', 'APPROVED');

        $this->assertDatabaseHas('moderation_logs', [
            'admin_id' => $admin->id,
            'target_type' => ModerationLog::TARGET_BUYER_DEMAND,
            'target_id' => $demandId,
            'action' => ModerationLog::ACTION_APPROVE_DEMAND,
        ]);

        // Farmer sees approved OPEN demand (and moderation_note is omitted for non-admin/non-owner)
        Sanctum::actingAs($farmer);
        $farmerList = $this->getJson('/api/farmer/buyer-demands')->assertStatus(200);
        $found = collect($farmerList->json('data'))->firstWhere('id', $demandId);
        $this->assertNotNull($found);
        $this->assertArrayNotHasKey('moderation_note', $found);

        // Status-only toggle (OPEN -> CLOSED) preserves APPROVED status but hides from Farmer active discovery
        Sanctum::actingAs($buyerA);
        $this->putJson("/api/buyer/demands/{$demandId}", ['status' => 'CLOSED'])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'CLOSED')
            ->assertJsonPath('data.moderation_status', 'APPROVED');

        // Re-edit substantive title resets moderation back to PENDING
        $this->putJson("/api/buyer/demands/{$demandId}", [
            'status' => 'OPEN',
            'title' => 'Thu mua Xoài Cát Hòa Lộc chỉnh sửa lại',
        ])
            ->assertStatus(200)
            ->assertJsonPath('data.moderation_status', 'PENDING')
            ->assertJsonPath('data.published_at', null);

        Sanctum::actingAs($farmer);
        $this->getJson('/api/farmer/buyer-demands')
            ->assertStatus(200)
            ->assertJsonMissing(['id' => $demandId]);
    }

    public function test_output_matching_scores_only_farmer_own_seasons_and_excludes_unapproved_or_expired_demands(): void
    {
        $farmerA = $this->createUser('FARMER');
        $farmerB = $this->createUser('FARMER');
        $buyer = $this->createUser('BUYER');
        $admin = $this->createUser('ADMIN');

        $cropMango = $this->createPublishedCrop('Xoài Cát Hòa Lộc');
        $cropDurian = $this->createPublishedCrop('Sầu riêng Ri6');

        // Buyer profile company name (safe public label)
        DB::table('buyer_profiles')->insert([
            'user_id' => $buyer->id,
            'company_name' => 'HTX Thu Mua Miền Tây Test',
            'buyer_type' => 'COOPERATIVE_BUYER',
            'commune_code' => $this->communeCode,
            'address_detail' => 'Quốc lộ 1A',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        // Farmer A area & two seasons (Mango matching vs Durian mismatch)
        $areaAId = DB::table('production_areas')->insertGetId([
            'farmer_id' => $farmerA->id,
            'commune_code' => $this->communeCode,
            'name' => 'Vườn Farmer A',
            'area_value' => 3.00,
            'area_unit' => 'ha',
            'exact_latitude' => 10.4512345,
            'exact_longitude' => 105.9912345,
            'is_gps_public' => false,
            'status' => 'ACTIVE',
        ]);
        $this->createdAreaIds[] = $areaAId;

        $mangoSeasonId = DB::table('crop_seasons')->insertGetId([
            'production_area_id' => $areaAId,
            'crop_id' => $cropMango->id,
            'season_name' => 'Vụ Xoài Farmer A',
            'crop_name' => 'Xoài Cát Hòa Lộc',
            'variety' => 'Cát Hòa Lộc',
            'category' => 'fruit',
            'expected_yield_kg' => 5000.00,
            'start_date' => now()->subDays(30)->toDateString(),
            'expected_harvest_start' => now()->addDays(20)->toDateString(),
            'expected_harvest_end' => now()->addDays(40)->toDateString(),
            'status' => 'ACTIVE',
        ]);
        $this->createdSeasonIds[] = $mangoSeasonId;

        $durianSeasonId = DB::table('crop_seasons')->insertGetId([
            'production_area_id' => $areaAId,
            'crop_id' => $cropDurian->id,
            'season_name' => 'Vụ Sầu Riêng Farmer A',
            'crop_name' => 'Sầu riêng Ri6',
            'variety' => 'Ri6',
            'category' => 'fruit',
            'expected_yield_kg' => 8000.00,
            'start_date' => now()->subDays(20)->toDateString(),
            'expected_harvest_start' => now()->addDays(20)->toDateString(),
            'expected_harvest_end' => now()->addDays(40)->toDateString(),
            'status' => 'ACTIVE',
        ]);
        $this->createdSeasonIds[] = $durianSeasonId;

        // Farmer B private season (MUST NEVER appear in Farmer A matches and MUST return 403 if queried directly)
        $areaBId = DB::table('production_areas')->insertGetId([
            'farmer_id' => $farmerB->id,
            'commune_code' => $this->communeCode,
            'name' => 'Vườn Farmer B Riêng Tư',
            'area_value' => 4.00,
            'area_unit' => 'ha',
            'status' => 'ACTIVE',
        ]);
        $this->createdAreaIds[] = $areaBId;

        $farmerBSeasonId = DB::table('crop_seasons')->insertGetId([
            'production_area_id' => $areaBId,
            'crop_id' => $cropMango->id,
            'season_name' => 'Vụ Xoài Riêng Farmer B',
            'crop_name' => 'Xoài Cát Hòa Lộc',
            'variety' => 'Cát Hòa Lộc',
            'category' => 'fruit',
            'expected_yield_kg' => 9000.00,
            'start_date' => now()->subDays(10)->toDateString(),
            'expected_harvest_start' => now()->addDays(20)->toDateString(),
            'expected_harvest_end' => now()->addDays(40)->toDateString(),
            'status' => 'ACTIVE',
        ]);
        $this->createdSeasonIds[] = $farmerBSeasonId;

        // Demand 1: High-match APPROVED Mango demand in exact commune & overlapping window
        $demandHigh = new BuyerDemand([
            'crop_id' => $cropMango->id,
            'title' => 'Cần mua Xoài Cát Hòa Lộc cùng xã',
            'crop_name' => 'Xoài Cát Hòa Lộc',
            'variety' => 'Cát Hòa Lộc',
            'category' => 'fruit',
            'required_quantity_kg' => 5000.00,
            'province_code' => $this->provinceCode,
            'commune_code' => $this->communeCode,
            'needed_from_date' => now()->addDays(25)->toDateString(),
            'needed_to_date' => now()->addDays(50)->toDateString(),
            'status' => 'OPEN',
        ]);
        $demandHigh->buyer_id = $buyer->id;
        $demandHigh->code = 'BD-MATCH-1';
        $demandHigh->moderation_status = 'APPROVED';
        $demandHigh->moderated_by = $admin->id;
        $demandHigh->moderated_at = now();
        $demandHigh->published_at = now();
        $demandHigh->save();
        $this->createdDemandIds[] = $demandHigh->id;

        // Demand 2: Unapproved PENDING Mango demand (MUST NOT match)
        $demandPending = new BuyerDemand([
            'crop_id' => $cropMango->id,
            'title' => 'Nhu cầu chưa duyệt',
            'crop_name' => 'Xoài Cát Hòa Lộc',
            'category' => 'fruit',
            'required_quantity_kg' => 2000.00,
            'needed_from_date' => now()->addDays(20)->toDateString(),
            'needed_to_date' => now()->addDays(40)->toDateString(),
            'status' => 'OPEN',
        ]);
        $demandPending->buyer_id = $buyer->id;
        $demandPending->code = 'BD-MATCH-2';
        $demandPending->moderation_status = 'PENDING';
        $demandPending->save();
        $this->createdDemandIds[] = $demandPending->id;

        // Demand 3: Expired APPROVED Mango demand (needed_to_date < today -> MUST NOT match)
        $demandExpired = new BuyerDemand([
            'crop_id' => $cropMango->id,
            'title' => 'Nhu cầu đã hết hạn',
            'crop_name' => 'Xoài Cát Hòa Lộc',
            'category' => 'fruit',
            'required_quantity_kg' => 2000.00,
            'needed_from_date' => now()->subDays(30)->toDateString(),
            'needed_to_date' => now()->subDays(1)->toDateString(),
            'status' => 'OPEN',
        ]);
        $demandExpired->buyer_id = $buyer->id;
        $demandExpired->code = 'BD-MATCH-3';
        $demandExpired->moderation_status = 'APPROVED';
        $demandExpired->moderated_by = $admin->id;
        $demandExpired->moderated_at = now();
        $demandExpired->published_at = now();
        $demandExpired->save();
        $this->createdDemandIds[] = $demandExpired->id;

        Sanctum::actingAs($farmerA);

        // Cannot inspect Farmer B's season matches (IDOR 403)
        $this->getJson("/api/farmer/output-matches?crop_season_id={$farmerBSeasonId}")->assertStatus(403);

        $matchRes = $this->getJson('/api/farmer/output-matches')->assertStatus(200);
        $matches = $matchRes->json('data');

        // Only Mango season matches Demand 1 (score = 100); Durian, Pending, Expired, and Farmer B excluded
        $this->assertCount(1, $matches);
        $this->assertSame($mangoSeasonId, $matches[0]['crop_season']['id']);
        $this->assertSame($demandHigh->id, $matches[0]['buyer_demand']['id']);
        $this->assertSame(100, $matches[0]['match_score']);
        $this->assertSame('HIGH', $matches[0]['match_level']);
        $this->assertFalse($matches[0]['is_transaction']);
        $this->assertSame('HTX Thu Mua Miền Tây Test', $matches[0]['buyer_demand']['buyer_organization']['display_name']);
        $this->assertCount(4, $matches[0]['match_reasons']);
    }

    public function test_buyer_cannot_access_private_farmer_seasons_gps_or_unapproved_listings(): void
    {
        $farmer = $this->createUser('FARMER');
        $buyer = $this->createUser('BUYER');
        $admin = $this->createUser('ADMIN');

        DB::table('farmer_profiles')->insert([
            'user_id' => $farmer->id,
            'farm_name' => 'Vườn Mật Mà',
            'contact_person' => 'Anh Nông Dân',
            'phone_contact' => '0911223344',
            'commune_code' => $this->communeCode,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        // Production area with exact GPS kept PRIVATE (is_gps_public = false)
        $areaId = DB::table('production_areas')->insertGetId([
            'farmer_id' => $farmer->id,
            'commune_code' => $this->communeCode,
            'name' => 'Vườn Riêng Tư GPS',
            'area_value' => 2.00,
            'area_unit' => 'ha',
            'exact_latitude' => 10.4599999,
            'exact_longitude' => 105.9988888,
            'is_gps_public' => false,
            'status' => 'ACTIVE',
        ]);
        $this->createdAreaIds[] = $areaId;

        // Private crop_season with expected_yield_kg = 12345.00
        $seasonId = DB::table('crop_seasons')->insertGetId([
            'production_area_id' => $areaId,
            'season_name' => 'Vụ Riêng Tư Không Công Bố',
            'crop_name' => 'Bưởi da xanh',
            'variety' => 'Da xanh Bến Tre',
            'category' => 'fruit',
            'expected_yield_kg' => 12345.00,
            'start_date' => '2026-01-01',
            'expected_harvest_start' => '2026-12-01',
            'expected_harvest_end' => '2026-12-20',
            'status' => 'ACTIVE',
        ]);
        $this->createdSeasonIds[] = $seasonId;

        // 1. Pending listing (MUST remain hidden from Buyer)
        $pendingId = DB::table('harvest_listings')->insertGetId([
            'code' => 'HL-PRIV-PEND-' . random_int(100, 999),
            'crop_season_id' => $seasonId,
            'farmer_id' => $farmer->id,
            'expected_quantity_kg' => 3000.00,
            'expected_harvest_date' => '2026-12-05',
            'packaging_spec' => 'Thùng 20kg',
            'status' => 'AVAILABLE',
            'moderation_status' => 'PENDING',
            'trace_code' => 'TR_PP_' . random_int(10000000, 99999999),
        ]);
        $this->createdListingIds[] = $pendingId;

        // 2. Approved & published listing (ONLY this should be visible, with protected GPS & zero farmer phone/yield leaks)
        $approvedId = DB::table('harvest_listings')->insertGetId([
            'code' => 'HL-PRIV-PUB-' . random_int(100, 999),
            'crop_season_id' => $seasonId,
            'farmer_id' => $farmer->id,
            'expected_quantity_kg' => 2500.00,
            'expected_harvest_date' => '2026-12-10',
            'packaging_spec' => 'Thùng 20kg chuẩn',
            'status' => 'AVAILABLE',
            'moderation_status' => 'APPROVED',
            'moderated_by' => $admin->id,
            'moderated_at' => now(),
            'published_at' => now(),
            'trace_code' => 'TR_AP_' . random_int(10000000, 99999999),
        ]);
        $this->createdListingIds[] = $approvedId;

        Sanctum::actingAs($buyer);

        // Buyer cannot access farmer private seasons endpoint
        $this->getJson('/api/farmer/seasons')->assertStatus(403);

        $suppliesRes = $this->getJson('/api/buyer/approved-supplies')->assertStatus(200);
        $ids = collect($suppliesRes->json('data'))->pluck('id')->all();

        $this->assertNotContains($pendingId, $ids);
        $this->assertContains($approvedId, $ids);

        $approvedItem = collect($suppliesRes->json('data'))->firstWhere('id', $approvedId);
        $this->assertSame('2500.00', $approvedItem['expected_quantity_kg']);
        // Private GPS must NOT leak when is_gps_public = false (uses commune centroid instead)
        $this->assertNotEquals('10.4599999', (string) ($approvedItem['location']['display_latitude'] ?? ''));
        $this->assertNotEquals('105.9988888', (string) ($approvedItem['location']['display_longitude'] ?? ''));
        // Private season yield & farmer phone MUST NOT appear in payload
        $encoded = json_encode($approvedItem);
        $this->assertStringNotContainsString('12345.00', (string) $encoded);
        $this->assertStringNotContainsString('0911223344', (string) $encoded);
    }

    public function test_p1_buyer_demand_carbon_comparison_terminal_states_location_hierarchy_and_idor_oracle(): void
    {
        $buyerA = $this->createUser('BUYER');
        $buyerB = $this->createUser('BUYER');
        $admin = $this->createUser('ADMIN');

        $from = now()->addDays(15)->toDateString();
        $to = now()->addDays(45)->toDateString();

        Sanctum::actingAs($buyerA);
        $createRes = $this->postJson('/api/buyer/demands', [
            'title' => 'Nhu cầu kiểm thử P1-1',
            'crop_name' => 'Xoài Cát Chu',
            'variety' => 'Cát Chu',
            'category' => 'fruit',
            'required_quantity_kg' => '3000.00',
            'province_code' => $this->provinceCode,
            'commune_code' => $this->communeCode,
            'needed_from_date' => $from,
            'needed_to_date' => $to,
            'pickup_method' => 'NEGOTIABLE',
            'notes' => 'Giao buổi sáng',
        ])->assertStatus(201);
        $demandId = (int) $createRes->json('data.id');
        $this->createdDemandIds[] = $demandId;

        // Explicit province_code = null + non-null commune_code on POST rejected with 422
        $this->postJson('/api/buyer/demands', [
            'title' => 'Lệch tỉnh xã',
            'crop_name' => 'Xoài',
            'category' => 'fruit',
            'required_quantity_kg' => 1000,
            'province_code' => null,
            'commune_code' => $this->communeCode,
            'needed_from_date' => $from,
            'needed_to_date' => $to,
        ])->assertStatus(422)->assertJsonValidationErrors(['commune_code']);

        // Approve demand
        Sanctum::actingAs($admin);
        $this->postJson("/api/admin/buyer-demands/{$demandId}/approve", ['reason' => 'OK'])
            ->assertStatus(200)
            ->assertJsonPath('demand.moderation_status', 'APPROVED');

        // P1-3: Buyer B sending invalid fields to Buyer A's demand receives 403 (never 422 oracle)
        Sanctum::actingAs($buyerB);
        $this->putJson("/api/buyer/demands/{$demandId}", [
            'needed_to_date' => '2020-01-01',
        ])->assertStatus(403);

        // P1-1: Full PUT (like BuyerDemandsPage) changing ONLY status OPEN -> CLOSED with identical Carbon dates preserves APPROVED!
        Sanctum::actingAs($buyerA);
        $fullPutPayload = [
            'crop_id' => null,
            'title' => 'Nhu cầu kiểm thử P1-1',
            'crop_name' => 'Xoài Cát Chu',
            'variety' => 'Cát Chu',
            'category' => 'fruit',
            'required_quantity_kg' => '3000.00',
            'province_code' => $this->provinceCode,
            'commune_code' => $this->communeCode,
            'needed_from_date' => $from,
            'needed_to_date' => $to,
            'pickup_method' => 'NEGOTIABLE',
            'reference_price' => null,
            'quality_requirements' => null,
            'notes' => 'Giao buổi sáng',
            'status' => 'CLOSED',
        ];
        $closedRes = $this->putJson("/api/buyer/demands/{$demandId}", $fullPutPayload)->assertStatus(200);
        $closedRes->assertJsonPath('data.status', 'CLOSED')
            ->assertJsonPath('data.moderation_status', 'APPROVED');
        $this->assertNotNull($closedRes->json('data.published_at'));

        // P1-1: Clearing province_code without clearing commune_code MUST return 422 (prevents orphan commune)
        $this->patchJson("/api/buyer/demands/{$demandId}", [
            'province_code' => null,
        ])->assertStatus(422)->assertJsonValidationErrors(['commune_code']);

        // Clearing both province_code & commune_code on a CLOSED demand keeps APPROVED (GĐ6 fix: never auto-reset CLOSED demands to PENDING)
        $this->patchJson("/api/buyer/demands/{$demandId}", [
            'province_code' => null,
            'commune_code' => null,
        ])->assertStatus(200)
            ->assertJsonPath('data.province_code', null)
            ->assertJsonPath('data.commune_code', null)
            ->assertJsonPath('data.moderation_status', 'APPROVED');

        // Reopening to OPEN with a substantive edit resets moderation cleanly to PENDING for Admin re-review
        $this->patchJson("/api/buyer/demands/{$demandId}", [
            'status' => 'OPEN',
            'notes' => 'Mở lại nhu cầu và cập nhật thông tin',
        ])->assertStatus(200)
            ->assertJsonPath('data.status', 'OPEN')
            ->assertJsonPath('data.moderation_status', 'PENDING');

        // P1-1: Terminal states FULFILLED and CANCELLED cannot be edited or reopened
        $this->putJson("/api/buyer/demands/{$demandId}", ['status' => 'FULFILLED'])->assertStatus(200);
        $this->putJson("/api/buyer/demands/{$demandId}", ['status' => 'OPEN'])
            ->assertStatus(422);
    }

    public function test_p1_admin_invalid_ids_public_visibility_suspension_sync_and_supply_standard_filter(): void
    {
        $farmerActive = $this->createUser('FARMER');
        $farmerToSuspend = $this->createUser('FARMER');
        $buyerToSuspend = $this->createUser('BUYER');
        $viewerBuyer = $this->createUser('BUYER');
        $admin = $this->createUser('ADMIN');

        // P1-4: Non-numeric or invalid admin moderation IDs return 404 JSON (never HTTP 500 TypeError)
        Sanctum::actingAs($admin);
        $this->postJson('/api/admin/buyer-demands/abc/approve')->assertStatus(404);
        $this->postJson('/api/admin/buyer-demands/abc/reject', ['reason' => 'Test'])->assertStatus(404);
        $this->postJson('/api/admin/harvest-listings/abc/approve')->assertStatus(404);
        $this->postJson('/api/admin/harvest-listings/0/reject', ['reason' => 'Test'])->assertStatus(404);

        // P1-5: Approved OPEN demand of suspended Buyer disappears immediately from Farmer APIs
        $demand = new BuyerDemand([
            'title' => 'Nhu cầu của Buyer sắp khóa',
            'crop_name' => 'Xoài Cát Hòa Lộc',
            'category' => 'fruit',
            'required_quantity_kg' => 2000.00,
            'province_code' => $this->provinceCode,
            'needed_from_date' => now()->addDays(10)->toDateString(),
            'needed_to_date' => now()->addDays(30)->toDateString(),
            'status' => 'OPEN',
        ]);
        $demand->buyer_id = $buyerToSuspend->id;
        $demand->code = 'BD-SUSP-' . random_int(100, 999);
        $demand->moderation_status = 'APPROVED';
        $demand->moderated_by = $admin->id;
        $demand->moderated_at = now();
        $demand->published_at = now();
        $demand->save();
        $this->createdDemandIds[] = $demand->id;

        // Active Farmer with a VietGAP supply listing, an INACTIVE-area listing, a CLOSED listing, a CANCELLED-season listing, and a suspended-farmer GlobalGAP listing
        $areaVietGap = DB::table('production_areas')->insertGetId([
            'farmer_id' => $farmerActive->id,
            'commune_code' => $this->communeCode,
            'name' => 'Vườn VietGAP Chuẩn',
            'area_value' => 2.00,
            'area_unit' => 'ha',
            'farming_standard' => 'VietGAP',
            'status' => 'ACTIVE',
        ]);
        $areaInactive = DB::table('production_areas')->insertGetId([
            'farmer_id' => $farmerActive->id,
            'commune_code' => $this->communeCode,
            'name' => 'Vườn Ngừng Hoạt Động',
            'area_value' => 2.00,
            'area_unit' => 'ha',
            'farming_standard' => 'GlobalGAP',
            'status' => 'INACTIVE',
        ]);
        $areaSuspendedFarmer = DB::table('production_areas')->insertGetId([
            'farmer_id' => $farmerToSuspend->id,
            'commune_code' => $this->communeCode,
            'name' => 'Vườn Nông Dân Bị Khóa',
            'area_value' => 2.00,
            'area_unit' => 'ha',
            'farming_standard' => 'Organic',
            'status' => 'ACTIVE',
        ]);
        array_push($this->createdAreaIds, $areaVietGap, $areaInactive, $areaSuspendedFarmer);

        $seasonActiveVietGap = DB::table('crop_seasons')->insertGetId([
            'production_area_id' => $areaVietGap,
            'season_name' => 'Vụ Xoài VietGAP',
            'crop_name' => 'Xoài Cát Hòa Lộc',
            'variety' => 'Cát Hòa Lộc',
            'category' => 'fruit',
            'expected_yield_kg' => 5000.00,
            'start_date' => now()->subDays(10)->toDateString(),
            'expected_harvest_start' => now()->addDays(15)->toDateString(),
            'expected_harvest_end' => now()->addDays(35)->toDateString(),
            'status' => 'ACTIVE',
        ]);
        $seasonCancelled = DB::table('crop_seasons')->insertGetId([
            'production_area_id' => $areaVietGap,
            'season_name' => 'Vụ Đã Hủy',
            'crop_name' => 'Xoài Hủy',
            'variety' => 'Cát',
            'category' => 'fruit',
            'start_date' => '2026-01-01',
            'expected_harvest_start' => '2026-05-01',
            'expected_harvest_end' => '2026-05-20',
            'status' => 'CANCELLED',
        ]);
        $seasonInactiveArea = DB::table('crop_seasons')->insertGetId([
            'production_area_id' => $areaInactive,
            'season_name' => 'Vụ Trên Vùng Inactive',
            'crop_name' => 'Cam GlobalGAP',
            'variety' => 'Cam sành',
            'category' => 'fruit',
            'start_date' => '2026-01-01',
            'expected_harvest_start' => '2026-05-01',
            'expected_harvest_end' => '2026-05-20',
            'status' => 'ACTIVE',
        ]);
        $seasonSuspendedFarmer = DB::table('crop_seasons')->insertGetId([
            'production_area_id' => $areaSuspendedFarmer,
            'season_name' => 'Vụ Nông Dân Khóa',
            'crop_name' => 'Bưởi Organic',
            'variety' => 'Da xanh',
            'category' => 'fruit',
            'start_date' => '2026-01-01',
            'expected_harvest_start' => '2026-05-01',
            'expected_harvest_end' => '2026-05-20',
            'status' => 'ACTIVE',
        ]);
        array_push($this->createdSeasonIds, $seasonActiveVietGap, $seasonCancelled, $seasonInactiveArea, $seasonSuspendedFarmer);

        $insertApprovedListing = function (int $seasonId, int $farmerId, string $status = 'AVAILABLE') use ($admin): int {
            $id = DB::table('harvest_listings')->insertGetId([
                'code' => 'HL-VIS-' . (++$this->seq) . '-' . random_int(100, 999),
                'crop_season_id' => $seasonId,
                'farmer_id' => $farmerId,
                'expected_quantity_kg' => 1500.00,
                'expected_harvest_date' => now()->addDays(20)->toDateString(),
                'packaging_spec' => 'Sọt 20kg',
                'status' => $status,
                'moderation_status' => 'APPROVED',
                'moderated_by' => $admin->id,
                'moderated_at' => now(),
                'published_at' => now(),
                'trace_code' => 'TR_VIS_' . $this->seq . '_' . random_int(100000, 999999),
            ]);
            $this->createdListingIds[] = $id;

            return $id;
        };

        $validVietGapId = $insertApprovedListing($seasonActiveVietGap, $farmerActive->id, 'AVAILABLE');
        $closedListingId = $insertApprovedListing($seasonActiveVietGap, $farmerActive->id, 'CLOSED');
        $cancelledSeasonListingId = $insertApprovedListing($seasonCancelled, $farmerActive->id, 'AVAILABLE');
        $inactiveAreaListingId = $insertApprovedListing($seasonInactiveArea, $farmerActive->id, 'AVAILABLE');
        $suspendedFarmerListingId = $insertApprovedListing($seasonSuspendedFarmer, $farmerToSuspend->id, 'AVAILABLE');

        // Suspend buyer & farmerToSuspend
        DB::table('users')->whereIn('id', [$buyerToSuspend->id, $farmerToSuspend->id])->update(['status' => 'SUSPENDED']);

        // Farmer cannot see suspended Buyer's approved demand in browse or output-matches
        Sanctum::actingAs($farmerActive);
        $this->getJson('/api/farmer/buyer-demands')->assertStatus(200)->assertJsonMissing(['id' => $demand->id]);
        $matches = $this->getJson('/api/farmer/output-matches')->assertStatus(200)->json('data');
        $this->assertNotContains($demand->id, collect($matches)->pluck('buyer_demand.id')->all());

        // Buyer sees ONLY valid ACTIVE VietGAP listing; CLOSED, CANCELLED season, INACTIVE area, SUSPENDED farmer all hidden
        Sanctum::actingAs($viewerBuyer);
        $allIds = collect($this->getJson('/api/buyer/approved-supplies')->assertStatus(200)->json('data'))->pluck('id')->all();
        $this->assertContains($validVietGapId, $allIds);
        $this->assertNotContains($closedListingId, $allIds);
        $this->assertNotContains($cancelledSeasonListingId, $allIds);
        $this->assertNotContains($inactiveAreaListingId, $allIds);
        $this->assertNotContains($suspendedFarmerListingId, $allIds);

        // P1-6: farming_standard filter works accurately
        $vietGapIds = collect($this->getJson('/api/buyer/approved-supplies?farming_standard=VietGAP')->assertStatus(200)->json('data'))->pluck('id')->all();
        $this->assertContains($validVietGapId, $vietGapIds);

        $globalGapIds = collect($this->getJson('/api/buyer/approved-supplies?farming_standard=GlobalGAP')->assertStatus(200)->json('data'))->pluck('id')->all();
        $this->assertNotContains($validVietGapId, $globalGapIds);
    }
}
