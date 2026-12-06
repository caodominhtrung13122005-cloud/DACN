<?php

namespace Tests\Feature;

use App\Models\Crop;
use App\Models\CropCategory;
use App\Models\ProductionArea;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class CropSeasonApiTest extends TestCase
{
    private string $communeCode;

    /** @var array<int, string> */
    private array $createdAdminUnitCodes = [];
    /** @var array<int, int> */
    private array $createdUserIds = [];
    /** @var array<int, int> */
    private array $createdAreaIds = [];
    /** @var array<int, int> */
    private array $createdSeasonIds = [];
    /** @var array<int, int> */
    private array $createdListingIds = [];
    /** @var array<int, int> */
    private array $createdCropIds = [];
    /** @var array<int, int> */
    private array $createdCategoryIds = [];

    private int $seq = 0;

    protected function setUp(): void
    {
        parent::setUp();

        $commune = DB::table('administrative_units')->where('level', 'COMMUNE')->value('code');
        if (! $commune) {
            $province = DB::table('administrative_units')->where('level', 'PROVINCE')->value('code');
            if (! $province) {
                DB::table('administrative_units')->insert([
                    'code' => 'CS82',
                    'name' => 'Tỉnh Test Mùa Vụ',
                    'level' => 'PROVINCE',
                ]);
                $province = 'CS82';
                $this->createdAdminUnitCodes[] = 'CS82';
            }

            DB::table('administrative_units')->insert([
                'code' => 'CS28405',
                'name' => 'Xã Test Mùa Vụ',
                'level' => 'COMMUNE',
                'parent_code' => $province,
            ]);
            $commune = 'CS28405';
            $this->createdAdminUnitCodes[] = 'CS28405';
        }

        $this->communeCode = $commune;
    }

    protected function tearDown(): void
    {
        if ($this->createdListingIds !== []) {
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
            DB::table('farmer_profiles')->whereIn('user_id', $this->createdUserIds)->delete();
            DB::table('buyer_profiles')->whereIn('user_id', $this->createdUserIds)->delete();
            DB::table('users')->whereIn('id', $this->createdUserIds)->delete();
        }
        foreach (array_reverse($this->createdAdminUnitCodes) as $code) {
            DB::table('administrative_units')->where('code', $code)->delete();
        }

        parent::tearDown();
    }

    private function createUser(string $role, string $status = 'ACTIVE'): User
    {
        $this->seq++;
        do {
            $phone = '097' . str_pad((string) random_int(1000000, 9999999), 7, '0', STR_PAD_LEFT);
        } while (User::where('phone', $phone)->exists());

        $user = User::create([
            'phone' => $phone,
            'password' => Hash::make('Secret@123'),
            'role' => $role,
            'account_type' => $role === 'ADMIN' ? null : 'INDIVIDUAL',
            'full_name' => "User {$role} {$this->seq}",
            'status' => $status,
        ]);
        $this->createdUserIds[] = $user->id;

        return $user;
    }

    private function createArea(User $farmer, string $name = 'Vườn canh tác test'): ProductionArea
    {
        $area = ProductionArea::create([
            'farmer_id' => $farmer->id,
            'commune_code' => $this->communeCode,
            'name' => $name . ' #' . (++$this->seq),
            'area_value' => '2.50',
            'area_unit' => 'ha',
            'status' => 'ACTIVE',
        ]);
        $this->createdAreaIds[] = $area->id;

        return $area;
    }

    private function createLibraryCrop(bool $published = true): array
    {
        $this->seq++;
        $cat = CropCategory::create([
            'key' => 'cat_cs_' . $this->seq . '_' . random_int(10, 99),
            'name' => 'Cây ăn trái Test',
            'slug' => 'cay-an-trai-test-' . $this->seq . '-' . random_int(100, 999),
            'display_order' => 1,
        ]);
        $this->createdCategoryIds[] = $cat->id;

        $crop = Crop::create([
            'code' => 'CROP_CS_' . $this->seq . '_' . random_int(100, 999),
            'slug' => 'xoai-cs-' . $this->seq . '-' . random_int(100, 999),
            'common_name' => 'Xoài Cát Hòa Lộc',
            'scientific_name' => 'Mangifera indica',
            'category_id' => $cat->id,
            'short_description' => 'Giống xoài đặc sản Nam Bộ.',
            'authoring_status' => $published ? 'verified' : 'draft',
            'reviewed_by' => $published ? 'Viện Cây ăn quả Miền Nam' : null,
            'reviewed_at' => $published ? now() : null,
            'is_public' => $published,
        ]);
        $this->createdCropIds[] = $crop->id;

        return [$cat, $crop];
    }

    public function test_role_authorization_blocks_guests_buyers_admins_and_suspended_users(): void
    {
        $this->getJson('/api/farmer/seasons')->assertStatus(401);
        $this->getJson('/api/farmer/seasons/statistics')->assertStatus(401);
        $this->postJson('/api/farmer/seasons', [])->assertStatus(401);

        $buyer = $this->createUser('BUYER');
        Sanctum::actingAs($buyer);
        $this->getJson('/api/farmer/seasons')->assertStatus(403);
        $this->getJson('/api/farmer/seasons/statistics')->assertStatus(403);
        $this->postJson('/api/farmer/seasons', [])->assertStatus(403);

        $admin = $this->createUser('ADMIN');
        Sanctum::actingAs($admin);
        $this->getJson('/api/farmer/seasons')->assertStatus(403);
        $this->getJson('/api/farmer/seasons/statistics')->assertStatus(403);

        $suspendedFarmer = $this->createUser('FARMER', 'SUSPENDED');
        Sanctum::actingAs($suspendedFarmer);
        $this->getJson('/api/farmer/seasons')->assertStatus(403);
    }

    public function test_farmer_can_create_season_with_library_crop_and_with_custom_crop(): void
    {
        $farmer = $this->createUser('FARMER');
        $area = $this->createArea($farmer, 'Vườn Xoài Lô A');
        [$category, $publishedCrop] = $this->createLibraryCrop(true);
        [, $draftCrop] = $this->createLibraryCrop(false);

        Sanctum::actingAs($farmer);

        // 1. Draft / unpublished crop in library MUST be rejected
        $this->postJson('/api/farmer/seasons', [
            'production_area_id' => $area->id,
            'crop_id' => $draftCrop->id,
            'season_name' => 'Vụ Draft Bị Chặn',
            'variety' => 'Ri6',
            'start_date' => '2026-01-10',
            'expected_harvest_start' => '2026-05-10',
            'expected_harvest_end' => '2026-05-25',
        ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['crop_id']);

        // 2. Create with verified published library crop (hydrates crop_name & category cleanly)
        $libRes = $this->postJson('/api/farmer/seasons', [
            'production_area_id' => $area->id,
            'crop_id' => $publishedCrop->id,
            'season_name' => 'Vụ Xoài Chính Vụ 2026',
            'variety' => 'Ghép gốc bưởi',
            'expected_yield_kg' => '4500.50',
            'start_date' => '2026-01-10',
            'expected_harvest_start' => '2026-05-10',
            'expected_harvest_end' => '2026-05-25',
            'status' => 'PLANNING',
        ])
            ->assertStatus(201)
            ->assertJsonPath('data.crop_id', $publishedCrop->id)
            ->assertJsonPath('data.crop_source_mode', 'LIBRARY')
            ->assertJsonPath('data.crop_name', 'Xoài Cát Hòa Lộc')
            ->assertJsonPath('data.category', $category->key)
            ->assertJsonPath('data.expected_yield_kg', '4500.50')
            ->assertJsonPath('data.status', 'PLANNING');

        $libSeasonId = (int) $libRes->json('data.id');
        $this->createdSeasonIds[] = $libSeasonId;

        // 3. Create custom crop NOT in library (crop_id = null, expected_yield_kg = null)
        $customRes = $this->postJson('/api/farmer/seasons', [
            'production_area_id' => $area->id,
            'crop_id' => null,
            'season_name' => 'Vụ Nhãn Xuồng Tự Nhập',
            'crop_name' => 'Nhãn xuồng cơm vàng',
            'variety' => 'Xuồng cơm vàng Bà Rịa',
            'category' => 'fruit',
            'expected_yield_kg' => null,
            'start_date' => '2026-02-01',
            'expected_harvest_start' => '2026-06-15',
            'expected_harvest_end' => '2026-07-05',
            'status' => 'ACTIVE',
        ])
            ->assertStatus(201)
            ->assertJsonPath('data.crop_id', null)
            ->assertJsonPath('data.crop_source_mode', 'CUSTOM')
            ->assertJsonPath('data.crop_name', 'Nhãn xuồng cơm vàng')
            ->assertJsonPath('data.expected_yield_kg', null);

        $this->createdSeasonIds[] = (int) $customRes->json('data.id');
    }

    public function test_ownership_idor_prevents_other_farmer_from_creating_viewing_updating_or_deleting(): void
    {
        $ownerFarmer = $this->createUser('FARMER');
        $intruderFarmer = $this->createUser('FARMER');
        $ownerArea = $this->createArea($ownerFarmer, 'Vườn Chủ Sở Hữu');
        $intruderArea = $this->createArea($intruderFarmer, 'Vườn Người Khác');

        Sanctum::actingAs($ownerFarmer);
        $createRes = $this->postJson('/api/farmer/seasons', [
            'production_area_id' => $ownerArea->id,
            'season_name' => 'Vụ Sầu Riêng Riêng Tư',
            'crop_name' => 'Sầu riêng',
            'variety' => 'Ri6',
            'category' => 'fruit',
            'expected_yield_kg' => 6000,
            'start_date' => '2026-01-15',
            'expected_harvest_start' => '2026-05-01',
            'expected_harvest_end' => '2026-05-20',
        ])->assertStatus(201);

        $seasonId = (int) $createRes->json('data.id');
        $this->createdSeasonIds[] = $seasonId;

        Sanctum::actingAs($intruderFarmer);

        // Intruder cannot list owner's season
        $listRes = $this->getJson('/api/farmer/seasons')->assertStatus(200);
        $this->assertNotContains($seasonId, collect($listRes->json('data'))->pluck('id')->all());

        // Intruder cannot create on owner's production_area_id
        $this->postJson('/api/farmer/seasons', [
            'production_area_id' => $ownerArea->id,
            'season_name' => 'Xâm nhập vùng trồng',
            'crop_name' => 'Bưởi da xanh',
            'variety' => 'Bến Tre',
            'category' => 'fruit',
            'start_date' => '2026-01-01',
            'expected_harvest_start' => '2026-06-01',
            'expected_harvest_end' => '2026-06-15',
        ])->assertStatus(403);

        // Intruder cannot view, update, or delete owner's season
        $this->getJson("/api/farmer/seasons/{$seasonId}")->assertStatus(403);
        $this->putJson("/api/farmer/seasons/{$seasonId}", [
            'season_name' => 'Đổi tên trái phép',
        ])->assertStatus(403);
        $this->deleteJson("/api/farmer/seasons/{$seasonId}")->assertStatus(403);

        // Owner also cannot move their own season into intruder's area
        Sanctum::actingAs($ownerFarmer);
        $this->putJson("/api/farmer/seasons/{$seasonId}", [
            'production_area_id' => $intruderArea->id,
        ])->assertStatus(403);

        // Non-existent season returns 404 cleanly
        $this->getJson('/api/farmer/seasons/999999')->assertStatus(404);
        $this->putJson('/api/farmer/seasons/999999', ['status' => 'ACTIVE'])->assertStatus(404);
    }

    public function test_validation_rejects_invalid_yield_dates_and_protects_linked_season_delete(): void
    {
        $farmer = $this->createUser('FARMER');
        $area = $this->createArea($farmer);
        Sanctum::actingAs($farmer);

        // Rejects expected_yield_kg <= 0 and > 2 decimals
        $this->postJson('/api/farmer/seasons', [
            'production_area_id' => $area->id,
            'season_name' => 'Vụ Kiểm Tra Ràng Buộc',
            'crop_name' => 'Cam sành',
            'variety' => 'Cam sành Tam Bình',
            'category' => 'fruit',
            'expected_yield_kg' => 0,
            'start_date' => '2026-03-01',
            'expected_harvest_start' => '2026-02-01',
            'expected_harvest_end' => '2026-01-15',
        ])
            ->assertStatus(422)
            ->assertJsonValidationErrors([
                'expected_yield_kg',
                'expected_harvest_start',
                'expected_harvest_end',
            ]);

        // Valid creation
        $res = $this->postJson('/api/farmer/seasons', [
            'production_area_id' => $area->id,
            'season_name' => 'Vụ Cam Sành Hợp Lệ',
            'crop_name' => 'Cam sành',
            'variety' => 'Tam Bình',
            'category' => 'fruit',
            'expected_yield_kg' => 3000,
            'start_date' => '2026-03-01',
            'expected_harvest_start' => '2026-08-01',
            'expected_harvest_end' => '2026-08-20',
            'status' => 'PLANNING',
        ])->assertStatus(201);

        $seasonId = (int) $res->json('data.id');
        $this->createdSeasonIds[] = $seasonId;

        // Partial update validating against stored start_date / expected_harvest_start
        $this->putJson("/api/farmer/seasons/{$seasonId}", [
            'expected_harvest_end' => '2026-07-01',
        ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['expected_harvest_end']);

        // Valid partial update
        $this->putJson("/api/farmer/seasons/{$seasonId}", [
            'expected_yield_kg' => '3450.25',
            'status' => 'HARVESTING',
        ])
            ->assertStatus(200)
            ->assertJsonPath('data.expected_yield_kg', '3450.25')
            ->assertJsonPath('data.status', 'HARVESTING');

        // Link a harvest_listing -> delete must return 422 cleanly (respecting ON DELETE RESTRICT)
        $listingId = DB::table('harvest_listings')->insertGetId([
            'code' => 'HL-CS-' . random_int(10000, 99999),
            'crop_season_id' => $seasonId,
            'farmer_id' => $farmer->id,
            'expected_quantity_kg' => 1200.00,
            'expected_harvest_date' => '2026-08-05',
            'packaging_spec' => 'Sọt nhựa 20kg',
            'status' => 'AVAILABLE',
            'trace_code' => 'TR_CS_' . random_int(10000000, 99999999),
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        $this->createdListingIds[] = $listingId;

        $this->deleteJson("/api/farmer/seasons/{$seasonId}")->assertStatus(422);

        // Season without harvest listings can be deleted cleanly
        $unusedId = (int) $this->postJson('/api/farmer/seasons', [
            'production_area_id' => $area->id,
            'season_name' => 'Vụ Nháp Có Thể Xóa',
            'crop_name' => 'Bưởi',
            'variety' => 'Da xanh',
            'category' => 'fruit',
            'start_date' => '2026-04-01',
            'expected_harvest_start' => '2026-09-01',
            'expected_harvest_end' => '2026-09-15',
        ])->assertStatus(201)->json('data.id');

        $this->deleteJson("/api/farmer/seasons/{$unusedId}")->assertStatus(200);
        $this->assertDatabaseMissing('crop_seasons', ['id' => $unusedId]);
    }

    public function test_yield_statistics_never_double_count_season_expected_yield_with_harvest_listings(): void
    {
        $farmer = $this->createUser('FARMER');
        $otherFarmer = $this->createUser('FARMER');
        $area = $this->createArea($farmer);
        $otherArea = $this->createArea($otherFarmer);

        Sanctum::actingAs($farmer);

        // Season 1: season expected_yield_kg = 10,000.00 kg
        $season1Id = (int) $this->postJson('/api/farmer/seasons', [
            'production_area_id' => $area->id,
            'season_name' => 'Vụ Xoài 10 Tấn',
            'crop_name' => 'Xoài Cát Hòa Lộc',
            'variety' => 'Hòa Lộc',
            'category' => 'fruit',
            'expected_yield_kg' => '10000.00',
            'start_date' => '2026-01-01',
            'expected_harvest_start' => '2026-05-01',
            'expected_harvest_end' => '2026-05-30',
            'status' => 'HARVESTING',
        ])->assertStatus(201)->json('data.id');
        $this->createdSeasonIds[] = $season1Id;

        // Season 2: season expected_yield_kg = 5,000.00 kg (ACTIVE)
        $season2Id = (int) $this->postJson('/api/farmer/seasons', [
            'production_area_id' => $area->id,
            'season_name' => 'Vụ Xoài 5 Tấn',
            'crop_name' => 'Xoài Cát Chu',
            'variety' => 'Cát Chu',
            'category' => 'fruit',
            'expected_yield_kg' => '5000.00',
            'start_date' => '2026-02-01',
            'expected_harvest_start' => '2026-06-01',
            'expected_harvest_end' => '2026-06-20',
            'status' => 'ACTIVE',
        ])->assertStatus(201)->json('data.id');
        $this->createdSeasonIds[] = $season2Id;

        // Cancelled Season (excluded from active totals unless filtered by CANCELLED)
        $cancelledSeasonId = (int) $this->postJson('/api/farmer/seasons', [
            'production_area_id' => $area->id,
            'season_name' => 'Vụ Bị Hủy',
            'crop_name' => 'Chanh',
            'variety' => 'Không hạt',
            'category' => 'fruit',
            'expected_yield_kg' => '9999.00',
            'start_date' => '2026-02-01',
            'expected_harvest_start' => '2026-06-01',
            'expected_harvest_end' => '2026-06-20',
            'status' => 'CANCELLED',
        ])->assertStatus(201)->json('data.id');
        $this->createdSeasonIds[] = $cancelledSeasonId;

        // Two active harvest listings on Season 1 (3,000 + 2,500 = 5,500 kg) + 1 CANCELLED (4,000 kg ignored)
        $this->createdListingIds[] = DB::table('harvest_listings')->insertGetId([
            'code' => 'HL-ND-1-' . random_int(100, 999),
            'crop_season_id' => $season1Id,
            'farmer_id' => $farmer->id,
            'expected_quantity_kg' => 3000.00,
            'committed_quantity_kg' => 1000.00,
            'reserved_quantity_kg' => 500.00,
            'expected_harvest_date' => '2026-05-05',
            'packaging_spec' => 'Thùng 18kg',
            'status' => 'PARTIALLY_COMMITTED',
            'trace_code' => 'TR_ND1_' . random_int(10000000, 99999999),
        ]);
        $this->createdListingIds[] = DB::table('harvest_listings')->insertGetId([
            'code' => 'HL-ND-2-' . random_int(100, 999),
            'crop_season_id' => $season1Id,
            'farmer_id' => $farmer->id,
            'expected_quantity_kg' => 2500.00,
            'expected_harvest_date' => '2026-05-15',
            'packaging_spec' => 'Thùng 18kg',
            'status' => 'AVAILABLE',
            'trace_code' => 'TR_ND2_' . random_int(10000000, 99999999),
        ]);
        $this->createdListingIds[] = DB::table('harvest_listings')->insertGetId([
            'code' => 'HL-ND-3-' . random_int(100, 999),
            'crop_season_id' => $season1Id,
            'farmer_id' => $farmer->id,
            'expected_quantity_kg' => 4000.00,
            'expected_harvest_date' => '2026-05-20',
            'packaging_spec' => 'Thùng 18kg',
            'status' => 'CANCELLED',
            'trace_code' => 'TR_ND3_' . random_int(10000000, 99999999),
        ]);

        // Unrelated other farmer season (must never leak into farmer stats)
        $this->createdSeasonIds[] = DB::table('crop_seasons')->insertGetId([
            'production_area_id' => $otherArea->id,
            'season_name' => 'Vụ Farmer Khác',
            'crop_name' => 'Mít',
            'variety' => 'Thái',
            'category' => 'fruit',
            'expected_yield_kg' => 8888.00,
            'start_date' => '2026-01-01',
            'expected_harvest_start' => '2026-05-01',
            'expected_harvest_end' => '2026-05-20',
            'status' => 'ACTIVE',
        ]);

        // Verify separated numbers (10,000 + 5,000 = 15,000 season yield; 3,000 + 2,500 = 5,500 listed)
        $statsRes = $this->getJson('/api/farmer/seasons/statistics')
            ->assertStatus(200)
            ->assertJsonPath('data.seasons_count', 3)
            ->assertJsonPath('data.active_seasons_count', 2)
            ->assertJsonPath('data.season_expected_yield_total_kg', '15000.00')
            ->assertJsonPath('data.active_harvest_listings_count', 2)
            ->assertJsonPath('data.listed_harvest_quantity_total_kg', '5500.00')
            ->assertJsonPath('data.committed_harvest_quantity_total_kg', '1000.00')
            ->assertJsonPath('data.reserved_harvest_quantity_total_kg', '500.00')
            ->assertJsonPath('data.double_counting_prevented', true);

        $this->assertNotEquals(
            '20500.00',
            $statsRes->json('data.season_expected_yield_total_kg')
        );

        // Verify per-season output summary on /seasons/{id} shows unlisted_expected_yield_kg = 10000 - 5500 = 4500.00
        $this->getJson("/api/farmer/seasons/{$season1Id}")
            ->assertStatus(200)
            ->assertJsonPath('data.expected_yield_kg', '10000.00')
            ->assertJsonPath('data.harvest_output_summary.active_listings_count', 2)
            ->assertJsonPath('data.harvest_output_summary.listings_expected_quantity_kg', '5500.00')
            ->assertJsonPath('data.harvest_output_summary.unlisted_expected_yield_kg', '4500.00');
    }

    public function test_p1_idor_validation_oracle_blocked_and_approved_listings_reset_when_season_or_area_metadata_changes(): void
    {
        $owner = $this->createUser('FARMER');
        $intruder = $this->createUser('FARMER');
        $admin = $this->createUser('ADMIN');
        $area = $this->createArea($owner, 'Vườn Cần Bảo Vệ Kiểm Duyệt');

        Sanctum::actingAs($owner);
        $seasonRes = $this->postJson('/api/farmer/seasons', [
            'production_area_id' => $area->id,
            'season_name' => 'Vụ Xoài Đạt Chuẩn',
            'crop_name' => 'Xoài Cát Hòa Lộc',
            'variety' => 'Cát Hòa Lộc',
            'category' => 'fruit',
            'expected_yield_kg' => 6000,
            'start_date' => '2026-01-10',
            'expected_harvest_start' => '2026-05-01',
            'expected_harvest_end' => '2026-05-30',
            'status' => 'ACTIVE',
        ])->assertStatus(201);
        $seasonId = (int) $seasonRes->json('data.id');
        $this->createdSeasonIds[] = $seasonId;

        // Seed an APPROVED harvest listing tied to this season
        $listingId = DB::table('harvest_listings')->insertGetId([
            'code' => 'HL-REMOD-' . random_int(100, 999),
            'crop_season_id' => $seasonId,
            'farmer_id' => $owner->id,
            'expected_quantity_kg' => 2500.00,
            'expected_harvest_date' => '2026-05-15',
            'packaging_spec' => 'Thùng 20kg',
            'status' => 'AVAILABLE',
            'moderation_status' => 'APPROVED',
            'moderated_by' => $admin->id,
            'moderated_at' => now(),
            'published_at' => now(),
            'trace_code' => 'TR_REMOD_' . random_int(10000000, 99999999),
        ]);
        $this->createdListingIds[] = $listingId;

        // P1-3: Intruder probing hidden expected_harvest_start via invalid start_date gets 403 (NEVER 422)
        Sanctum::actingAs($intruder);
        $this->putJson("/api/farmer/seasons/{$seasonId}", [
            'start_date' => '2099-01-01',
        ])->assertStatus(403);

        // P1-5: Non-substantive yield update does NOT wipe listing moderation
        Sanctum::actingAs($owner);
        $this->putJson("/api/farmer/seasons/{$seasonId}", [
            'expected_yield_kg' => '6500.00',
        ])->assertStatus(200);
        $this->assertDatabaseHas('harvest_listings', [
            'id' => $listingId,
            'moderation_status' => 'APPROVED',
        ]);

        // P1-5: Editing substantive crop_name on season resets linked APPROVED listing back to PENDING
        $this->putJson("/api/farmer/seasons/{$seasonId}", [
            'crop_name' => 'Sầu riêng Ri6',
            'variety' => 'Ri6',
        ])->assertStatus(200);
        $this->assertDatabaseHas('harvest_listings', [
            'id' => $listingId,
            'moderation_status' => 'PENDING',
            'published_at' => null,
        ]);

        // Re-approve listing, then edit farming_standard on production_area -> resets linked APPROVED listing to PENDING
        DB::table('harvest_listings')->where('id', $listingId)->update([
            'moderation_status' => 'APPROVED',
            'moderated_by' => $admin->id,
            'moderated_at' => now(),
            'published_at' => now(),
        ]);

        $this->putJson("/api/farmer/production-areas/{$area->id}", [
            'farming_standard' => 'GlobalGAP Tự Đổi',
        ])->assertStatus(200);
        $this->assertDatabaseHas('harvest_listings', [
            'id' => $listingId,
            'moderation_status' => 'PENDING',
            'published_at' => null,
        ]);
    }
}
