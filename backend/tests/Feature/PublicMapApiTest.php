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
        do {
            $phone = '096' . str_pad((string) random_int(1000000, 9999999), 7, '0', STR_PAD_LEFT);
        } while (User::where('phone', $phone)->exists());

        $user = User::create([
            'phone' => $phone,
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
        do {
            $phone = '097' . str_pad((string) random_int(1000000, 9999999), 7, '0', STR_PAD_LEFT);
        } while (User::where('phone', $phone)->exists());

        $user = User::create([
            'phone' => $phone,
            'password' => Hash::make('Secret@123'),
            'role' => 'BUYER',
            'account_type' => null,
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

    private function createArea(User $farmer, array $overrides = []): ProductionArea
    {
        $this->seq++;
        $area = ProductionArea::create(array_merge([
            'farmer_id' => $farmer->id,
            'name' => "Vùng trồng Test {$this->seq}",
            'commune_code' => '28405', // Province 82 (Đồng Tháp)
            'area_value' => 2.50,
            'area_unit' => 'ha',
            'exact_latitude' => 10.4567890,
            'exact_longitude' => 105.6345678,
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
            'season_name' => "Vụ Test {$this->seq}",
            'crop_name' => 'Xoài Cát Chu',
            'variety' => 'Cát Chu',
            'category' => 'fruit',
            'expected_yield_kg' => '4000.00',
            'start_date' => '2026-09-01',
            'expected_harvest_start' => '2026-12-05',
            'expected_harvest_end' => '2026-12-25',
            'status' => CropSeason::STATUS_ACTIVE,
            'is_stats_public' => false,
        ], $overrides));
        $this->createdSeasonIds[] = $season->id;

        return $season;
    }

    private function createListing(User $farmer, CropSeason $season, array $overrides = []): HarvestListing
    {
        $this->seq++;
        $listing = new HarvestListing();
        $listing->forceFill(array_merge([
            'code' => 'HL-MAP-' . str_pad((string) $this->seq, 5, '0', STR_PAD_LEFT) . random_int(10, 99),
            'trace_code' => 'TR-MAP-' . str_pad((string) $this->seq, 5, '0', STR_PAD_LEFT) . random_int(10, 99),
            'crop_season_id' => $season->id,
            'farmer_id' => $farmer->id,
            'expected_quantity_kg' => '3000.00',
            'committed_quantity_kg' => '0.00',
            'reserved_quantity_kg' => '0.00',
            'expected_harvest_date' => '2026-12-12',
            'harvest_window_days' => 5,
            'packaging_spec' => 'Thùng 10kg',
            'reference_price' => '45.000 đ/kg',
            'status' => HarvestListing::STATUS_AVAILABLE,
            'moderation_status' => HarvestListing::MODERATION_APPROVED,
            'published_at' => now(),
            'is_public_map_consented' => true,
        ], $overrides));
        $listing->save();
        $this->createdListingIds[] = $listing->id;

        return $listing;
    }

    public function test_stats_consent_defaults_to_false_and_remains_independent_of_is_gps_public(): void
    {
        $farmer = $this->createFarmer();
        Sanctum::actingAs($farmer);

        $areaRes = $this->postJson('/api/farmer/production-areas', [
            'name' => 'Vườn Mặc Định Bảo Mật',
            'commune_code' => '28405',
            'area_value' => 1.5,
            'area_unit' => 'ha',
            'is_gps_public' => true,
        ]);
        $areaRes->assertStatus(201)
            ->assertJsonPath('data.is_gps_public', true)
            ->assertJsonPath('data.is_stats_public', false);

        $areaId = (int) $areaRes->json('data.id');
        $this->createdAreaIds[] = $areaId;

        $seasonRes = $this->postJson('/api/farmer/seasons', [
            'production_area_id' => $areaId,
            'season_name' => 'Vụ Mặc Định Riêng Tư',
            'crop_name' => 'Xoài',
            'variety' => 'Cát Chu',
            'category' => 'fruit',
            'start_date' => '2026-09-01',
            'expected_harvest_start' => '2026-12-01',
            'expected_harvest_end' => '2026-12-20',
            'expected_yield_kg' => 3000,
            'status' => 'ACTIVE',
        ]);
        $seasonRes->assertStatus(201)
            ->assertJsonPath('data.is_stats_public', false);
        $this->createdSeasonIds[] = (int) $seasonRes->json('data.id');
    }

    public function test_single_admin_approved_consented_farmer_discloses_province_stats_without_pii_or_gps(): void
    {
        $farmer = $this->createFarmer();
        $area = $this->createArea($farmer, ['is_stats_public' => true, 'area_value' => 2.50]);
        $season = $this->createSeason($area, ['is_stats_public' => true, 'expected_yield_kg' => '4200.00']);
        $this->createListing($farmer, $season, [
            'expected_quantity_kg' => '3000.00',
            'committed_quantity_kg' => '500.00',
            'moderation_status' => HarvestListing::MODERATION_APPROVED,
            'published_at' => now(),
        ]);

        $res = $this->getJson('/api/public/map/stats?province_code=82');
        $res->assertStatus(200)
            ->assertJsonPath('meta.min_farmers_threshold', 1)
            ->assertJsonPath('meta.has_sufficient_data', true)
            ->assertJsonCount(1, 'data.provinces')
            ->assertJsonPath('data.provinces.0.province_code', '82')
            ->assertJsonPath('data.provinces.0.area_stats.disclosed', true)
            ->assertJsonPath('data.provinces.0.area_stats.production_areas_count', 1)
            ->assertJsonPath('data.provinces.0.season_stats.disclosed', true)
            ->assertJsonPath('data.provinces.0.season_stats.active_seasons_count', 1)
            ->assertJsonPath('data.provinces.0.published_supply_stats.disclosed', true)
            ->assertJsonPath('data.provinces.0.published_supply_stats.approved_listings_count', 1)
            ->assertJsonPath('data.provinces.0.published_supply_stats.published_expected_quantity_kg', '3000.00')
            ->assertJsonPath('data.provinces.0.published_supply_stats.published_available_quantity_kg', '2500.00');

        // Zero PII, phone, farm name, or exact GPS coordinates leaked to Guest
        $rawBody = $res->getContent();
        $this->assertStringNotContainsString($farmer->phone, $rawBody);
        $this->assertStringNotContainsString($farmer->full_name, $rawBody);
        $this->assertStringNotContainsString('10.456789', $rawBody);
        $this->assertStringNotContainsString('105.634567', $rawBody);
    }

    public function test_listing_public_map_consent_is_strictly_independent_from_area_and_season_stats(): void
    {
        // Area & Season are PRIVATE (is_stats_public = false), ONLY the listing is consented for supply map
        $farmer = $this->createFarmer();
        $area = $this->createArea($farmer, ['is_stats_public' => false, 'area_value' => 3.00]);
        $season = $this->createSeason($area, ['is_stats_public' => false, 'expected_yield_kg' => '8000.00']);
        $this->createListing($farmer, $season, [
            'expected_quantity_kg' => '2500.00',
            'moderation_status' => HarvestListing::MODERATION_APPROVED,
            'published_at' => now(),
            'is_public_map_consented' => true,
        ]);

        $res = $this->getJson('/api/public/map/stats?province_code=82');
        $res->assertStatus(200)
            ->assertJsonPath('data.provinces.0.published_supply_stats.disclosed', true)
            ->assertJsonPath('data.provinces.0.published_supply_stats.approved_listings_count', 1)
            ->assertJsonPath('data.provinces.0.published_supply_stats.published_available_quantity_kg', '2500.00')
            ->assertJsonPath('data.provinces.0.area_stats.disclosed', false)
            ->assertJsonPath('data.provinces.0.area_stats.production_areas_count', null)
            ->assertJsonPath('data.provinces.0.season_stats.disclosed', false)
            ->assertJsonPath('data.provinces.0.season_stats.active_seasons_count', null);
    }

    public function test_unconsented_pending_rejected_hidden_and_suspended_records_stay_hidden_on_public_map(): void
    {
        // 1. Old/unconsented approved listing (is_public_map_consented = false) -> hidden from Guest map, visible to Buyer
        $fUnconsented = $this->createFarmer();
        $aUnconsented = $this->createArea($fUnconsented, ['is_stats_public' => false]);
        $sUnconsented = $this->createSeason($aUnconsented, ['is_stats_public' => false]);
        $unconsentedListing = $this->createListing($fUnconsented, $sUnconsented, [
            'moderation_status' => HarvestListing::MODERATION_APPROVED,
            'published_at' => now(),
            'is_public_map_consented' => false,
        ]);

        // 2. Consented farmer with PENDING & HIDDEN listings -> supply hidden from Guest map
        $fPending = $this->createFarmer();
        $aPending = $this->createArea($fPending, ['is_stats_public' => true]);
        $sPending = $this->createSeason($aPending, ['is_stats_public' => true]);
        $this->createListing($fPending, $sPending, [
            'moderation_status' => HarvestListing::MODERATION_PENDING,
            'published_at' => null,
            'is_public_map_consented' => true,
        ]);
        $this->createListing($fPending, $sPending, [
            'moderation_status' => HarvestListing::MODERATION_HIDDEN,
            'published_at' => now(),
            'is_public_map_consented' => true,
        ]);

        // 3. Suspended farmer with consented APPROVED listing -> excluded completely
        $fSuspended = $this->createFarmer('SUSPENDED');
        $aSuspended = $this->createArea($fSuspended, ['is_stats_public' => true]);
        $sSuspended = $this->createSeason($aSuspended, ['is_stats_public' => true]);
        $this->createListing($fSuspended, $sSuspended, [
            'moderation_status' => HarvestListing::MODERATION_APPROVED,
            'published_at' => now(),
            'is_public_map_consented' => true,
        ]);

        $guestMapRes = $this->getJson('/api/public/map/stats?province_code=82');
        $guestMapRes->assertStatus(200)
            ->assertJsonPath('data.provinces.0.published_supply_stats.disclosed', false)
            ->assertJsonPath('data.provinces.0.published_supply_stats.approved_listings_count', null);

        // Meanwhile authenticated Buyer STILL sees the Admin-approved listing in Buyer supply endpoints
        $buyer = $this->createBuyer();
        Sanctum::actingAs($buyer);
        $this->getJson('/api/buyer/approved-supplies?province_code=82')
            ->assertStatus(200)
            ->assertJsonFragment(['id' => $unconsentedListing->id]);
    }

    public function test_multiple_areas_seasons_and_listings_aggregate_without_join_double_counting(): void
    {
        $farmer = $this->createFarmer();
        $area = $this->createArea($farmer, ['is_stats_public' => true, 'area_value' => 3.00]);
        $s1 = $this->createSeason($area, ['is_stats_public' => true, 'expected_yield_kg' => '4000.00']);
        $s2 = $this->createSeason($area, ['is_stats_public' => true, 'expected_yield_kg' => '2500.00']);

        $this->createListing($farmer, $s1, ['expected_quantity_kg' => '1500.00']);
        $this->createListing($farmer, $s1, ['expected_quantity_kg' => '1000.00']);
        $this->createListing($farmer, $s2, ['expected_quantity_kg' => '2000.00']);

        $res = $this->getJson('/api/public/map/stats?province_code=82');
        $res->assertStatus(200)
            ->assertJsonPath('data.provinces.0.area_stats.production_areas_count', 1)
            ->assertJsonPath('data.provinces.0.area_stats.total_planted_area_ha', '3.00')
            ->assertJsonPath('data.provinces.0.season_stats.active_seasons_count', 2)
            ->assertJsonPath('data.provinces.0.season_stats.expected_yield_kg', '6500.00')
            ->assertJsonPath('data.provinces.0.published_supply_stats.approved_listings_count', 3)
            ->assertJsonPath('data.provinces.0.published_supply_stats.published_expected_quantity_kg', '4500.00');
    }

    public function test_map_options_and_validation_boundaries_remain_strictly_enforced(): void
    {
        $category = CropCategory::firstOrCreate(
            ['key' => 'fruit'],
            ['name' => 'Cây ăn trái', 'slug' => 'cay-an-trai', 'display_order' => 1]
        );
        $draftCrop = Crop::create([
            'code' => 'crop-map-draft-' . random_int(100, 999),
            'slug' => 'crop-map-draft-' . random_int(100, 999),
            'common_name' => 'Cây Nháp Map',
            'category_id' => $category->id,
            'short_description' => 'Bản nháp kiểm thử.',
            'authoring_status' => 'draft',
            'is_public' => false,
        ]);
        $this->createdCropIds[] = $draftCrop->id;

        $this->getJson('/api/public/map/options')
            ->assertStatus(200)
            ->assertJsonCount(8, 'provinces')
            ->assertJsonMissing(['slug' => $draftCrop->slug]);

        // Prohibited granular parameters are still rejected
        $this->getJson('/api/public/map/stats?commune_code=28405')->assertStatus(422);
        $this->getJson('/api/public/map/stats?farmer_id=1')->assertStatus(422);
        $this->getJson('/api/public/map/stats?production_area_id=1')->assertStatus(422);
        $this->getJson('/api/public/map/stats?crop=xoai')->assertStatus(422);
        $this->getJson('/api/public/map/stats?harvest_from=2026-12-01')->assertStatus(422);
        $this->getJson('/api/public/map/stats?crop_id=' . $draftCrop->id)->assertStatus(422);
        $this->getJson('/api/public/map/stats?province_code=01')->assertStatus(422);
    }

    public function test_query_count_remains_bounded_without_n_plus_one(): void
    {
        for ($i = 0; $i < 4; $i++) {
            $farmer = $this->createFarmer();
            $area = $this->createArea($farmer, ['is_stats_public' => true]);
            $season = $this->createSeason($area, ['is_stats_public' => true]);
            $this->createListing($farmer, $season);
        }

        DB::flushQueryLog();
        DB::enableQueryLog();
        $this->getJson('/api/public/map/stats')->assertStatus(200);
        $queries = DB::getQueryLog();
        DB::disableQueryLog();

        $this->assertLessThanOrEqual(8, count($queries));
    }

    public function test_custom_crop_approved_consented_supply_discloses_crop_and_filters_independently_of_library_and_area_privacy(): void
    {
        $farmer = $this->createFarmer();
        // Area & Season stay private; custom crop (crop_id = null) is NOT in crops knowledge library
        $area = $this->createArea($farmer, ['is_stats_public' => false, 'area_value' => 1.80]);
        $season = $this->createSeason($area, [
            'crop_id' => null,
            'crop_name' => 'Lúa Nếp Đặc Sản',
            'variety' => 'Nếp Mùa',
            'category' => 'food_crop',
            'is_stats_public' => false,
        ]);
        $this->createListing($farmer, $season, [
            'expected_quantity_kg' => '5000.00',
            'expected_harvest_date' => '2026-12-28',
            'moderation_status' => HarvestListing::MODERATION_APPROVED,
            'published_at' => now(),
            'is_public_map_consented' => true,
        ]);

        // 1. Options endpoint exposes approved consented supply crop independently of knowledge library
        $optionsRes = $this->getJson('/api/public/map/options');
        $optionsRes->assertStatus(200)
            ->assertJsonFragment([
                'crop_name' => 'Lúa Nếp Đặc Sản',
                'category_key' => 'food_crop',
                'published_crop_id' => null,
            ]);

        // 2. Stats endpoint discloses published_supply_stats.crops & harvest_months even while area/season remain private
        $statsRes = $this->getJson('/api/public/map/stats?province_code=82');
        $statsRes->assertStatus(200)
            ->assertJsonPath('data.provinces.0.area_stats.disclosed', false)
            ->assertJsonPath('data.provinces.0.season_stats.disclosed', false)
            ->assertJsonPath('data.provinces.0.published_supply_stats.disclosed', true)
            ->assertJsonPath('data.provinces.0.published_supply_stats.crops.0.crop_name', 'Lúa Nếp Đặc Sản')
            ->assertJsonPath('data.provinces.0.published_supply_stats.crops.0.available_quantity_kg', '5000.00')
            ->assertJsonPath('data.provinces.0.published_supply_stats.harvest_months.0.harvest_month', '2026-12');

        // 3. Filtering by crop_name matches the custom supply crop cleanly
        $filteredRes = $this->getJson('/api/public/map/stats?province_code=82&crop_name=' . urlencode('Lúa Nếp Đặc Sản'));
        $filteredRes->assertStatus(200)
            ->assertJsonCount(1, 'data.provinces')
            ->assertJsonPath('data.provinces.0.published_supply_stats.approved_listings_count', 1)
            ->assertJsonPath('data.provinces.0.published_supply_stats.published_available_quantity_kg', '5000.00');

        // Zero PII or exact farm GPS leaked
        $raw = $statsRes->getContent();
        $this->assertStringNotContainsString($farmer->phone, $raw);
        $this->assertStringNotContainsString($farmer->full_name, $raw);
        $this->assertStringNotContainsString('10.456789', $raw);
    }

    public function test_communes_cluster_data_returns_verified_administrative_centroids_only_and_never_leaks_farmer_gps(): void
    {
        // Save original centroid for commune 28405 (Xã Mỹ Đức Tây, tỉnh Đồng Tháp) and restore after test
        $origCentroid = DB::table('administrative_units')
            ->where('code', '28405')
            ->first(['centroid_latitude', 'centroid_longitude']);

        try {
            $farmer = $this->createFarmer();
            $area = $this->createArea($farmer, [
                'commune_code' => '28405',
                'is_stats_public' => true,
                'exact_latitude' => '10.3712345',
                'exact_longitude' => '105.9212345',
            ]);
            $season = $this->createSeason($area, [
                'crop_id' => null,
                'crop_name' => 'Xoài Cát Commune QA',
                'variety' => 'Hòa Lộc',
                'category' => 'fruit',
                'is_stats_public' => true,
            ]);
            $this->createListing($farmer, $season, [
                'expected_quantity_kg' => '3200.00',
                'expected_harvest_date' => '2027-02-10',
                'moderation_status' => HarvestListing::MODERATION_APPROVED,
                'published_at' => now(),
                'is_public_map_consented' => true,
            ]);

            // 1. When administrative centroid is NULL, commune MUST be omitted from data.communes (never fabricated, still in data.provinces)
            DB::table('administrative_units')->where('code', '28405')->update([
                'centroid_latitude' => null,
                'centroid_longitude' => null,
            ]);
            $resNull = $this->getJson('/api/public/map/stats?province_code=82&crop_name=' . urlencode('Xoài Cát Commune QA'));
            $resNull->assertStatus(200)
                ->assertJsonCount(1, 'data.provinces')
                ->assertJsonCount(0, 'data.communes');

            // 2. When verified administrative centroid exists inside province bounds, data.communes returns the administrative center ONLY
            DB::table('administrative_units')->where('code', '28405')->update([
                'centroid_latitude' => 10.3555000,
                'centroid_longitude' => 105.9666000,
            ]);
            $resVerified = $this->getJson('/api/public/map/stats?province_code=82&crop_name=' . urlencode('Xoài Cát Commune QA'));
            $resVerified->assertStatus(200)
                ->assertJsonCount(1, 'data.provinces')
                ->assertJsonCount(1, 'data.communes')
                ->assertJsonPath('data.communes.0.commune_code', '28405')
                ->assertJsonPath('data.communes.0.province_code', '82')
                ->assertJsonPath('data.communes.0.coordinates_verified', true)
                ->assertJsonPath('data.communes.0.coordinate_source', 'ADMINISTRATIVE_CENTER')
                ->assertJsonPath('data.communes.0.published_supply_stats.approved_listings_count', 1)
                ->assertJsonPath('data.communes.0.published_supply_stats.published_available_quantity_kg', '3200.00');

            // Strictly verify farmer exact GPS and PII never appear anywhere in payload
            $raw = $resVerified->getContent();
            $this->assertStringNotContainsString('10.3712345', $raw);
            $this->assertStringNotContainsString('105.9212345', $raw);
            $this->assertStringNotContainsString($farmer->phone, $raw);
            $this->assertStringNotContainsString($farmer->full_name, $raw);
        } finally {
            DB::table('administrative_units')->where('code', '28405')->update([
                'centroid_latitude' => $origCentroid?->centroid_latitude,
                'centroid_longitude' => $origCentroid?->centroid_longitude,
            ]);
        }
    }
}
