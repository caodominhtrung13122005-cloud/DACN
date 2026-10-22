<?php

namespace Tests\Feature;

use App\Models\AdministrativeUnit;
use App\Models\BuyerProfile;
use App\Models\FarmerProfile;
use App\Models\User;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Laravel\Sanctum\Sanctum;
use Tests\CreatesApplication;

class ProfileOnboardingTest extends BaseTestCase
{
    use CreatesApplication;

    protected function setUp(): void
    {
        parent::setUp();
        $this->cleanupDatabase();
        $this->seedAdministrativeUnits();
    }

    protected function tearDown(): void
    {
        $this->cleanupDatabase();
        parent::tearDown();
    }

    private function cleanupDatabase(): void
    {
        DB::table('moderation_logs')->delete();
        DB::table('contact_access_logs')->delete();
        DB::table('procurement_agreements')->delete();
        DB::table('purchase_proposals')->delete();
        DB::table('farming_log_photos')->delete();
        DB::table('farming_logs')->delete();
        DB::table('harvest_listings')->delete();
        DB::table('crop_seasons')->delete();
        DB::table('production_area_documents')->delete();
        DB::table('production_areas')->delete();
        DB::table('farmer_profiles')->delete();
        DB::table('buyer_profiles')->delete();
        DB::table('administrative_units')->whereNotNull('parent_code')->delete();
        DB::table('administrative_units')->delete();
        DB::table('users')->delete();
    }

    private function seedAdministrativeUnits(): void
    {
        DB::table('administrative_units')->insert([
            'code' => '82',
            'name' => 'Tỉnh Đồng Tháp',
            'level' => 'PROVINCE',
            'parent_code' => null,
            'historical_names' => null,
            'centroid_latitude' => null,
            'centroid_longitude' => null,
        ]);

        DB::table('administrative_units')->insert([
            'code' => '28405',
            'name' => 'Xã Mỹ Đức Tây',
            'level' => 'COMMUNE',
            'parent_code' => '82',
            'historical_names' => 'Cái Bè, Tiền Giang cũ',
            'centroid_latitude' => null,
            'centroid_longitude' => null,
        ]);
    }

    public function test_unauthenticated_user_cannot_access_profile_endpoints(): void
    {
        $this->getJson('/api/profile')->assertStatus(401);
        $this->getJson('/api/farmer/profile')->assertStatus(401);
        $this->postJson('/api/farmer/profile', [])->assertStatus(401);
        $this->getJson('/api/buyer/profile')->assertStatus(401);
        $this->postJson('/api/buyer/profile', [])->assertStatus(401);
    }

