<?php

namespace Tests\Feature;

use App\Models\BuyerDemand;
use App\Models\CropSeason;
use App\Models\FarmerReminder;
use App\Models\HarvestListing;
use App\Models\PortalNotification;
use App\Models\ProcurementAgreement;
use App\Models\ProductionArea;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PortalNotificationsApiTest extends TestCase
{
    use RefreshDatabase;

    private User $farmer;
    private User $buyer;
    private User $admin;
    private ProductionArea $area;
    private CropSeason $season;

    protected function setUp(): void
    {
        parent::setUp();

        DB::table('administrative_units')->insert([
            ['code' => '82', 'name' => 'Tỉnh Đồng Tháp', 'level' => 'PROVINCE', 'parent_code' => null],
            ['code' => '28405', 'name' => 'Xã Mỹ Đức Tây', 'level' => 'COMMUNE', 'parent_code' => '82'],
        ]);

        $this->farmer = User::create([
            'phone' => '0988111001',
            'password' => Hash::make('secret123'),
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Nhà vườn Bảy Út',
            'status' => 'ACTIVE',
        ]);

        $this->buyer = User::create([
            'phone' => '0988111002',
            'password' => Hash::make('secret123'),
            'role' => 'BUYER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Thương nhân Nam Bộ',
            'status' => 'ACTIVE',
        ]);

        $this->admin = User::create([
            'phone' => '0988111003',
            'password' => Hash::make('secret123'),
            'role' => 'ADMIN',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Quản trị MEKAGREEN',
            'status' => 'ACTIVE',
        ]);

        $this->area = new ProductionArea([
            'name' => 'Vườn Xoài Hòa Lộc',
            'commune_code' => '28405',
            'area_value' => 1.5,
            'area_unit' => 'ha',
            'status' => 'ACTIVE',
        ]);
        $this->area->farmer_id = $this->farmer->id;
        $this->area->save();

        $this->season = CropSeason::create([
            'production_area_id' => $this->area->id,
            'season_name' => 'Vụ Xoài Tết 2027',
            'crop_name' => 'Xoài',
            'variety' => 'Cát Hòa Lộc',
            'category' => 'FRUIT',
            'start_date' => now()->subMonths(2)->toDateString(),
            'expected_harvest_start' => now()->addMonths(2)->toDateString(),
            'expected_harvest_end' => now()->addMonths(3)->toDateString(),
            'expected_yield_kg' => 3000,
            'status' => CropSeason::STATUS_ACTIVE,
        ]);
    }

    public function test_unauthenticated_user_cannot_access_notifications(): void
    {
        $this->getJson('/api/notifications')->assertUnauthorized();
        $this->getJson('/api/notifications/unread-count')->assertUnauthorized();
        $this->patchJson('/api/notifications/read-all')->assertUnauthorized();
    }

    public function test_listing_and_demand_submission_and_moderation_trigger_persisted_notifications(): void
    {
        // 1. Farmer creates harvest listing -> Admin gets ADMIN_LISTING_PENDING
        Sanctum::actingAs($this->farmer);
        $createListingRes = $this->postJson('/api/farmer/harvest-listings', [
            'crop_season_id' => $this->season->id,
            'expected_quantity_kg' => 2000,
            'expected_harvest_date' => now()->addDays(20)->toDateString(),
            'harvest_window_days' => 7,
            'packaging_spec' => 'Thùng 20kg',
            'reference_price' => '45.000 đ/kg',
        ])->assertCreated();
        $listingId = (int) $createListingRes->json('data.id');

        Sanctum::actingAs($this->admin);
        $adminNotifs = $this->getJson('/api/notifications')->assertOk();
        $this->assertSame(1, $adminNotifs->json('unread_count'));
        $this->assertSame('ADMIN_LISTING_PENDING', $adminNotifs->json('data.0.type'));
        $this->assertSame('/admin/moderation?tab=listings&status=PENDING', $adminNotifs->json('data.0.action_url'));

        // 2. Admin approves listing -> Farmer gets LISTING_APPROVED
        $this->postJson("/api/admin/harvest-listings/{$listingId}/approve", [
            'reason' => 'Đủ thông tin nguồn cung',
        ])->assertOk();

        Sanctum::actingAs($this->farmer);
        $farmerNotifs = $this->getJson('/api/notifications')->assertOk();
        $this->assertSame(1, $farmerNotifs->json('unread_count'));
        $this->assertSame('LISTING_APPROVED', $farmerNotifs->json('data.0.type'));
        $this->assertSame('/farmer/output-support?tab=listings', $farmerNotifs->json('data.0.action_url'));

        // 3. Buyer creates demand -> Admin gets ADMIN_DEMAND_PENDING
        Sanctum::actingAs($this->buyer);
        $createDemandRes = $this->postJson('/api/buyer/demands', [
            'title' => 'Cần mua Xoài Cát Hòa Lộc',
            'crop_name' => 'Xoài',
            'variety' => 'Cát Hòa Lộc',
            'category' => 'FRUIT',
            'required_quantity_kg' => 1500,
            'province_code' => '82',
            'needed_from_date' => now()->addDays(10)->toDateString(),
            'needed_to_date' => now()->addDays(40)->toDateString(),
            'pickup_method' => BuyerDemand::PICKUP_AT_FARM,
        ])->assertCreated();
        $demandId = (int) $createDemandRes->json('data.id');

        Sanctum::actingAs($this->admin);
        $adminNotifs2 = $this->getJson('/api/notifications')->assertOk();
        $this->assertSame(2, $adminNotifs2->json('unread_count'));
        $this->assertSame('ADMIN_DEMAND_PENDING', $adminNotifs2->json('data.0.type'));

        // 4. Admin rejects demand -> Buyer gets DEMAND_REJECTED
        $this->postJson("/api/admin/buyer-demands/{$demandId}/reject", [
            'reason' => 'Cần bổ sung quy cách đóng gói',
        ])->assertOk();

        Sanctum::actingAs($this->buyer);
        $buyerNotifs = $this->getJson('/api/notifications')->assertOk();
        $this->assertSame(1, $buyerNotifs->json('unread_count'));
        $this->assertSame('DEMAND_REJECTED', $buyerNotifs->json('data.0.type'));
        $this->assertSame('/buyer/demands', $buyerNotifs->json('data.0.action_url'));
    }

    public function test_proposal_and_agreement_lifecycle_and_read_isolation(): void
    {
        $listing = new HarvestListing([
            'code' => 'HL-NOTIF-001',
            'crop_season_id' => $this->season->id,
            'expected_quantity_kg' => 2000,
            'expected_harvest_date' => now()->addDays(10)->toDateString(),
            'harvest_window_days' => 5,
            'packaging_spec' => 'Giỏ nhựa',
            'reference_price' => '40.000 đ/kg',
            'trace_code' => 'TRC-NOTIF-001',
        ]);
        $listing->farmer_id = $this->farmer->id;
        $listing->moderation_status = HarvestListing::MODERATION_APPROVED;
        $listing->published_at = now();
        $listing->status = HarvestListing::STATUS_AVAILABLE;
        $listing->save();

        // Buyer submits proposal -> Farmer gets PROPOSAL_RECEIVED
        Sanctum::actingAs($this->buyer);
        $propRes = $this->postJson('/api/buyer/proposals', [
            'listing_id' => $listing->id,
            'proposed_quantity_kg' => 1000,
            'proposed_price' => '42.000 đ/kg',
            'pickup_date' => now()->addDays(5)->toDateString(),
            'pickup_method' => 'AT_FARM',
            'note' => 'Thu mua tại vườn',
        ])->assertCreated();
        $proposalId = (int) $propRes->json('data.id');

        Sanctum::actingAs($this->farmer);
        $farmerList = $this->getJson('/api/notifications')->assertOk();
        $this->assertSame('PROPOSAL_RECEIVED', $farmerList->json('data.0.type'));
        $farmerNotifId = (int) $farmerList->json('data.0.id');

        // Ownership isolation: Buyer cannot mark Farmer's notification as read
        Sanctum::actingAs($this->buyer);
        $this->patchJson("/api/notifications/{$farmerNotifId}/read")->assertNotFound();

        // Farmer accepts proposal -> Buyer gets PROPOSAL_ACCEPTED
        Sanctum::actingAs($this->farmer);
        $acceptRes = $this->postJson("/api/farmer/proposals/{$proposalId}/accept")->assertOk();
        $agreementId = (int) $acceptRes->json('agreement.id');

        // Buyer confirms agreement -> Farmer gets AGREEMENT_CONFIRMED
        Sanctum::actingAs($this->buyer);
        $buyerAfterAccept = $this->getJson('/api/notifications')->assertOk();
        $types = collect($buyerAfterAccept->json('data'))->pluck('type')->all();
        $this->assertContains('PROPOSAL_ACCEPTED', $types);
        $this->assertContains('BUYER_PICKUP_REMINDER', $types); // pickup_date is +5 days (within 7 days)

        $this->postJson("/api/agreements/{$agreementId}/confirm")->assertOk();

        Sanctum::actingAs($this->farmer);
        $farmerAfterConfirm = $this->getJson('/api/notifications')->assertOk();
        $this->assertSame('AGREEMENT_CONFIRMED', $farmerAfterConfirm->json('data.0.type'));

        // Mark single as read + mark all as read
        $this->patchJson("/api/notifications/{$farmerNotifId}/read")
            ->assertOk()
            ->assertJsonPath('data.is_read', true);

        $this->patchJson('/api/notifications/read-all')
            ->assertOk()
            ->assertJsonPath('unread_count', 0);

        $this->getJson('/api/notifications/unread-count')
            ->assertOk()
            ->assertJsonPath('unread_count', 0);
    }

    public function test_farmer_due_reminder_syncs_once_and_preserves_read_state_across_polls(): void
    {
        FarmerReminder::create([
            'farmer_id' => $this->farmer->id,
            'production_area_id' => $this->area->id,
            'crop_season_id' => $this->season->id,
            'title' => 'Tưới nước & kiểm tra độ ẩm đất',
            'reminder_type' => FarmerReminder::TYPE_WATERING,
            'due_date' => now()->toDateString(),
            'status' => FarmerReminder::STATUS_PENDING,
        ]);

        Sanctum::actingAs($this->farmer);
        $first = $this->getJson('/api/notifications')->assertOk();
        $this->assertSame(1, $first->json('unread_count'));
        $this->assertSame('FARMER_CARE_REMINDER', $first->json('data.0.type'));
        $notifId = (int) $first->json('data.0.id');

        // Second poll does NOT duplicate
        $second = $this->getJson('/api/notifications')->assertOk();
        $this->assertSame(1, $second->json('meta.total'));

        // Mark as read -> subsequent poll keeps unread_count = 0 (persisted in MySQL)
        $this->patchJson("/api/notifications/{$notifId}/read")->assertOk();
        $third = $this->getJson('/api/notifications')->assertOk();
        $this->assertSame(0, $third->json('unread_count'));
        $this->assertSame(1, PortalNotification::query()->forUser($this->farmer->id)->count());
    }

    public function test_suspended_user_is_blocked_and_agreement_completion_notifies_counterparty(): void
    {
        // Suspended account must receive 403
        $suspended = User::create([
            'phone' => '0988111099',
            'password' => Hash::make('secret123'),
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Tài khoản bị khóa',
            'status' => 'SUSPENDED',
        ]);
        Sanctum::actingAs($suspended);
        $this->getJson('/api/notifications')->assertForbidden();
        // First request revokes suspended session, so re-act to test /unread-count also returns 403
        Sanctum::actingAs($suspended);
        $this->getJson('/api/notifications/unread-count')->assertForbidden();

        // Full dual confirm -> complete notifies counterparty
        $listing = new HarvestListing([
            'code' => 'HL-NOTIF-002',
            'crop_season_id' => $this->season->id,
            'expected_quantity_kg' => 2000,
            'expected_harvest_date' => now()->addDays(12)->toDateString(),
            'harvest_window_days' => 5,
            'packaging_spec' => 'Giỏ nhựa',
            'reference_price' => '40.000 đ/kg',
            'trace_code' => 'TRC-NOTIF-002',
        ]);
        $listing->farmer_id = $this->farmer->id;
        $listing->moderation_status = HarvestListing::MODERATION_APPROVED;
        $listing->published_at = now();
        $listing->status = HarvestListing::STATUS_AVAILABLE;
        $listing->save();

        Sanctum::actingAs($this->buyer);
        $proposalId = (int) $this->postJson('/api/buyer/proposals', [
            'listing_id' => $listing->id,
            'proposed_quantity_kg' => 800,
            'proposed_price' => '41.000 đ/kg',
            'pickup_date' => now()->addDays(10)->toDateString(),
            'pickup_method' => 'AT_FARM',
        ])->assertCreated()->json('data.id');

        Sanctum::actingAs($this->farmer);
        $agreementId = (int) $this->postJson("/api/farmer/proposals/{$proposalId}/accept")
            ->assertOk()
            ->json('agreement.id');

        // Both parties confirm -> then Farmer marks completed -> Buyer gets AGREEMENT_COMPLETED
        $this->postJson("/api/agreements/{$agreementId}/confirm")->assertOk();
        Sanctum::actingAs($this->buyer);
        $this->postJson("/api/agreements/{$agreementId}/confirm")->assertOk();

        Sanctum::actingAs($this->farmer);
        $this->postJson("/api/agreements/{$agreementId}/complete")->assertOk();

        Sanctum::actingAs($this->buyer);
        $buyerNotifs = $this->getJson('/api/notifications')->assertOk();
        $this->assertSame('AGREEMENT_COMPLETED', $buyerNotifs->json('data.0.type'));
        $this->assertSame("/buyer/agreements?agreement_id={$agreementId}", $buyerNotifs->json('data.0.action_url'));
    }
}
