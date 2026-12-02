<?php

namespace Tests\Feature;

use App\Models\CropSeason;
use App\Models\HarvestListing;
use App\Models\ModerationLog;
use App\Models\ProductionArea;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class FarmerHarvestListingTest extends TestCase
{
    private User $farmerA;
    private User $farmerB;
    private User $farmerC;
    private User $buyer;
    private User $admin;

    private ProductionArea $areaA;
    private CropSeason $seasonA;
    private CropSeason $seasonA2;
    private CropSeason $seasonB;
    private CropSeason $seasonC;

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
            'phone' => '0901000001',
            'password' => Hash::make('secret123'),
            'role' => 'FARMER',
            'full_name' => 'Nông dân A',
            'status' => 'ACTIVE',
        ]);
        $this->farmerB = User::create([
            'phone' => '0901000002',
            'password' => Hash::make('secret123'),
            'role' => 'FARMER',
            'full_name' => 'Nông dân B',
            'status' => 'ACTIVE',
        ]);
        $this->farmerC = User::create([
            'phone' => '0901000003',
            'password' => Hash::make('secret123'),
            'role' => 'FARMER',
            'full_name' => 'Nông dân C',
            'status' => 'ACTIVE',
        ]);
        $this->buyer = User::create([
            'phone' => '0902000001',
            'password' => Hash::make('secret123'),
            'role' => 'BUYER',
            'full_name' => 'Thương nhân 1',
            'status' => 'ACTIVE',
        ]);
        $this->admin = User::create([
            'phone' => '0909000001',
            'password' => Hash::make('secret123'),
            'role' => 'ADMIN',
            'full_name' => 'Quản trị viên',
            'status' => 'ACTIVE',
        ]);

        DB::table('farmer_profiles')->insert([
            'user_id' => $this->farmerA->id,
            'farm_name' => 'Vườn Xoài Hòa Lộc A',
            'contact_person' => 'Nguyễn Văn A',
            'phone_contact' => '0901000001',
            'commune_code' => '28405',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $this->areaA = ProductionArea::create([
            'farmer_id' => $this->farmerA->id,
            'commune_code' => '28405',
            'name' => 'Vườn Xoài Số 1',
            'area_value' => 2.50,
            'area_unit' => 'ha',
            'exact_latitude' => 10.3512345,
            'exact_longitude' => 105.9123456,
            'is_gps_public' => false,
            'is_stats_public' => false,
            'farming_standard' => 'VietGAP',
            'status' => 'ACTIVE',
        ]);
        $areaB = ProductionArea::create([
            'farmer_id' => $this->farmerB->id,
            'commune_code' => '28405',
            'name' => 'Vườn Sầu Riêng B',
            'area_value' => 3.00,
            'area_unit' => 'ha',
            'status' => 'ACTIVE',
        ]);
        $areaC = ProductionArea::create([
            'farmer_id' => $this->farmerC->id,
            'commune_code' => '28405',
            'name' => 'Vườn Xoài C',
            'area_value' => 1.50,
            'area_unit' => 'ha',
            'status' => 'ACTIVE',
        ]);

        $this->seasonA = CropSeason::create([
            'production_area_id' => $this->areaA->id,
            'season_name' => 'Vụ Xoài Xuân 2027',
            'crop_name' => 'Xoài',
            'variety' => 'Cát Chu',
            'category' => 'FRUIT',
            'expected_yield_kg' => '10000.00',
            'start_date' => '2026-11-01',
            'expected_harvest_start' => '2027-02-10',
            'expected_harvest_end' => '2027-03-05',
            'status' => CropSeason::STATUS_ACTIVE,
            'is_stats_public' => false,
        ]);

        $this->seasonA2 = CropSeason::create([
            'production_area_id' => $this->areaA->id,
            'season_name' => 'Vụ Xoài Hè 2027',
            'crop_name' => 'Xoài',
            'variety' => 'Hòa Lộc',
            'category' => 'FRUIT',
            'expected_yield_kg' => '6000.00',
            'start_date' => '2027-03-10',
            'expected_harvest_start' => '2027-06-10',
            'expected_harvest_end' => '2027-06-28',
            'status' => CropSeason::STATUS_PLANNING,
            'is_stats_public' => false,
        ]);

        $this->seasonB = CropSeason::create([
            'production_area_id' => $areaB->id,
            'season_name' => 'Vụ Sầu Riêng B 2027',
            'crop_name' => 'Sầu riêng',
            'variety' => 'Ri6',
            'category' => 'FRUIT',
            'expected_yield_kg' => '8000.00',
            'start_date' => '2026-11-01',
            'expected_harvest_start' => '2027-02-12',
            'expected_harvest_end' => '2027-02-28',
            'status' => CropSeason::STATUS_HARVESTING,
        ]);

        $this->seasonC = CropSeason::create([
            'production_area_id' => $areaC->id,
            'season_name' => 'Vụ Xoài C 2027',
            'crop_name' => 'Xoài',
            'variety' => 'Cát Chu',
            'category' => 'FRUIT',
            'expected_yield_kg' => '5000.00',
            'start_date' => '2026-11-05',
            'expected_harvest_start' => '2027-02-15',
            'expected_harvest_end' => '2027-02-25',
            'status' => CropSeason::STATUS_ACTIVE,
        ]);
    }

    public function test_farmer_creates_listing_defaulting_to_pending_and_blocks_client_privilege_fields(): void
    {
        Sanctum::actingAs($this->farmerA);

        // Client cannot pass moderation_status, published_at, farmer_id, or committed_quantity_kg
        $this->postJson('/api/farmer/harvest-listings', [
            'crop_season_id' => $this->seasonA->id,
            'expected_quantity_kg' => 5000,
            'expected_harvest_date' => '2027-02-15',
            'packaging_spec' => 'Thùng carton 18kg',
            'moderation_status' => 'APPROVED',
            'published_at' => now()->toIso8601String(),
            'farmer_id' => $this->farmerB->id,
            'committed_quantity_kg' => 100,
        ])
            ->assertStatus(422)
            ->assertJsonValidationErrors([
                'moderation_status',
                'published_at',
                'farmer_id',
                'committed_quantity_kg',
            ]);

        // Valid creation defaults strictly to PENDING, published_at = null, AVAILABLE
        $res = $this->postJson('/api/farmer/harvest-listings', [
            'crop_season_id' => $this->seasonA->id,
            'expected_quantity_kg' => 5000,
            'expected_harvest_date' => '2027-02-15',
            'harvest_window_days' => 7,
            'packaging_spec' => 'Thùng carton 18kg lót xốp',
            'reference_price' => '35.000 đ/kg tham khảo',
        ])
            ->assertStatus(201)
            ->assertJsonPath('data.moderation_status', 'PENDING')
            ->assertJsonPath('data.status', 'AVAILABLE')
            ->assertJsonPath('data.published_at', null)
            ->assertJsonPath('data.expected_quantity_kg', '5000.00')
            ->assertJsonPath('data.available_quantity_kg', '5000.00')
            ->assertJsonPath('data.committed_quantity_kg', '0.00')
            ->assertJsonPath('data.reserved_quantity_kg', '0.00')
            ->assertJsonPath('data.crop_season.expected_yield_kg', '10000.00')
            ->assertJsonPath('season_supply_summary.exceeds_season_expected_yield', false);

        $listingId = (int) $res->json('data.id');
        $this->assertDatabaseHas('harvest_listings', [
            'id' => $listingId,
            'farmer_id' => $this->farmerA->id,
            'crop_season_id' => $this->seasonA->id,
            'moderation_status' => 'PENDING',
            'published_at' => null,
        ]);

        // Farmer list endpoint returns own listing
        $this->getJson('/api/farmer/harvest-listings?moderation_status=PENDING')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $listingId);
    }

    public function test_ownership_role_authorization_and_idor_protection(): void
    {
        // Guest blocked
        $this->getJson('/api/farmer/harvest-listings')->assertStatus(401);

        // Buyer & Admin blocked from farmer endpoints
        Sanctum::actingAs($this->buyer);
        $this->getJson('/api/farmer/harvest-listings')->assertStatus(403);
        $this->postJson('/api/farmer/harvest-listings', [
            'crop_season_id' => $this->seasonA->id,
            'expected_quantity_kg' => 1000,
            'expected_harvest_date' => '2027-02-15',
            'packaging_spec' => 'Sọt nhựa',
        ])->assertStatus(403);

        Sanctum::actingAs($this->admin);
        $this->getJson('/api/farmer/harvest-listings')->assertStatus(403);

        // Farmer A creates listing
        Sanctum::actingAs($this->farmerA);
        $listingId = (int) $this->postJson('/api/farmer/harvest-listings', [
            'crop_season_id' => $this->seasonA->id,
            'expected_quantity_kg' => 3000,
            'expected_harvest_date' => '2027-02-18',
            'packaging_spec' => 'Sọt 20kg',
        ])->assertStatus(201)->json('data.id');

        // Farmer B cannot create listing on Farmer A's season, nor view/edit/close Farmer A's listing
        Sanctum::actingAs($this->farmerB);
        $this->postJson('/api/farmer/harvest-listings', [
            'crop_season_id' => $this->seasonA->id,
            'expected_quantity_kg' => 2000,
            'expected_harvest_date' => '2027-02-20',
            'packaging_spec' => 'Sọt 20kg',
        ])->assertStatus(403);

        $this->getJson("/api/farmer/harvest-listings/{$listingId}")->assertStatus(403);
        $this->putJson("/api/farmer/harvest-listings/{$listingId}", [
            'expected_quantity_kg' => 2500,
        ])->assertStatus(403);
        $this->patchJson("/api/farmer/harvest-listings/{$listingId}/status", [
            'status' => 'CANCELLED',
        ])->assertStatus(403);

        // Farmer B's index does not include Farmer A's listing
        $this->getJson('/api/farmer/harvest-listings')
            ->assertStatus(200)
            ->assertJsonCount(0, 'data');

        // Cannot create listing on CANCELLED or COMPLETED season
        $cancelledSeason = CropSeason::create([
            'production_area_id' => $this->areaA->id,
            'season_name' => 'Vụ đã hủy',
            'crop_name' => 'Xoài',
            'variety' => 'Cát Chu',
            'category' => 'FRUIT',
            'start_date' => '2026-10-01',
            'expected_harvest_start' => '2027-02-01',
            'expected_harvest_end' => '2027-02-20',
            'status' => CropSeason::STATUS_CANCELLED,
        ]);

        Sanctum::actingAs($this->farmerA);
        $this->postJson('/api/farmer/harvest-listings', [
            'crop_season_id' => $cancelledSeason->id,
            'expected_quantity_kg' => 1000,
            'expected_harvest_date' => '2027-02-18',
            'packaging_spec' => 'Sọt 20kg',
        ])->assertStatus(422);
    }

    public function test_duplicate_pending_blocked_and_multi_batch_over_yield_warns_without_double_counting(): void
    {
        Sanctum::actingAs($this->farmerA);

        $firstPayload = [
            'crop_season_id' => $this->seasonA->id,
            'expected_quantity_kg' => 6000,
            'expected_harvest_date' => '2027-02-15',
            'harvest_window_days' => 5,
            'packaging_spec' => 'Thùng carton 18kg',
        ];
        $this->postJson('/api/farmer/harvest-listings', $firstPayload)->assertStatus(201);

        // Exact identical PENDING duplicate is rejected
        $this->postJson('/api/farmer/harvest-listings', $firstPayload)->assertStatus(422);

        // Distinct second batch (different date/quantity) allowed with clear over-yield & overlap advisory warnings
        $secondRes = $this->postJson('/api/farmer/harvest-listings', [
            'crop_season_id' => $this->seasonA->id,
            'expected_quantity_kg' => 5500,
            'expected_harvest_date' => '2027-02-18',
            'harvest_window_days' => 5,
            'packaging_spec' => 'Sọt nhựa 25kg',
        ])
            ->assertStatus(201)
            ->assertJsonPath('season_supply_summary.season_expected_yield_kg', '10000.00')
            ->assertJsonPath('season_supply_summary.total_active_listed_quantity_kg', '11500.00')
            ->assertJsonPath('season_supply_summary.exceeds_season_expected_yield', true)
            ->assertJsonPath('season_supply_summary.has_overlapping_harvest_window', true);

        $this->assertCount(2, $secondRes->json('advisory_warnings'));
    }

    public function test_full_moderation_lifecycle_remoderation_on_edit_and_preserved_history(): void
    {
        Sanctum::actingAs($this->farmerA);
        $listingId = (int) $this->postJson('/api/farmer/harvest-listings', [
            'crop_season_id' => $this->seasonA->id,
            'expected_quantity_kg' => 4000,
            'expected_harvest_date' => '2027-02-20',
            'packaging_spec' => 'Sọt nhựa',
        ])->assertStatus(201)->json('data.id');

        // Admin queue includes safe review metadata and NEVER leaks private exact GPS
        Sanctum::actingAs($this->admin);
        $queueRes = $this->getJson('/api/admin/harvest-listings?moderation_status=PENDING')
            ->assertStatus(200)
            ->assertJsonPath('data.0.id', $listingId)
            ->assertJsonPath('data.0.crop_season.crop_name', 'Xoài')
            ->assertJsonPath('data.0.location.province_code', '82')
            ->assertJsonPath('data.0.farmer_summary.farm_name', 'Vườn Xoài Hòa Lộc A');

        $adminJson = json_encode($queueRes->json('data.0'));
        $this->assertStringNotContainsString('exact_latitude', (string) $adminJson);
        $this->assertStringNotContainsString('10.3512345', (string) $adminJson);

        // Admin rejects listing
        $this->postJson("/api/admin/harvest-listings/{$listingId}/reject", [
            'reason' => 'Cần ghi rõ trọng lượng quy cách mỗi thùng/sọt.',
        ])
            ->assertStatus(200)
            ->assertJsonPath('listing.moderation_status', 'REJECTED');

        // Buyer cannot see REJECTED listing
        Sanctum::actingAs($this->buyer);
        $this->getJson('/api/buyer/approved-supplies')
            ->assertStatus(200)
            ->assertJsonCount(0, 'data');

        // Farmer sees rejection reason and edits listing to resubmit -> resets to PENDING while keeping history
        Sanctum::actingAs($this->farmerA);
        $this->getJson("/api/farmer/harvest-listings/{$listingId}")
            ->assertStatus(200)
            ->assertJsonPath('data.moderation_status', 'REJECTED')
            ->assertJsonPath('data.moderation_note', 'Cần ghi rõ trọng lượng quy cách mỗi thùng/sọt.')
            ->assertJsonCount(1, 'data.moderation_history');

        $this->putJson("/api/farmer/harvest-listings/{$listingId}", [
            'packaging_spec' => 'Sọt nhựa 20kg đã phân loại trái đều',
        ])
            ->assertStatus(200)
            ->assertJsonPath('remoderation_triggered', true)
            ->assertJsonPath('data.moderation_status', 'PENDING')
            ->assertJsonPath('data.published_at', null)
            ->assertJsonPath('data.last_rejection_reason', 'Cần ghi rõ trọng lượng quy cách mỗi thùng/sọt.')
            ->assertJsonCount(1, 'data.moderation_history');

        // Admin approves resubmitted listing
        Sanctum::actingAs($this->admin);
        $this->postJson("/api/admin/harvest-listings/{$listingId}/approve", [
            'reason' => 'Thông tin đầy đủ, duyệt công bố.',
        ])
            ->assertStatus(200)
            ->assertJsonPath('listing.moderation_status', 'APPROVED');

        // Buyer now sees approved listing
        Sanctum::actingAs($this->buyer);
        $this->getJson('/api/buyer/approved-supplies')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $listingId);

        // Farmer edits substantive field on APPROVED listing -> resets to PENDING, hides from Buyer, keeps 2 audit logs
        Sanctum::actingAs($this->farmerA);
        $this->putJson("/api/farmer/harvest-listings/{$listingId}", [
            'expected_quantity_kg' => 4500,
        ])
            ->assertStatus(200)
            ->assertJsonPath('remoderation_triggered', true)
            ->assertJsonPath('data.moderation_status', 'PENDING')
            ->assertJsonPath('data.published_at', null)
            ->assertJsonCount(2, 'data.moderation_history');

        Sanctum::actingAs($this->buyer);
        $this->getJson('/api/buyer/approved-supplies')
            ->assertStatus(200)
            ->assertJsonCount(0, 'data');

        // Admin-HIDDEN listing cannot be self-edited by Farmer
        DB::table('harvest_listings')
            ->where('id', $listingId)
            ->update(['moderation_status' => HarvestListing::MODERATION_HIDDEN]);

        Sanctum::actingAs($this->farmerA);
        $this->putJson("/api/farmer/harvest-listings/{$listingId}", [
            'expected_quantity_kg' => 4600,
        ])->assertStatus(422);
    }

    public function test_commitment_floor_and_closed_cancelled_status_rules(): void
    {
        Sanctum::actingAs($this->farmerA);
        $listingId = (int) $this->postJson('/api/farmer/harvest-listings', [
            'crop_season_id' => $this->seasonA->id,
            'expected_quantity_kg' => 5000,
            'expected_harvest_date' => '2027-02-20',
            'packaging_spec' => 'Thùng 18kg',
        ])->assertStatus(201)->json('data.id');

        Sanctum::actingAs($this->admin);
        $this->postJson("/api/admin/harvest-listings/{$listingId}/approve")->assertStatus(200);

        // Simulate committed = 2000 + reserved = 1000 (floor = 3000)
        DB::table('harvest_listings')->where('id', $listingId)->update([
            'committed_quantity_kg' => '2000.00',
            'reserved_quantity_kg' => '1000.00',
            'status' => HarvestListing::STATUS_PARTIALLY_COMMITTED,
        ]);

        Sanctum::actingAs($this->farmerA);

        // Cannot lower expected_quantity_kg below committed + reserved (3000)
        $this->putJson("/api/farmer/harvest-listings/{$listingId}", [
            'expected_quantity_kg' => 2500,
        ])->assertStatus(422);

        // Cannot change crop_season_id once commitments/reserves exist
        $this->putJson("/api/farmer/harvest-listings/{$listingId}", [
            'crop_season_id' => $this->seasonA2->id,
        ])->assertStatus(422);

        // Cannot CANCEL listing with commitments/reserves
        $this->patchJson("/api/farmer/harvest-listings/{$listingId}/status", [
            'status' => 'CANCELLED',
        ])->assertStatus(422);

        // CAN CLOSE listing to stop new buyer discovery
        $this->patchJson("/api/farmer/harvest-listings/{$listingId}/status", [
            'status' => 'CLOSED',
        ])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'CLOSED');

        // Closed listing is hidden from Buyer discovery and cannot be edited again
        Sanctum::actingAs($this->buyer);
        $this->getJson('/api/buyer/approved-supplies')
            ->assertStatus(200)
            ->assertJsonCount(0, 'data');

        Sanctum::actingAs($this->farmerA);
        $this->putJson("/api/farmer/harvest-listings/{$listingId}", [
            'expected_quantity_kg' => 6000,
        ])->assertStatus(422);

        // Fresh listing with 0 committed/reserved CAN be CANCELLED
        $freshId = (int) $this->postJson('/api/farmer/harvest-listings', [
            'crop_season_id' => $this->seasonA2->id,
            'expected_quantity_kg' => 2000,
            'expected_harvest_date' => '2027-06-15',
            'packaging_spec' => 'Thùng 15kg',
        ])->assertStatus(201)->json('data.id');

        $this->patchJson("/api/farmer/harvest-listings/{$freshId}/status", [
            'status' => 'CANCELLED',
        ])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'CANCELLED');
    }

    public function test_public_map_preserves_k_gte_3_threshold_while_buyer_supply_shows_approved_listings(): void
    {
        // Farmer A creates + Admin approves -> Buyer sees it, Public Map still hides province 82 (k=1 < 3)
        Sanctum::actingAs($this->farmerA);
        $idA = (int) $this->postJson('/api/farmer/harvest-listings', [
            'crop_season_id' => $this->seasonA->id,
            'expected_quantity_kg' => 2000,
            'expected_harvest_date' => '2027-02-15',
            'packaging_spec' => 'Thùng 18kg',
        ])->assertStatus(201)->json('data.id');

        Sanctum::actingAs($this->admin);
        $this->postJson("/api/admin/harvest-listings/{$idA}/approve")->assertStatus(200);

        Sanctum::actingAs($this->buyer);
        $this->getJson('/api/buyer/approved-supplies')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data');

        $this->getJson('/api/public/map/stats')
            ->assertStatus(200)
            ->assertJsonCount(0, 'data.provinces');

        // Farmer B & Farmer C create + Admin approves -> now k=3 distinct farmers in province 82 -> Map discloses supply!
        Sanctum::actingAs($this->farmerB);
        $idB = (int) $this->postJson('/api/farmer/harvest-listings', [
            'crop_season_id' => $this->seasonB->id,
            'expected_quantity_kg' => 3500,
            'expected_harvest_date' => '2027-02-16',
            'packaging_spec' => 'Thùng 20kg',
        ])->assertStatus(201)->json('data.id');

        Sanctum::actingAs($this->farmerC);
        $idC = (int) $this->postJson('/api/farmer/harvest-listings', [
            'crop_season_id' => $this->seasonC->id,
            'expected_quantity_kg' => 1500,
            'expected_harvest_date' => '2027-02-18',
            'packaging_spec' => 'Sọt 25kg',
        ])->assertStatus(201)->json('data.id');

        Sanctum::actingAs($this->admin);
        $this->postJson("/api/admin/harvest-listings/{$idB}/approve")->assertStatus(200);
        $this->postJson("/api/admin/harvest-listings/{$idC}/approve")->assertStatus(200);

        // Option A: While is_stats_public = false (default), Buyer discovers all 3 approved listings,
        //           but Public Map stats MUST suppress province 82 until farmers consent!
        Sanctum::actingAs($this->buyer);
        $this->getJson('/api/buyer/approved-supplies')
            ->assertStatus(200)
            ->assertJsonCount(3, 'data');

        $this->getJson('/api/public/map/stats')
            ->assertStatus(200)
            ->assertJsonCount(0, 'data.provinces');

        // Enabling area/season is_stats_public discloses area_stats & season_stats ONLY — listings remain hidden until listing-level consent is enabled
        foreach ([$this->seasonA, $this->seasonB, $this->seasonC] as $season) {
            ProductionArea::where('id', $season->production_area_id)->update(['is_stats_public' => true]);
            $season->is_stats_public = true;
            $season->save();
        }

        $this->getJson('/api/public/map/stats')
            ->assertStatus(200)
            ->assertJsonPath('data.provinces.0.area_stats.disclosed', true)
            ->assertJsonPath('data.provinces.0.season_stats.disclosed', true)
            ->assertJsonPath('data.provinces.0.published_supply_stats.disclosed', false);

        // Once all 3 listings explicitly enable is_public_map_consented = true, Public Map discloses supply stats with zero exact GPS leakage
        HarvestListing::whereIn('id', [$idA, $idB, $idC])->update(['is_public_map_consented' => true]);

        $mapRes = $this->getJson('/api/public/map/stats')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data.provinces')
            ->assertJsonPath('data.provinces.0.province_code', '82')
            ->assertJsonPath('data.provinces.0.published_supply_stats.disclosed', true)
            ->assertJsonPath('data.provinces.0.published_supply_stats.approved_listings_count', 3)
            ->assertJsonPath('data.provinces.0.published_supply_stats.published_available_quantity_kg', '7000.00')
            ->assertJsonPath('data.provinces.0.area_stats.disclosed', true)
            ->assertJsonPath('data.provinces.0.season_stats.disclosed', true);

        // Verify zero private exact GPS leaked in public map response
        $this->assertStringNotContainsString('10.3512345', (string) json_encode($mapRes->json()));
    }
}
