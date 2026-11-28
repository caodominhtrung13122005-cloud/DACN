<?php

namespace Tests\Feature;

use App\Models\BuyerDemand;
use App\Models\CropSeason;
use App\Models\HarvestListing;
use App\Models\ModerationLog;
use App\Models\ProductionArea;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminPortalApiTest extends TestCase
{
    private User $farmer;
    private User $buyer;
    private User $admin;
    private User $otherAdmin;

    private ProductionArea $area;
    private CropSeason $season;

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
        DB::table('personal_access_tokens')->delete();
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

        $this->farmer = User::create([
            'phone' => '0911777001',
            'password' => Hash::make('secret123'),
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Nguyễn Văn Nông AdminQA',
            'status' => 'ACTIVE',
        ]);
        $this->buyer = User::create([
            'phone' => '0922777001',
            'email' => 'buyer.adminqa@mekagreen.test',
            'password' => Hash::make('secret123'),
            'role' => 'BUYER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Lê Thương Nhân AdminQA',
            'status' => 'ACTIVE',
        ]);
        $this->admin = User::create([
            'phone' => '0999777001',
            'password' => Hash::make('secret123'),
            'role' => 'ADMIN',
            'account_type' => null,
            'full_name' => 'Quản trị viên Chính',
            'status' => 'ACTIVE',
        ]);
        $this->otherAdmin = User::create([
            'phone' => '0999777002',
            'password' => Hash::make('secret123'),
            'role' => 'ADMIN',
            'account_type' => null,
            'full_name' => 'Quản trị viên Thứ Hai',
            'status' => 'ACTIVE',
        ]);

        DB::table('farmer_profiles')->insert([
            'user_id' => $this->farmer->id,
            'farm_name' => 'Vườn Xoài AdminQA',
            'contact_person' => 'Chú Ba QA',
            'phone_contact' => '0911888111',
            'zalo_phone' => '0911777222',
            'facebook_url' => 'https://facebook.com/vuonadminqa',
            'commune_code' => '28405',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        DB::table('buyer_profiles')->insert([
            'user_id' => $this->buyer->id,
            'company_name' => 'Công ty Thu Mua AdminQA',
            'buyer_type' => 'PURCHASING_COMPANY',
            'commune_code' => '28405',
            'address_detail' => '100 QL1A',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $this->area = ProductionArea::create([
            'farmer_id' => $this->farmer->id,
            'commune_code' => '28405',
            'name' => 'Vườn Xoài Bí Mật',
            'area_value' => 2.50,
            'area_unit' => 'ha',
            'exact_latitude' => 10.3512345,
            'exact_longitude' => 105.9123456,
            'is_gps_public' => false,
            'farming_standard' => 'VietGAP',
            'status' => 'ACTIVE',
        ]);

        $this->season = CropSeason::create([
            'production_area_id' => $this->area->id,
            'season_name' => 'Vụ Xoài Xuân 2027',
            'crop_name' => 'Xoài',
            'variety' => 'Cát Hòa Lộc',
            'category' => 'fruit',
            'expected_yield_kg' => '8000.00',
            'start_date' => '2026-11-01',
            'expected_harvest_start' => '2027-02-10',
            'expected_harvest_end' => '2027-03-05',
            'status' => CropSeason::STATUS_ACTIVE,
        ]);
    }

    public function test_non_admins_are_strictly_blocked_from_all_admin_p0_endpoints(): void
    {
        $endpoints = [
            ['GET', '/api/admin/dashboard'],
            ['GET', '/api/admin/users'],
            ['GET', "/api/admin/users/{$this->buyer->id}"],
            ['POST', "/api/admin/users/{$this->buyer->id}/suspend"],
            ['POST', "/api/admin/users/{$this->buyer->id}/activate"],
            ['GET', '/api/admin/proposals'],
            ['GET', '/api/admin/agreements'],
            ['GET', '/api/admin/moderation-logs'],
        ];

        // Guest -> 401
        foreach ($endpoints as [$method, $uri]) {
            $this->json($method, $uri)->assertStatus(401);
        }

        // Farmer & Buyer -> 403
        foreach ([$this->farmer, $this->buyer] as $actor) {
            Sanctum::actingAs($actor);
            foreach ($endpoints as [$method, $uri]) {
                $this->json($method, $uri)->assertStatus(403);
            }
        }
    }

    public function test_admin_user_suspend_and_activate_revokes_tokens_hides_public_demands_and_writes_audit_logs(): void
    {
        // Buyer creates and Admin approves a BuyerDemand
        Sanctum::actingAs($this->buyer);
        $demandId = (int) $this->postJson('/api/buyer/demands', [
            'title' => 'Cần mua Xoài Cát Hòa Lộc',
            'crop_name' => 'Xoài',
            'category' => 'fruit',
            'required_quantity_kg' => 2500,
            'province_code' => '82',
            'needed_from_date' => '2027-02-01',
            'needed_to_date' => '2027-03-10',
            'pickup_method' => 'AT_FARM',
        ])->assertStatus(201)->json('data.id');

        Sanctum::actingAs($this->admin);
        $this->postJson("/api/admin/buyer-demands/{$demandId}/approve")->assertStatus(200);

        // Issue a real Sanctum token for Buyer before suspension
        $buyerToken = $this->buyer->createToken('buyer-device')->plainTextToken;

        // Farmer currently sees Buyer's approved demand
        Sanctum::actingAs($this->farmer);
        $this->getJson('/api/farmer/buyer-demands')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data');

        // Admin lists users & verifies Farmer + Buyer appear without private GPS/zalo/facebook
        Sanctum::actingAs($this->admin);
        $listRes = $this->getJson('/api/admin/users?role=ALL')
            ->assertStatus(200)
            ->assertJsonCount(2, 'data');
        $listJson = (string) json_encode($listRes->json());
        $this->assertStringNotContainsString('10.3512345', $listJson);
        $this->assertStringNotContainsString('0911777222', $listJson);
        $this->assertStringNotContainsString('vuonadminqa', $listJson);

        // Admin cannot suspend self (422) or another Admin (403)
        $this->postJson("/api/admin/users/{$this->admin->id}/suspend", ['reason' => 'Tự khóa'])
            ->assertStatus(422);
        $this->postJson("/api/admin/users/{$this->otherAdmin->id}/suspend", ['reason' => 'Khóa admin khác'])
            ->assertStatus(403);

        // Suspend requires mandatory reason
        $this->postJson("/api/admin/users/{$this->buyer->id}/suspend", [])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['reason']);

        // Admin suspends Buyer -> token revoked, audit log written
        $this->postJson("/api/admin/users/{$this->buyer->id}/suspend", [
            'reason' => 'Vi phạm quy định thông tin thu mua.',
        ])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'SUSPENDED');

        $this->assertDatabaseMissing('personal_access_tokens', [
            'tokenable_type' => User::class,
            'tokenable_id' => $this->buyer->id,
        ]);
        $this->assertDatabaseHas('moderation_logs', [
            'admin_id' => $this->admin->id,
            'target_type' => ModerationLog::TARGET_USER,
            'target_id' => $this->buyer->id,
            'action' => ModerationLog::ACTION_SUSPEND_USER,
        ]);

        // Duplicate suspend returns 409
        $this->postJson("/api/admin/users/{$this->buyer->id}/suspend", ['reason' => 'Lặp lại'])
            ->assertStatus(409);

        // Revoked Buyer token is rejected (401) and suspended Buyer actingAs is blocked (403)
        $this->app->make('auth')->forgetGuards();
        $this->withToken($buyerToken)->getJson('/api/buyer/dashboard')->assertStatus(401);
        Sanctum::actingAs($this->buyer->fresh());
        $this->getJson('/api/buyer/dashboard')->assertStatus(403);

        // Buyer's approved demand is automatically hidden from Farmers while Buyer is SUSPENDED!
        Sanctum::actingAs($this->farmer);
        $this->getJson('/api/farmer/buyer-demands')
            ->assertStatus(200)
            ->assertJsonCount(0, 'data');

        // Admin reactivates Buyer -> restores ACTIVE status, writes RESTORE log, restores public visibility!
        Sanctum::actingAs($this->admin);
        $this->postJson("/api/admin/users/{$this->buyer->id}/activate", [
            'reason' => 'Đã xác minh và khắc phục thông tin.',
        ])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'ACTIVE');

        $this->assertDatabaseHas('moderation_logs', [
            'admin_id' => $this->admin->id,
            'target_type' => ModerationLog::TARGET_USER,
            'target_id' => $this->buyer->id,
            'action' => ModerationLog::ACTION_RESTORE,
        ]);

        // Account detail shows both SUSPEND_USER & RESTORE in moderation_history
        $this->getJson("/api/admin/users/{$this->buyer->id}")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'ACTIVE')
            ->assertJsonCount(2, 'moderation_history');

        // Farmer sees Buyer's approved demand again & Buyer can access dashboard
        Sanctum::actingAs($this->farmer);
        $this->getJson('/api/farmer/buyer-demands')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data');

        Sanctum::actingAs($this->buyer->fresh());
        $this->getJson('/api/buyer/dashboard')->assertStatus(200);
    }

    public function test_admin_hide_restore_content_and_read_only_dashboard_and_connection_monitoring(): void
    {
        // Farmer creates listing -> Admin approves -> hides -> restores
        Sanctum::actingAs($this->farmer);
        $listingId = (int) $this->postJson('/api/farmer/harvest-listings', [
            'crop_season_id' => $this->season->id,
            'expected_quantity_kg' => 4000,
            'expected_harvest_date' => '2027-02-20',
            'packaging_spec' => 'Thùng 18kg',
            'reference_price' => '45.000 đ/kg',
        ])->assertStatus(201)->json('data.id');

        Sanctum::actingAs($this->admin);
        $this->postJson("/api/admin/harvest-listings/{$listingId}/approve")->assertStatus(200);

        // Hide requires reason and preserves business status AVAILABLE (BR-002)
        $this->postJson("/api/admin/harvest-listings/{$listingId}/hide", [])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['reason']);

        $this->postJson("/api/admin/harvest-listings/{$listingId}/hide", [
            'reason' => 'Tạm ẩn để rà soát tiêu chuẩn đóng gói.',
        ])
            ->assertStatus(200)
            ->assertJsonPath('listing.moderation_status', 'HIDDEN')
            ->assertJsonPath('listing.status', 'AVAILABLE');

        // Hidden listing is invisible to Buyer
        Sanctum::actingAs($this->buyer);
        $this->getJson('/api/buyer/approved-supplies')
            ->assertStatus(200)
            ->assertJsonCount(0, 'data');

        // Admin restores listing -> becomes visible to Buyer again
        Sanctum::actingAs($this->admin);
        $this->postJson("/api/admin/harvest-listings/{$listingId}/restore", [
            'reason' => 'Đã xác minh đủ điều kiện công bố lại.',
        ])
            ->assertStatus(200)
            ->assertJsonPath('listing.moderation_status', 'APPROVED')
            ->assertJsonPath('listing.status', 'AVAILABLE');

        // Buyer submits proposal -> Farmer accepts -> Both confirm
        Sanctum::actingAs($this->buyer);
        $proposalId = (int) $this->postJson('/api/buyer/proposals', [
            'listing_id' => $listingId,
            'proposed_quantity_kg' => 1500,
            'proposed_price' => '46.000 đ/kg',
            'pickup_date' => '2027-02-21',
            'pickup_method' => 'AT_FARM',
        ])->assertStatus(201)->json('data.id');

        Sanctum::actingAs($this->farmer);
        $agId = (int) $this->postJson("/api/farmer/proposals/{$proposalId}/accept")
            ->assertStatus(200)
            ->json('agreement.id');
        $this->postJson("/api/agreements/{$agId}/confirm")->assertStatus(200);

        Sanctum::actingAs($this->buyer);
        $this->postJson("/api/agreements/{$agId}/confirm")->assertStatus(200);

        // Admin Dashboard & Read-only Connection Monitoring verify real stats & ZERO private GPS/contact leak
        Sanctum::actingAs($this->admin);
        $this->getJson('/api/admin/dashboard')
            ->assertStatus(200)
            ->assertJsonPath('data.accounts.farmers_total', 1)
            ->assertJsonPath('data.accounts.buyers_total', 1)
            ->assertJsonPath('data.moderation.approved_listings', 1)
            ->assertJsonPath('data.connections.proposals_accepted', 1)
            ->assertJsonPath('data.connections.agreements_confirmed', 1)
            ->assertJsonPath('data.connections.total_committed_quantity_kg', '1500.00');

        $propMon = $this->getJson('/api/admin/proposals')->assertStatus(200)->assertJsonCount(1, 'data');
        $agMon = $this->getJson('/api/admin/agreements')->assertStatus(200)->assertJsonCount(1, 'data');
        $monJson = (string) json_encode([$propMon->json(), $agMon->json()]);
        $this->assertStringNotContainsString('10.3512345', $monJson);
        $this->assertStringNotContainsString('0911888111', $monJson);
        $this->assertStringNotContainsString('0911777222', $monJson);

        // Admin moderation-logs endpoint returns audit entries (APPROVE_LISTING, HIDE, RESTORE)
        $this->getJson('/api/admin/moderation-logs?target_type=HARVEST_LISTING')
            ->assertStatus(200)
            ->assertJsonPath('meta.total', 3);

        // Admin CANNOT mutate Farmer-Buyer agreement (403)
        $this->postJson("/api/agreements/{$agId}/cancel", ['cancellation_reason' => 'Thử can thiệp'])->assertStatus(403);
        $this->postJson("/api/agreements/{$agId}/complete")->assertStatus(403);
        $this->postJson("/api/agreements/{$agId}/contact-access")->assertStatus(403);
    }
}