    public function test_farmer_can_create_and_update_own_profile(): void
    {
        $farmer = User::factory()->farmer()->create([
            'phone' => '0912345678',
            'full_name' => 'Nguyễn Văn Nông',
        ]);

        Sanctum::actingAs($farmer);

        // 1. Initially profile is incomplete
        $initialRes = $this->getJson('/api/profile');
        $initialRes->assertStatus(200)
            ->assertJson([
                'role' => 'FARMER',
                'is_profile_completed' => false,
                'profile_status' => 'INCOMPLETE',
                'profile' => null,
            ]);

        // 2. Submit onboarding profile data
        $payload = [
            'farm_name' => 'Nông trại Sen Hồng Mỹ Đức',
            'contact_person' => 'Nguyễn Văn Nông',
            'phone_contact' => '0912345678',
            'zalo_phone' => '0912345678',
            'facebook_url' => 'https://facebook.com/nongtraisenhong',
            'commune_code' => '28405',
            'address_detail' => 'Ấp Mỹ Hòa, cạnh cầu Cái Thia',
        ];

        $postRes = $this->postJson('/api/farmer/profile', $payload);
        $postRes->assertStatus(200)
            ->assertJson([
                'message' => 'Cập nhật hồ sơ nông dân thành công.',
                'is_profile_completed' => true,
                'profile_status' => 'COMPLETED',
                'profile' => [
                    'farm_name' => 'Nông trại Sen Hồng Mỹ Đức',
                    'contact_person' => 'Nguyễn Văn Nông',
                    'commune_code' => '28405',
                    'commune' => [
                        'code' => '28405',
                        'name' => 'Xã Mỹ Đức Tây',
                        'parent' => [
                            'code' => '82',
                            'name' => 'Tỉnh Đồng Tháp',
                        ],
                    ],
                ],
            ]);

        // 3. Verify in database
        $this->assertDatabaseHas('farmer_profiles', [
            'user_id' => $farmer->id,
            'farm_name' => 'Nông trại Sen Hồng Mỹ Đức',
            'commune_code' => '28405',
        ]);

        // 4. Persistence check: subsequent GET /api/me and GET /api/farmer/profile
        $meRes = $this->getJson('/api/me');
        $meRes->assertStatus(200)
            ->assertJson([
                'is_profile_completed' => true,
                'profile' => [
                    'farm_name' => 'Nông trại Sen Hồng Mỹ Đức',
                ],
            ]);

        $getProfileRes = $this->getJson('/api/farmer/profile');
        $getProfileRes->assertStatus(200)
            ->assertJson([
                'is_profile_completed' => true,
                'profile_status' => 'COMPLETED',
                'profile' => [
                    'farm_name' => 'Nông trại Sen Hồng Mỹ Đức',
                ],
            ]);
    }

    public function test_buyer_can_create_and_update_own_profile(): void
    {
        $buyer = User::factory()->buyer()->create([
            'phone' => '0987654321',
            'full_name' => 'Công Ty Nông Sản Miền Tây',
        ]);

        Sanctum::actingAs($buyer);

        // 1. Initially profile is incomplete
        $initialRes = $this->getJson('/api/profile');
        $initialRes->assertStatus(200)
            ->assertJson([
                'role' => 'BUYER',
                'is_profile_completed' => false,
                'profile_status' => 'INCOMPLETE',
                'profile' => null,
            ]);

        // 2. Submit onboarding profile data
        $payload = [
            'company_name' => 'Công Ty CP Nông Sản Xuất Khẩu Mekong',
            'buyer_type' => 'PURCHASING_COMPANY',
            'commune_code' => '28405',
            'address_detail' => 'Số 123 Quốc lộ 1A, Xã Mỹ Đức Tây',
            'tax_code' => '1201556889',
            'warehouse_info' => 'Kho mát 500 tấn tiêu chuẩn HACCP',
            'target_crops' => 'Sầu riêng Ri6, Xoài cát Hòa Lộc',
        ];

        $postRes = $this->postJson('/api/buyer/profile', $payload);
        $postRes->assertStatus(200)
            ->assertJson([
                'message' => 'Cập nhật hồ sơ thương nhân thành công.',
                'is_profile_completed' => true,
                'profile_status' => 'COMPLETED',
                'profile' => [
                    'company_name' => 'Công Ty CP Nông Sản Xuất Khẩu Mekong',
                    'buyer_type' => 'PURCHASING_COMPANY',
                    'commune_code' => '28405',
                    'tax_code' => '1201556889',
                ],
            ]);

        // 3. Verify in database
        $this->assertDatabaseHas('buyer_profiles', [
            'user_id' => $buyer->id,
            'company_name' => 'Công Ty CP Nông Sản Xuất Khẩu Mekong',
            'commune_code' => '28405',
            'buyer_type' => 'PURCHASING_COMPANY',
        ]);

        // 4. Persistence check: subsequent GET /api/me
        $meRes = $this->getJson('/api/me');
        $meRes->assertStatus(200)
            ->assertJson([
                'is_profile_completed' => true,
                'profile' => [
                    'company_name' => 'Công Ty CP Nông Sản Xuất Khẩu Mekong',
                ],
            ]);
    }

