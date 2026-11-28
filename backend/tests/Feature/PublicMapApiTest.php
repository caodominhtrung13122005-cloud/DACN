<?php

namespace Tests\Feature;

use App\Models\Crop;
use App\Models\CropCategory;
use App\Models\CropSeason;
use App\Models\HarvestListing;
use App\Models\ProductionArea;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PublicMapApiTest extends TestCase
{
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

        if (DB::table('administrative_units')->where('level', 'PROVINCE')->count() < 8) {
            $this->seed(\Database\Seeders\AdministrativeUnitSeeder::class);
        }
    }

    protected function tearDown(): void
    {
        if ($this->createdListingIds !== []) {
            DB::table('moderation_logs')
                ->where('target_type', 'HARVEST_LISTING')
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
            DB::table('farmer_profiles')->whereIn('user_id', $this->createdUserIds)->delete();
            DB::table('buyer_profiles')->whereIn('user_id', $this->createdUserIds)->delete();
            DB::table('users')->whereIn('id', $this->createdUserIds)->delete();
        }

        parent::tearDown();
    }

    private function createFarmer(string $status = 'ACTIVE'): User
    {
        $this->seq++;
        $suffix = str_pad((string) ($this->seq * 13 + random_int(1, 9)), 7, '0', STR_PAD_LEFT);
        $user = User::create([
            'phone' => '096' . substr($suffix, -7),
            'password' => Hash::make('Secret@123'),
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => "Nông dân Map Test {$this->seq}",
            'status' => $status,
        ]);
        $this->createdUserIds[] = $user->id;

        DB::table('farmer_profiles')->insert([
            'user_id' => $user->id,
            'farm_name' => "Vườn Test {$this->seq}",
            'contact_person' => "Nông dân {$this->seq}",
            'phone_contact' => $user->phone,
            'commune_code' => '28405',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return $user;
    }

    private function createBuyer(string $status = 'ACTIVE'): User
    {
        $this->seq++;
        $suffix = str_pad((string) ($this->seq * 17 + random_int(1, 9)), 7, '0', STR_PAD_LEFT);
        $user = User::create([
            'phone' => '097' . substr($suffix, -7),
            'password' => Hash::make('Secret@123'),
            'role' => 'BUYER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => "Thương nhân Map Test {$this->seq}",
            'status' => $status,
        ]);
        $this->createdUserIds[] = $user->id;

        DB::table('buyer_profiles')->insert([
            'user_id' => $user->id,
            'company_name' => "HTX Thu Mua Test {$this->seq}",
            'buyer_type' => 'COOPERATIVE_BUYER',
            'commune_code' => '28405',
            'address_detail' => 'Khu kiểm thử Đồng Tháp',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return $user;
    }

    private function createAdmin(): User
    {
        $this->seq++;
        $suffix = str_pad((string) ($this->seq * 19 + random_int(1, 9)), 7, '0', STR_PAD_LEFT);
        $user = User::create([
            'phone' => '098' . substr($suffix, -7),
            'password' => Hash::make('Secret@123'),
            'role' => 'ADMIN',
            'account_type' => null,
            'full_name' => "Admin Map Test {$this->seq}",
            'status' => 'ACTIVE',
        ]);
        $this->createdUserIds[] = $user->id;

        return $user;
    }

    private function createArea(User $farmer, array $overrides = []): ProductionArea
    {
        $this->seq++;
        $area = ProductionArea::create(array_merge([
            'farmer_id' => $farmer->id,
            'commune_code' => '28405', // Xã Mỹ Đức Tây -> Tỉnh Đồng Tháp (82)
            'name' => "Vườn Mật Danh {$this->seq}",
            'area_value' => '2.00',
            'area_unit' => 'ha',
            'exact_latitude' => '10.3541234',
            'exact_longitude' => '105.8923456',
            'is_gps_public' => false,
            'is_stats_public' => false,
            'status' => 'ACTIVE',
        ], $overrides));

        $this->createdAreaIds[] = $area->id;

        return $area;
    }

    private function createSeason(ProductionArea $area, array $overrides = []): CropSeason
    {
        $this->seq++;
        $season = CropSeason::create(array_merge([
            'production_area_id' => $area->id,
            'crop_id' => null,
            'season_name' => "Mùa vụ riêng {$this->seq}",
            'crop_name' => 'Xoài Cát Hòa Lộc',
            'variety' => 'Cát Hòa Lộc',
            'category' => 'fruit',
            'expected_yield_kg' => '5000.00',
            'start_date' => '2026-11-01',
            'expected_harvest_start' => '2027-02-01',
            'expected_harvest_end' => '2027-02-20',
            'status' => CropSeason::STATUS_ACTIVE,
            'is_stats_public' => false,
        ], $overrides));

        $this->createdSeasonIds[] = $season->id;

        return $season;
    }

    private function createHarvestListing(CropSeason $season, User $farmer, array $overrides = []): HarvestListing
    {
        $this->seq++;
        $listing = new HarvestListing(array_merge([
            'code' => 'HL-MAP-' . strtoupper(substr(md5((string) $this->seq . microtime()), 0, 8)),
            'crop_season_id' => $season->id,
            'expected_quantity_kg' => '1000.00',
            'expected_harvest_date' => '2027-02-10',
            'harvest_window_days' => 5,
            'packaging_spec' => 'Sọt nhựa 20kg',
            'trace_code' => 'TR-MAP-' . strtoupper(substr(md5((string) $this->seq . microtime()), 0, 8)),
        ], $overrides));

        $listing->farmer_id = $farmer->id;
        $listing->committed_quantity_kg = $overrides['committed_quantity_kg'] ?? '0.00';
        $listing->reserved_quantity_kg = $overrides['reserved_quantity_kg'] ?? '0.00';
        $listing->status = $overrides['status'] ?? HarvestListing::STATUS_AVAILABLE;
        $listing->moderation_status = $overrides['moderation_status'] ?? HarvestListing::MODERATION_APPROVED;
        $listing->published_at = array_key_exists('published_at', $overrides) ? $overrides['published_at'] : now();
        $listing->save();

        $this->createdListingIds[] = $listing->id;

        return $listing;
    }

    public function test_stats_consent_defaults_to_false_and_remains_independent_of_is_gps_public(): void
    {
        $farmer = $this->createFarmer();
        Sanctum::actingAs($farmer);

        // Creating an area with is_gps_public = true must NOT implicitly enable is_stats_public
        $areaRes = $this->postJson('/api/farmer/production-areas', [
            'name' => 'Vườn Công Khai GPS Riêng Tư Thống Kê',
            'commune_code' => '28405',
            'area_value' => '2.50',
            'area_unit' => 'ha',
            'exact_latitude' => '10.3511111',
            'exact_longitude' => '105.8911111',
            'is_gps_public' => true,
        ])->assertStatus(201);

        $areaId = (int) $areaRes->json('data.id');
        $this->createdAreaIds[] = $areaId;

        $areaRes->assertJsonPath('data.is_gps_public', true)
            ->assertJsonPath('data.is_stats_public', false);

        // Enabling is_stats_public must NOT expose exact GPS when is_gps_public is false
        $area2Res = $this->postJson('/api/farmer/production-areas', [
            'name' => 'Vườn Cho Phép Thống Kê Không Mở GPS',
            'commune_code' => '28405',
            'area_value' => '1.50',
            'area_unit' => 'ha',
            'exact_latitude' => '10.3522222',
            'exact_longitude' => '105.8922222',
            'is_gps_public' => false,
            'is_stats_public' => true,
        ])->assertStatus(201);

        $area2Id = (int) $area2Res->json('data.id');
        $this->createdAreaIds[] = $area2Id;

        $area2Res->assertJsonPath('data.is_gps_public', false)
            ->assertJsonPath('data.is_stats_public', true);

        // Season defaults is_stats_public to false as well
        $seasonRes = $this->postJson('/api/farmer/seasons', [
            'production_area_id' => $area2Id,
            'season_name' => 'Vụ Xoài Mặc Định Không Đưa Lên Bản Đồ',
            'crop_name' => 'Xoài Cát Hòa Lộc',
            'variety' => 'Cát Hòa Lộc',
            'category' => 'fruit',
            'expected_yield_kg' => '3500.00',
            'start_date' => '2026-11-01',
            'expected_harvest_start' => '2027-02-01',
            'expected_harvest_end' => '2027-02-15',
        ])->assertStatus(201);

        $this->createdSeasonIds[] = (int) $seasonRes->json('data.id');
        $seasonRes->assertJsonPath('data.is_stats_public', false);
    }

    public function test_k_anonymity_gate_hides_groups_below_three_distinct_consented_farmers(): void
    {
        // Baseline empty state
        $emptyRes = $this->getJson('/api/public/map/stats')->assertStatus(200);
        $emptyRes->assertJsonPath('data.provinces', [])
            ->assertJsonPath('data.summary', null)
            ->assertJsonPath('meta.has_sufficient_data', false)
            ->assertJsonPath('meta.min_farmers_threshold', 3);

        // 1 farmer with 4 areas + 4 seasons still counts as ONLY 1 distinct farmer (< 3)
        $farmer1 = $this->createFarmer();
        for ($i = 0; $i < 4; $i++) {
            $area = $this->createArea($farmer1, ['is_stats_public' => true]);
            $this->createSeason($area, ['is_stats_public' => true]);
        }

        // Farmer 2 sets is_gps_public = true, is_stats_public = false -> NOT consented for map stats
        $farmer2 = $this->createFarmer();
        $area2 = $this->createArea($farmer2, ['is_gps_public' => true, 'is_stats_public' => false]);
        $this->createSeason($area2, ['is_stats_public' => false]);

        // Farmer 3 is SUSPENDED -> MUST NOT count toward threshold
        $farmer3Suspended = $this->createFarmer('SUSPENDED');
        $area3 = $this->createArea($farmer3Suspended, ['is_stats_public' => true]);
        $this->createSeason($area3, ['is_stats_public' => true]);

        // Farmer 4 is consented active (now only 2 active consented farmers: farmer1 & farmer4 < 3)
        $farmer4 = $this->createFarmer();
        $area4 = $this->createArea($farmer4, ['is_stats_public' => true]);
        $this->createSeason($area4, ['is_stats_public' => true]);

        $insufficientRes = $this->getJson('/api/public/map/stats')->assertStatus(200);
        $insufficientRes->assertJsonPath('data.provinces', [])
            ->assertJsonPath('data.summary', null)
            ->assertJsonPath('meta.has_sufficient_data', false);

        // Side-channel oracle check: empty state & 2-farmer state have identical suppressed payload & message
        $this->assertEquals($emptyRes->json('meta.message'), $insufficientRes->json('meta.message'));
        $this->assertArrayNotHasKey('suppressed_provinces_count', $insufficientRes->json('meta'));
    }

    public function test_three_consented_farmers_aggregate_accurately_without_join_double_counting_or_pii_leak(): void
    {
        $f1 = $this->createFarmer();
        $f2 = $this->createFarmer();
        $f3 = $this->createFarmer();

        // Farmer 1: 2.50 ha (private GPS!) with 2 active seasons & 2 approved listings (+1 PENDING ignored)
        $a1 = $this->createArea($f1, [
            'area_value' => '2.50',
            'area_unit' => 'ha',
            'exact_latitude' => '10.3712345',
            'exact_longitude' => '105.8123456',
            'is_gps_public' => false,
            'is_stats_public' => true,
        ]);
        $s1a = $this->createSeason($a1, [
            'expected_yield_kg' => '3000.00',
            'is_stats_public' => true,
        ]);
        $this->createSeason($a1, [
            'season_name' => 'Vụ 2 Xoài Riêng Bí Mật Tên',
            'expected_yield_kg' => '2000.00',
            'is_stats_public' => true,
        ]);
        // 2 approved + 1 pending on Season s1a
        $this->createHarvestListing($s1a, $f1, [
            'expected_quantity_kg' => '1000.00',
            'reserved_quantity_kg' => '200.00',
        ]);
        $this->createHarvestListing($s1a, $f1, [
            'expected_quantity_kg' => '500.00',
        ]);
        $this->createHarvestListing($s1a, $f1, [
            'expected_quantity_kg' => '9999.00',
            'moderation_status' => HarvestListing::MODERATION_PENDING,
            'published_at' => null,
        ]);

        // Farmer 2: 5000.00 m2 (= 0.50 ha), 1 season (4000 kg), 1 approved listing (1500 kg)
        $a2 = $this->createArea($f2, [
            'area_value' => '5000.00',
            'area_unit' => 'm2',
            'is_stats_public' => true,
        ]);
        $s2 = $this->createSeason($a2, [
            'expected_yield_kg' => '4000.00',
            'is_stats_public' => true,
        ]);
        $this->createHarvestListing($s2, $f2, ['expected_quantity_kg' => '1500.00']);

        // Farmer 3: 3.00 ha, 1 season (5000 kg), 1 approved listing (2000 kg, committed 800 -> avail 1200)
        $a3 = $this->createArea($f3, [
            'area_value' => '3.00',
            'area_unit' => 'ha',
            'is_stats_public' => true,
        ]);
        $s3 = $this->createSeason($a3, [
            'expected_yield_kg' => '5000.00',
            'is_stats_public' => true,
        ]);
        $this->createHarvestListing($s3, $f3, [
            'expected_quantity_kg' => '2000.00',
            'committed_quantity_kg' => '800.00',
        ]);

        $res = $this->getJson('/api/public/map/stats')->assertStatus(200);
        $res->assertJsonPath('meta.has_sufficient_data', true)
            ->assertJsonPath('meta.coordinates_verified', false)
            ->assertJsonPath('meta.geo_status', 'UNVERIFIED_CENTROIDS_OMITTED')
            ->assertJsonPath('data.summary.disclosed_provinces_count', 1)
            ->assertJsonPath('data.summary.total_production_areas_count', 3)
            ->assertJsonPath('data.summary.total_planted_area_ha', '6.00')
            ->assertJsonPath('data.summary.total_active_seasons_count', 4)
            ->assertJsonPath('data.summary.total_season_expected_yield_kg', '14000.00')
            ->assertJsonPath('data.summary.total_approved_listings_count', 4)
            ->assertJsonPath('data.summary.total_published_supply_expected_kg', '5000.00')
            ->assertJsonPath('data.summary.total_published_supply_available_kg', '4000.00');

        $prov = $res->json('data.provinces.0');
        $this->assertEquals('82', $prov['province_code']);
        $this->assertNull($prov['centroid_latitude']);
        $this->assertNull($prov['centroid_longitude']);
        $this->assertFalse($prov['coordinates_verified']);
        $this->assertNull($prov['boundary_geojson']);
        $this->assertCount(1, $prov['crop_breakdown']);
        $this->assertEquals('14000.00', $prov['crop_breakdown'][0]['expected_yield_kg']);
        $this->assertCount(1, $prov['harvest_month_breakdown']);
        $this->assertEquals('2027-02', $prov['harvest_month_breakdown'][0]['harvest_month']);

        // Strictly zero exact GPS, PII, phone, area names, or private season names anywhere
        $rawJson = json_encode($res->json(), JSON_UNESCAPED_UNICODE);
        $this->assertStringNotContainsString('10.3712345', $rawJson);
        $this->assertStringNotContainsString('105.8123456', $rawJson);
        $this->assertStringNotContainsString($f1->phone, $rawJson);
        $this->assertStringNotContainsString('Vườn Mật Danh', $rawJson);
        $this->assertStringNotContainsString('Vụ 2 Xoài Riêng Bí Mật Tên', $rawJson);
        $this->assertStringNotContainsString('28405', $rawJson);
    }

    public function test_overlapping_filter_anti_inference_and_residual_suppression_prevent_isolation(): void
    {
        $f1 = $this->createFarmer();
        $f2 = $this->createFarmer();
        $f3 = $this->createFarmer();
        $f4 = $this->createFarmer();

        foreach ([$f1, $f2, $f3] as $f) {
            $area = $this->createArea($f, ['area_value' => '2.00', 'is_stats_public' => true]);
            $this->createSeason($area, [
                'crop_name' => 'Xoài Cát Hòa Lộc',
                'category' => 'fruit',
                'expected_yield_kg' => '3000.00',
                'expected_harvest_start' => '2027-02-01',
                'expected_harvest_end' => '2027-02-20',
                'is_stats_public' => true,
            ]);
        }

        // Farmer 4 grows Sầu riêng in March inside same province (complement = 1 farmer!)
        $a4 = $this->createArea($f4, ['area_value' => '4.00', 'is_stats_public' => true]);
        $this->createSeason($a4, [
            'crop_name' => 'Sầu riêng Ri6',
            'category' => 'fruit',
            'expected_yield_kg' => '9000.00',
            'expected_harvest_start' => '2027-03-05',
            'expected_harvest_end' => '2027-03-25',
            'is_stats_public' => true,
        ]);

        // 1. Unfiltered province view: shows 4 farmers total (18,000 kg), but SUPPRESSES crop & month breakdowns
        //    because residual Sầu riêng / March only covers 1 farmer (< 3)
        $unfiltered = $this->getJson('/api/public/map/stats')->assertStatus(200);
        $unfiltered->assertJsonPath('data.provinces.0.season_stats.expected_yield_kg', '18000.00')
            ->assertJsonPath('data.provinces.0.crop_breakdown', [])
            ->assertJsonPath('data.provinces.0.harvest_month_breakdown', [])
            ->assertJsonPath('data.provinces.0.breakdown_disclosure.crop_breakdown_disclosed', false)
            ->assertJsonPath('data.provinces.0.breakdown_disclosure.suppression_reason', 'ANTI_INFERENCE_RESIDUAL_SUPPRESSION');

        // 2. Overlapping time filter (?harvest_month=2027-02): complement = 1 farmer -> SUPPRESSED
        $monthFiltered = $this->getJson('/api/public/map/stats?harvest_month=2027-02')->assertStatus(200);
        $monthFiltered->assertJsonPath('data.provinces', [])
            ->assertJsonPath('meta.has_sufficient_data', false);

        // 3. Free-text crop & arbitrary date-window filters are strictly prohibited to prevent substring/range differencing
        $this->getJson('/api/public/map/stats?crop=Xoài')->assertStatus(422)->assertJsonValidationErrors(['crop']);
        $this->getJson('/api/public/map/stats?harvest_from=2027-02-01&harvest_to=2027-03-31')->assertStatus(422)->assertJsonValidationErrors(['harvest_from', 'harvest_to']);

        // 4. Add Farmers 5 & 6 growing Sầu riêng in March -> NOW complement is 3 >= 3!
        foreach ([$this->createFarmer(), $this->createFarmer()] as $fExtra) {
            $aExtra = $this->createArea($fExtra, ['area_value' => '1.00', 'is_stats_public' => true]);
            $this->createSeason($aExtra, [
                'crop_name' => 'Sầu riêng Ri6',
                'category' => 'fruit',
                'expected_yield_kg' => '2500.00',
                'expected_harvest_start' => '2027-03-10',
                'expected_harvest_end' => '2027-03-28',
                'is_stats_public' => true,
            ]);
        }

        // Unfiltered breakdown now discloses BOTH Xoài and Sầu riêng + Feb and Mar
        $safeUnfiltered = $this->getJson('/api/public/map/stats')->assertStatus(200);
        $safeUnfiltered->assertJsonPath('data.provinces.0.breakdown_disclosure.crop_breakdown_disclosed', true)
            ->assertJsonPath('data.provinces.0.breakdown_disclosure.harvest_breakdown_disclosed', true);
        $this->assertCount(2, $safeUnfiltered->json('data.provinces.0.crop_breakdown'));

        // Filtered harvest_month=2027-02 now passes cleanly (complement = 3 >= 3) without exposing parcel-level area_stats
        $safeFeb = $this->getJson('/api/public/map/stats?harvest_month=2027-02')->assertStatus(200);
        $safeFeb->assertJsonPath('meta.has_sufficient_data', true)
            ->assertJsonPath('data.provinces.0.season_stats.expected_yield_kg', '9000.00')
            ->assertJsonPath('data.provinces.0.area_stats.disclosed', false);
    }

    public function test_independent_supply_threshold_publication_gate_and_validation_boundaries(): void
    {
        // Only 3 areas + seasons consented, ONLY 1 approved listing -> area/season disclosed, supply_stats hidden
        $f1 = $this->createFarmer();
        $f2 = $this->createFarmer();
        $f3 = $this->createFarmer();

        $cat = CropCategory::firstOrCreate(
            ['key' => 'fruit'],
            ['name' => 'Cây ăn trái', 'slug' => 'cay-an-trai', 'display_order' => 1]
        );
        if ($cat->wasRecentlyCreated) {
            $this->createdCategoryIds[] = $cat->id;
        }

        $draftCrop = Crop::create([
            'code' => 'CROP-UNPUB-' . (++$this->seq),
            'slug' => 'crop-unpub-' . $this->seq,
            'common_name' => 'Cây Chưa Duyệt Bí Mật',
            'category_id' => $cat->id,
            'short_description' => 'Bản nháp kiểm thử Publication Safety Gate.',
            'authoring_status' => 'verified',
            'reviewed_by' => 'Reviewer',
            'reviewed_at' => now(),
            'is_public' => false, // Fails Publication Safety Gate!
        ]);
        $this->createdCropIds[] = $draftCrop->id;

        $publishedCrop = Crop::create([
            'code' => 'CROP-PUB-' . (++$this->seq),
            'slug' => 'crop-pub-' . $this->seq,
            'common_name' => 'Xoài Cát Chu Công Bố',
            'category_id' => $cat->id,
            'short_description' => 'Hồ sơ cây trồng đã vượt Publication Safety Gate.',
            'authoring_status' => 'verified',
            'reviewed_by' => 'Reviewer',
            'reviewed_at' => now(),
            'is_public' => true,
        ]);
        $this->createdCropIds[] = $publishedCrop->id;

        foreach ([$f1, $f2, $f3] as $idx => $f) {
            $area = $this->createArea($f, ['is_stats_public' => true]);
            $season = $this->createSeason($area, [
                'crop_id' => $publishedCrop->id,
                'crop_name' => $publishedCrop->common_name,
                'is_stats_public' => true,
            ]);
            if ($idx === 0) {
                $this->createHarvestListing($season, $f, ['expected_quantity_kg' => '2500.00']);
            }
        }

        $res = $this->getJson('/api/public/map/stats')->assertStatus(200);
        $res->assertJsonPath('data.provinces.0.area_stats.disclosed', true)
            ->assertJsonPath('data.provinces.0.season_stats.disclosed', true)
            ->assertJsonPath('data.provinces.0.published_supply_stats.disclosed', false)
            ->assertJsonPath('data.provinces.0.published_supply_stats.approved_listings_count', null)
            ->assertJsonPath('data.provinces.0.published_supply_stats.published_expected_quantity_kg', null);

        // Filtering by approved published crop_id succeeds
        $this->getJson('/api/public/map/stats?crop_id=' . $publishedCrop->id)
            ->assertStatus(200)
            ->assertJsonPath('meta.has_sufficient_data', true)
            ->assertJsonPath('data.provinces.0.season_stats.expected_yield_kg', '15000.00');

        // /api/public/map/options returns 8 official Southern Vietnam provinces, includes published crops and hides unapproved crops
        $opts = $this->getJson('/api/public/map/options')->assertStatus(200);
        $this->assertCount(8, $opts->json('provinces'));
        $cropsJson = json_encode($opts->json('crops'), JSON_UNESCAPED_UNICODE);
        $this->assertStringContainsString('Xoài Cát Chu Công Bố', $cropsJson);
        $this->assertStringNotContainsString('Cây Chưa Duyệt Bí Mật', $cropsJson);

        // Validation guards: legacy province, non-Southern province, commune drilldown, unpublished crop_id, 1-char crop
        $this->getJson('/api/public/map/stats?province_code=87')->assertStatus(422)->assertJsonValidationErrors(['province_code']);
        $this->getJson('/api/public/map/stats?province_code=01')->assertStatus(422)->assertJsonValidationErrors(['province_code']);
        $this->getJson('/api/public/map/stats?commune_code=28405')->assertStatus(422)->assertJsonValidationErrors(['commune_code']);
        $this->getJson('/api/public/map/stats?farmer_id=' . $f1->id)->assertStatus(422)->assertJsonValidationErrors(['farmer_id']);
        $this->getJson('/api/public/map/stats?crop_id=' . $draftCrop->id)->assertStatus(422)->assertJsonValidationErrors(['crop_id']);
        $this->getJson('/api/public/map/stats?crop=Xoài')->assertStatus(422)->assertJsonValidationErrors(['crop']);
        $this->getJson('/api/public/map/stats?harvest_from=2027-02-01')->assertStatus(422)->assertJsonValidationErrors(['harvest_from']);
        $this->getJson('/api/public/map/stats?harvest_to=2027-02-28')->assertStatus(422)->assertJsonValidationErrors(['harvest_to']);
    }

    public function test_query_count_remains_bounded_without_n_plus_one(): void
    {
        foreach ([$this->createFarmer(), $this->createFarmer(), $this->createFarmer()] as $f) {
            $area = $this->createArea($f, ['is_stats_public' => true]);
            $season = $this->createSeason($area, ['is_stats_public' => true]);
            $this->createHarvestListing($season, $f);
        }

        DB::flushQueryLog();
        DB::enableQueryLog();
        $this->getJson('/api/public/map/stats')->assertStatus(200);
        $unfilteredCount = count(DB::getQueryLog());

        DB::flushQueryLog();
        $this->getJson('/api/public/map/stats?category=fruit&harvest_month=2027-02')->assertStatus(200);
        $filteredCount = count(DB::getQueryLog());
        DB::disableQueryLog();

        $this->assertLessThanOrEqual(6, $unfilteredCount, 'Unfiltered map stats should execute O(1) queries.');
        $this->assertLessThanOrEqual(8, $filteredCount, 'Filtered map stats with global solver should execute O(1) queries.');
    }

    public function test_option_a_public_supply_stats_enforces_area_and_season_consent_while_preserving_buyer_discovery_and_admin_moderation(): void
    {
        $f1 = $this->createFarmer();
        $f2 = $this->createFarmer();
        $f3 = $this->createFarmer();
        $buyer = $this->createBuyer();
        $admin = $this->createAdmin();

        // Farmer 1 & Farmer 2: BOTH production_areas.is_stats_public & crop_seasons.is_stats_public = true
        $a1 = $this->createArea($f1, ['is_stats_public' => true]);
        $s1 = $this->createSeason($a1, ['is_stats_public' => true, 'expected_yield_kg' => '4000.00']);
        $l1 = $this->createHarvestListing($s1, $f1, ['expected_quantity_kg' => '1500.00']);

        $a2 = $this->createArea($f2, ['is_stats_public' => true]);
        $s2 = $this->createSeason($a2, ['is_stats_public' => true, 'expected_yield_kg' => '4500.00']);
        $l2 = $this->createHarvestListing($s2, $f2, ['expected_quantity_kg' => '2000.00']);

        // Farmer 3: APPROVED harvest listing, but production_area.is_stats_public = false & season.is_stats_public = false
        $a3 = $this->createArea($f3, ['is_stats_public' => false]);
        $s3 = $this->createSeason($a3, ['is_stats_public' => false, 'expected_yield_kg' => '5000.00']);
        $l3 = $this->createHarvestListing($s3, $f3, ['expected_quantity_kg' => '2500.00']);

        // 1. Only 2 consented farmers (k = 2 < 3): public map stats MUST suppress everything (including published_supply_stats)
        $resAreaOff = $this->getJson('/api/public/map/stats?province_code=82')->assertStatus(200);
        $resAreaOff->assertJsonPath('meta.has_sufficient_data', false)
            ->assertJsonPath('data.provinces', [])
            ->assertJsonPath('data.summary', null);
        $this->assertStringContainsString('production_areas.is_stats_public = true', (string) $resAreaOff->json('meta.privacy_notice'));
        $this->assertStringContainsString('crop_seasons.is_stats_public = true', (string) $resAreaOff->json('meta.privacy_notice'));

        // 2. Authenticated Buyer MUST STILL discover all 3 approved listings (even Farmer 3 with is_stats_public = false)
        Sanctum::actingAs($buyer);
        $buyerSupplies = $this->getJson('/api/buyer/approved-supplies?province_code=82')->assertStatus(200);
        $buyerIds = collect($buyerSupplies->json('data'))->pluck('id')->all();
        $this->assertContains($l1->id, $buyerIds);
        $this->assertContains($l2->id, $buyerIds);
        $this->assertContains($l3->id, $buyerIds);

        // 3. Farmer 3 enables ONLY production_areas.is_stats_public = true, leaving crop_seasons.is_stats_public = false:
        //    -> area_stats reaches k = 3 (disclosed), while season_stats & published_supply_stats stay suppressed (k = 2 < 3)
        $a3->is_stats_public = true;
        $a3->save();

        $resSeasonOff = $this->getJson('/api/public/map/stats?province_code=82')->assertStatus(200);
        $resSeasonOff->assertJsonPath('meta.has_sufficient_data', true)
            ->assertJsonPath('data.provinces.0.area_stats.disclosed', true)
            ->assertJsonPath('data.provinces.0.area_stats.contributing_farmers_count', 3)
            ->assertJsonPath('data.provinces.0.season_stats.disclosed', false)
            ->assertJsonPath('data.provinces.0.published_supply_stats.disclosed', false)
            ->assertJsonPath('data.provinces.0.published_supply_stats.approved_listings_count', null);

        // 4. Farmer 3 also enables crop_seasons.is_stats_public = true -> NOW k = 3 consented farmers for ALL 3 grains!
        $s3->is_stats_public = true;
        $s3->save();

        $resAllConsented = $this->getJson('/api/public/map/stats?province_code=82')->assertStatus(200);
        $resAllConsented->assertJsonPath('meta.has_sufficient_data', true)
            ->assertJsonPath('data.provinces.0.published_supply_stats.disclosed', true)
            ->assertJsonPath('data.provinces.0.published_supply_stats.contributing_farmers_count', 3)
            ->assertJsonPath('data.provinces.0.published_supply_stats.approved_listings_count', 3)
            ->assertJsonPath('data.provinces.0.published_supply_stats.published_expected_quantity_kg', '6000.00');

        // 5. Admin HIDES Farmer 3's listing -> consented approved farmers drops to 2 (< 3) -> supply suppressed & removed from Buyer
        Sanctum::actingAs($admin);
        $this->postJson("/api/admin/harvest-listings/{$l3->id}/hide", [
            'reason' => 'Tạm ẩn để rà soát thông tin lô hàng kiểm thử.',
        ])->assertStatus(200);

        $resAfterHide = $this->getJson('/api/public/map/stats?province_code=82')->assertStatus(200);
        $resAfterHide->assertJsonPath('data.provinces.0.area_stats.disclosed', true)
            ->assertJsonPath('data.provinces.0.published_supply_stats.disclosed', false)
            ->assertJsonPath('data.provinces.0.published_supply_stats.approved_listings_count', null);

        Sanctum::actingAs($buyer);
        $buyerAfterHide = $this->getJson('/api/buyer/approved-supplies?province_code=82')->assertStatus(200);
        $buyerIdsAfterHide = collect($buyerAfterHide->json('data'))->pluck('id')->all();
        $this->assertNotContains($l3->id, $buyerIdsAfterHide);

        // 6. Admin RESTORES (re-approves) Farmer 3's listing -> k = 3 restored immediately in public stats & Buyer discovery
        Sanctum::actingAs($admin);
        $this->postJson("/api/admin/harvest-listings/{$l3->id}/restore", [
            'reason' => 'Đã xác minh đủ thông tin công bố lại.',
        ])->assertStatus(200);

        $resAfterReapprove = $this->getJson('/api/public/map/stats?province_code=82')->assertStatus(200);
        $resAfterReapprove->assertJsonPath('data.provinces.0.published_supply_stats.disclosed', true)
            ->assertJsonPath('data.provinces.0.published_supply_stats.contributing_farmers_count', 3)
            ->assertJsonPath('data.provinces.0.published_supply_stats.published_expected_quantity_kg', '6000.00')
            ->assertJsonPath('data.supply_presence_provinces', [])
            ->assertJsonPath('meta.has_supply_presence', false);
    }

    public function test_two_level_supply_presence_disclosure_respects_consent_moderation_filters_and_anti_leakage(): void
    {
        $catFruit = CropCategory::firstOrCreate(
            ['key' => 'fruit'],
            ['name' => 'Cây ăn trái', 'slug' => 'cay-an-trai', 'display_order' => 1]
        );
        if ($catFruit->wasRecentlyCreated) {
            $this->createdCategoryIds[] = $catFruit->id;
        }

        $pubCrop = Crop::create([
            'code' => 'CROP-PRES-' . (++$this->seq),
            'slug' => 'crop-pres-' . $this->seq,
            'common_name' => 'Xoài Hiện Diện Test',
            'category_id' => $catFruit->id,
            'short_description' => 'Cây kiểm thử công bố 2 mức.',
            'authoring_status' => 'verified',
            'reviewed_by' => 'Reviewer',
            'reviewed_at' => now(),
            'is_public' => true,
        ]);
        $this->createdCropIds[] = $pubCrop->id;

        $buyer = $this->createBuyer();
        $admin = $this->createAdmin();

        // 0 farmers: both levels empty
        $this->getJson('/api/public/map/stats')
            ->assertStatus(200)
            ->assertJsonPath('data.provinces', [])
            ->assertJsonPath('data.supply_presence_provinces', [])
            ->assertJsonPath('meta.has_sufficient_data', false)
            ->assertJsonPath('meta.has_supply_presence', false);

        // 1st farmer: APPROVED listing, but is_stats_public = false -> NO Presence, Buyer STILL sees listing
        $f1 = $this->createFarmer();
        $a1 = $this->createArea($f1, ['is_stats_public' => false]);
        $s1 = $this->createSeason($a1, [
            'crop_id' => $pubCrop->id,
            'crop_name' => $pubCrop->common_name,
            'category' => 'fruit',
            'is_stats_public' => false,
        ]);
        $l1 = $this->createHarvestListing($s1, $f1, ['expected_quantity_kg' => '1234.00']);

        $this->getJson('/api/public/map/stats')
            ->assertStatus(200)
            ->assertJsonPath('data.supply_presence_provinces', [])
            ->assertJsonPath('meta.has_supply_presence', false);

        Sanctum::actingAs($buyer);
        $this->getJson('/api/buyer/approved-supplies?province_code=82')
            ->assertStatus(200)
            ->assertJsonFragment(['id' => $l1->id]);

        // Only area consented (season still false) -> STILL NO Presence
        $a1->is_stats_public = true;
        $a1->save();
        $this->getJson('/api/public/map/stats')
            ->assertStatus(200)
            ->assertJsonPath('data.supply_presence_provinces', []);

        // PENDING listing even with both is_stats_public = true -> NO Presence
        $s1->is_stats_public = true;
        $s1->save();
        $l1->moderation_status = HarvestListing::MODERATION_PENDING;
        $l1->published_at = null;
        $l1->save();
        $this->getJson('/api/public/map/stats')
            ->assertStatus(200)
            ->assertJsonPath('data.supply_presence_provinces', []);

        // Admin approves 1st farmer's listing -> NOW Level 1 PRESENCE_ONLY appears with EXACTLY 3 keys!
        Sanctum::actingAs($admin);
        $this->postJson("/api/admin/harvest-listings/{$l1->id}/approve")->assertStatus(200);

        $oneFarmerRes = $this->getJson('/api/public/map/stats')->assertStatus(200);
        $oneFarmerRes->assertJsonPath('data.provinces', [])
            ->assertJsonPath('data.summary', null)
            ->assertJsonPath('meta.has_sufficient_data', false)
            ->assertJsonPath('meta.has_supply_presence', true)
            ->assertJsonCount(1, 'data.supply_presence_provinces')
            ->assertJsonPath('data.supply_presence_provinces.0.province_code', '82')
            ->assertJsonPath('data.supply_presence_provinces.0.disclosure_level', 'PRESENCE_ONLY');

        $presenceItem = $oneFarmerRes->json('data.supply_presence_provinces.0');
        $this->assertSame(['province_code', 'province_name', 'disclosure_level'], array_keys($presenceItem));
        $rawOneJson = json_encode($oneFarmerRes->json(), JSON_UNESCAPED_UNICODE);
        $this->assertStringNotContainsString('1234', $rawOneJson);
        $this->assertStringNotContainsString('10.3541234', $rawOneJson);
        $this->assertStringNotContainsString($f1->phone, $rawOneJson);
        $this->assertStringNotContainsString($pubCrop->common_name, $rawOneJson);

        // Province-only filter (?province_code=82) STILL allows PRESENCE_ONLY; unrelated province (?province_code=86) returns empty
        $this->getJson('/api/public/map/stats?province_code=82')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data.supply_presence_provinces')
            ->assertJsonPath('data.supply_presence_provinces.0.province_code', '82');
        $this->getJson('/api/public/map/stats?province_code=86')
            ->assertStatus(200)
            ->assertJsonPath('data.supply_presence_provinces', [])
            ->assertJsonPath('meta.has_supply_presence', false);

        // Detailed filters MUST suppress Presence completely (blocks crop/category/month probing on 1–2 farmers)
        foreach ([
            '/api/public/map/stats?category=fruit',
            '/api/public/map/stats?crop_id=' . $pubCrop->id,
            '/api/public/map/stats?harvest_month=2027-02',
            '/api/public/map/stats?province_code=82&category=fruit',
            '/api/public/map/stats?province_code=82&harvest_month=2027-02',
        ] as $filteredUrl) {
            $this->getJson($filteredUrl)
                ->assertStatus(200)
                ->assertJsonPath('data.supply_presence_provinces', [])
                ->assertJsonPath('meta.has_supply_presence', false);
        }

        // 2nd consented farmer with approved listing -> payload remains identical PRESENCE_ONLY (cannot distinguish 1 vs 2)
        $f2 = $this->createFarmer();
        $a2 = $this->createArea($f2, ['is_stats_public' => true]);
        $s2 = $this->createSeason($a2, [
            'crop_id' => $pubCrop->id,
            'crop_name' => $pubCrop->common_name,
            'category' => 'fruit',
            'is_stats_public' => true,
        ]);
        $this->createHarvestListing($s2, $f2, ['expected_quantity_kg' => '2000.00']);

        $twoFarmerRes = $this->getJson('/api/public/map/stats')->assertStatus(200);
        $this->assertSame(
            $oneFarmerRes->json('data.supply_presence_provinces'),
            $twoFarmerRes->json('data.supply_presence_provinces')
        );

        // 3rd consented farmer has area & season (k=3 for area_stats/season_stats), NO approved listing yet:
        // -> Province 82 IS in data.provinces (area/season disclosed) AND STILL in supply_presence_provinces (supply has 2 farmers)!
        $f3 = $this->createFarmer();
        $a3 = $this->createArea($f3, ['is_stats_public' => true]);
        $s3 = $this->createSeason($a3, [
            'crop_id' => $pubCrop->id,
            'crop_name' => $pubCrop->common_name,
            'category' => 'fruit',
            'is_stats_public' => true,
        ]);

        $mixedRes = $this->getJson('/api/public/map/stats?province_code=82')->assertStatus(200);
        $mixedRes->assertJsonPath('data.provinces.0.area_stats.disclosed', true)
            ->assertJsonPath('data.provinces.0.season_stats.disclosed', true)
            ->assertJsonPath('data.provinces.0.published_supply_stats.disclosed', false)
            ->assertJsonCount(1, 'data.supply_presence_provinces')
            ->assertJsonPath('data.supply_presence_provinces.0.disclosure_level', 'PRESENCE_ONLY');

        // Detailed filter still suppresses supply_presence_provinces even when area/season has k=3
        $this->getJson('/api/public/map/stats?province_code=82&category=fruit')
            ->assertStatus(200)
            ->assertJsonPath('data.supply_presence_provinces', [])
            ->assertJsonPath('meta.has_supply_presence', false);

        // 3rd farmer posts & gets APPROVED listing -> promotes to Level 2 Aggregate & removed from Presence!
        $l3 = $this->createHarvestListing($s3, $f3, ['expected_quantity_kg' => '3000.00']);
        $threeFarmerRes = $this->getJson('/api/public/map/stats?province_code=82')->assertStatus(200);
        $threeFarmerRes->assertJsonPath('data.provinces.0.published_supply_stats.disclosed', true)
            ->assertJsonPath('data.provinces.0.published_supply_stats.contributing_farmers_count', 3)
            ->assertJsonPath('data.provinces.0.published_supply_stats.published_expected_quantity_kg', '6234.00')
            ->assertJsonPath('data.supply_presence_provinces', [])
            ->assertJsonPath('meta.has_supply_presence', false);

        // Admin HIDES 3rd listing -> demotes back to Level 1 Presence (k=2) & hides from Buyer
        Sanctum::actingAs($admin);
        $this->postJson("/api/admin/harvest-listings/{$l3->id}/hide", [
            'reason' => 'Kiểm thử hạ bậc công bố từ Aggregate xuống Presence.',
        ])->assertStatus(200);

        $this->getJson('/api/public/map/stats?province_code=82')
            ->assertStatus(200)
            ->assertJsonPath('data.provinces.0.published_supply_stats.disclosed', false)
            ->assertJsonCount(1, 'data.supply_presence_provinces')
            ->assertJsonPath('data.supply_presence_provinces.0.disclosure_level', 'PRESENCE_ONLY')
            ->assertJsonPath('meta.has_supply_presence', true);
    }

    public function test_p0_cross_query_anti_inference_blocks_category_crop_id_and_2d_matrix_attacks(): void
    {
        $catFruit = CropCategory::firstOrCreate(
            ['key' => 'fruit'],
            ['name' => 'Cây ăn trái', 'slug' => 'cay-an-trai', 'display_order' => 1]
        );
        $catRice = CropCategory::firstOrCreate(
            ['key' => 'rice'],
            ['name' => 'Lúa gạo', 'slug' => 'lua-gao', 'display_order' => 2]
        );
        foreach ([$catFruit, $catRice] as $cat) {
            if ($cat->wasRecentlyCreated) {
                $this->createdCategoryIds[] = $cat->id;
            }
        }

        $xoaiCrop = Crop::create([
            'code' => 'CROP-QA07-XOAI-' . (++$this->seq),
            'slug' => 'crop-qa07-xoai-' . $this->seq,
            'common_name' => 'Xoài Cát Hòa Lộc',
            'category_id' => $catFruit->id,
            'short_description' => 'Cây kiểm thử P0.',
            'authoring_status' => 'verified',
            'reviewed_by' => 'Reviewer',
            'reviewed_at' => now(),
            'is_public' => true,
        ]);
        $this->createdCropIds[] = $xoaiCrop->id;

        // Attack 1: Category (4 Xoài + 1 lone Sầu riêng M5) + 3 Rice farmers
        for ($i = 0; $i < 4; $i++) {
            $f = $this->createFarmer();
            $a = $this->createArea($f, ['area_value' => '1.25', 'is_stats_public' => true]);
            $s = $this->createSeason($a, [
                'crop_id' => $xoaiCrop->id,
                'crop_name' => 'Xoài Cát Hòa Lộc',
                'category' => 'fruit',
                'expected_yield_kg' => '2000.00',
                'is_stats_public' => true,
            ]);
            $this->createHarvestListing($s, $f, ['expected_quantity_kg' => '1000.00']);
        }

        // Lone fruit farmer M5 (3.33 ha, 7777.00 kg)
        $m5 = $this->createFarmer();
        $a5 = $this->createArea($m5, ['area_value' => '3.33', 'is_stats_public' => true]);
        $s5 = $this->createSeason($a5, [
            'crop_id' => null,
            'crop_name' => 'Sầu riêng Ri6',
            'category' => 'fruit',
            'expected_yield_kg' => '7777.00',
            'is_stats_public' => true,
        ]);
        $this->createHarvestListing($s5, $m5, ['expected_quantity_kg' => '4444.00']);

        // 3 Rice farmers
        for ($i = 0; $i < 3; $i++) {
            $f = $this->createFarmer();
            $a = $this->createArea($f, ['area_value' => '2.00', 'is_stats_public' => true]);
            $s = $this->createSeason($a, [
                'crop_id' => null,
                'crop_name' => 'Lúa ST25',
                'category' => 'rice',
                'expected_yield_kg' => '3000.00',
                'is_stats_public' => true,
            ]);
            $this->createHarvestListing($s, $f, ['expected_quantity_kg' => '1500.00']);
        }

        // Baseline categories are safe to disclose (fruit=5 farmers, rice=3 farmers)
        $fruitRes = $this->getJson('/api/public/map/stats?category=fruit')->assertStatus(200);
        $fruitRes->assertJsonPath('meta.has_sufficient_data', true)
            ->assertJsonPath('data.provinces.0.season_stats.expected_yield_kg', '15777.00')
            ->assertJsonPath('data.provinces.0.published_supply_stats.published_expected_quantity_kg', '8444.00')
            ->assertJsonPath('data.provinces.0.area_stats.disclosed', false);

        // Refining to ?crop_id=Xoài MUST be suppressed for BOTH season_stats & published_supply_stats
        // so attacker cannot compute fruit - crop_id(Xoài) to isolate M5 (7777 kg / 4444 kg)
        $xoaiRes = $this->getJson('/api/public/map/stats?crop_id=' . $xoaiCrop->id)->assertStatus(200);
        $xoaiRes->assertJsonPath('meta.has_sufficient_data', false)
            ->assertJsonPath('data.provinces', []);
    }

    public function test_p0_2d_contingency_corner_cell_and_mixed_area_overlap_cannot_be_reconstructed(): void
    {
        // Build 2x2 matrix:
        //   (fruit, Feb) = 3 farmers | (fruit, Mar) = 4 farmers
        //   (rice, Feb)  = 3 farmers | (rice, Mar)  = 1 lone farmer F11!
        for ($i = 0; $i < 3; $i++) {
            $f = $this->createFarmer();
            $a = $this->createArea($f, ['is_stats_public' => true]);
            $this->createSeason($a, [
                'crop_name' => 'Xoài Feb',
                'category' => 'fruit',
                'expected_yield_kg' => '2000.00',
                'expected_harvest_start' => '2027-02-05',
                'expected_harvest_end' => '2027-02-25',
                'is_stats_public' => true,
            ]);
        }
        for ($i = 0; $i < 4; $i++) {
            $f = $this->createFarmer();
            $a = $this->createArea($f, ['is_stats_public' => true]);
            $this->createSeason($a, [
                'crop_name' => 'Xoài Mar',
                'category' => 'fruit',
                'expected_yield_kg' => '2500.00',
                'expected_harvest_start' => '2027-03-05',
                'expected_harvest_end' => '2027-03-25',
                'is_stats_public' => true,
            ]);
        }
        for ($i = 0; $i < 3; $i++) {
            $f = $this->createFarmer();
            $a = $this->createArea($f, ['is_stats_public' => true]);
            $this->createSeason($a, [
                'crop_name' => 'Lúa Feb',
                'category' => 'rice',
                'expected_yield_kg' => '3000.00',
                'expected_harvest_start' => '2027-02-10',
                'expected_harvest_end' => '2027-02-28',
                'is_stats_public' => true,
            ]);
        }

        // Corner lone farmer F11 in (rice, Mar) PLUS multi-crop area overlap on F11 (fruit in Mar as well!)
        // AND multi-month span (Mar->Apr) on F11's fruit season (bucketed at start month Mar only!)
        $f11 = $this->createFarmer();
        $a11 = $this->createArea($f11, ['area_value' => '3.77', 'is_stats_public' => true]);
        $this->createSeason($a11, [
            'crop_name' => 'Lúa Mar Bí Mật',
            'category' => 'rice',
            'expected_yield_kg' => '4321.00',
            'expected_harvest_start' => '2027-03-01',
            'expected_harvest_end' => '2027-03-20',
            'is_stats_public' => true,
        ]);
        $this->createSeason($a11, [
            'crop_name' => 'Xoài Mar',
            'category' => 'fruit',
            'expected_yield_kg' => '1111.00',
            'expected_harvest_start' => '2027-03-15',
            'expected_harvest_end' => '2027-04-15',
            'is_stats_public' => true,
        ]);

        // Unfiltered baseline is safe; crop/month breakdowns stay suppressed because corner (rice, Mar) = 1 farmer (< 3)
        $this->getJson('/api/public/map/stats')->assertStatus(200)
            ->assertJsonPath('meta.has_sufficient_data', true)
            ->assertJsonPath('data.provinces.0.area_stats.disclosed', true);

        // Filtered by category=fruit IS safe at 1D level, hides parcel area_stats (prevents mixed-area subtraction),
        // AND suppresses harvest_month_breakdown (prevents solving corner cell F11 = Row2 - Col1 + Cell11)
        $fruit = $this->getJson('/api/public/map/stats?category=fruit')->assertStatus(200);
        $fruit->assertJsonPath('meta.has_sufficient_data', true)
            ->assertJsonPath('data.provinces.0.area_stats.disclosed', false)
            ->assertJsonPath('data.provinces.0.harvest_month_breakdown', []);

        // Direct 2D cell query (?category=fruit&harvest_month=2027-02) MUST be suppressed
        $this->getJson('/api/public/map/stats?category=fruit&harvest_month=2027-02')
            ->assertStatus(200)
            ->assertJsonPath('meta.has_sufficient_data', false)
            ->assertJsonPath('data.provinces', []);

        // Corner cell (?category=rice&harvest_month=2027-03) and April spillover (?harvest_month=2027-04) MUST be suppressed
        $this->getJson('/api/public/map/stats?category=rice&harvest_month=2027-03')
            ->assertStatus(200)
            ->assertJsonPath('meta.has_sufficient_data', false);
        $this->getJson('/api/public/map/stats?harvest_month=2027-04')
            ->assertStatus(200)
            ->assertJsonPath('meta.has_sufficient_data', false);
    }

    public function test_p0_exhaustive_all_combinations_http_matrix_adversarial_verification(): void
    {
        $catFruit = CropCategory::firstOrCreate(
            ['key' => 'fruit'],
            ['name' => 'Cây ăn trái', 'slug' => 'cay-an-trai', 'display_order' => 1]
        );
        $catRice = CropCategory::firstOrCreate(
            ['key' => 'rice'],
            ['name' => 'Lúa gạo', 'slug' => 'lua-gao', 'display_order' => 2]
        );
        foreach ([$catFruit, $catRice] as $cat) {
            if ($cat->wasRecentlyCreated) {
                $this->createdCategoryIds[] = $cat->id;
            }
        }

        $c1 = Crop::create([
            'code' => 'CROP-ADV-1-' . (++$this->seq),
            'slug' => 'crop-adv-1-' . $this->seq,
            'common_name' => 'Xoài Cát',
            'category_id' => $catFruit->id,
            'short_description' => 'Cây kiểm thử adversarial 1.',
            'authoring_status' => 'verified',
            'reviewed_by' => 'Reviewer',
            'reviewed_at' => now(),
            'is_public' => true,
        ]);
        $c2 = Crop::create([
            'code' => 'CROP-ADV-2-' . (++$this->seq),
            'slug' => 'crop-adv-2-' . $this->seq,
            'common_name' => 'Cam Sành',
            'category_id' => $catFruit->id,
            'short_description' => 'Cây kiểm thử adversarial 2.',
            'authoring_status' => 'verified',
            'reviewed_by' => 'Reviewer',
            'reviewed_at' => now(),
            'is_public' => true,
        ]);
        $this->createdCropIds[] = $c1->id;
        $this->createdCropIds[] = $c2->id;

        // Adversarial layout with overlapping farmer + unequal cells + 2 small hidden categories totaling 2 farmers!
        $layout = [
            // 3 farmers in (fruit, c1, Feb)
            ['cat' => 'fruit', 'crop' => $c1, 'name' => 'Xoài Cát', 'month' => '2027-02', 'count' => 3],
            // 1 farmer in (fruit, c2, Feb) -> must NEVER be isolatable by fruit - c1
            ['cat' => 'fruit', 'crop' => $c2, 'name' => 'Cam Sành', 'month' => '2027-02', 'count' => 1],
            // 1 farmer in (industrial, null, Mar) + 1 farmer in (herb, null, Mar) -> 2 hidden farmers total (< 3!)
            ['cat' => 'industrial', 'crop' => null, 'name' => 'Điều', 'month' => '2027-03', 'count' => 1],
            ['cat' => 'herb', 'crop' => null, 'name' => 'Sả', 'month' => '2027-03', 'count' => 1],
            // 3 farmers in (rice, null, Mar)
            ['cat' => 'rice', 'crop' => null, 'name' => 'Lúa OM', 'month' => '2027-03', 'count' => 3],
        ];

        $cells = [];
        foreach ($layout as $group) {
            $cellFarmers = [];
            for ($i = 0; $i < $group['count']; $i++) {
                $f = $this->createFarmer();
                $a = $this->createArea($f, ['is_stats_public' => true]);
                $this->createSeason($a, [
                    'crop_id' => $group['crop']?->id,
                    'crop_name' => $group['name'],
                    'category' => $group['cat'],
                    'expected_yield_kg' => (string) (1000 + $f->id),
                    'expected_harvest_start' => $group['month'] . '-05',
                    'expected_harvest_end' => $group['month'] . '-20',
                    'is_stats_public' => true,
                ]);
                $cellFarmers[$f->id] = true;
            }
            $cells[] = [
                'cat' => $group['cat'],
                'crop_id' => $group['crop']?->id,
                'crop_key' => mb_strtolower($group['name']),
                'month' => $group['month'],
                'farmers' => $cellFarmers,
            ];
        }

        // Brute-force EVERY valid combination of (category, crop_id, harvest_month) over HTTP!
        $cats = [null, 'fruit', 'rice', 'industrial', 'herb'];
        $cropIds = [null, $c1->id, $c2->id];
        $months = [null, '2027-02', '2027-03'];

        $observedMasks = [];
        foreach ($cats as $cat) {
            foreach ($cropIds as $cid) {
                foreach ($months as $m) {
                    $params = array_filter([
                        'province_code' => '82',
                        'category' => $cat,
                        'crop_id' => $cid,
                        'harvest_month' => $m,
                    ], fn ($v) => $v !== null);

                    $res = $this->getJson('/api/public/map/stats?' . http_build_query($params))->assertStatus(200);
                    $prov = $res->json('data.provinces.0');
                    if (! $prov || ! ($prov['season_stats']['disclosed'] ?? false)) {
                        continue;
                    }

                    // Every disclosed HTTP answer MUST cover >= 3 distinct farmers AND leave 0 or >= 3 hidden farmers vs ALL
                    $mask = [];
                    $matchedFarmers = [];
                    foreach ($cells as $idx => $cell) {
                        $match = ($cat === null || $cell['cat'] === $cat)
                            && ($cid === null || $cell['crop_id'] === $cid)
                            && ($m === null || $cell['month'] === $m);
                        $mask[$idx] = $match ? 1 : 0;
                        if ($match) {
                            foreach (array_keys($cell['farmers']) as $fid) {
                                $matchedFarmers[$fid] = true;
                            }
                        }
                    }

                    $this->assertGreaterThanOrEqual(3, count($matchedFarmers));
                    $this->assertEquals(count($matchedFarmers), $prov['season_stats']['contributing_farmers_count']);
                    $observedMasks[] = ['mask' => $mask, 'farmers' => array_keys($matchedFarmers)];

                    // Also inspect disclosed breakdown items from HTTP response
                    foreach ($prov['crop_breakdown'] as $cb) {
                        $cbMask = [];
                        $cbFarmers = [];
                        foreach ($cells as $idx => $cell) {
                            $match = ($cat === null || $cell['cat'] === $cat)
                                && ($cid === null || $cell['crop_id'] === $cid)
                                && ($m === null || $cell['month'] === $m)
                                && $cell['cat'] === $cb['category']
                                && $cell['crop_key'] === $cb['crop_key'];
                            $cbMask[$idx] = $match ? 1 : 0;
                            if ($match) {
                                foreach (array_keys($cell['farmers']) as $fid) {
                                    $cbFarmers[$fid] = true;
                                }
                            }
                        }
                        $this->assertGreaterThanOrEqual(3, count($cbFarmers));
                        $observedMasks[] = ['mask' => $cbMask, 'farmers' => array_keys($cbFarmers)];
                    }
                    foreach ($prov['harvest_month_breakdown'] as $hb) {
                        $hbMask = [];
                        $hbFarmers = [];
                        foreach ($cells as $idx => $cell) {
                            $match = ($cat === null || $cell['cat'] === $cat)
                                && ($cid === null || $cell['crop_id'] === $cid)
                                && ($m === null || $cell['month'] === $m)
                                && $cell['month'] === $hb['harvest_month'];
                            $hbMask[$idx] = $match ? 1 : 0;
                            if ($match) {
                                foreach (array_keys($cell['farmers']) as $fid) {
                                    $hbFarmers[$fid] = true;
                                }
                            }
                        }
                        $this->assertGreaterThanOrEqual(3, count($hbFarmers));
                        $observedMasks[] = ['mask' => $hbMask, 'farmers' => array_keys($hbFarmers)];
                    }
                }
            }
        }

        // Verify ZERO linear combination across ALL observed HTTP equations can solve any <= 2-farmer subset!
        $allSmallCellFarmers = [];
        foreach ($cells as $idx => $cell) {
            foreach (array_keys($cell['farmers']) as $fid) {
                $allSmallCellFarmers[$fid] = true;
            }
        }
        $farmerList = array_keys($allSmallCellFarmers);

        // Compute rank of full observed matrix V and assert no 1- or 2-farmer drop reduces rank!
        $rows = array_map(fn (array $o) => $o['mask'], $observedMasks);
        $this->assertNotEmpty($rows, 'Baseline unfiltered province stats should still be safely disclosed.');
        $fullRank = $this->computeExactBinaryRank($rows, count($cells));

        // Every singleton & pair of farmers
        foreach ($farmerList as $f1) {
            $dropSets = [[$f1 => true]];
            foreach ($farmerList as $f2) {
                if ($f2 > $f1) {
                    $dropSets[] = [$f1 => true, $f2 => true];
                }
            }

            foreach ($dropSets as $dropSet) {
                $keepIndices = [];
                foreach ($cells as $idx => $cell) {
                    $allInDrop = true;
                    foreach (array_keys($cell['farmers']) as $fid) {
                        if (! isset($dropSet[$fid])) {
                            $allInDrop = false;
                            break;
                        }
                    }
                    if (! $allInDrop) {
                        $keepIndices[] = $idx;
                    }
                }
                $subRows = array_map(fn (array $row) => array_map(fn (int $j) => $row[$j], $keepIndices), $rows);
                $subRank = $this->computeExactBinaryRank($subRows, count($keepIndices));
                $this->assertSame(
                    $fullRank,
                    $subRank,
                    'Linear combination of disclosed HTTP queries isolated <= 2 farmers!'
                );
            }
        }
    }

    /**
     * Independent test-side Gaussian elimination over Q/R (double precision suffices for tiny 5xN matrices)
     * to verify zero small-group leakage from actual HTTP responses.
     *
     * @param  array<int, array<int, int>>  $rows
     */
    private function computeExactBinaryRank(array $rows, int $cols): int
    {
        if ($cols === 0 || $rows === []) {
            return 0;
        }
        $mat = array_map(fn (array $r) => array_map('floatval', array_values($r)), $rows);
        $numRows = count($mat);
        $rank = 0;
        for ($c = 0; $c < $cols && $rank < $numRows; $c++) {
            $sel = -1;
            for ($r = $rank; $r < $numRows; $r++) {
                if (abs($mat[$r][$c]) > 1e-9) {
                    $sel = $r;
                    break;
                }
            }
            if ($sel === -1) {
                continue;
            }
            [$mat[$rank], $mat[$sel]] = [$mat[$sel], $mat[$rank]];
            $piv = $mat[$rank][$c];
            for ($r = $rank + 1; $r < $numRows; $r++) {
                if (abs($mat[$r][$c]) > 1e-9) {
                    $factor = $mat[$r][$c] / $piv;
                    for ($j = $c; $j < $cols; $j++) {
                        $mat[$r][$j] -= $factor * $mat[$rank][$j];
                    }
                }
            }
            $rank++;
        }

        return $rank;
    }
}
