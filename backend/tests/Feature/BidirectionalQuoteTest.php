<?php

namespace Tests\Feature;

use App\Models\BuyerDemand;
use App\Models\CropSeason;
use App\Models\HarvestListing;
use App\Models\ProcurementAgreement;
use App\Models\ProductionArea;
use App\Models\PurchaseProposal;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class BidirectionalQuoteTest extends TestCase
{
    private User $farmerA;
    private User $farmerB;
    private User $buyer1;
    private User $buyer2;
    private User $admin;

    private ProductionArea $areaA;
    private CropSeason $mangoSeasonA;
    private CropSeason $orangeSeasonA;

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
        DB::table('portal_notifications')->delete();
        DB::table('moderation_logs')->delete();
        DB::table('contact_access_logs')->delete();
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

    private function seedFixtures(): void
    {
        DB::table('administrative_units')->insert([
            ['code' => '82', 'name' => 'Tỉnh Đồng Tháp', 'level' => 'PROVINCE', 'parent_code' => null],
            ['code' => '28405', 'name' => 'Xã Mỹ Đức Tây', 'level' => 'COMMUNE', 'parent_code' => '82'],
        ]);

        $this->farmerA = User::create([
            'phone' => '0931000001',
            'password' => Hash::make('secret123'),
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Nhà vườn A',
            'status' => 'ACTIVE',
        ]);
        $this->farmerB = User::create([
            'phone' => '0931000002',
            'password' => Hash::make('secret123'),
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Nhà vườn B',
            'status' => 'ACTIVE',
        ]);
        $this->buyer1 = User::create([
            'phone' => '0932000001',
            'password' => Hash::make('secret123'),
            'role' => 'BUYER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Thương nhân 1',
            'status' => 'ACTIVE',
        ]);
        $this->buyer2 = User::create([
            'phone' => '0932000002',
            'password' => Hash::make('secret123'),
            'role' => 'BUYER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Thương nhân 2',
            'status' => 'ACTIVE',
        ]);
        $this->admin = User::create([
            'phone' => '0939000001',
            'password' => Hash::make('secret123'),
            'role' => 'ADMIN',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Quản trị viên',
            'status' => 'ACTIVE',
        ]);

        DB::table('farmer_profiles')->insert([
            [
                'user_id' => $this->farmerA->id,
                'farm_name' => 'Vườn Xoài Cát Hòa Lộc A',
                'contact_person' => 'Nhà vườn A',
                'phone_contact' => '0931000001',
                'commune_code' => '28405',
                'address_detail' => 'Ấp 1, Mỹ Đức Tây',
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'user_id' => $this->farmerB->id,
                'farm_name' => 'Vườn B',
                'contact_person' => 'Nhà vườn B',
                'phone_contact' => '0931000002',
                'commune_code' => '28405',
                'address_detail' => 'Ấp 2, Mỹ Đức Tây',
                'created_at' => now(),
                'updated_at' => now(),
            ],
        ]);
        DB::table('buyer_profiles')->insert([
            [
                'user_id' => $this->buyer1->id,
                'company_name' => 'Công ty Thu mua Nam Bộ 1',
                'buyer_type' => 'PURCHASING_COMPANY',
                'commune_code' => '28405',
                'address_detail' => '123 Quốc lộ 1A',
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'user_id' => $this->buyer2->id,
                'company_name' => 'Công ty Thu mua Nam Bộ 2',
                'buyer_type' => 'WHOLESALER',
                'commune_code' => '28405',
                'address_detail' => '456 Đường tỉnh 848',
                'created_at' => now(),
                'updated_at' => now(),
            ],
        ]);

        $this->areaA = ProductionArea::create([
            'farmer_id' => $this->farmerA->id,
            'commune_code' => '28405',
            'name' => 'Khu vườn A',
            'area_value' => '2.50',
            'area_unit' => 'ha',
            'status' => 'ACTIVE',
        ]);

        $this->mangoSeasonA = CropSeason::create([
            'production_area_id' => $this->areaA->id,
            'crop_id' => null,
            'season_name' => 'Vụ Xoài 2027',
            'crop_name' => 'Xoài',
            'variety' => 'Cát Hòa Lộc',
            'category' => 'Cây ăn trái',
            'expected_yield_kg' => '5000.00',
            'start_date' => '2026-10-01',
            'expected_harvest_start' => '2027-02-01',
            'expected_harvest_end' => '2027-03-15',
            'status' => CropSeason::STATUS_ACTIVE,
        ]);

        $this->orangeSeasonA = CropSeason::create([
            'production_area_id' => $this->areaA->id,
            'crop_id' => null,
            'season_name' => 'Vụ Cam 2027',
            'crop_name' => 'Cam sành',
            'variety' => 'Cam sành Vĩnh Long',
            'category' => 'Cây ăn trái',
            'expected_yield_kg' => '4000.00',
            'start_date' => '2026-10-01',
            'expected_harvest_start' => '2027-02-01',
            'expected_harvest_end' => '2027-03-15',
            'status' => CropSeason::STATUS_ACTIVE,
        ]);
    }

    private function createListing(
        CropSeason $season,
        User $farmer,
        string $qty = '3000.00',
        string $mod = HarvestListing::MODERATION_APPROVED,
        string $status = HarvestListing::STATUS_AVAILABLE
    ): HarvestListing {
        $listing = new HarvestListing();
        $listing->code = 'HL-2027-' . strtoupper(substr(md5((string) microtime(true) . random_int(1, 9999)), 0, 6));
        $listing->trace_code = 'TRC-' . strtoupper(substr(md5((string) microtime(true) . random_int(1, 9999)), 0, 8));
        $listing->crop_season_id = $season->id;
        $listing->farmer_id = $farmer->id;
        $listing->expected_quantity_kg = $qty;
        $listing->committed_quantity_kg = '0.00';
        $listing->reserved_quantity_kg = '0.00';
        $listing->expected_harvest_date = '2027-02-15';
        $listing->harvest_window_days = 10;
        $listing->packaging_spec = 'Thùng carton 10kg';
        $listing->reference_price = '45.000 đ/kg';
        $listing->status = $status;
        $listing->moderation_status = $mod;
        $listing->published_at = $mod === HarvestListing::MODERATION_APPROVED ? now() : null;
        $listing->save();

        return $listing;
    }

    private function createDemand(
        User $buyer,
        string $cropName = 'Xoài',
        string $mod = BuyerDemand::MODERATION_APPROVED,
        string $status = BuyerDemand::STATUS_OPEN
    ): BuyerDemand {
        $demand = new BuyerDemand();
        $demand->code = 'BD-2027-' . strtoupper(substr(md5((string) microtime(true) . random_int(1, 9999)), 0, 6));
        $demand->buyer_id = $buyer->id;
        $demand->title = "Cần mua {$cropName} xuất khẩu";
        $demand->crop_id = null;
        $demand->crop_name = $cropName;
        $demand->variety = 'Loại 1';
        $demand->category = 'Cây ăn trái';
        $demand->required_quantity_kg = '5000.00';
        $demand->province_code = '82';
        $demand->needed_from_date = '2027-02-10';
        $demand->needed_to_date = '2027-03-10';
        $demand->pickup_method = 'AT_FARM';
        $demand->reference_price = '46.000 đ/kg';
        $demand->status = $status;
        $demand->moderation_status = $mod;
        $demand->save();

        return $demand;
    }

    public function test_farmer_quote_to_buyer_accept_dual_confirm_and_quantity_accounting(): void
    {
        $mangoListing = $this->createListing($this->mangoSeasonA, $this->farmerA, '3000.00');
        $mangoDemand = $this->createDemand($this->buyer1, 'Xoài');

        // 1. Farmer submits proactive quote
        Sanctum::actingAs($this->farmerA);
        $createRes = $this->postJson('/api/farmer/proposals', [
            'buyer_demand_id' => $mangoDemand->id,
            'listing_id' => $mangoListing->id,
            'proposed_quantity_kg' => 1200,
            'proposed_price' => '47.000 đ/kg',
            'pickup_date' => '2027-02-20',
            'pickup_method' => 'AT_FARM',
            'note' => 'Xoài chín cây đủ chuẩn loại 1.',
        ])
            ->assertStatus(201)
            ->assertJsonPath('data.initiated_by', 'FARMER')
            ->assertJsonPath('data.buyer_demand_id', $mangoDemand->id)
            ->assertJsonPath('data.status', 'PENDING')
            ->assertJsonPath('data.buyer_demand_summary.code', $mangoDemand->code);

        $quoteId = (int) $createRes->json('data.id');

        // Buyer received notification
        $this->assertDatabaseHas('portal_notifications', [
            'user_id' => $this->buyer1->id,
            'type' => 'FARMER_QUOTE_RECEIVED',
            'entity_id' => $quoteId,
        ]);

        // 2. Buyer accepts Farmer's quote -> soft reserves 1200kg & creates PENDING_CONFIRMATION agreement
        Sanctum::actingAs($this->buyer1);
        $acceptRes = $this->postJson("/api/buyer/proposals/{$quoteId}/accept")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'ACCEPTED')
            ->assertJsonPath('agreement.status', 'PENDING_CONFIRMATION')
            ->assertJsonPath('agreement.agreed_quantity_kg', '1200.00');

        $agreementId = (int) $acceptRes->json('agreement.id');

        $mangoListing->refresh();
        $this->assertSame('1200.00', (string) $mangoListing->reserved_quantity_kg);
        $this->assertSame('0.00', (string) $mangoListing->committed_quantity_kg);
        $this->assertSame('1800.00', (string) $mangoListing->available_quantity_kg);

        // Re-accepting the same quote MUST fail with 409 (no duplicate agreement)
        $this->postJson("/api/buyer/proposals/{$quoteId}/accept")->assertStatus(409);
        $this->assertSame(1, ProcurementAgreement::where('proposal_id', $quoteId)->count());

        // 3. Dual confirm -> moves reserved to committed & unlocks contact
        $this->postJson("/api/agreements/{$agreementId}/confirm")->assertStatus(200);
        Sanctum::actingAs($this->farmerA);
        $this->postJson("/api/agreements/{$agreementId}/confirm")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'CONFIRMED');

        $mangoListing->refresh();
        $this->assertSame('0.00', (string) $mangoListing->reserved_quantity_kg);
        $this->assertSame('1200.00', (string) $mangoListing->committed_quantity_kg);
        $this->assertSame('1800.00', (string) $mangoListing->available_quantity_kg);
        $this->assertSame(HarvestListing::STATUS_PARTIALLY_COMMITTED, $mangoListing->status);

        // 4. Admin can monitor by initiated_by=FARMER and search by demand code
        Sanctum::actingAs($this->admin);
        $this->getJson("/api/admin/proposals?initiated_by=FARMER&q={$mangoDemand->code}")
            ->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.initiated_by', 'FARMER');
    }

    public function test_crop_mismatch_ownership_eligibility_and_cross_direction_duplicate_guards(): void
    {
        $mangoListing = $this->createListing($this->mangoSeasonA, $this->farmerA, '2000.00');
        $orangeListing = $this->createListing($this->orangeSeasonA, $this->farmerA, '2000.00');
        $pendingListing = $this->createListing($this->mangoSeasonA, $this->farmerA, '1000.00', HarvestListing::MODERATION_PENDING);

        $mangoDemand = $this->createDemand($this->buyer1, 'Xoài');
        $pendingDemand = $this->createDemand($this->buyer1, 'Xoài', BuyerDemand::MODERATION_PENDING);
        $closedDemand = $this->createDemand($this->buyer1, 'Xoài', BuyerDemand::MODERATION_APPROVED, BuyerDemand::STATUS_CLOSED);

        // 1. Crop mismatch (Cam sành listing on Xoài demand) -> 422
        Sanctum::actingAs($this->farmerA);
        $this->postJson('/api/farmer/proposals', [
            'buyer_demand_id' => $mangoDemand->id,
            'listing_id' => $orangeListing->id,
            'proposed_quantity_kg' => 500,
            'proposed_price' => '25.000 đ/kg',
            'pickup_date' => '2027-02-20',
            'pickup_method' => 'AT_FARM',
        ])->assertStatus(422);

        // 2. Unapproved listing -> 422
        $this->postJson('/api/farmer/proposals', [
            'buyer_demand_id' => $mangoDemand->id,
            'listing_id' => $pendingListing->id,
            'proposed_quantity_kg' => 500,
            'proposed_price' => '45.000 đ/kg',
            'pickup_date' => '2027-02-20',
            'pickup_method' => 'AT_FARM',
        ])->assertStatus(422);

        // 3. Unapproved or closed demand -> 422
        $this->postJson('/api/farmer/proposals', [
            'buyer_demand_id' => $pendingDemand->id,
            'listing_id' => $mangoListing->id,
            'proposed_quantity_kg' => 500,
            'proposed_price' => '45.000 đ/kg',
            'pickup_date' => '2027-02-20',
            'pickup_method' => 'AT_FARM',
        ])->assertStatus(422);

        $this->postJson('/api/farmer/proposals', [
            'buyer_demand_id' => $closedDemand->id,
            'listing_id' => $mangoListing->id,
            'proposed_quantity_kg' => 500,
            'proposed_price' => '45.000 đ/kg',
            'pickup_date' => '2027-02-20',
            'pickup_method' => 'AT_FARM',
        ])->assertStatus(422);

        // 4. Exceeding available quantity -> 422
        $this->postJson('/api/farmer/proposals', [
            'buyer_demand_id' => $mangoDemand->id,
            'listing_id' => $mangoListing->id,
            'proposed_quantity_kg' => 2500,
            'proposed_price' => '45.000 đ/kg',
            'pickup_date' => '2027-02-20',
            'pickup_method' => 'AT_FARM',
        ])->assertStatus(422);

        // 5. Farmer B cannot quote using Farmer A's listing -> 403
        Sanctum::actingAs($this->farmerB);
        $this->postJson('/api/farmer/proposals', [
            'buyer_demand_id' => $mangoDemand->id,
            'listing_id' => $mangoListing->id,
            'proposed_quantity_kg' => 500,
            'proposed_price' => '45.000 đ/kg',
            'pickup_date' => '2027-02-20',
            'pickup_method' => 'AT_FARM',
        ])->assertStatus(403);

        // 6. Cross-direction duplicate guard:
        // Farmer A sends PENDING quote to Buyer 1 -> Buyer 1 CANNOT send duplicate proposal on same listing (409)
        Sanctum::actingAs($this->farmerA);
        $quoteId = (int) $this->postJson('/api/farmer/proposals', [
            'buyer_demand_id' => $mangoDemand->id,
            'listing_id' => $mangoListing->id,
            'proposed_quantity_kg' => 800,
            'proposed_price' => '46.000 đ/kg',
            'pickup_date' => '2027-02-20',
            'pickup_method' => 'AT_FARM',
        ])->assertStatus(201)->json('data.id');

        // Duplicate Farmer quote on same listing & buyer -> 409
        $this->postJson('/api/farmer/proposals', [
            'buyer_demand_id' => $mangoDemand->id,
            'listing_id' => $mangoListing->id,
            'proposed_quantity_kg' => 400,
            'proposed_price' => '45.000 đ/kg',
            'pickup_date' => '2027-02-21',
            'pickup_method' => 'AT_FARM',
        ])->assertStatus(409);

        // Cross-direction: Buyer 1 tries to send proposal on same listing -> 409
        Sanctum::actingAs($this->buyer1);
        $this->postJson('/api/buyer/proposals', [
            'listing_id' => $mangoListing->id,
            'proposed_quantity_kg' => 700,
            'proposed_price' => '44.000 đ/kg',
            'pickup_date' => '2027-02-22',
            'pickup_method' => 'AT_FARM',
        ])->assertStatus(409);

        // Farmer withdraws quote -> now Buyer 1 CAN submit proposal
        Sanctum::actingAs($this->farmerA);
        $this->postJson("/api/farmer/proposals/{$quoteId}/withdraw", [
            'reason' => 'Đổi kế hoạch giao hàng',
        ])->assertStatus(200)->assertJsonPath('data.status', 'WITHDRAWN');

        Sanctum::actingAs($this->buyer1);
        $this->postJson('/api/buyer/proposals', [
            'listing_id' => $mangoListing->id,
            'proposed_quantity_kg' => 700,
            'proposed_price' => '44.000 đ/kg',
            'pickup_date' => '2027-02-22',
            'pickup_method' => 'AT_FARM',
        ])->assertStatus(201);

        // And now Farmer CANNOT send reverse quote while Buyer's proposal is PENDING -> 409
        Sanctum::actingAs($this->farmerA);
        $this->postJson('/api/farmer/proposals', [
            'buyer_demand_id' => $mangoDemand->id,
            'listing_id' => $mangoListing->id,
            'proposed_quantity_kg' => 600,
            'proposed_price' => '45.000 đ/kg',
            'pickup_date' => '2027-02-22',
            'pickup_method' => 'AT_FARM',
        ])->assertStatus(409);
    }

    public function test_direction_rbac_rejection_and_competing_quotes_cannot_oversell(): void
    {
        $mangoListing = $this->createListing($this->mangoSeasonA, $this->farmerA, '2000.00');
        $demand1 = $this->createDemand($this->buyer1, 'Xoài');
        $demand2 = $this->createDemand($this->buyer2, 'Xoài');

        // Farmer sends 2 competing quotes (1400kg to Buyer1, 1200kg to Buyer2 on 2000kg listing)
        Sanctum::actingAs($this->farmerA);
        $q1 = (int) $this->postJson('/api/farmer/proposals', [
            'buyer_demand_id' => $demand1->id,
            'listing_id' => $mangoListing->id,
            'proposed_quantity_kg' => 1400,
            'proposed_price' => '46.000 đ/kg',
            'pickup_date' => '2027-02-20',
            'pickup_method' => 'AT_FARM',
        ])->assertStatus(201)->json('data.id');

        $q2 = (int) $this->postJson('/api/farmer/proposals', [
            'buyer_demand_id' => $demand2->id,
            'listing_id' => $mangoListing->id,
            'proposed_quantity_kg' => 1200,
            'proposed_price' => '47.000 đ/kg',
            'pickup_date' => '2027-02-21',
            'pickup_method' => 'AT_COLLECTION_POINT',
        ])->assertStatus(201)->json('data.id');

        // Farmer CANNOT accept or reject their own quote -> 403
        $this->postJson("/api/farmer/proposals/{$q1}/accept")->assertStatus(403);
        $this->postJson("/api/farmer/proposals/{$q1}/reject", ['reason' => 'Không hợp lệ'])->assertStatus(403);

        // Buyer 1 CANNOT withdraw Farmer's quote -> 403
        Sanctum::actingAs($this->buyer1);
        $this->postJson("/api/buyer/proposals/{$q1}/withdraw")->assertStatus(403);

        // Buyer 2 CANNOT accept Buyer 1's quote -> 403
        Sanctum::actingAs($this->buyer2);
        $this->postJson("/api/buyer/proposals/{$q1}/accept")->assertStatus(403);

        // Buyer 1 accepts q1 (1400kg reserved, 600kg remaining)
        Sanctum::actingAs($this->buyer1);
        $this->postJson("/api/buyer/proposals/{$q1}/accept")->assertStatus(200);

        // Buyer 2 tries to accept q2 (1200kg > 600kg available) -> MUST FAIL 409 (zero oversell!)
        Sanctum::actingAs($this->buyer2);
        $this->postJson("/api/buyer/proposals/{$q2}/accept")->assertStatus(409);
        $this->assertSame(0, ProcurementAgreement::where('proposal_id', $q2)->count());

        // Buyer 2 rejects q2 with reason -> 200 REJECTED + Farmer notified
        $this->postJson("/api/buyer/proposals/{$q2}/reject", [
            'reason' => 'Không đủ khối lượng khả dụng',
        ])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'REJECTED');

        $this->assertDatabaseHas('portal_notifications', [
            'user_id' => $this->farmerA->id,
            'type' => 'FARMER_QUOTE_REJECTED',
            'entity_id' => $q2,
        ]);
    }
}