    public function test_farmer_cannot_access_buyer_profile_routes(): void
    {
        $farmer = User::factory()->farmer()->create();
        Sanctum::actingAs($farmer);

        $this->getJson('/api/buyer/profile')->assertStatus(403);
        $this->postJson('/api/buyer/profile', [
            'company_name' => 'Công ty trái cây',
            'buyer_type' => 'TRADER',
            'commune_code' => '28405',
            'address_detail' => 'Địa chỉ mẫu',
        ])->assertStatus(403);
    }

    public function test_buyer_cannot_access_farmer_profile_routes(): void
    {
        $buyer = User::factory()->buyer()->create();
        Sanctum::actingAs($buyer);

        $this->getJson('/api/farmer/profile')->assertStatus(403);
        $this->postJson('/api/farmer/profile', [
            'farm_name' => 'Nông trại trái cây',
            'contact_person' => 'Chủ vườn',
            'phone_contact' => '0912345678',
            'commune_code' => '28405',
        ])->assertStatus(403);
    }

    public function test_user_a_cannot_alter_user_b_profile(): void
    {
        $farmerA = User::factory()->farmer()->create(['phone' => '0911111111']);
        $farmerB = User::factory()->farmer()->create(['phone' => '0922222222']);

        // Create initial profile for farmer B
        FarmerProfile::create([
            'user_id' => $farmerB->id,
            'farm_name' => 'Vườn Nông Dân B',
            'contact_person' => 'Bác B',
            'phone_contact' => '0922222222',
            'commune_code' => '28405',
        ]);

        // Acting as Farmer A
        Sanctum::actingAs($farmerA);

        $payload = [
            'farm_name' => 'Vườn Của Nông Dân A',
            'contact_person' => 'Anh A',
            'phone_contact' => '0911111111',
            'commune_code' => '28405',
        ];

        $res = $this->postJson('/api/farmer/profile', $payload);
        $res->assertStatus(200);

        // Verify Farmer B's profile remains untouched
        $this->assertDatabaseHas('farmer_profiles', [
            'user_id' => $farmerB->id,
            'farm_name' => 'Vườn Nông Dân B',
        ]);

        // Verify Farmer A's profile was created for Farmer A only
        $this->assertDatabaseHas('farmer_profiles', [
            'user_id' => $farmerA->id,
            'farm_name' => 'Vườn Của Nông Dân A',
        ]);
    }

    public function test_validation_rejects_missing_required_fields_and_invalid_commune(): void
    {
        $farmer = User::factory()->farmer()->create();
        Sanctum::actingAs($farmer);

        // 1. Missing required fields
        $resMissing = $this->postJson('/api/farmer/profile', []);
        $resMissing->assertStatus(422)
            ->assertJsonValidationErrors(['farm_name', 'contact_person', 'phone_contact', 'commune_code']);

        // 2. Non-existent commune code (strictly rejects fake codes per user spec)
        $resFakeCommune = $this->postJson('/api/farmer/profile', [
            'farm_name' => 'Vườn Thử Nghiệm',
            'contact_person' => 'Người Thử',
            'phone_contact' => '0912345678',
            'commune_code' => 'FAKE_COMMUNE_CODE_999',
        ]);

        $resFakeCommune->assertStatus(422)
            ->assertJsonValidationErrors(['commune_code']);
    }

    public function test_admin_can_view_and_update_other_user_profile(): void
    {
        $admin = User::factory()->admin()->create();
        $farmer = User::factory()->farmer()->create(['phone' => '0933333333']);

        Sanctum::actingAs($admin);

        // Admin views farmer's profile
        $viewRes = $this->getJson("/api/admin/users/{$farmer->id}/profile");
        $viewRes->assertStatus(200)
            ->assertJson([
                'user' => ['id' => $farmer->id],
                'profile' => null,
            ]);

        // Admin updates farmer's profile
        $updateRes = $this->putJson("/api/admin/users/{$farmer->id}/profile", [
            'farm_name' => 'Vườn do Admin duyệt cập nhật',
            'contact_person' => 'Nông Dân C',
            'phone_contact' => '0933333333',
            'commune_code' => '28405',
        ]);

        $updateRes->assertStatus(200)
            ->assertJson([
                'message' => 'Admin cập nhật hồ sơ nông dân thành công.',
                'profile' => [
                    'farm_name' => 'Vườn do Admin duyệt cập nhật',
                ],
            ]);

        $this->assertDatabaseHas('farmer_profiles', [
            'user_id' => $farmer->id,
            'farm_name' => 'Vườn do Admin duyệt cập nhật',
        ]);
    }

