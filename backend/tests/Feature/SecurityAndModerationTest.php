<?php

namespace Tests\Feature;

use App\Models\HarvestListing;
use App\Models\ModerationLog;
use App\Models\User;
use App\Services\HarvestListingModerationService;
use Database\Seeders\AdminSeeder;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use InvalidArgumentException;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class SecurityAndModerationTest extends TestCase
{
    private string $provinceCode;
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
    private array $createdProposalIds = [];
    /** @var array<int, int> */
    private array $createdAgreementIds = [];
    /** @var array<int, int> */
    private array $createdModerationLogIds = [];

    private int $sequence = 0;

    protected function setUp(): void
    {
        parent::setUp();

        $province = DB::table('administrative_units')->where('level', 'PROVINCE')->value('code');
        $commune = DB::table('administrative_units')->where('level', 'COMMUNE')->value('code');

        if (! $province) {
            DB::table('administrative_units')->insert([
                'code' => 'T99',
                'name' => 'Tỉnh Test',
                'level' => 'PROVINCE',
                'parent_code' => null,
            ]);
            $province = 'T99';
            $this->createdAdminUnitCodes[] = 'T99';
        }

        if (! $commune) {
            DB::table('administrative_units')->insert([
                'code' => 'T99001',
                'name' => 'Xã Test',
                'level' => 'COMMUNE',
                'parent_code' => $province,
            ]);
            $commune = 'T99001';
            $this->createdAdminUnitCodes[] = 'T99001';
        }

        $this->provinceCode = $province;
        $this->communeCode = $commune;
    }

    protected function tearDown(): void
    {
        if ($this->createdModerationLogIds !== []) {
            DB::table('moderation_logs')->whereIn('id', $this->createdModerationLogIds)->delete();
        }
        if ($this->createdListingIds !== []) {
            DB::table('moderation_logs')
                ->where('target_type', 'HARVEST_LISTING')
                ->whereIn('target_id', $this->createdListingIds)
                ->delete();
        }
        if ($this->createdAgreementIds !== []) {
            DB::table('procurement_agreements')->whereIn('id', $this->createdAgreementIds)->delete();
        }
        if ($this->createdProposalIds !== []) {
            DB::table('procurement_agreements')->whereIn('proposal_id', $this->createdProposalIds)->delete();
            DB::table('purchase_proposals')->whereIn('id', $this->createdProposalIds)->delete();
        }
        if ($this->createdListingIds !== []) {
            DB::table('purchase_proposals')->whereIn('listing_id', $this->createdListingIds)->delete();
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
        if ($this->createdUserIds !== []) {
            DB::table('personal_access_tokens')
                ->where('tokenable_type', User::class)
                ->whereIn('tokenable_id', $this->createdUserIds)
                ->delete();
            DB::table('moderation_logs')->whereIn('admin_id', $this->createdUserIds)->delete();
            DB::table('farmer_profiles')->whereIn('user_id', $this->createdUserIds)->delete();
            DB::table('buyer_profiles')->whereIn('user_id', $this->createdUserIds)->delete();
            DB::table('users')->whereIn('id', $this->createdUserIds)->delete();
        }
        if ($this->createdAdminUnitCodes !== []) {
            foreach (array_reverse($this->createdAdminUnitCodes) as $code) {
                DB::table('administrative_units')->where('code', $code)->delete();
            }
        }

        parent::tearDown();
    }

    /** @var array<string, bool> */
    private array $allocatedPhones = [];

    private function uniquePhone(): string
    {
        $this->sequence++;
        do {
            $phone = '098' . str_pad((string) random_int(1000000, 9999999), 7, '0', STR_PAD_LEFT);
        } while (isset($this->allocatedPhones[$phone]) || User::where('phone', $phone)->exists());

        $this->allocatedPhones[$phone] = true;

        return $phone;
    }

    private function createUser(string $role, string $status = 'ACTIVE', ?string $password = 'Secret@123'): User
    {
        $phone = $this->uniquePhone();
        $user = User::create([
            'phone' => $phone,
            'email' => null,
            'password' => Hash::make($password ?? 'Secret@123'),
            'role' => $role,
            'account_type' => $role === 'ADMIN' ? null : 'INDIVIDUAL',
            'full_name' => 'Test ' . $role . ' ' . $this->sequence,
            'status' => $status,
        ]);

        $this->createdUserIds[] = $user->id;

        return $user;
    }

    private function createAreaAndSeason(User $farmer): array
    {
        $areaId = DB::table('production_areas')->insertGetId([
            'farmer_id' => $farmer->id,
            'commune_code' => $this->communeCode,
            'name' => 'Vườn thử nghiệm ' . (++$this->sequence),
            'area_value' => 2.50,
            'area_unit' => 'ha',
            'status' => 'ACTIVE',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        $this->createdAreaIds[] = $areaId;

        $seasonId = DB::table('crop_seasons')->insertGetId([
            'production_area_id' => $areaId,
            'season_name' => 'Vụ Hè Thu 2026',
            'crop_name' => 'Xoài Cát Hòa Lộc',
            'variety' => 'Cát Hòa Lộc',
            'category' => 'FRUIT',
            'start_date' => '2026-01-10',
            'expected_harvest_start' => '2026-05-01',
            'expected_harvest_end' => '2026-05-30',
            'status' => 'ACTIVE',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        $this->createdSeasonIds[] = $seasonId;

        return [$areaId, $seasonId];
    }

    private function createListing(User $farmer, int $seasonId, array $overrides = []): HarvestListing
    {
        $this->sequence++;
        $id = DB::table('harvest_listings')->insertGetId(array_merge([
            'code' => 'HL-SEC-' . $this->sequence . '-' . random_int(100, 999),
            'crop_season_id' => $seasonId,
            'farmer_id' => $farmer->id,
            'expected_quantity_kg' => 5000.00,
            'expected_harvest_date' => '2026-05-15',
            'packaging_spec' => 'Thùng carton 18kg',
            'status' => 'AVAILABLE',
            'trace_code' => 'TR_SEC_' . str_pad((string) $this->sequence, 10, '0', STR_PAD_LEFT) . random_int(1000, 9999),
            'created_at' => now(),
            'updated_at' => now(),
        ], $overrides));

        $this->createdListingIds[] = $id;

        return HarvestListing::findOrFail($id);
    }

    public function test_suspended_user_is_blocked_across_authenticated_api_endpoints(): void
    {
        $farmer = $this->createUser('FARMER', 'SUSPENDED');
        $buyer = $this->createUser('BUYER', 'SUSPENDED');
        $admin = $this->createUser('ADMIN', 'SUSPENDED');

        foreach ([
            [$farmer, ['/api/me', '/api/profile', '/api/farmer/profile', '/api/farmer/production-areas']],
            [$buyer, ['/api/buyer/profile']],
            [$admin, ['/api/admin/harvest-listings']],
        ] as [$user, $endpoints]) {
            foreach ($endpoints as $endpoint) {
                Sanctum::actingAs($user);
                $this->getJson($endpoint)->assertStatus(403);
            }
        }
    }

    public function test_already_logged_in_session_and_bearer_token_are_revoked_when_user_is_suspended(): void
    {
        $farmer = $this->createUser('FARMER', 'ACTIVE', 'Pass@12345');
        RateLimiter::clear($farmer->phone . '|127.0.0.1');

        // 1. Existing SPA stateful session login before account suspension
        $headers = [
            'Origin' => 'http://localhost',
            'Referer' => 'http://localhost/',
        ];

        $this->withHeaders($headers)
            ->postJson('/api/login', [
                'phone' => $farmer->phone,
                'password' => 'Pass@12345',
            ])
            ->assertStatus(200);

        $this->withHeaders($headers)->getJson('/api/me')->assertStatus(200);

        // Suspend account after login
        DB::table('users')->where('id', $farmer->id)->update(['status' => 'SUSPENDED']);
        $this->app->make('auth')->forgetGuards();

        // Active session must immediately receive 403 and be invalidated
        $this->withHeaders($headers)->getJson('/api/me')->assertStatus(403);
        $this->withHeaders($headers)->getJson('/api/me')->assertStatus(401);

        // 2. Existing Sanctum personal access token issued before suspension
        DB::table('users')->where('id', $farmer->id)->update(['status' => 'ACTIVE']);
        $plainTextToken = $farmer->fresh()->createToken('mobile-test')->plainTextToken;

        $this->withToken($plainTextToken)->getJson('/api/farmer/profile')->assertStatus(200);

        DB::table('users')->where('id', $farmer->id)->update(['status' => 'SUSPENDED']);
        $this->app->make('auth')->forgetGuards();

        $this->withToken($plainTextToken)->getJson('/api/farmer/profile')->assertStatus(403);
        $this->assertDatabaseMissing('personal_access_tokens', [
            'tokenable_type' => User::class,
            'tokenable_id' => $farmer->id,
        ]);
    }

    public function test_database_triggers_enforce_role_and_cross_table_ownership_integrity(): void
    {
        $farmer = $this->createUser('FARMER');
        $otherFarmer = $this->createUser('FARMER');
        $buyer = $this->createUser('BUYER');
        $admin = $this->createUser('ADMIN');
        [, $seasonId] = $this->createAreaAndSeason($farmer);

        // 1. farmer_profiles rejects BUYER
        try {
            DB::table('farmer_profiles')->insert([
                'user_id' => $buyer->id,
                'farm_name' => 'Sai vai trò',
                'contact_person' => 'Test',
                'phone_contact' => '0912345678',
                'commune_code' => $this->communeCode,
            ]);
            $this->fail('Expected QueryException when inserting BUYER into farmer_profiles.');
        } catch (QueryException $e) {
            $this->assertStringContainsString('farmer_profiles.user_id must reference a FARMER user', $e->getMessage());
        }

        // 2. buyer_profiles rejects FARMER
        try {
            DB::table('buyer_profiles')->insert([
                'user_id' => $farmer->id,
                'company_name' => 'Sai vai trò',
                'buyer_type' => 'TRADER',
                'commune_code' => $this->communeCode,
                'address_detail' => '123 Đường Test',
            ]);
            $this->fail('Expected QueryException when inserting FARMER into buyer_profiles.');
        } catch (QueryException $e) {
            $this->assertStringContainsString('buyer_profiles.user_id must reference a BUYER user', $e->getMessage());
        }

        // 3. production_areas rejects BUYER
        try {
            DB::table('production_areas')->insert([
                'farmer_id' => $buyer->id,
                'commune_code' => $this->communeCode,
                'name' => 'Vùng trồng không hợp lệ',
                'area_value' => 1.50,
                'area_unit' => 'ha',
            ]);
            $this->fail('Expected QueryException when inserting BUYER into production_areas.');
        } catch (QueryException $e) {
            $this->assertStringContainsString('production_areas.farmer_id must reference a FARMER user', $e->getMessage());
        }

        // 4. harvest_listings rejects mismatched farmer_id
        try {
            $this->createListing($otherFarmer, $seasonId);
            $this->fail('Expected QueryException when harvest_listings.farmer_id != production_areas.farmer_id.');
        } catch (QueryException $e) {
            $this->assertStringContainsString('harvest_listings.farmer_id must match production_areas.farmer_id', $e->getMessage());
        }

        // 5. purchase_proposals rejects PENDING listing
        $pendingListing = $this->createListing($farmer, $seasonId);
        try {
            DB::table('purchase_proposals')->insert([
                'listing_id' => $pendingListing->id,
                'buyer_id' => $buyer->id,
                'farmer_id' => $farmer->id,
                'proposed_quantity_kg' => 1000.00,
                'proposed_price' => '45.000 đ/kg',
                'pickup_date' => '2026-05-16',
            ]);
            $this->fail('Expected QueryException when proposing on a PENDING harvest listing.');
        } catch (QueryException $e) {
            $this->assertStringContainsString('Cannot submit purchase proposal for an unapproved harvest listing', $e->getMessage());
        }

        // Approve listing so proposal can be tested for other cross-table checks
        app(HarvestListingModerationService::class)->approve($pendingListing->id, $admin);

        // 6. purchase_proposals rejects mismatched farmer_id
        try {
            DB::table('purchase_proposals')->insert([
                'listing_id' => $pendingListing->id,
                'buyer_id' => $buyer->id,
                'farmer_id' => $otherFarmer->id,
                'proposed_quantity_kg' => 1000.00,
                'proposed_price' => '45.000 đ/kg',
                'pickup_date' => '2026-05-16',
            ]);
            $this->fail('Expected QueryException when purchase_proposals.farmer_id does not match listing.');
        } catch (QueryException $e) {
            $this->assertStringContainsString('purchase_proposals.farmer_id must match harvest_listings.farmer_id', $e->getMessage());
        }

        // Valid proposal
        $proposalId = DB::table('purchase_proposals')->insertGetId([
            'listing_id' => $pendingListing->id,
            'buyer_id' => $buyer->id,
            'farmer_id' => $farmer->id,
            'proposed_quantity_kg' => 1000.00,
            'proposed_price' => '45.000 đ/kg',
            'pickup_date' => '2026-05-16',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        $this->createdProposalIds[] = $proposalId;

        // 7. procurement_agreements rejects mismatched farmer_id vs proposal
        try {
            DB::table('procurement_agreements')->insert([
                'code' => 'PA-BAD-' . random_int(1000, 9999),
                'proposal_id' => $proposalId,
                'listing_id' => $pendingListing->id,
                'farmer_id' => $otherFarmer->id,
                'buyer_id' => $buyer->id,
                'agreed_crop_name' => 'Xoài Cát Hòa Lộc',
                'agreed_variety' => 'Cát Hòa Lộc',
                'agreed_quantity_kg' => 1000.00,
                'agreed_price' => '45.000 đ/kg',
                'agreed_pickup_date' => '2026-05-16',
                'agreed_pickup_method' => 'AT_FARM',
                'agreed_packaging' => 'Thùng carton 18kg',
            ]);
            $this->fail('Expected QueryException when procurement_agreements does not match parent proposal.');
        } catch (QueryException $e) {
            $this->assertStringContainsString('procurement_agreements references must match the parent purchase_proposal', $e->getMessage());
        }

        // 8. chk_agreement_cancelled_actor rejects CANCELLED by FARMER when cancelled_by_user_id is NULL
        try {
            DB::table('procurement_agreements')->insert([
                'code' => 'PA-CHK-' . random_int(1000, 9999),
                'proposal_id' => $proposalId,
                'listing_id' => $pendingListing->id,
                'farmer_id' => $farmer->id,
                'buyer_id' => $buyer->id,
                'agreed_crop_name' => 'Xoài Cát Hòa Lộc',
                'agreed_variety' => 'Cát Hòa Lộc',
                'agreed_quantity_kg' => 1000.00,
                'agreed_price' => '45.000 đ/kg',
                'agreed_pickup_date' => '2026-05-16',
                'agreed_pickup_method' => 'AT_FARM',
                'agreed_packaging' => 'Thùng carton 18kg',
                'status' => 'CANCELLED',
                'cancelled_by' => 'FARMER',
                'cancelled_by_user_id' => null,
            ]);
            $this->fail('Expected QueryException for chk_agreement_cancelled_actor.');
        } catch (QueryException $e) {
            $this->assertNotEmpty($e->getMessage());
        }

        // 9. moderation_logs rejects non-ADMIN admin_id
        try {
            DB::table('moderation_logs')->insert([
                'admin_id' => $farmer->id,
                'target_type' => 'HARVEST_LISTING',
                'target_id' => $pendingListing->id,
                'action' => 'APPROVE_LISTING',
                'reason' => 'Không hợp lệ',
                'created_at' => now(),
            ]);
            $this->fail('Expected QueryException when moderation_logs.admin_id is not ADMIN.');
        } catch (QueryException $e) {
            $this->assertStringContainsString('moderation_logs.admin_id must reference an ADMIN user', $e->getMessage());
        }
    }

    public function test_profiles_reject_province_level_code_for_commune_code(): void
    {
        $farmer = $this->createUser('FARMER');
        $buyer = $this->createUser('BUYER');
        $admin = $this->createUser('ADMIN');

        $farmerPayload = [
            'farm_name' => 'Vườn Xoài Test',
            'contact_person' => 'Nguyễn Văn A',
            'phone_contact' => '0912345678',
            'commune_code' => $this->provinceCode,
        ];

        $buyerPayload = [
            'company_name' => 'Công ty Thu Mua Test',
            'buyer_type' => 'PURCHASING_COMPANY',
            'commune_code' => $this->provinceCode,
            'address_detail' => '12 Quốc lộ 1A',
        ];

        Sanctum::actingAs($farmer);
        $this->putJson('/api/farmer/profile', $farmerPayload)
            ->assertStatus(422)
            ->assertJsonValidationErrors(['commune_code']);

        Sanctum::actingAs($buyer);
        $this->putJson('/api/buyer/profile', $buyerPayload)
            ->assertStatus(422)
            ->assertJsonValidationErrors(['commune_code']);

        Sanctum::actingAs($admin);
        $this->putJson("/api/admin/users/{$farmer->id}/profile", $farmerPayload)
            ->assertStatus(422)
            ->assertJsonValidationErrors(['commune_code']);

        $this->putJson("/api/admin/users/{$buyer->id}/profile", $buyerPayload)
            ->assertStatus(422)
            ->assertJsonValidationErrors(['commune_code']);
    }

    public function test_admin_harvest_listing_moderation_workflow_and_public_visibility(): void
    {
        $farmer = $this->createUser('FARMER');
        $buyer = $this->createUser('BUYER');
        $admin = $this->createUser('ADMIN');
        [, $seasonId] = $this->createAreaAndSeason($farmer);

        $listingA = $this->createListing($farmer, $seasonId);
        $listingB = $this->createListing($farmer, $seasonId);
        $cancelledListing = $this->createListing($farmer, $seasonId, ['status' => 'CANCELLED']);

        $this->assertEquals(HarvestListing::MODERATION_PENDING, $listingA->moderation_status);
        $this->assertNull($listingA->published_at);

        // Non-admins cannot access moderation queue or actions
        Sanctum::actingAs($farmer);
        $this->getJson('/api/admin/harvest-listings')->assertStatus(403);
        $this->postJson("/api/admin/harvest-listings/{$listingA->id}/approve")->assertStatus(403);
        $this->postJson("/api/admin/harvest-listings/{$listingA->id}/reject", ['reason' => 'Test'])->assertStatus(403);

        Sanctum::actingAs($buyer);
        $this->postJson("/api/admin/harvest-listings/{$listingA->id}/approve")->assertStatus(403);

        // Admin queue defaults to PENDING
        Sanctum::actingAs($admin);
        $queueResponse = $this->getJson('/api/admin/harvest-listings?moderation_status=PENDING')->assertStatus(200);
        $queuedIds = collect($queueResponse->json('data'))->pluck('id')->all();
        $this->assertContains($listingA->id, $queuedIds);
        $this->assertContains($listingB->id, $queuedIds);

        // Reject requires non-empty reason
        $this->postJson("/api/admin/harvest-listings/{$listingB->id}/reject", [])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['reason']);

        // Admin rejects listing B
        $this->postJson("/api/admin/harvest-listings/{$listingB->id}/reject", [
            'reason' => 'Thiếu quy cách đóng gói đạt chuẩn.',
        ])
            ->assertStatus(200)
            ->assertJsonPath('listing.moderation_status', 'REJECTED');

        $listingB->refresh();
        $this->assertNull($listingB->published_at);
        $this->assertSame($admin->id, $listingB->moderated_by);
        $this->assertSame('Thiếu quy cách đóng gói đạt chuẩn.', $listingB->moderation_note);
        $this->assertDatabaseHas('moderation_logs', [
            'admin_id' => $admin->id,
            'target_type' => ModerationLog::TARGET_HARVEST_LISTING,
            'target_id' => $listingB->id,
            'action' => ModerationLog::ACTION_REJECT_LISTING,
        ]);

        // Admin approves listing A
        $this->postJson("/api/admin/harvest-listings/{$listingA->id}/approve", [
            'reason' => 'Đủ điều kiện công bố kết nối.',
        ])
            ->assertStatus(200)
            ->assertJsonPath('listing.moderation_status', 'APPROVED');

        $listingA->refresh();
        $this->assertNotNull($listingA->published_at);
        $this->assertSame($admin->id, $listingA->moderated_by);
        $this->assertDatabaseHas('moderation_logs', [
            'admin_id' => $admin->id,
            'target_type' => ModerationLog::TARGET_HARVEST_LISTING,
            'target_id' => $listingA->id,
            'action' => ModerationLog::ACTION_APPROVE_LISTING,
        ]);

        // Public discovery scope shows ONLY approved & non-cancelled listings
        $visibleIds = HarvestListing::query()
            ->whereIn('id', [$listingA->id, $listingB->id, $cancelledListing->id])
            ->publicVisible()
            ->pluck('id')
            ->all();

        $this->assertSame([$listingA->id], $visibleIds);

        // Cannot approve a CANCELLED listing
        $this->postJson("/api/admin/harvest-listings/{$cancelledListing->id}/approve")->assertStatus(422);

        $this->expectException(InvalidArgumentException::class);
        app(HarvestListingModerationService::class)->approve($cancelledListing->id, $admin);
    }

    public function test_admin_seeder_skips_when_env_missing_creates_when_configured_and_never_elevates_non_admin(): void
    {
        $originalConfig = config('mekagreen.admin_seed');

        try {
            // 1. Empty ENV config -> skip safely without creating ADMIN
            $beforeAdminCount = User::where('role', 'ADMIN')->count();
            config(['mekagreen.admin_seed' => [
                'phone' => null,
                'password' => null,
                'email' => null,
                'full_name' => null,
            ]]);
            (new AdminSeeder())->run();
            $this->assertSame($beforeAdminCount, User::where('role', 'ADMIN')->count());

            // 2. Valid ENV config -> create single ADMIN and remain idempotent
            $adminPhone = $this->uniquePhone();
            config(['mekagreen.admin_seed' => [
                'phone' => $adminPhone,
                'password' => 'StrongAdmin@2026',
                'email' => null,
                'full_name' => 'Quản trị hệ thống Test',
            ]]);
            (new AdminSeeder())->run();

            $createdAdmin = User::where('phone', $adminPhone)->first();
            $this->assertNotNull($createdAdmin);
            $this->createdUserIds[] = $createdAdmin->id;
            $this->assertSame('ADMIN', $createdAdmin->role);
            $this->assertSame('ACTIVE', $createdAdmin->status);
            $this->assertNull($createdAdmin->account_type);
            $this->assertTrue(Hash::check('StrongAdmin@2026', $createdAdmin->password));

            // Idempotent re-run
            (new AdminSeeder())->run();
            $this->assertSame(1, User::where('phone', $adminPhone)->count());

            // 3. Phone belonging to existing FARMER -> must never elevate role
            $existingFarmer = $this->createUser('FARMER');
            config(['mekagreen.admin_seed' => [
                'phone' => $existingFarmer->phone,
                'password' => 'StrongAdmin@2026',
                'email' => null,
                'full_name' => 'Attempt Elevation',
            ]]);
            (new AdminSeeder())->run();

            $this->assertSame('FARMER', $existingFarmer->fresh()->role);
        } finally {
            config(['mekagreen.admin_seed' => $originalConfig]);
        }
    }
}
