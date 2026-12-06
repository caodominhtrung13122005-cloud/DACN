<?php

namespace Tests\Feature;

use App\Models\AdministrativeUnit;
use App\Models\Crop;
use App\Models\CropCategory;
use App\Models\CropSeason;
use App\Models\FarmerProfile;
use App\Models\HarvestListing;
use App\Models\ProcurementAgreement;
use App\Models\ProductionArea;
use App\Models\User;
use Database\Seeders\AdministrativeUnitSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class MapOutputIntegration027Test extends TestCase
{
    use DatabaseTransactions;

    private User $admin;
    private User $farmer;
    private User $buyer;
    private User $suspendedBuyer;
    private ProductionArea $area;
    private Crop $xoai;
    private Crop $sauRieng;
    private CropSeason $xoaiSeason;
    private CropSeason $durianSeason;

    protected function setUp(): void
    {
        parent::setUp();

        if (!AdministrativeUnit::where('level', 'COMMUNE')->where('parent_code', '82')->exists()) {
            $this->seed(AdministrativeUnitSeeder::class);
        }

        do {
            $suffix = (string) random_int(10000, 99999);
            $candidatePhones = [
                '091' . $suffix . '01',
                '091' . $suffix . '02',
                '091' . $suffix . '03',
                '091' . $suffix . '04',
            ];
        } while (User::whereIn('phone', $candidatePhones)->exists());

        $this->admin = User::create([
            'phone' => '091' . $suffix . '01',
            'email' => "admin027_{$suffix}@mekagreen.vn",
            'password' => Hash::make('Password123!'),
            'role' => 'ADMIN',
            'full_name' => 'Quản trị 027',
            'status' => 'ACTIVE',
        ]);

        $this->farmer = User::create([
            'phone' => '091' . $suffix . '02',
            'email' => "farmer027_{$suffix}@mekagreen.vn",
            'password' => Hash::make('Password123!'),
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Nguyễn Văn Xoài 027',
            'status' => 'ACTIVE',
        ]);

        $this->buyer = User::create([
            'phone' => '091' . $suffix . '03',
            'email' => "buyer027_{$suffix}@mekagreen.vn",
            'password' => Hash::make('Password123!'),
            'role' => 'BUYER',
            'full_name' => 'Công ty Thu mua 027',
            'status' => 'ACTIVE',
        ]);

        $this->suspendedBuyer = User::create([
            'phone' => '091' . $suffix . '04',
            'email' => "buyer.suspended027_{$suffix}@mekagreen.vn",
            'password' => Hash::make('Password123!'),
            'role' => 'BUYER',
            'full_name' => 'Buyer Tạm khóa',
            'status' => 'SUSPENDED',
        ]);

        $commune = AdministrativeUnit::where('level', 'COMMUNE')->where('parent_code', '82')->firstOrFail();

        FarmerProfile::create([
            'user_id' => $this->farmer->id,
            'farm_name' => 'Vườn Xoài Cao Lãnh 027',
            'contact_person' => 'Nguyễn Văn Xoài 027',
            'phone_contact' => $this->farmer->phone,
            'zalo_phone' => $this->farmer->phone,
            'commune_code' => $commune->code,
        ]);

        // Starts with is_stats_public = false (default private)
        $this->area = ProductionArea::create([
            'farmer_id' => $this->farmer->id,
            'name' => 'Vườn Đồng Tháp 027',
            'commune_code' => $commune->code,
            'area_value' => 2.0,
            'area_unit' => 'ha',
            'exact_latitude' => 10.4512345,
            'exact_longitude' => 105.6312345,
            'is_gps_public' => false,
            'is_stats_public' => false,
            'status' => 'ACTIVE',
        ]);

        $category = CropCategory::firstOrCreate(
            ['key' => 'fruit'],
            ['name' => 'Cây ăn trái', 'description' => 'Nhóm cây ăn trái', 'is_active' => true]
        );

        $this->xoai = Crop::create([
            'slug' => "xoai-027-{$suffix}",
            'code' => "crop-xoai-027-{$suffix}",
            'common_name' => 'Xoài Test 027',
            'scientific_name' => 'Mangifera indica',
            'category_id' => $category->id,
            'short_description' => 'Cây ăn trái Nam Bộ test 027',
            'authoring_status' => 'verified',
            'is_public' => true,
        ]);

        $this->sauRieng = Crop::create([
            'slug' => "sau-rieng-027-{$suffix}",
            'code' => "crop-sau-rieng-027-{$suffix}",
            'common_name' => 'Sầu riêng Test 027',
            'scientific_name' => 'Durio zibethinus',
            'category_id' => $category->id,
            'short_description' => 'Sầu riêng Nam Bộ test 027',
            'authoring_status' => 'verified',
            'is_public' => true,
        ]);

        $this->xoaiSeason = CropSeason::create([
            'production_area_id' => $this->area->id,
            'crop_id' => $this->xoai->id,
            'season_name' => 'Vụ Xoài 027',
            'crop_name' => 'Xoài',
            'variety' => 'Xoài Cát Chu',
            'category' => 'fruit',
            'expected_yield_kg' => '5000.00',
            'start_date' => '2026-09-01',
            'expected_harvest_start' => '2026-12-10',
            'expected_harvest_end' => '2026-12-28',
            'status' => CropSeason::STATUS_ACTIVE,
            'is_stats_public' => false,
        ]);

        $this->durianSeason = CropSeason::create([
            'production_area_id' => $this->area->id,
            'crop_id' => $this->sauRieng->id,
            'season_name' => 'Vụ Sầu riêng 027',
            'crop_name' => 'Sầu riêng',
            'variety' => 'Ri6',
            'category' => 'fruit',
            'expected_yield_kg' => '3000.00',
            'start_date' => '2026-09-15',
            'expected_harvest_start' => '2027-01-10',
            'expected_harvest_end' => '2027-01-25',
            'status' => CropSeason::STATUS_ACTIVE,
            'is_stats_public' => false,
        ]);
    }

    public function test_full_end_to_end_flow_farmer_consent_admin_map_buyer_proposal_agreement_contact_and_complete(): void
    {
        // 1. Farmer creates listing WITHOUT public_stats_consent -> persisted consent stays false
        $durianCreate = $this->actingAs($this->farmer)->postJson('/api/farmer/harvest-listings', [
            'crop_season_id' => $this->durianSeason->id,
            'expected_quantity_kg' => 2000,
            'expected_harvest_date' => '2027-01-15',
            'harvest_window_days' => 5,
            'packaging_spec' => 'Thùng 15kg',
            'reference_price' => '90.000 đ/kg',
            'public_stats_consent' => false,
        ]);
        $durianCreate->assertStatus(201)
            ->assertJsonPath('data.moderation_status', 'PENDING')
            ->assertJsonPath('data.public_stats_consent', false);
        $durianListingId = (int) $durianCreate->json('data.id');
        $this->assertFalse((bool) $this->durianSeason->fresh()->is_stats_public);

        // 2. Farmer creates Xoài listing WITH explicit public_stats_consent = true -> persisted in DB!
        $xoaiCreate = $this->actingAs($this->farmer)->postJson('/api/farmer/harvest-listings', [
            'crop_season_id' => $this->xoaiSeason->id,
            'expected_quantity_kg' => 4000,
            'expected_harvest_date' => '2026-12-18',
            'harvest_window_days' => 5,
            'packaging_spec' => 'Thùng carton 10kg',
            'reference_price' => '48.000 đ/kg',
            'public_stats_consent' => true,
        ]);
        $xoaiCreate->assertStatus(201)
            ->assertJsonPath('data.moderation_status', 'PENDING')
            ->assertJsonPath('data.public_stats_consent', true);
        $xoaiListingId = (int) $xoaiCreate->json('data.id');

        // Verify persisted strictly on harvest_listings.is_public_map_consented (NEVER mutates area or season is_stats_public!)
        $this->assertTrue((bool) HarvestListing::findOrFail($xoaiListingId)->is_public_map_consented);
        $this->assertFalse((bool) HarvestListing::findOrFail($durianListingId)->is_public_map_consented);
        $this->assertFalse((bool) $this->xoaiSeason->fresh()->is_stats_public);
        $this->assertFalse((bool) $this->area->fresh()->is_stats_public);

        // 3. Before Admin approval -> invisible to Buyer & Map
        $this->actingAs($this->buyer)
            ->getJson('/api/buyer/approved-supplies')
            ->assertStatus(200)
            ->assertJsonCount(0, 'data');

        $this->actingAs($this->buyer)
            ->getJson('/api/buyer/supply-map-summary')
            ->assertStatus(200)
            ->assertJsonCount(0, 'data.provinces');

        $this->getJson('/api/public/map/stats?province_code=82')
            ->assertStatus(200)
            ->assertJsonCount(0, 'data.provinces');

        // 4. Admin approves BOTH listings
        $this->actingAs($this->admin)
            ->postJson("/api/admin/harvest-listings/{$xoaiListingId}/approve")
            ->assertStatus(200);
        $this->actingAs($this->admin)
            ->postJson("/api/admin/harvest-listings/{$durianListingId}/approve")
            ->assertStatus(200);

        // 5. Guest Public Map shows ONLY the consented Xoài supply stats (area/season internal stats stay strictly private!)
        $guestMap = $this->getJson('/api/public/map/stats?province_code=82');
        $guestMap->assertStatus(200)
            ->assertJsonPath('data.provinces.0.published_supply_stats.disclosed', true)
            ->assertJsonPath('data.provinces.0.published_supply_stats.approved_listings_count', 1)
            ->assertJsonPath('data.provinces.0.published_supply_stats.published_available_quantity_kg', '4000.00')
            ->assertJsonPath('data.provinces.0.area_stats.disclosed', false)
            ->assertJsonPath('data.provinces.0.season_stats.disclosed', false);

        // 6. Buyer Supply Map Summary reflects ALL Admin-approved supplies synced with Buyer list (2 listings)
        $this->actingAs($this->buyer)
            ->getJson('/api/buyer/supply-map-summary')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data.provinces')
            ->assertJsonPath('data.provinces.0.province_code', '82')
            ->assertJsonPath('data.provinces.0.approved_listings_count', 2)
            ->assertJsonPath('data.provinces.0.published_available_quantity_kg', '6000.00');

        // Authorization checks on Buyer supply map summary
        app('auth')->forgetGuards();
        $this->getJson('/api/buyer/supply-map-summary')->assertStatus(401);
        $this->actingAs($this->farmer)->getJson('/api/buyer/supply-map-summary')->assertStatus(403);
        $this->actingAs($this->suspendedBuyer)->getJson('/api/buyer/supply-map-summary')->assertStatus(403);

        // 7. Buyer Approved Supplies filtering by province_code + crop_id + harvest_month
        $this->actingAs($this->buyer)
            ->getJson("/api/buyer/approved-supplies?province_code=82&crop_id={$this->xoai->id}&harvest_month=2026-12")
            ->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $xoaiListingId);

        $this->actingAs($this->buyer)
            ->getJson("/api/buyer/approved-supplies?province_code=82&crop_id={$this->sauRieng->id}&harvest_month=2027-01")
            ->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $durianListingId);

        // 8. Buyer opens detail -> zero phone/Zalo/GPS leaked
        $detailRes = $this->actingAs($this->buyer)
            ->getJson("/api/buyer/approved-supplies/{$xoaiListingId}");
        $detailRes->assertStatus(200)
            ->assertJsonPath('data.id', $xoaiListingId);
        $this->assertStringNotContainsString($this->farmer->phone, $detailRes->getContent());
        $this->assertStringNotContainsString('10.451234', $detailRes->getContent());

        // 9. Buyer submits Proposal -> Farmer accepts -> Agreement PENDING_CONFIRMATION
        $proposalRes = $this->actingAs($this->buyer)->postJson('/api/buyer/proposals', [
            'listing_id' => $xoaiListingId,
            'proposed_quantity_kg' => 1500,
            'proposed_price' => '48.000 đ/kg',
            'pickup_date' => '2026-12-19',
            'pickup_method' => 'AT_FARM',
            'note' => 'Thu mua loại 1 đóng thùng.',
        ]);
        $proposalRes->assertStatus(201);
        $proposalId = (int) $proposalRes->json('data.id');

        $acceptRes = $this->actingAs($this->farmer)
            ->postJson("/api/farmer/proposals/{$proposalId}/accept");
        $acceptRes->assertStatus(200);
        $agreementId = (int) $acceptRes->json('agreement.id');

        // 10. BEFORE dual confirmation -> contact access MUST be blocked (403)!
        $this->actingAs($this->buyer)
            ->postJson("/api/agreements/{$agreementId}/contact-access", [
                'contact_type' => 'PHONE',
            ])
            ->assertStatus(403);

        // 11. Dual confirmation by Farmer + Buyer -> CONFIRMED -> contact access succeeds & writes audit log!
        $this->actingAs($this->farmer)
            ->postJson("/api/agreements/{$agreementId}/confirm")
            ->assertStatus(200);

        $this->actingAs($this->buyer)
            ->postJson("/api/agreements/{$agreementId}/confirm")
            ->assertStatus(200)
            ->assertJsonPath('data.status', ProcurementAgreement::STATUS_CONFIRMED);

        $contactRes = $this->actingAs($this->buyer)
            ->postJson("/api/agreements/{$agreementId}/contact-access");
        $contactRes->assertStatus(200)
            ->assertJsonPath('data.contact.phone', $this->farmer->phone)
            ->assertJsonPath('data.contact.zalo_phone', $this->farmer->phone);

        $this->assertDatabaseHas('contact_access_logs', [
            'harvest_listing_id' => $xoaiListingId,
            'user_id' => $this->buyer->id,
        ]);

        // 12. Dual-party completion: Farmer alone stays CONFIRMED; third party blocked (403); once Buyer confirms -> COMPLETED!
        $farmerCompleteRes = $this->actingAs($this->farmer)
            ->postJson("/api/agreements/{$agreementId}/complete")
            ->assertStatus(200)
            ->assertJsonPath('fully_completed', false)
            ->assertJsonPath('data.status', ProcurementAgreement::STATUS_CONFIRMED)
            ->assertJsonPath('data.can_access_contact', true);
        $this->assertNotNull($farmerCompleteRes->json('data.farmer_completed_at'));
        $this->assertNull($farmerCompleteRes->json('data.buyer_completed_at'));

        // Farmer cannot double-complete unilaterally, and Admin/third party cannot complete
        $this->actingAs($this->farmer)->postJson("/api/agreements/{$agreementId}/complete")->assertStatus(409);
        $this->actingAs($this->admin)->postJson("/api/agreements/{$agreementId}/complete")->assertStatus(403);

        // Buyer confirms completion -> transitions to COMPLETED
        $buyerCompleteRes = $this->actingAs($this->buyer)
            ->postJson("/api/agreements/{$agreementId}/complete")
            ->assertStatus(200)
            ->assertJsonPath('fully_completed', true)
            ->assertJsonPath('data.status', ProcurementAgreement::STATUS_COMPLETED)
            ->assertJsonPath('data.can_access_contact', true);
        $this->assertNotNull($buyerCompleteRes->json('data.farmer_completed_at'));
        $this->assertNotNull($buyerCompleteRes->json('data.buyer_completed_at'));
        $this->assertNotNull($buyerCompleteRes->json('data.completed_at'));

        // Contact access (SĐT/Zalo) remains accessible after COMPLETED
        $this->actingAs($this->buyer)
            ->postJson("/api/agreements/{$agreementId}/contact-access")
            ->assertStatus(200)
            ->assertJsonPath('data.contact.phone', $this->farmer->phone);

        // Committed quantity stays committed after completion (never refunded)
        $this->assertSame('1500.00', number_format((float) HarvestListing::findOrFail($xoaiListingId)->committed_quantity_kg, 2, '.', ''));

        // 13. Admin hides Xoài listing -> disappears from Guest Map, Buyer Map Summary, and Buyer Approved Supplies
        $this->actingAs($this->admin)
            ->postJson("/api/admin/harvest-listings/{$xoaiListingId}/hide", [
                'reason' => 'Kiểm thử tạm ẩn tin nguồn cung.',
            ])
            ->assertStatus(200);

        $this->getJson('/api/public/map/stats?province_code=82')
            ->assertStatus(200)
            ->assertJsonCount(0, 'data.provinces');

        $this->actingAs($this->buyer)
            ->getJson('/api/buyer/supply-map-summary')
            ->assertStatus(200)
            ->assertJsonPath('data.provinces.0.approved_listings_count', 1);

        $this->actingAs($this->buyer)
            ->getJson("/api/buyer/approved-supplies?crop_id={$this->xoai->id}")
            ->assertStatus(200)
            ->assertJsonCount(0, 'data');
    }
}
