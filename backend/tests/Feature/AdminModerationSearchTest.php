<?php

namespace Tests\Feature;

use App\Models\BuyerDemand;
use App\Models\CropSeason;
use App\Models\HarvestListing;
use App\Models\ProductionArea;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminModerationSearchTest extends TestCase
{
    private User $admin;
    private User $farmer;
    private User $buyer;
    private CropSeason $season;

    protected function setUp(): void
    {
        parent::setUp();
        $this->cleanAll();

        DB::table('administrative_units')->insert([
            ['code' => '86', 'name' => 'Tỉnh Vĩnh Long', 'level' => 'PROVINCE', 'parent_code' => null],
            ['code' => '29500', 'name' => 'Xã Trà Ôn', 'level' => 'COMMUNE', 'parent_code' => '86'],
        ]);

        $this->admin = User::create([
            'phone' => '0949000001',
            'password' => Hash::make('secret123'),
            'role' => 'ADMIN',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Admin Search Test',
            'status' => 'ACTIVE',
        ]);
        $this->farmer = User::create([
            'phone' => '0941000001',
            'password' => Hash::make('secret123'),
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Nguyễn Văn Cam',
            'status' => 'ACTIVE',
        ]);
        $this->buyer = User::create([
            'phone' => '0942000001',
            'password' => Hash::make('secret123'),
            'role' => 'BUYER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Lê Thu Mua',
            'status' => 'ACTIVE',
        ]);

        DB::table('farmer_profiles')->insert([
            'user_id' => $this->farmer->id,
            'farm_name' => 'Vườn Cam Sành Đặc Sản',
            'contact_person' => 'Nguyễn Văn Cam',
            'phone_contact' => '0941000001',
            'commune_code' => '29500',
            'address_detail' => 'Ấp Trà Ôn',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        DB::table('buyer_profiles')->insert([
            'user_id' => $this->buyer->id,
            'company_name' => 'Công ty Xuất Khẩu Mê Kông',
            'buyer_type' => 'PURCHASING_COMPANY',
            'commune_code' => '29500',
            'address_detail' => 'Số 10 Vĩnh Long',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $area = ProductionArea::create([
            'farmer_id' => $this->farmer->id,
            'commune_code' => '29500',
            'name' => 'Vườn Trà Ôn Khu A',
            'area_value' => '2.00',
            'area_unit' => 'ha',
            'status' => 'ACTIVE',
        ]);

        $this->season = CropSeason::create([
            'production_area_id' => $area->id,
            'crop_id' => null,
            'season_name' => 'Vụ Đông Xuân 2027',
            'crop_name' => 'Cam sành',
            'variety' => 'Cam mật',
            'category' => 'Cây ăn trái',
            'expected_yield_kg' => '20000.00',
            'start_date' => '2026-10-01',
            'expected_harvest_start' => '2027-01-15',
            'expected_harvest_end' => '2027-03-01',
            'status' => CropSeason::STATUS_ACTIVE,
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
        DB::table('procurement_agreements')->delete();
        DB::table('purchase_proposals')->delete();
        DB::table('harvest_listings')->delete();
        DB::table('buyer_demands')->delete();
        DB::table('crop_seasons')->delete();
        DB::table('production_areas')->delete();
        DB::table('farmer_profiles')->delete();
        DB::table('buyer_profiles')->delete();
        DB::table('administrative_units')->whereNotNull('parent_code')->delete();
        DB::table('administrative_units')->delete();
        DB::table('users')->delete();
    }

    public function test_admin_can_search_harvest_listings_across_entire_database_beyond_page_one(): void
    {
        // Insert 25 listings; target needle is the oldest one (would sit on page 2 without server-side search!)
        for ($i = 1; $i <= 25; $i++) {
            $listing = new HarvestListing();
            $listing->code = $i === 1 ? 'HL-2027-NEEDLE' : sprintf('HL-2027-BG%04d', $i);
            $listing->trace_code = sprintf('TRC-BG%04d', $i);
            $listing->crop_season_id = $this->season->id;
            $listing->farmer_id = $this->farmer->id;
            $listing->expected_quantity_kg = '1000.00';
            $listing->committed_quantity_kg = '0.00';
            $listing->reserved_quantity_kg = '0.00';
            $listing->expected_harvest_date = '2027-02-10';
            $listing->harvest_window_days = 7;
            $listing->packaging_spec = $i === 1 ? 'Thùng Đặc Biệt Tìm Kiếm' : 'Sọt nhựa 20kg';
            $listing->reference_price = '18.000 đ/kg';
            $listing->status = HarvestListing::STATUS_AVAILABLE;
            $listing->moderation_status = $i <= 23 ? HarvestListing::MODERATION_APPROVED : HarvestListing::MODERATION_PENDING;
            $listing->published_at = $i <= 23 ? now()->subMinutes(30 - $i) : null;
            $listing->created_at = now()->subMinutes(30 - $i);
            $listing->updated_at = now()->subMinutes(30 - $i);
            $listing->save();
        }

        Sanctum::actingAs($this->admin);

        // Without q: page 1 of APPROVED returns 20 items (total 23); HL-2027-NEEDLE is on page 2
        $page1 = $this->getJson('/api/admin/harvest-listings?moderation_status=APPROVED&page=1')
            ->assertStatus(200)
            ->assertJsonPath('meta.total', 23)
            ->assertJsonCount(20, 'data');
        $this->assertNotContains('HL-2027-NEEDLE', array_column($page1->json('data'), 'code'));

        // With q=NEEDLE on APPROVED: finds it directly across the entire DB!
        $this->getJson('/api/admin/harvest-listings?moderation_status=APPROVED&q=NEEDLE')
            ->assertStatus(200)
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.code', 'HL-2027-NEEDLE');

        // Combined with wrong moderation_status (PENDING): returns 0
        $this->getJson('/api/admin/harvest-listings?moderation_status=PENDING&q=NEEDLE')
            ->assertStatus(200)
            ->assertJsonPath('meta.total', 0);

        // Search by province/farm name + pagination works cleanly
        $this->getJson('/api/admin/harvest-listings?moderation_status=ALL&q=Vĩnh Long&per_page=10&page=2')
            ->assertStatus(200)
            ->assertJsonPath('meta.total', 25)
            ->assertJsonPath('meta.current_page', 2)
            ->assertJsonCount(10, 'data');
    }

    public function test_admin_can_search_buyer_demands_across_entire_database_with_status_and_pagination(): void
    {
        for ($i = 1; $i <= 24; $i++) {
            $demand = new BuyerDemand();
            $demand->code = $i === 1 ? 'BD-2027-TARGET' : sprintf('BD-2027-BG%04d', $i);
            $demand->buyer_id = $this->buyer->id;
            $demand->title = $i === 1 ? 'Cần thu mua Sầu Riêng Ri6 Xuất Khẩu Đặc Biệt' : "Nhu cầu đại trà #{$i}";
            $demand->crop_name = $i === 1 ? 'Sầu riêng' : 'Cam sành';
            $demand->variety = $i === 1 ? 'Ri6' : 'Cam mật';
            $demand->category = 'Cây ăn trái';
            $demand->required_quantity_kg = '3000.00';
            $demand->province_code = '86';
            $demand->needed_from_date = '2027-02-01';
            $demand->needed_to_date = '2027-03-01';
            $demand->pickup_method = 'AT_FARM';
            $demand->status = BuyerDemand::STATUS_OPEN;
            $demand->moderation_status = $i <= 22 ? BuyerDemand::MODERATION_APPROVED : BuyerDemand::MODERATION_PENDING;
            $demand->created_at = now()->subMinutes(30 - $i);
            $demand->updated_at = now()->subMinutes(30 - $i);
            $demand->save();
        }

        Sanctum::actingAs($this->admin);

        // Without q: page 1 of APPROVED has 20 items (total 22); BD-2027-TARGET sits on page 2
        $p1 = $this->getJson('/api/admin/buyer-demands?moderation_status=APPROVED&page=1')
            ->assertStatus(200)
            ->assertJsonPath('meta.total', 22)
            ->assertJsonCount(20, 'data');
        $this->assertNotContains('BD-2027-TARGET', array_column($p1->json('data'), 'code'));

        // Full-DB search by title/crop finds BD-2027-TARGET directly
        $this->getJson('/api/admin/buyer-demands?moderation_status=APPROVED&q=Sầu Riêng Ri6')
            ->assertStatus(200)
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.code', 'BD-2027-TARGET');

        // Search by buyer company + pagination
        $this->getJson('/api/admin/buyer-demands?moderation_status=ALL&q=Xuất Khẩu Mê Kông&per_page=10&page=3')
            ->assertStatus(200)
            ->assertJsonPath('meta.total', 24)
            ->assertJsonPath('meta.current_page', 3)
            ->assertJsonCount(4, 'data');
    }
}