    public function test_admin_update_buyer_profile_with_invalid_buyer_type_returns_422(): void
    {
        $admin = User::factory()->admin()->create();
        $buyer = User::factory()->buyer()->create();

        Sanctum::actingAs($admin);

        $res = $this->putJson("/api/admin/users/{$buyer->id}/profile", [
            'company_name' => 'Công Ty Test',
            'buyer_type' => 'INVALID_BUYER_ENUM_TYPE',
            'commune_code' => '28405',
            'address_detail' => 'Số 1 đường hoa',
        ]);

        $res->assertStatus(422)
            ->assertJsonValidationErrors(['buyer_type']);
    }

    public function test_non_admin_cannot_access_admin_profile_endpoints(): void
    {
        $farmer = User::factory()->farmer()->create();
        $otherUser = User::factory()->buyer()->create();

        Sanctum::actingAs($farmer);

        // Non-admin GET returns 403
        $this->getJson("/api/admin/users/{$otherUser->id}/profile")
            ->assertStatus(403);

        // Non-admin PUT returns 403
        $this->putJson("/api/admin/users/{$otherUser->id}/profile", [
            'company_name' => 'Hacked Company',
            'buyer_type' => 'TRADER',
            'commune_code' => '28405',
            'address_detail' => 'Hacked Address',
        ])->assertStatus(403);
    }

    public function test_admin_update_profile_writes_audit_log_without_sensitive_data(): void
    {
        $admin = User::factory()->admin()->create();
        $buyer = User::factory()->buyer()->create();

        Sanctum::actingAs($admin);

        Log::spy();

        $res = $this->putJson("/api/admin/users/{$buyer->id}/profile", [
            'company_name' => 'Công Ty Nông Sản Nam Bộ',
            'buyer_type' => 'EXPORTER',
            'commune_code' => '28405',
            'address_detail' => 'Khu công nghiệp Sa Đéc',
            'tax_code' => '1201999888',
        ]);

        $res->assertStatus(200);

        Log::shouldHaveReceived('info')->withArgs(function ($message, $context) use ($admin, $buyer) {
            if ($message !== 'Admin updated buyer profile') {
                return false;
            }

            // Verify audit fields
            $validMeta = ($context['action'] === 'ADMIN_UPDATE_PROFILE')
                && ($context['actor_id'] === $admin->id)
                && ($context['target_user_id'] === $buyer->id)
                && ($context['target_role'] === 'BUYER')
                && isset($context['timestamp'])
                && is_array($context['changed_fields']);

            // Verify NO sensitive values in log
            $noSensitiveValues = ! isset($context['password'])
                && ! isset($context['phone'])
                && ! isset($context['phone_contact'])
                && ! isset($context['address_detail'])
                && ! isset($context['tax_code']);

            return $validMeta && $noSensitiveValues;
        })->once();
    }

    public function test_get_administrative_units_returns_hierarchy(): void
    {
        $res = $this->getJson('/api/administrative-units');
        $res->assertStatus(200)
            ->assertJsonStructure([
                'data' => [
                    '*' => [
                        'code',
                        'name',
                        'level',
                        'communes' => [
                            '*' => [
                                'code',
                                'name',
                                'parent_code',
                            ],
                        ],
                    ],
                ],
                'total_provinces',
                'notice',
            ]);
    }
}
