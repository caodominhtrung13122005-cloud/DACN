<?php

namespace Tests\Feature;

use App\Models\ContactAccessLog;
use App\Models\CropSeason;
use App\Models\HarvestListing;
use App\Models\ProcurementAgreement;
use App\Models\ProductionArea;
use App\Models\PurchaseProposal;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ConnectionCoreTest extends TestCase
{
    private User $farmerA;
    private User $farmerB;
    private User $buyer1;
    private User $buyer2;
    private User $buyer3;
    private User $admin;

    private ProductionArea $areaA;
    private CropSeason $seasonA;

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
            'phone' => '0911000001',
            'password' => Hash::make('secret123'),
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Nguyễn Văn Nông A',
            'status' => 'ACTIVE',
        ]);
        $this->farmerB = User::create([
            'phone' => '0911000002',
            'password' => Hash::make('secret123'),
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Trần Văn Nông B',
            'status' => 'ACTIVE',
        ]);
        $this->buyer1 = User::create([
            'phone' => '0922000001',
            'email' => 'buyer1@mekagreen.test',
            'password' => Hash::make('secret123'),
            'role' => 'BUYER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Lê Thương Nhân 1',
            'status' => 'ACTIVE',
        ]);
        $this->buyer2 = User::create([
            'phone' => '0922000002',
            'email' => 'buyer2@mekagreen.test',
            'password' => Hash::make('secret123'),
            'role' => 'BUYER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Phạm Thương Nhân 2',
            'status' => 'ACTIVE',
        ]);
        $this->buyer3 = User::create([
            'phone' => '0922000003',
            'password' => Hash::make('secret123'),
            'role' => 'BUYER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Đỗ Thương Nhân 3',
            'status' => 'ACTIVE',
        ]);
        $this->admin = User::create([
            'phone' => '0999000001',
            'password' => Hash::make('secret123'),
            'role' => 'ADMIN',
            'account_type' => null,
            'full_name' => 'Quản trị viên Test',
            'status' => 'ACTIVE',
        ]);

        DB::table('farmer_profiles')->insert([
            'user_id' => $this->farmerA->id,
            'farm_name' => 'Vườn Xoài Hòa Lộc A',
            'contact_person' => 'Chú Ba Nông',
            'phone_contact' => '0911888999',
            'zalo_phone' => '0911777666',
            'facebook_url' => 'https://facebook.com/vuonxoaia',
            'commune_code' => '28405',
            'address_detail' => 'Ấp 2, Xã Mỹ Đức Tây',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        DB::table('buyer_profiles')->insert([
            [
                'user_id' => $this->buyer1->id,
                'company_name' => 'Công ty Thu Mua Mekong 1',
                'buyer_type' => 'PURCHASING_COMPANY',
                'commune_code' => '28405',
                'address_detail' => '123 Quốc lộ 1A',
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'user_id' => $this->buyer2->id,
                'company_name' => 'Vựa Trái Cây Nam Bộ 2',
                'buyer_type' => 'WHOLESALER',
                'commune_code' => '28405',
                'address_detail' => '456 Đường Tỉnh 848',
                'created_at' => now(),
                'updated_at' => now(),
            ],
        ]);

        $this->areaA = ProductionArea::create([
            'farmer_id' => $this->farmerA->id,
            'commune_code' => '28405',
            'name' => 'Vườn Xoài Bí Mật GPS',
            'area_value' => 3.00,
            'area_unit' => 'ha',
            'exact_latitude' => 10.3512345,
            'exact_longitude' => 105.9123456,
            'is_gps_public' => false,
            'is_stats_public' => false,
            'farming_standard' => 'VietGAP',
            'status' => 'ACTIVE',
        ]);

        $this->seasonA = CropSeason::create([
            'production_area_id' => $this->areaA->id,
            'season_name' => 'Vụ Xoài Xuân 2027',
            'crop_name' => 'Xoài',
            'variety' => 'Cát Hòa Lộc',
            'category' => 'FRUIT',
            'expected_yield_kg' => '12000.00',
            'start_date' => '2026-11-01',
            'expected_harvest_start' => '2027-02-10',
            'expected_harvest_end' => '2027-03-05',
            'status' => CropSeason::STATUS_ACTIVE,
            'is_stats_public' => false,
        ]);
    }

    private function createApprovedListing(string $expectedQty = '5000.00'): HarvestListing
    {
        Sanctum::actingAs($this->farmerA);
        $listingId = (int) $this->postJson('/api/farmer/harvest-listings', [
            'crop_season_id' => $this->seasonA->id,
            'expected_quantity_kg' => $expectedQty,
            'expected_harvest_date' => '2027-02-20',
            'harvest_window_days' => 5,
            'packaging_spec' => 'Thùng carton 18kg lót xốp',
            'reference_price' => '45.000 đ/kg',
        ])->assertStatus(201)->json('data.id');

        Sanctum::actingAs($this->admin);
        $this->postJson("/api/admin/harvest-listings/{$listingId}/approve")
            ->assertStatus(200);

        return HarvestListing::findOrFail($listingId);
    }

    public function test_buyer_can_submit_and_withdraw_proposal_with_strict_listing_eligibility(): void
    {
        // Create unapproved PENDING listing
        Sanctum::actingAs($this->farmerA);
        $pendingListingId = (int) $this->postJson('/api/farmer/harvest-listings', [
            'crop_season_id' => $this->seasonA->id,
            'expected_quantity_kg' => 3000,
            'expected_harvest_date' => '2027-02-15',
            'packaging_spec' => 'Sọt nhựa 20kg',
        ])->assertStatus(201)->json('data.id');

        // Buyer CANNOT submit proposal on PENDING listing
        Sanctum::actingAs($this->buyer1);
        $this->postJson('/api/buyer/proposals', [
            'listing_id' => $pendingListingId,
            'proposed_quantity_kg' => 1000,
            'proposed_price' => '42.000 đ/kg',
            'pickup_date' => '2027-02-16',
            'pickup_method' => 'AT_FARM',
        ])->assertStatus(422);

        // Approve listing
        $listing = $this->createApprovedListing('5000.00');

        // Client cannot pass privileged fields
        Sanctum::actingAs($this->buyer1);
        $this->postJson('/api/buyer/proposals', [
            'listing_id' => $listing->id,
            'proposed_quantity_kg' => 1000,
            'proposed_price' => '45.000 đ/kg',
            'pickup_date' => '2027-02-21',
            'pickup_method' => 'AT_FARM',
            'buyer_id' => $this->buyer2->id,
            'farmer_id' => $this->farmerB->id,
            'status' => 'ACCEPTED',
        ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['buyer_id', 'farmer_id', 'status']);

        // Cannot propose more than available quantity
        $this->postJson('/api/buyer/proposals', [
            'listing_id' => $listing->id,
            'proposed_quantity_kg' => 5000.01,
            'proposed_price' => '45.000 đ/kg',
            'pickup_date' => '2027-02-21',
            'pickup_method' => 'AT_FARM',
        ])->assertStatus(422);

        // Valid proposal creates PENDING without holding reserve
        $createRes = $this->postJson('/api/buyer/proposals', [
            'listing_id' => $listing->id,
            'proposed_quantity_kg' => 2000.50,
            'proposed_price' => '46.000 đ/kg tại vườn',
            'pickup_date' => '2027-02-21',
            'pickup_method' => 'AT_FARM',
            'note' => 'Nhận xe tải 5 tấn buổi sáng.',
        ])
            ->assertStatus(201)
            ->assertJsonPath('data.status', 'PENDING')
            ->assertJsonPath('data.proposed_quantity_kg', '2000.50')
            ->assertJsonPath('data.buyer_id', $this->buyer1->id)
            ->assertJsonPath('data.farmer_id', $this->farmerA->id);

        $proposalId = (int) $createRes->json('data.id');
        $listing->refresh();
        $this->assertEquals('0.00', $listing->reserved_quantity_kg);
        $this->assertEquals('0.00', $listing->committed_quantity_kg);
        $this->assertEquals('5000.00', $listing->available_quantity_kg);

        // Buyer lists own proposals
        $this->getJson('/api/buyer/proposals?status=PENDING')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $proposalId);

        // Buyer withdraws PENDING proposal
        $this->postJson("/api/buyer/proposals/{$proposalId}/withdraw", [
            'reason' => 'Thay đổi lịch thu mua.',
        ])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'WITHDRAWN')
            ->assertJsonPath('data.decision_reason', 'Thay đổi lịch thu mua.');

        // Idempotency: withdrawing again returns 409 Conflict
        $this->postJson("/api/buyer/proposals/{$proposalId}/withdraw")->assertStatus(409);

        // Farmer cannot accept or reject a WITHDRAWN proposal
        Sanctum::actingAs($this->farmerA);
        $this->postJson("/api/farmer/proposals/{$proposalId}/accept")->assertStatus(409);
        $this->postJson("/api/farmer/proposals/{$proposalId}/reject", ['reason' => 'Không còn hàng'])
            ->assertStatus(409);

        // Quantities remain untouched
        $listing->refresh();
        $this->assertEquals('0.00', $listing->reserved_quantity_kg);
        $this->assertEquals('0.00', $listing->committed_quantity_kg);
        $this->assertEquals('5000.00', $listing->available_quantity_kg);
    }

    public function test_farmer_accept_reserves_quantity_without_auto_confirming_and_reject_requires_reason(): void
    {
        $listing = $this->createApprovedListing('5000.00');

        Sanctum::actingAs($this->buyer1);
        $proposalA = (int) $this->postJson('/api/buyer/proposals', [
            'listing_id' => $listing->id,
            'proposed_quantity_kg' => 1500,
            'proposed_price' => '40.000 đ/kg',
            'pickup_date' => '2027-02-21',
            'pickup_method' => 'AT_FARM',
        ])->assertStatus(201)->json('data.id');

        Sanctum::actingAs($this->buyer2);
        $proposalB = (int) $this->postJson('/api/buyer/proposals', [
            'listing_id' => $listing->id,
            'proposed_quantity_kg' => 5000,
            'proposed_price' => '46.000 đ/kg',
            'pickup_date' => '2027-02-22',
            'pickup_method' => 'AT_COLLECTION_POINT',
        ])->assertStatus(201)->json('data.id');

        Sanctum::actingAs($this->farmerA);

        // Reject requires reason
        $this->postJson("/api/farmer/proposals/{$proposalA}/reject", [])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['reason']);

        // Reject proposal A
        $this->postJson("/api/farmer/proposals/{$proposalA}/reject", [
            'reason' => 'Giá đề xuất chưa phù hợp chi phí thu hoạch.',
        ])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'REJECTED')
            ->assertJsonPath('data.decision_reason', 'Giá đề xuất chưa phù hợp chi phí thu hoạch.');

        // Duplicate reject or accept on REJECTED returns 409
        $this->postJson("/api/farmer/proposals/{$proposalA}/reject", ['reason' => 'Lặp lại'])->assertStatus(409);
        $this->postJson("/api/farmer/proposals/{$proposalA}/accept")->assertStatus(409);

        // Accept proposal B (full 5000 kg -> soft-reserved only, NOT committed, NOT FULLY_COMMITTED, NO auto-confirm!)
        $acceptRes = $this->postJson("/api/farmer/proposals/{$proposalB}/accept")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'ACCEPTED')
            ->assertJsonPath('agreement.status', 'PENDING_CONFIRMATION')
            ->assertJsonPath('agreement.agreed_quantity_kg', '5000.00')
            ->assertJsonPath('agreement.farmer_confirmed_at', null)
            ->assertJsonPath('agreement.buyer_confirmed_at', null)
            ->assertJsonPath('agreement.confirmed_at', null)
            ->assertJsonPath('agreement.can_access_contact', false);

        $this->assertNotEmpty($acceptRes->json('agreement.code'));

        // Verify listing quantity accounting & BR-053 (status remains AVAILABLE while only reserved)
        $listing->refresh();
        $this->assertEquals('5000.00', $listing->reserved_quantity_kg);
        $this->assertEquals('0.00', $listing->committed_quantity_kg);
        $this->assertEquals('0.00', $listing->available_quantity_kg);
        $this->assertEquals(HarvestListing::STATUS_AVAILABLE, $listing->status);

        // Duplicate accept returns 409 Conflict (does not double-reserve or duplicate agreement)
        $this->postJson("/api/farmer/proposals/{$proposalB}/accept")->assertStatus(409);
        $this->assertSame(1, ProcurementAgreement::where('proposal_id', $proposalB)->count());

        // PO-003: Cannot CLOSE or CANCEL listing while PENDING_CONFIRMATION agreement exists
        $this->patchJson("/api/farmer/harvest-listings/{$listing->id}/status", ['status' => 'CLOSED'])
            ->assertStatus(422);
        $this->patchJson("/api/farmer/harvest-listings/{$listing->id}/status", ['status' => 'CANCELLED'])
            ->assertStatus(422);
    }

    public function test_dual_party_confirmation_moves_reserved_to_committed_updates_status_and_expires_ineligible_proposals(): void
    {
        $listing = $this->createApprovedListing('5000.00');

        // 3 competing proposals: P1=3000, P2=2500 (will expire once 3000 confirmed), P3=2000 (stays eligible)
        Sanctum::actingAs($this->buyer1);
        $p1 = (int) $this->postJson('/api/buyer/proposals', [
            'listing_id' => $listing->id,
            'proposed_quantity_kg' => 3000,
            'proposed_price' => '45.000 đ/kg',
            'pickup_date' => '2027-02-21',
            'pickup_method' => 'AT_FARM',
        ])->assertStatus(201)->json('data.id');

        Sanctum::actingAs($this->buyer2);
        $p2 = (int) $this->postJson('/api/buyer/proposals', [
            'listing_id' => $listing->id,
            'proposed_quantity_kg' => 2500,
            'proposed_price' => '44.000 đ/kg',
            'pickup_date' => '2027-02-22',
            'pickup_method' => 'AT_FARM',
        ])->assertStatus(201)->json('data.id');

        Sanctum::actingAs($this->buyer3);
        $p3 = (int) $this->postJson('/api/buyer/proposals', [
            'listing_id' => $listing->id,
            'proposed_quantity_kg' => 2000,
            'proposed_price' => '45.500 đ/kg',
            'pickup_date' => '2027-02-23',
            'pickup_method' => 'AT_COLLECTION_POINT',
        ])->assertStatus(201)->json('data.id');

        // Farmer accepts P1 -> 3000 reserved
        Sanctum::actingAs($this->farmerA);
        $agreement1Id = (int) $this->postJson("/api/farmer/proposals/{$p1}/accept")
            ->assertStatus(200)
            ->json('agreement.id');

        // First-party confirmation (Farmer) -> STILL PENDING_CONFIRMATION, STILL reserved (NOT committed!)
        $firstConfirm = $this->postJson("/api/agreements/{$agreement1Id}/confirm")
            ->assertStatus(200)
            ->assertJsonPath('fully_confirmed', false)
            ->assertJsonPath('data.status', 'PENDING_CONFIRMATION')
            ->assertJsonPath('data.buyer_confirmed_at', null)
            ->assertJsonPath('data.confirmed_at', null)
            ->assertJsonPath('data.can_access_contact', false);
        $this->assertNotNull($firstConfirm->json('data.farmer_confirmed_at'));

        $listing->refresh();
        $this->assertEquals('3000.00', $listing->reserved_quantity_kg);
        $this->assertEquals('0.00', $listing->committed_quantity_kg);
        $this->assertEquals('2000.00', $listing->available_quantity_kg);

        // Same party cannot confirm twice
        $this->postJson("/api/agreements/{$agreement1Id}/confirm")->assertStatus(409);

        // Contact access MUST remain blocked before second party confirms
        $this->postJson("/api/agreements/{$agreement1Id}/contact-access")->assertStatus(403);
        Sanctum::actingAs($this->buyer1);
        $this->postJson("/api/agreements/{$agreement1Id}/contact-access")->assertStatus(403);
        $this->assertSame(0, ContactAccessLog::count());

        // Second-party confirmation (Buyer 1) -> transitions to CONFIRMED, moves 3000 reserved -> committed!
        $secondConfirm = $this->postJson("/api/agreements/{$agreement1Id}/confirm")
            ->assertStatus(200)
            ->assertJsonPath('fully_confirmed', true)
            ->assertJsonPath('expired_proposals_count', 1)
            ->assertJsonPath('data.status', 'CONFIRMED')
            ->assertJsonPath('data.can_access_contact', true);
        $this->assertNotNull($secondConfirm->json('data.farmer_confirmed_at'));
        $this->assertNotNull($secondConfirm->json('data.buyer_confirmed_at'));
        $this->assertNotNull($secondConfirm->json('data.confirmed_at'));

        // Listing accounting & PARTIALLY_COMMITTED
        $listing->refresh();
        $this->assertEquals('0.00', $listing->reserved_quantity_kg);
        $this->assertEquals('3000.00', $listing->committed_quantity_kg);
        $this->assertEquals('2000.00', $listing->available_quantity_kg);
        $this->assertEquals(HarvestListing::STATUS_PARTIALLY_COMMITTED, $listing->status);

        // BR-043a: P2 (2500 > 2000) is permanently EXPIRED; P3 (2000 <= 2000) stays PENDING!
        $this->assertEquals(PurchaseProposal::STATUS_EXPIRED, PurchaseProposal::findOrFail($p2)->status);
        $this->assertEquals(PurchaseProposal::STATUS_PENDING, PurchaseProposal::findOrFail($p3)->status);

        // Duplicate confirm returns 409
        $this->postJson("/api/agreements/{$agreement1Id}/confirm")->assertStatus(409);

        // Accept and dual-confirm P3 (remaining 2000 kg) -> listing reaches FULLY_COMMITTED!
        Sanctum::actingAs($this->farmerA);
        $agreement3Id = (int) $this->postJson("/api/farmer/proposals/{$p3}/accept")
            ->assertStatus(200)
            ->json('agreement.id');
        $this->postJson("/api/agreements/{$agreement3Id}/confirm")->assertStatus(200);

        Sanctum::actingAs($this->buyer3);
        $this->postJson("/api/agreements/{$agreement3Id}/confirm")
            ->assertStatus(200)
            ->assertJsonPath('fully_confirmed', true)
            ->assertJsonPath('data.status', 'CONFIRMED');

        $listing->refresh();
        $this->assertEquals('0.00', $listing->reserved_quantity_kg);
        $this->assertEquals('5000.00', $listing->committed_quantity_kg);
        $this->assertEquals('0.00', $listing->available_quantity_kg);
        $this->assertEquals(HarvestListing::STATUS_FULLY_COMMITTED, $listing->status);
    }

    public function test_cancel_pending_agreement_refunds_reserve_once_and_completed_agreement_never_refunds(): void
    {
        $listing = $this->createApprovedListing('5000.00');

        // Scenario A: Cancel PENDING_CONFIRMATION agreement AFTER Farmer already confirmed
        Sanctum::actingAs($this->buyer1);
        $p1 = (int) $this->postJson('/api/buyer/proposals', [
            'listing_id' => $listing->id,
            'proposed_quantity_kg' => 2000,
            'proposed_price' => '45.000 đ/kg',
            'pickup_date' => '2027-02-21',
            'pickup_method' => 'AT_FARM',
        ])->assertStatus(201)->json('data.id');

        Sanctum::actingAs($this->farmerA);
        $a1 = (int) $this->postJson("/api/farmer/proposals/{$p1}/accept")
            ->assertStatus(200)
            ->json('agreement.id');

        // Farmer confirms first
        $farmerConfirmedAt = $this->postJson("/api/agreements/{$a1}/confirm")
            ->assertStatus(200)
            ->json('data.farmer_confirmed_at');
        $this->assertNotNull($farmerConfirmedAt);

        // Cannot complete while still PENDING_CONFIRMATION
        $this->postJson("/api/agreements/{$a1}/complete")->assertStatus(409);

        // Cancel requires reason
        Sanctum::actingAs($this->buyer1);
        $this->postJson("/api/agreements/{$a1}/cancel", [])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['cancellation_reason']);

        // Buyer cancels before confirming -> refunds 2000 reserved ONCE, preserves farmer_confirmed_at!
        $cancelRes = $this->postJson("/api/agreements/{$a1}/cancel", [
            'cancellation_reason' => 'Không sắp xếp được xe lạnh đúng ngày.',
            'cancellation_note' => 'Sẽ liên hệ lại ở đợt sau.',
        ])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'CANCELLED')
            ->assertJsonPath('data.cancelled_by', 'BUYER')
            ->assertJsonPath('data.cancelled_by_user_id', $this->buyer1->id)
            ->assertJsonPath('data.farmer_confirmed_at', $farmerConfirmedAt)
            ->assertJsonPath('data.buyer_confirmed_at', null);
        $this->assertNotNull($cancelRes->json('data.cancelled_at'));

        $listing->refresh();
        $this->assertEquals('0.00', $listing->reserved_quantity_kg);
        $this->assertEquals('0.00', $listing->committed_quantity_kg);
        $this->assertEquals('5000.00', $listing->available_quantity_kg);
        $this->assertEquals(HarvestListing::STATUS_AVAILABLE, $listing->status);

        // Idempotency: cancel/confirm/complete on CANCELLED all return 409 Conflict
        $this->postJson("/api/agreements/{$a1}/cancel", ['cancellation_reason' => 'Hủy lần 2'])->assertStatus(409);
        $this->postJson("/api/agreements/{$a1}/confirm")->assertStatus(409);
        $this->postJson("/api/agreements/{$a1}/complete")->assertStatus(409);

        // Scenario B: Dual-confirmed -> CONFIRMED cannot be cancelled -> COMPLETED keeps committed_quantity_kg!
        Sanctum::actingAs($this->buyer2);
        $p2 = (int) $this->postJson('/api/buyer/proposals', [
            'listing_id' => $listing->id,
            'proposed_quantity_kg' => 3000,
            'proposed_price' => '47.000 đ/kg',
            'pickup_date' => '2027-02-22',
            'pickup_method' => 'AT_FARM',
        ])->assertStatus(201)->json('data.id');

        Sanctum::actingAs($this->farmerA);
        $a2 = (int) $this->postJson("/api/farmer/proposals/{$p2}/accept")
            ->assertStatus(200)
            ->json('agreement.id');
        $this->postJson("/api/agreements/{$a2}/confirm")->assertStatus(200);

        Sanctum::actingAs($this->buyer2);
        $this->postJson("/api/agreements/{$a2}/confirm")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'CONFIRMED');

        // Cannot cancel a CONFIRMED agreement
        $this->postJson("/api/agreements/{$a2}/cancel", ['cancellation_reason' => 'Đổi ý sau xác nhận'])
            ->assertStatus(409);

        // Dual-party completion: Farmer alone keeps CONFIRMED; once Buyer also confirms -> COMPLETED (committed_quantity_kg stays 3000.00!)
        Sanctum::actingAs($this->farmerA);
        $partialCompleteRes = $this->postJson("/api/agreements/{$a2}/complete")
            ->assertStatus(200)
            ->assertJsonPath('fully_completed', false)
            ->assertJsonPath('data.status', 'CONFIRMED')
            ->assertJsonPath('data.can_access_contact', true);
        $this->assertNotNull($partialCompleteRes->json('data.farmer_completed_at'));
        $this->assertNull($partialCompleteRes->json('data.buyer_completed_at'));

        // Same party cannot confirm completion twice
        $this->postJson("/api/agreements/{$a2}/complete")->assertStatus(409);

        // Second party (Buyer) confirms completion -> transitions to COMPLETED
        Sanctum::actingAs($this->buyer2);
        $completeRes = $this->postJson("/api/agreements/{$a2}/complete")
            ->assertStatus(200)
            ->assertJsonPath('fully_completed', true)
            ->assertJsonPath('data.status', 'COMPLETED')
            ->assertJsonPath('data.completed_by_user_id', $this->buyer2->id)
            ->assertJsonPath('data.can_access_contact', true);
        $this->assertNotNull($completeRes->json('data.farmer_completed_at'));
        $this->assertNotNull($completeRes->json('data.buyer_completed_at'));
        $this->assertNotNull($completeRes->json('data.completed_at'));

        $listing->refresh();
        $this->assertEquals('0.00', $listing->reserved_quantity_kg);
        $this->assertEquals('3000.00', $listing->committed_quantity_kg);
        $this->assertEquals('2000.00', $listing->available_quantity_kg);
        $this->assertEquals(HarvestListing::STATUS_PARTIALLY_COMMITTED, $listing->status);

        // Cannot cancel, confirm, or re-complete a COMPLETED agreement (committed NEVER refunded!)
        $this->postJson("/api/agreements/{$a2}/cancel", ['cancellation_reason' => 'Thử hủy sau hoàn tất'])->assertStatus(409);
        $this->postJson("/api/agreements/{$a2}/confirm")->assertStatus(409);
        $this->postJson("/api/agreements/{$a2}/complete")->assertStatus(409);

        $listing->refresh();
        $this->assertEquals('3000.00', $listing->committed_quantity_kg);
        $this->assertEquals('2000.00', $listing->available_quantity_kg);
    }

    public function test_competing_proposals_cannot_oversell_available_quantity_and_recover_after_cancel(): void
    {
        $listing = $this->createApprovedListing('4000.00');

        // Buyer 1 proposes 2500 kg, Buyer 2 proposes 2000 kg (sum 4500 > 4000, both valid while PENDING)
        Sanctum::actingAs($this->buyer1);
        $p1 = (int) $this->postJson('/api/buyer/proposals', [
            'listing_id' => $listing->id,
            'proposed_quantity_kg' => 2500,
            'proposed_price' => '45.000 đ/kg',
            'pickup_date' => '2027-02-21',
            'pickup_method' => 'AT_FARM',
        ])->assertStatus(201)->json('data.id');

        Sanctum::actingAs($this->buyer2);
        $p2 = (int) $this->postJson('/api/buyer/proposals', [
            'listing_id' => $listing->id,
            'proposed_quantity_kg' => 2000,
            'proposed_price' => '46.000 đ/kg',
            'pickup_date' => '2027-02-22',
            'pickup_method' => 'AT_FARM',
        ])->assertStatus(201)->json('data.id');

        // Farmer accepts P1 -> 2500 reserved, 1500 available
        Sanctum::actingAs($this->farmerA);
        $a1 = (int) $this->postJson("/api/farmer/proposals/{$p1}/accept")
            ->assertStatus(200)
            ->json('agreement.id');

        // Attempting to accept P2 (2000 > 1500 available) MUST fail with 409 Conflict without overselling!
        $this->postJson("/api/farmer/proposals/{$p2}/accept")->assertStatus(409);

        // BR-043a: P2 stays PENDING (temporary shortage due to reserve), flagged as temporarily_blocked_by_reserve
        $this->getJson("/api/farmer/proposals/{$p2}")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'PENDING')
            ->assertJsonPath('data.can_accept_now', false)
            ->assertJsonPath('data.temporarily_blocked_by_reserve', true);

        $listing->refresh();
        $this->assertEquals('2500.00', $listing->reserved_quantity_kg);
        $this->assertEquals('1500.00', $listing->available_quantity_kg);

        // Cancel Agreement 1 -> releases 2500 reserved -> P2 immediately becomes acceptable!
        $this->postJson("/api/agreements/{$a1}/cancel", [
            'cancellation_reason' => 'Hai bên không thống nhất giờ bốc hàng.',
        ])->assertStatus(200);

        $this->getJson("/api/farmer/proposals/{$p2}")
            ->assertStatus(200)
            ->assertJsonPath('data.can_accept_now', true)
            ->assertJsonPath('data.temporarily_blocked_by_reserve', false);

        $this->postJson("/api/farmer/proposals/{$p2}/accept")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'ACCEPTED')
            ->assertJsonPath('agreement.agreed_quantity_kg', '2000.00');

        $listing->refresh();
        $this->assertEquals('2000.00', $listing->reserved_quantity_kg);
        $this->assertEquals('2000.00', $listing->available_quantity_kg);

        // DB CHECK constraint chk_agreement_completed_state rejects invalid COMPLETED row without completed_at
        $this->expectException(QueryException::class);
        DB::table('procurement_agreements')
            ->where('proposal_id', $p2)
            ->update(['status' => 'COMPLETED']);
    }

    public function test_idor_cross_role_authorization_privacy_contact_gating_and_audit_logs(): void
    {
        // Guest blocked before any authentication
        $this->getJson('/api/buyer/proposals')->assertStatus(401);
        $this->getJson('/api/farmer/proposals')->assertStatus(401);
        $this->getJson('/api/agreements/1')->assertStatus(401);

        $listing = $this->createApprovedListing('5000.00');

        // Cross-role blocked
        Sanctum::actingAs($this->farmerA);
        $this->getJson('/api/buyer/proposals')->assertStatus(403);
        $this->postJson('/api/buyer/proposals', [
            'listing_id' => $listing->id,
            'proposed_quantity_kg' => 500,
            'proposed_price' => '45.000 đ/kg',
            'pickup_date' => '2027-02-21',
            'pickup_method' => 'AT_FARM',
        ])->assertStatus(403);

        Sanctum::actingAs($this->buyer1);
        $this->getJson('/api/farmer/proposals')->assertStatus(403);

        // Buyer 1 submits proposal
        $proposalRes = $this->postJson('/api/buyer/proposals', [
            'listing_id' => $listing->id,
            'proposed_quantity_kg' => 1200,
            'proposed_price' => '46.000 đ/kg',
            'pickup_date' => '2027-02-21',
            'pickup_method' => 'AT_FARM',
        ])->assertStatus(201);
        $proposalId = (int) $proposalRes->json('data.id');

        // Verify ZERO private GPS, private season expected_yield_kg, or contact info leaked in proposal JSON
        $proposalJson = (string) json_encode($proposalRes->json());
        $this->assertStringNotContainsString('10.3512345', $proposalJson);
        $this->assertStringNotContainsString('105.9123456', $proposalJson);
        $this->assertStringNotContainsString('0911888999', $proposalJson);
        $this->assertStringNotContainsString('0911777666', $proposalJson);
        $this->assertStringNotContainsString('vuonxoaia', $proposalJson);
        $this->assertStringNotContainsString('0922000001', $proposalJson);
        $this->assertStringNotContainsString('12000.00', $proposalJson);

        // IDOR: Buyer 2 cannot view or withdraw Buyer 1's proposal
        Sanctum::actingAs($this->buyer2);
        $this->getJson("/api/buyer/proposals/{$proposalId}")->assertStatus(403);
        $this->postJson("/api/buyer/proposals/{$proposalId}/withdraw")->assertStatus(403);
        $this->getJson('/api/buyer/proposals')->assertStatus(200)->assertJsonCount(0, 'data');

        // IDOR: Farmer B cannot view, accept, or reject Farmer A's proposal
        Sanctum::actingAs($this->farmerB);
        $this->getJson("/api/farmer/proposals/{$proposalId}")->assertStatus(403);
        $this->postJson("/api/farmer/proposals/{$proposalId}/accept")->assertStatus(403);
        $this->postJson("/api/farmer/proposals/{$proposalId}/reject", ['reason' => 'Không phải của tôi'])->assertStatus(403);
        $this->getJson('/api/farmer/proposals')->assertStatus(200)->assertJsonCount(0, 'data');

        // Farmer A accepts -> creates PENDING_CONFIRMATION agreement
        Sanctum::actingAs($this->farmerA);
        $agreementId = (int) $this->postJson("/api/farmer/proposals/{$proposalId}/accept")
            ->assertStatus(200)
            ->json('agreement.id');

        // IDOR: Outsiders (Farmer B, Buyer 2, Admin) cannot view, confirm, cancel, complete, or access contact on Agreement
        foreach ([$this->farmerB, $this->buyer2, $this->admin] as $outsider) {
            Sanctum::actingAs($outsider);
            $this->getJson("/api/agreements/{$agreementId}")->assertStatus(403);
            $this->postJson("/api/agreements/{$agreementId}/confirm")->assertStatus(403);
            $this->postJson("/api/agreements/{$agreementId}/cancel", ['cancellation_reason' => 'Thử IDOR'])->assertStatus(403);
            $this->postJson("/api/agreements/{$agreementId}/complete")->assertStatus(403);
            $this->postJson("/api/agreements/{$agreementId}/contact-access")->assertStatus(403);
            $this->getJson("/api/agreements/{$agreementId}/contact-access-logs")->assertStatus(403);
        }

        // Verify agreement show response NEVER embeds contact info or private GPS
        Sanctum::actingAs($this->buyer1);
        $agShowJson = (string) json_encode($this->getJson("/api/agreements/{$agreementId}")->assertStatus(200)->json());
        $this->assertStringNotContainsString('10.3512345', $agShowJson);
        $this->assertStringNotContainsString('0911888999', $agShowJson);
        $this->assertStringNotContainsString('0911777666', $agShowJson);
        $this->assertStringNotContainsString('vuonxoaia', $agShowJson);

        // Dual confirm by Farmer A and Buyer 1
        Sanctum::actingAs($this->farmerA);
        $this->postJson("/api/agreements/{$agreementId}/confirm")->assertStatus(200);
        Sanctum::actingAs($this->buyer1);
        $this->postJson("/api/agreements/{$agreementId}/confirm")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'CONFIRMED');

        // Buyer 1 unlocks ZALO specifically -> logs 1 ZALO row
        $zaloRes = $this->postJson("/api/agreements/{$agreementId}/contact-access", [
            'contact_type' => 'ZALO',
        ])
            ->assertStatus(200)
            ->assertJsonPath('data.counterparty_role', 'FARMER')
            ->assertJsonPath('data.contact.zalo_phone', '0911777666')
            ->assertJsonPath('data.contact.phone', null)
            ->assertJsonPath('data.logged_channels', ['ZALO']);
        $this->assertStringNotContainsString('10.3512345', (string) json_encode($zaloRes->json()));

        // Buyer 1 unlocks ALL channels -> logs PHONE, ZALO, FACEBOOK (3 rows)
        $this->postJson("/api/agreements/{$agreementId}/contact-access")
            ->assertStatus(200)
            ->assertJsonPath('data.contact.phone', '0911888999')
            ->assertJsonPath('data.contact.zalo_phone', '0911777666')
            ->assertJsonPath('data.contact.facebook_url', 'https://facebook.com/vuonxoaia')
            ->assertJsonPath('data.logged_channels', ['PHONE', 'ZALO', 'FACEBOOK']);

        // Farmer A unlocks Buyer 1's contact -> logs PHONE (1 row), returns phone & email
        Sanctum::actingAs($this->farmerA);
        $this->postJson("/api/agreements/{$agreementId}/contact-access")
            ->assertStatus(200)
            ->assertJsonPath('data.counterparty_role', 'BUYER')
            ->assertJsonPath('data.contact.phone', '0922000001')
            ->assertJsonPath('data.contact.email', 'buyer1@mekagreen.test')
            ->assertJsonPath('data.logged_channels', ['PHONE']);

        // Requesting unavailable channel (ZALO on Buyer) returns 422 without logging fake entry
        $this->postJson("/api/agreements/{$agreementId}/contact-access", ['contact_type' => 'ZALO'])
            ->assertStatus(422);

        // Verify exact audit log count = 1 + 3 + 1 = 5
        $this->assertSame(5, ContactAccessLog::where('harvest_listing_id', $listing->id)->count());
        $this->getJson("/api/agreements/{$agreementId}/contact-access-logs")
            ->assertStatus(200)
            ->assertJsonCount(5, 'data');

        // After COMPLETED, contact access remains permitted and logged
        $this->postJson("/api/agreements/{$agreementId}/complete")->assertStatus(200);
        Sanctum::actingAs($this->buyer1);
        $this->postJson("/api/agreements/{$agreementId}/contact-access", ['contact_type' => 'PHONE'])
            ->assertStatus(200)
            ->assertJsonPath('data.contact.phone', '0911888999');
        $this->assertSame(6, ContactAccessLog::where('harvest_listing_id', $listing->id)->count());

        // If counterparty (Farmer A) is SUSPENDED, Buyer 1 can no longer unlock contact (403)
        DB::table('users')->where('id', $this->farmerA->id)->update(['status' => 'SUSPENDED']);
        $this->postJson("/api/agreements/{$agreementId}/contact-access", ['contact_type' => 'PHONE'])
            ->assertStatus(403);
    }

    public function test_closing_listing_expires_remaining_pending_proposals(): void
    {
        $listing = $this->createApprovedListing('3000.00');

        Sanctum::actingAs($this->buyer1);
        $p1 = (int) $this->postJson('/api/buyer/proposals', [
            'listing_id' => $listing->id,
            'proposed_quantity_kg' => 1000,
            'proposed_price' => '45.000 đ/kg',
            'pickup_date' => '2027-02-21',
            'pickup_method' => 'AT_FARM',
        ])->assertStatus(201)->json('data.id');

        // Farmer closes listing (no pending agreements exist) -> P1 is automatically EXPIRED
        Sanctum::actingAs($this->farmerA);
        $this->patchJson("/api/farmer/harvest-listings/{$listing->id}/status", [
            'status' => 'CLOSED',
        ])->assertStatus(200);

        $freshProposal = PurchaseProposal::findOrFail($p1);
        $this->assertEquals(PurchaseProposal::STATUS_EXPIRED, $freshProposal->status);
        $this->assertNotNull($freshProposal->responded_at);
        $this->assertNotEmpty($freshProposal->expired_reason);
    }

    public function test_row_lock_reloads_fresh_state_on_confirm_vs_cancel_and_concurrent_accept_races(): void
    {
        $listing = $this->createApprovedListing('4000.00');

        Sanctum::actingAs($this->buyer1);
        $p1Id = (int) $this->postJson('/api/buyer/proposals', [
            'listing_id' => $listing->id,
            'proposed_quantity_kg' => 2500,
            'proposed_price' => '45.000 đ/kg',
            'pickup_date' => '2027-02-21',
            'pickup_method' => 'AT_FARM',
        ])->assertStatus(201)->json('data.id');

        Sanctum::actingAs($this->buyer2);
        $p2Id = (int) $this->postJson('/api/buyer/proposals', [
            'listing_id' => $listing->id,
            'proposed_quantity_kg' => 2500,
            'proposed_price' => '45.000 đ/kg',
            'pickup_date' => '2027-02-22',
            'pickup_method' => 'AT_FARM',
        ])->assertStatus(201)->json('data.id');

        // Load both proposals BEFORE either is accepted (stale in-memory snapshots)
        $staleP1 = PurchaseProposal::findOrFail($p1Id);
        $staleP2 = PurchaseProposal::findOrFail($p2Id);

        $proposalService = app(\App\Services\PurchaseProposalService::class);
        $agreementService = app(\App\Services\ProcurementAgreementService::class);

        // 1. Concurrent accept race: P1 wins lock -> stale P2 must see locked listing reserve and throw 409 conflict
        $accepted = $proposalService->acceptForFarmer($staleP1, $this->farmerA);
        $agreement1 = $accepted['agreement'];

        try {
            $proposalService->acceptForFarmer($staleP2, $this->farmerA);
            $this->fail('Expected StateConflictException on competing accept.');
        } catch (\App\Exceptions\StateConflictException $e) {
            $this->assertNotEmpty($e->getMessage());
        }

        // Verify listing never oversold
        $listing->refresh();
        $this->assertEquals('2500.00', $listing->reserved_quantity_kg);
        $this->assertEquals('1500.00', $listing->available_quantity_kg);

        // 2. Confirm-vs-Cancel race: load stale PENDING_CONFIRMATION snapshots for both actors
        $staleForFarmer = ProcurementAgreement::findOrFail($agreement1->id);
        $staleForBuyer = ProcurementAgreement::findOrFail($agreement1->id);

        // Farmer wins lock and cancels first
        $agreementService->cancelForParty($staleForFarmer, $this->farmerA, 'Hủy trước khi thương nhân xác nhận.');

        // Buyer arrives with stale PENDING_CONFIRMATION instance -> lockForUpdate MUST reject with StateConflictException
        try {
            $agreementService->confirmForParty($staleForBuyer, $this->buyer1);
            $this->fail('Expected StateConflictException when confirming an already cancelled agreement.');
        } catch (\App\Exceptions\StateConflictException $e) {
            $this->assertStringContainsString('đã bị hủy', $e->getMessage());
        }

        $listing->refresh();
        $this->assertEquals('0.00', $listing->reserved_quantity_kg);
        $this->assertEquals('0.00', $listing->committed_quantity_kg);
        $this->assertEquals('4000.00', $listing->available_quantity_kg);

        // 3. Cancel-vs-Confirm race: P2 accepted, Farmer confirms, then Buyer confirms -> stale cancel MUST fail
        $accepted2 = $proposalService->acceptForFarmer($staleP2->fresh(), $this->farmerA);
        $agreement2 = $accepted2['agreement'];
        $agreementService->confirmForParty($agreement2, $this->farmerA);

        $staleForCancel = ProcurementAgreement::findOrFail($agreement2->id);
        $agreementService->confirmForParty($agreement2->fresh(), $this->buyer2); // wins lock -> CONFIRMED

        try {
            $agreementService->cancelForParty($staleForCancel, $this->farmerA, 'Thử hủy khi bên kia vừa xác nhận xong.');
            $this->fail('Expected StateConflictException when cancelling a newly CONFIRMED agreement.');
        } catch (\App\Exceptions\StateConflictException $e) {
            $this->assertStringContainsString('đã được hai bên xác nhận', $e->getMessage());
        }

        $listing->refresh();
        $this->assertEquals('0.00', $listing->reserved_quantity_kg);
        $this->assertEquals('2500.00', $listing->committed_quantity_kg);
        $this->assertEquals('1500.00', $listing->available_quantity_kg);
    }

    public function test_stage3a_guards_duplicate_proposals_admin_reject_contact_log_privacy_and_distinct_farmers(): void
    {
        // Create 2 approved listings for the SAME Farmer A in Dong Thap (code 82)
        $listing1 = $this->createApprovedListing('3000.00');
        $listing2 = $this->createApprovedListing('2000.00');

        // 1. Buyer supply-map-summary must report distinct contributing_farmers_count = 1 (NOT approved_listings_count = 2)
        Sanctum::actingAs($this->buyer1);
        $mapRes = $this->getJson('/api/buyer/supply-map-summary')
            ->assertStatus(200)
            ->assertJsonPath('data.summary.total_contributing_farmers_count', 1)
            ->assertJsonPath('data.summary.total_approved_listings_count', 2);

        $dongThap = collect($mapRes->json('data.provinces'))->firstWhere('province_code', '82');
        $this->assertNotNull($dongThap);
        $this->assertSame(1, $dongThap['contributing_farmers_count']);
        $this->assertSame(2, $dongThap['approved_listings_count']);

        // 2. Duplicate PENDING proposal by same Buyer on same listing is blocked with 409
        $p1Id = (int) $this->postJson('/api/buyer/proposals', [
            'listing_id' => $listing1->id,
            'proposed_quantity_kg' => 1000,
            'proposed_price' => '45.000 đ/kg',
            'pickup_date' => '2027-03-11',
            'pickup_method' => 'AT_FARM',
        ])->assertStatus(201)->json('data.id');

        $this->postJson('/api/buyer/proposals', [
            'listing_id' => $listing1->id,
            'proposed_quantity_kg' => 500,
            'proposed_price' => '44.000 đ/kg',
            'pickup_date' => '2027-03-12',
            'pickup_method' => 'AT_FARM',
        ])->assertStatus(409);

        // After withdrawing P1, Buyer 1 can submit again (201)
        $this->postJson("/api/buyer/proposals/{$p1Id}/withdraw", [
            'reason' => 'Điều chỉnh lại sản lượng dự kiến.',
        ])->assertStatus(200);

        $p2Id = (int) $this->postJson('/api/buyer/proposals', [
            'listing_id' => $listing1->id,
            'proposed_quantity_kg' => 1200,
            'proposed_price' => '46.000 đ/kg',
            'pickup_date' => '2027-03-11',
            'pickup_method' => 'AT_FARM',
        ])->assertStatus(201)->json('data.id');

        // 3. Farmer accepts P2 -> PENDING_CONFIRMATION agreement created
        Sanctum::actingAs($this->farmerA);
        $agreementId = (int) $this->postJson("/api/farmer/proposals/{$p2Id}/accept")
            ->assertStatus(200)
            ->json('agreement.id');

        // Contact-access-logs MUST be blocked (403) before dual confirmation
        $this->getJson("/api/agreements/{$agreementId}/contact-access-logs")->assertStatus(403);

        // 4. Admin CANNOT reject listing1 while it has an active agreement / reserved quantity (409), MUST use hide (200)
        Sanctum::actingAs($this->admin);
        $this->postJson("/api/admin/harvest-listings/{$listing1->id}/reject", [
            'reason' => 'Thử từ chối khi đang có thỏa thuận chờ xác nhận.',
        ])->assertStatus(409);

        // Hide still works cleanly (200) without wiping agreement or reserved quantities
        $this->postJson("/api/admin/harvest-listings/{$listing1->id}/hide", [
            'reason' => 'Tạm ẩn để kiểm tra thông tin bổ sung.',
        ])->assertStatus(200);
        $this->postJson("/api/admin/harvest-listings/{$listing1->id}/restore", [
            'note' => 'Khôi phục sau kiểm tra.',
        ])->assertStatus(200);

        // 5. Dual confirm -> unlock contact -> contact-access-logs returns 200 WITHOUT ip_address exposed
        Sanctum::actingAs($this->farmerA);
        $this->postJson("/api/agreements/{$agreementId}/confirm")->assertStatus(200);
        Sanctum::actingAs($this->buyer1);
        $this->postJson("/api/agreements/{$agreementId}/confirm")->assertStatus(200);
        $this->postJson("/api/agreements/{$agreementId}/contact-access", ['contact_type' => 'PHONE'])->assertStatus(200);

        $logsRes = $this->getJson("/api/agreements/{$agreementId}/contact-access-logs")
            ->assertStatus(200)
            ->assertJsonCount(1, 'data');
        $this->assertArrayNotHasKey('ip_address', $logsRes->json('data.0'));
        // Confirm IP is still persisted internally in MySQL for audit
        $this->assertNotNull(ContactAccessLog::where('harvest_listing_id', $listing1->id)->first()?->ip_address);
    }
}
