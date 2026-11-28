<?php

namespace Tests\Feature;

use App\Http\Resources\ProductionAreaResource;
use App\Models\FarmerProfile;
use App\Models\ProductionArea;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use Tests\CreatesApplication;

class ProductionAreaTest extends BaseTestCase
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

    /**
     * Test 1: Guest cannot view production areas list or detail.
     */
    public function test_guest_cannot_view_production_areas_list(): void
    {
        $this->getJson('/api/farmer/production-areas')->assertStatus(401);
        $this->getJson('/api/farmer/production-areas/1')->assertStatus(401);
    }

    /**
     * Test 2: BUYER cannot view farmer production areas list or detail.
     */
    public function test_buyer_cannot_view_production_areas_list(): void
    {
        $buyer = User::factory()->buyer()->create();
        Sanctum::actingAs($buyer);

        $this->getJson('/api/farmer/production-areas')->assertStatus(403);
        $this->getJson('/api/farmer/production-areas/1')->assertStatus(403);
    }

    /**
     * Test 3: FARMER can view their own production areas list with stable ordering and relations.
     */
    public function test_farmer_can_view_own_production_areas_list(): void
    {
        $farmer = User::factory()->farmer()->create();

        $area1 = ProductionArea::create([
            'farmer_id' => $farmer->id,
            'commune_code' => '28405',
            'name' => 'Vùng Xoài Cát Chu A1',
            'internal_code' => 'XCC-01',
            'certified_area_code' => 'VN-82-28405-001',
            'area_value' => '1.50',
            'area_unit' => 'ha',
            'exact_latitude' => '10.3501234',
            'exact_longitude' => '105.7891234',
            'is_gps_public' => false,
            'farming_standard' => 'VietGAP',
            'status' => 'ACTIVE',
        ]);

        $area2 = ProductionArea::create([
            'farmer_id' => $farmer->id,
            'commune_code' => '28405',
            'name' => 'Vùng Sầu Riêng Ri6 B2',
            'internal_code' => 'SR-02',
            'certified_area_code' => null,
            'area_value' => '2.75',
            'area_unit' => 'ha',
            'exact_latitude' => '10.3524567',
            'exact_longitude' => '105.7914567',
            'is_gps_public' => true,
            'farming_standard' => 'GlobalGAP',
            'status' => 'ACTIVE',
        ]);

        Sanctum::actingAs($farmer);

        $response = $this->getJson('/api/farmer/production-areas');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'data' => [
                    '*' => [
                        'id',
                        'farmer_id',
                        'name',
                        'commune_code',
                        'internal_code',
                        'certified_area_code',
                        'area_value',
                        'area_unit',
                        'exact_latitude',
                        'exact_longitude',
                        'is_gps_public',
                        'farming_standard',
                        'status',
                        'created_at',
                        'updated_at',
                        'commune' => [
                            'code',
                            'name',
                            'level',
                            'parent_code',
                            'parent' => [
                                'code',
                                'name',
                                'level',
                            ],
                        ],
                    ],
                ],
                'links',
                'meta' => [
                    'current_page',
                    'total',
                ],
            ]);

        $data = $response->json('data');
        $this->assertCount(2, $data);
        // Order stable desc by id: area2 (newer) should be first
        $this->assertEquals($area2->id, $data[0]['id']);
        $this->assertEquals($area1->id, $data[1]['id']);
        $this->assertEquals('2.75', $data[0]['area_value']);
        $this->assertEquals('1.50', $data[1]['area_value']);
        // Since request is from owner farmer, exact GPS is visible even if is_gps_public is false
        $this->assertEquals('10.3501234', $data[1]['exact_latitude']);
        $this->assertEquals('105.7891234', $data[1]['exact_longitude']);
        $this->assertEquals(false, $data[1]['is_gps_public']);
        $this->assertEquals('Xã Mỹ Đức Tây', $data[1]['commune']['name']);
        $this->assertEquals('Tỉnh Đồng Tháp', $data[1]['commune']['parent']['name']);
    }

    /**
     * Test 4: FARMER cannot see production areas of other farmers in the list.
     */
    public function test_farmer_cannot_see_production_areas_of_other_farmers(): void
    {
        $farmerA = User::factory()->farmer()->create();
        $farmerB = User::factory()->farmer()->create();

        $areaA = ProductionArea::create([
            'farmer_id' => $farmerA->id,
            'commune_code' => '28405',
            'name' => 'Vùng Trồng Của Nông Dân A',
            'area_value' => '1.00',
            'area_unit' => 'ha',
            'is_gps_public' => false,
        ]);

        $areaB = ProductionArea::create([
            'farmer_id' => $farmerB->id,
            'commune_code' => '28405',
            'name' => 'Vùng Trồng Của Nông Dân B',
            'area_value' => '3.00',
            'area_unit' => 'ha',
            'is_gps_public' => false,
        ]);

        Sanctum::actingAs($farmerA);

        $response = $this->getJson('/api/farmer/production-areas');

        $response->assertStatus(200);
        $data = $response->json('data');
        $this->assertCount(1, $data);
        $this->assertEquals($areaA->id, $data[0]['id']);
        $this->assertEquals('Vùng Trồng Của Nông Dân A', $data[0]['name']);

        $ids = array_column($data, 'id');
        $this->assertNotContains($areaB->id, $ids);
    }

    /**
     * Test 5: FARMER can view detail of their own production area.
     */
    public function test_farmer_can_view_own_production_area_detail(): void
    {
        $farmer = User::factory()->farmer()->create();

        $area = ProductionArea::create([
            'farmer_id' => $farmer->id,
            'commune_code' => '28405',
            'name' => 'Vùng Nhãn IDOR Check',
            'internal_code' => 'NH-01',
            'certified_area_code' => 'VN-82-28405-999',
            'area_value' => '5.20',
            'area_unit' => 'ha',
            'exact_latitude' => '10.3599999',
            'exact_longitude' => '105.7899999',
            'is_gps_public' => false,
            'farming_standard' => 'VietGAP',
            'status' => 'ACTIVE',
        ]);

        Sanctum::actingAs($farmer);

        $response = $this->getJson("/api/farmer/production-areas/{$area->id}");

        $response->assertStatus(200)
            ->assertJson([
                'data' => [
                    'id' => $area->id,
                    'farmer_id' => $farmer->id,
                    'name' => 'Vùng Nhãn IDOR Check',
                    'internal_code' => 'NH-01',
                    'certified_area_code' => 'VN-82-28405-999',
                    'area_value' => '5.20',
                    'area_unit' => 'ha',
                    'exact_latitude' => '10.3599999',
                    'exact_longitude' => '105.7899999',
                    'is_gps_public' => false,
                    'farming_standard' => 'VietGAP',
                    'status' => 'ACTIVE',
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

        // Verify no phone, zalo, password leaks
        $json = $response->json('data');
        $this->assertArrayNotHasKey('phone', $json);
        $this->assertArrayNotHasKey('zalo_phone', $json);
        $this->assertArrayNotHasKey('password', $json);
    }

    /**
     * Test 6: FARMER cannot view another farmer's production area detail (IDOR prevention).
     */
    public function test_farmer_cannot_view_another_farmer_production_area_detail_idor(): void
    {
        $farmerOwner = User::factory()->farmer()->create();
        $farmerAttacker = User::factory()->farmer()->create();

        $area = ProductionArea::create([
            'farmer_id' => $farmerOwner->id,
            'commune_code' => '28405',
            'name' => 'Vùng Bảo Mật Cao',
            'area_value' => '1.00',
            'area_unit' => 'ha',
            'is_gps_public' => false,
        ]);

        Sanctum::actingAs($farmerAttacker);

        // IDOR attempt must be rejected with 403 Forbidden
        $response = $this->getJson("/api/farmer/production-areas/{$area->id}");

        $response->assertStatus(403);
    }

    /**
     * Test 7: Non-existent production area ID is safely handled with 404.
     */
    public function test_non_existent_production_area_id_returns_404(): void
    {
        $farmer = User::factory()->farmer()->create();
        Sanctum::actingAs($farmer);

        $response = $this->getJson('/api/farmer/production-areas/999999');

        $response->assertStatus(404)
            ->assertJson([
                'message' => 'Không tìm thấy vùng sản xuất yêu cầu.',
            ]);
    }

    /**
     * Test 8: Empty production areas list returns valid structure.
     */
    public function test_empty_production_areas_list_returns_valid_structure(): void
    {
        $farmer = User::factory()->farmer()->create();
        Sanctum::actingAs($farmer);

        $response = $this->getJson('/api/farmer/production-areas');

        $response->assertStatus(200)
            ->assertJson([
                'data' => [],
            ])
            ->assertJsonPath('meta.total', 0);
    }

    /**
     * Test 9: Private GPS data is protected and respects privacy flag.
     */
    public function test_private_gps_data_is_protected_and_respects_privacy_flag(): void
    {
        $farmer = User::factory()->farmer()->create();
        $otherUser = User::factory()->buyer()->create();

        // 1. Model default verification
        $privateArea = ProductionArea::create([
            'farmer_id' => $farmer->id,
            'commune_code' => '28405',
            'name' => 'Vùng Riêng Tư Mặc Định',
            'area_value' => '1.00',
            'exact_latitude' => '10.3500000',
            'exact_longitude' => '105.7800000',
            // is_gps_public not provided -> must default to false
        ]);
        $this->assertFalse($privateArea->is_gps_public);

        // 2. Resource check for Non-Owner when is_gps_public is false
        $requestNonOwner = Request::create('/api/test', 'GET');
        $requestNonOwner->setUserResolver(fn () => $otherUser);
        $resourceArrayNonOwner = (new ProductionAreaResource($privateArea))->toArray($requestNonOwner);

        $this->assertNull($resourceArrayNonOwner['exact_latitude']);
        $this->assertNull($resourceArrayNonOwner['exact_longitude']);
        $this->assertFalse($resourceArrayNonOwner['is_gps_public']);

        // 3. Resource check for Owner when is_gps_public is false -> coordinates visible
        $requestOwner = Request::create('/api/test', 'GET');
        $requestOwner->setUserResolver(fn () => $farmer);
        $resourceArrayOwner = (new ProductionAreaResource($privateArea))->toArray($requestOwner);

        $this->assertEquals('10.3500000', $resourceArrayOwner['exact_latitude']);
        $this->assertEquals('105.7800000', $resourceArrayOwner['exact_longitude']);

        // 4. Resource check when is_gps_public is true -> coordinates visible to third party
        $publicArea = ProductionArea::create([
            'farmer_id' => $farmer->id,
            'commune_code' => '28405',
            'name' => 'Vùng Công Khai Tọa Độ',
            'area_value' => '2.00',
            'exact_latitude' => '10.3600000',
            'exact_longitude' => '105.7900000',
            'is_gps_public' => true,
        ]);

        $resourceArrayPublic = (new ProductionAreaResource($publicArea))->toArray($requestNonOwner);
        $this->assertEquals('10.3600000', $resourceArrayPublic['exact_latitude']);
        $this->assertEquals('105.7900000', $resourceArrayPublic['exact_longitude']);
        $this->assertTrue($resourceArrayPublic['is_gps_public']);
    }

    /**
     * Test 10: Legacy commune code DT_MDT is rejected by foreign key constraint with valid user_id.
     */
    public function test_legacy_commune_code_dt_mdt_is_rejected_by_foreign_key_with_valid_user(): void
    {
        $farmer = User::factory()->farmer()->create();

        // Valid user_id eliminates any foreign key ambiguity from farmer_id.
        // Inserting with legacy commune_code 'DT_MDT' MUST trigger a MySQL foreign key constraint error.
        $this->expectException(QueryException::class);

        try {
            DB::table('production_areas')->insert([
                'farmer_id' => $farmer->id,
                'commune_code' => 'DT_MDT',
                'name' => 'Vùng Test Mã Xã Cũ',
                'area_value' => 1.5,
                'area_unit' => 'ha',
                'is_gps_public' => false,
                'status' => 'ACTIVE',
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        } catch (QueryException $e) {
            $this->assertEquals('23000', $e->getCode());
            $this->assertStringContainsString('fk_production_areas_commune', $e->getMessage());
            throw $e;
        }
    }

    /**
     * Helper to create a farmer with a fully completed profile.
     */
    private function createFarmerWithCompletedProfile(array $attributes = []): User
    {
        $farmer = User::factory()->farmer()->create($attributes);

        FarmerProfile::create([
            'user_id' => $farmer->id,
            'farm_name' => 'Nông trại Sen Hồng Mỹ Đức',
            'contact_person' => $farmer->full_name ?? 'Nguyễn Văn Nông',
            'phone_contact' => $farmer->phone,
            'zalo_phone' => $farmer->phone,
            'facebook_url' => 'https://facebook.com/nongtraisenhong',
            'commune_code' => '28405',
            'address_detail' => 'Ấp Mỹ Hòa, cạnh cầu Cái Thia',
        ]);

        return $farmer;
    }

    /**
     * Test 11: Guest cannot create or update production areas.
     */
    public function test_guest_cannot_create_or_update_production_area(): void
    {
        $this->postJson('/api/farmer/production-areas', [
            'name' => 'Vùng Guest Test',
            'commune_code' => '28405',
            'area_value' => '1.50',
        ])->assertStatus(401);

        $this->putJson('/api/farmer/production-areas/1', [
            'name' => 'Vùng Guest Test Update',
        ])->assertStatus(401);
    }

    /**
     * Test 12: BUYER cannot create or update production areas.
     */
    public function test_buyer_cannot_create_or_update_production_area(): void
    {
        $buyer = User::factory()->buyer()->create();
        Sanctum::actingAs($buyer);

        $this->postJson('/api/farmer/production-areas', [
            'name' => 'Vùng Buyer Test',
            'commune_code' => '28405',
            'area_value' => '1.50',
        ])->assertStatus(403);

        $this->putJson('/api/farmer/production-areas/1', [
            'name' => 'Vùng Buyer Test Update',
        ])->assertStatus(403);
    }

    /**
     * Test 13: ADMIN cannot update farmer production area (strictly role-guarded in S2.2).
     */
    public function test_admin_cannot_update_farmer_production_area(): void
    {
        $admin = User::factory()->admin()->create();
        Sanctum::actingAs($admin);

        $this->postJson('/api/farmer/production-areas', [
            'name' => 'Vùng Admin Test',
            'commune_code' => '28405',
            'area_value' => '1.50',
        ])->assertStatus(403);

        $this->putJson('/api/farmer/production-areas/1', [
            'name' => 'Vùng Admin Test Update',
        ])->assertStatus(403);
    }

    /**
     * Test 14: FARMER with incomplete profile cannot create production area.
     */
    public function test_farmer_with_incomplete_profile_cannot_create_production_area(): void
    {
        $farmer = User::factory()->farmer()->create(); // Incomplete: no FarmerProfile created
        Sanctum::actingAs($farmer);

        $response = $this->postJson('/api/farmer/production-areas', [
            'name' => 'Vùng Thử Nghiệm Chưa Hoàn Thiện Hồ Sơ',
            'commune_code' => '28405',
            'area_value' => '2.00',
        ]);

        $response->assertStatus(403)
            ->assertJson([
                'message' => 'Nông dân cần hoàn thiện hồ sơ trước khi tạo vùng sản xuất.',
            ]);
    }

    /**
     * Test 15: FARMER with completed profile can create production area successfully.
     */
    public function test_farmer_with_complete_profile_can_create_production_area_successfully(): void
    {
        $farmer = $this->createFarmerWithCompletedProfile();
        Sanctum::actingAs($farmer);

        $payload = [
            'name' => 'Vùng Sầu Riêng Ri6 Ấp Mỹ Hòa',
            'commune_code' => '28405',
            'area_value' => '2.50',
            'area_unit' => 'ha',
            'internal_code' => 'SR-MH-01',
            'certified_area_code' => 'VN-82-28405-SR01',
            'farming_standard' => 'VietGAP',
            'exact_latitude' => '10.3524567',
            'exact_longitude' => '105.7914567',
            'is_gps_public' => false,
            'status' => 'ACTIVE',
        ];

        $response = $this->postJson('/api/farmer/production-areas', $payload);

        $response->assertStatus(201)
            ->assertJson([
                'data' => [
                    'farmer_id' => $farmer->id,
                    'name' => 'Vùng Sầu Riêng Ri6 Ấp Mỹ Hòa',
                    'commune_code' => '28405',
                    'area_value' => '2.50',
                    'area_unit' => 'ha',
                    'internal_code' => 'SR-MH-01',
                    'certified_area_code' => 'VN-82-28405-SR01',
                    'farming_standard' => 'VietGAP',
                    'exact_latitude' => '10.3524567',
                    'exact_longitude' => '105.7914567',
                    'is_gps_public' => false,
                    'status' => 'ACTIVE',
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

        $createdId = $response->json('data.id');
        $this->assertNotNull($createdId);

        $this->assertDatabaseHas('production_areas', [
            'id' => $createdId,
            'farmer_id' => $farmer->id,
            'commune_code' => '28405',
            'name' => 'Vùng Sầu Riêng Ri6 Ấp Mỹ Hòa',
            'area_value' => 2.50,
            'is_gps_public' => false,
            'status' => 'ACTIVE',
        ]);
    }

    /**
     * Test 16: Creation safely overrides/ignores any client-supplied farmer_id.
     */
    public function test_creation_safely_ignores_or_overrides_client_supplied_farmer_id(): void
    {
        $farmerA = $this->createFarmerWithCompletedProfile();
        $farmerB = $this->createFarmerWithCompletedProfile();

        Sanctum::actingAs($farmerA);

        $payload = [
            'farmer_id' => $farmerB->id, // Spoof attempt
            'name' => 'Vùng Spoof Check',
            'commune_code' => '28405',
            'area_value' => '1.00',
        ];

        $response = $this->postJson('/api/farmer/production-areas', $payload);

        $response->assertStatus(201);
        $this->assertEquals($farmerA->id, $response->json('data.farmer_id'));

        $createdId = $response->json('data.id');
        $this->assertDatabaseHas('production_areas', [
            'id' => $createdId,
            'farmer_id' => $farmerA->id,
        ]);
        $this->assertDatabaseMissing('production_areas', [
            'id' => $createdId,
            'farmer_id' => $farmerB->id,
        ]);
    }

    /**
     * Test 17: Creation applies safe defaults when optional fields are omitted.
     */
    public function test_creation_applies_safe_defaults_when_optional_fields_omitted(): void
    {
        $farmer = $this->createFarmerWithCompletedProfile();
        Sanctum::actingAs($farmer);

        $payload = [
            'name' => 'Vùng Tối Giản Mặc Định',
            'commune_code' => '28405',
            'area_value' => '1.20',
        ];

        $response = $this->postJson('/api/farmer/production-areas', $payload);

        $response->assertStatus(201)
            ->assertJson([
                'data' => [
                    'area_unit' => 'ha',
                    'is_gps_public' => false,
                    'status' => 'ACTIVE',
                    'exact_latitude' => null,
                    'exact_longitude' => null,
                ],
            ]);
    }

    /**
     * Test 18: FARMER can update their own production area successfully.
     */
    public function test_farmer_can_update_own_production_area_successfully(): void
    {
        $farmer = $this->createFarmerWithCompletedProfile();

        $area = ProductionArea::create([
            'farmer_id' => $farmer->id,
            'commune_code' => '28405',
            'name' => 'Vùng Ban Đầu',
            'area_value' => '2.00',
            'area_unit' => 'ha',
            'is_gps_public' => false,
        ]);

        Sanctum::actingAs($farmer);

        $updatePayload = [
            'name' => 'Tên Vùng Mới Cập Nhật',
            'area_value' => '3.80',
            'farming_standard' => 'GlobalGAP',
        ];

        $response = $this->putJson("/api/farmer/production-areas/{$area->id}", $updatePayload);

        $response->assertStatus(200)
            ->assertJson([
                'data' => [
                    'id' => $area->id,
                    'name' => 'Tên Vùng Mới Cập Nhật',
                    'area_value' => '3.80',
                    'farming_standard' => 'GlobalGAP',
                ],
            ]);

        $this->assertDatabaseHas('production_areas', [
            'id' => $area->id,
            'name' => 'Tên Vùng Mới Cập Nhật',
            'area_value' => 3.80,
            'farming_standard' => 'GlobalGAP',
        ]);
    }

    /**
     * Test 19: FARMER A cannot update FARMER B's production area (IDOR protection).
     */
    public function test_farmer_cannot_update_another_farmers_production_area_idor(): void
    {
        $farmerA = $this->createFarmerWithCompletedProfile();
        $farmerB = $this->createFarmerWithCompletedProfile();

        $areaA = ProductionArea::create([
            'farmer_id' => $farmerA->id,
            'commune_code' => '28405',
            'name' => 'Vùng Của Nông Dân A',
            'area_value' => '1.00',
            'is_gps_public' => false,
        ]);

        Sanctum::actingAs($farmerB);

        $response = $this->putJson("/api/farmer/production-areas/{$areaA->id}", [
            'name' => 'Cố Ý Chỉnh Sửa IDOR',
        ]);

        $response->assertStatus(403);

        $areaA->refresh();
        $this->assertEquals('Vùng Của Nông Dân A', $areaA->name);
    }

    /**
     * Test 20: Non-existent production area ID on update returns 404.
     */
    public function test_update_non_existent_production_area_returns_404(): void
    {
        $farmer = $this->createFarmerWithCompletedProfile();
        Sanctum::actingAs($farmer);

        $response = $this->putJson('/api/farmer/production-areas/999999', [
            'name' => 'Vùng Không Tồn Tại',
        ]);

        $response->assertStatus(404)
            ->assertJson([
                'message' => 'Không tìm thấy vùng sản xuất yêu cầu.',
            ]);
    }

    /**
     * Test 21: Can update status between ACTIVE and INACTIVE.
     */
    public function test_update_status_between_active_and_inactive(): void
    {
        $farmer = $this->createFarmerWithCompletedProfile();

        $area = ProductionArea::create([
            'farmer_id' => $farmer->id,
            'commune_code' => '28405',
            'name' => 'Vùng Đổi Trạng Thái',
            'area_value' => '1.50',
            'status' => 'ACTIVE',
        ]);

        Sanctum::actingAs($farmer);

        // Switch to INACTIVE
        $this->putJson("/api/farmer/production-areas/{$area->id}", [
            'status' => 'INACTIVE',
        ])->assertStatus(200)
            ->assertJsonPath('data.status', 'INACTIVE');

        $this->assertDatabaseHas('production_areas', [
            'id' => $area->id,
            'status' => 'INACTIVE',
        ]);

        // Switch back to ACTIVE
        $this->putJson("/api/farmer/production-areas/{$area->id}", [
            'status' => 'ACTIVE',
        ])->assertStatus(200)
            ->assertJsonPath('data.status', 'ACTIVE');

        $this->assertDatabaseHas('production_areas', [
            'id' => $area->id,
            'status' => 'ACTIVE',
        ]);
    }

    /**
     * Test 22: Update preserves existing GPS coordinates and privacy flag when omitted.
     */
    public function test_update_preserves_existing_gps_and_privacy_when_omitted(): void
    {
        $farmer = $this->createFarmerWithCompletedProfile();

        $area = ProductionArea::create([
            'farmer_id' => $farmer->id,
            'commune_code' => '28405',
            'name' => 'Vùng Giữ Nguyên GPS',
            'area_value' => '1.50',
            'exact_latitude' => '10.3555555',
            'exact_longitude' => '105.7888888',
            'is_gps_public' => false,
        ]);

        Sanctum::actingAs($farmer);

        $this->putJson("/api/farmer/production-areas/{$area->id}", [
            'name' => 'Chỉ Đổi Tên Vùng',
        ])->assertStatus(200);

        $area->refresh();
        $this->assertEquals('Chỉ Đổi Tên Vùng', $area->name);
        $this->assertEquals('10.3555555', $area->exact_latitude);
        $this->assertEquals('105.7888888', $area->exact_longitude);
        $this->assertFalse($area->is_gps_public);
    }

    /**
     * Test 23: Update can clear GPS coordinates when both are explicitly set to null.
     */
    public function test_update_can_clear_gps_when_both_set_to_null(): void
    {
        $farmer = $this->createFarmerWithCompletedProfile();

        $area = ProductionArea::create([
            'farmer_id' => $farmer->id,
            'commune_code' => '28405',
            'name' => 'Vùng Sẽ Xóa GPS',
            'area_value' => '1.50',
            'exact_latitude' => '10.3555555',
            'exact_longitude' => '105.7888888',
        ]);

        Sanctum::actingAs($farmer);

        $this->putJson("/api/farmer/production-areas/{$area->id}", [
            'exact_latitude' => null,
            'exact_longitude' => null,
        ])->assertStatus(200);

        $area->refresh();
        $this->assertNull($area->exact_latitude);
        $this->assertNull($area->exact_longitude);
    }

    /**
     * Test 24: Validation rejects area_value zero, negative, exceeding limit, or excess decimals.
     */
    public function test_validation_rejects_area_value_zero_negative_too_large_or_excess_decimals(): void
    {
        $farmer = $this->createFarmerWithCompletedProfile();
        Sanctum::actingAs($farmer);

        $basePayload = [
            'name' => 'Vùng Test Diện Tích',
            'commune_code' => '28405',
        ];

        // 1. Zero
        $this->postJson('/api/farmer/production-areas', array_merge($basePayload, ['area_value' => 0]))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['area_value']);

        // 2. Negative
        $this->postJson('/api/farmer/production-areas', array_merge($basePayload, ['area_value' => -2.5]))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['area_value']);

        // 3. Exceeding 999,999.99
        $this->postJson('/api/farmer/production-areas', array_merge($basePayload, ['area_value' => 1000000.00]))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['area_value']);

        // 4. Excess decimal places (3 decimals)
        $this->postJson('/api/farmer/production-areas', array_merge($basePayload, ['area_value' => 1.234]))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['area_value']);
    }

    /**
     * Test 25: Validation rejects non-existent commune, province-level code, or legacy code DT_MDT.
     */
    public function test_validation_rejects_non_existent_or_non_commune_administrative_codes(): void
    {
        $farmer = $this->createFarmerWithCompletedProfile();
        Sanctum::actingAs($farmer);

        $basePayload = [
            'name' => 'Vùng Test Mã Hành Chính',
            'area_value' => '1.50',
        ];

        // Non-existent code
        $this->postJson('/api/farmer/production-areas', array_merge($basePayload, ['commune_code' => '99999']))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['commune_code']);

        // Province-level code 82 (must be level = COMMUNE)
        $this->postJson('/api/farmer/production-areas', array_merge($basePayload, ['commune_code' => '82']))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['commune_code']);

        // Legacy code DT_MDT
        $this->postJson('/api/farmer/production-areas', array_merge($basePayload, ['commune_code' => 'DT_MDT']))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['commune_code']);
    }

    /**
     * Test 26: Validation rejects single GPS coordinate and out-of-bounds coordinates.
     */
    public function test_validation_rejects_single_gps_coordinate_and_out_of_bounds_coordinates(): void
    {
        $farmer = $this->createFarmerWithCompletedProfile();
        Sanctum::actingAs($farmer);

        $basePayload = [
            'name' => 'Vùng Test Tọa Độ GPS',
            'commune_code' => '28405',
            'area_value' => '1.50',
        ];

        // Only latitude provided
        $this->postJson('/api/farmer/production-areas', array_merge($basePayload, [
            'exact_latitude' => '10.3500000',
        ]))->assertStatus(422)->assertJsonValidationErrors(['exact_latitude']);

        // Only longitude provided
        $this->postJson('/api/farmer/production-areas', array_merge($basePayload, [
            'exact_longitude' => '105.7800000',
        ]))->assertStatus(422)->assertJsonValidationErrors(['exact_latitude']);

        // Latitude > 90
        $this->postJson('/api/farmer/production-areas', array_merge($basePayload, [
            'exact_latitude' => 91.0,
            'exact_longitude' => 105.7800000,
        ]))->assertStatus(422)->assertJsonValidationErrors(['exact_latitude']);

        // Longitude > 180
        $this->postJson('/api/farmer/production-areas', array_merge($basePayload, [
            'exact_latitude' => 10.3500000,
            'exact_longitude' => 181.0,
        ]))->assertStatus(422)->assertJsonValidationErrors(['exact_longitude']);

        // Coordinate with > 7 decimals
        $this->postJson('/api/farmer/production-areas', array_merge($basePayload, [
            'exact_latitude' => '10.12345678',
            'exact_longitude' => '105.1234567',
        ]))->assertStatus(422)->assertJsonValidationErrors(['exact_latitude']);
    }

    /**
     * Test 27: Validation rejects invalid area_unit and status enums.
     */
    public function test_validation_rejects_invalid_area_unit_and_status(): void
    {
        $farmer = $this->createFarmerWithCompletedProfile();
        Sanctum::actingAs($farmer);

        $basePayload = [
            'name' => 'Vùng Test Enum',
            'commune_code' => '28405',
            'area_value' => '1.50',
        ];

        // Invalid unit
        $this->postJson('/api/farmer/production-areas', array_merge($basePayload, ['area_unit' => 'km2']))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['area_unit']);

        // Invalid status
        $this->postJson('/api/farmer/production-areas', array_merge($basePayload, ['status' => 'PENDING']))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['status']);
    }

    /**
     * Test 28: Mass assignment protection ignores unfillable attributes safely.
     */
    public function test_mass_assignment_protection_ignores_unfillable_attributes(): void
    {
        $farmer = $this->createFarmerWithCompletedProfile();
        Sanctum::actingAs($farmer);

        $payload = [
            'id' => 7777,
            'name' => 'Vùng Kiểm Tra Mass Assignment',
            'commune_code' => '28405',
            'area_value' => '2.50',
            'created_at' => '2020-01-01 00:00:00',
            'admin_note' => 'Unauthorized Field',
        ];

        $response = $this->postJson('/api/farmer/production-areas', $payload);

        $response->assertStatus(201);
        $createdId = $response->json('data.id');
        $this->assertNotEquals(7777, $createdId);
        $this->assertDatabaseHas('production_areas', [
            'id' => $createdId,
            'name' => 'Vùng Kiểm Tra Mass Assignment',
        ]);
    }

    /**
     * Test 29: AdministrativeUnitSeeder populates all 8 post-2025 Southern Vietnam provinces and all 854 official communes without fabricating unverified centroids.
     */
    public function test_seeder_populates_all_8_southern_provinces_and_854_official_communes_without_unverified_centroids(): void
    {
        $this->seed(\Database\Seeders\AdministrativeUnitSeeder::class);

        $res = $this->getJson('/api/administrative-units');
        $res->assertStatus(200)
            ->assertJsonPath('total_provinces', 8);

        $provinces = collect($res->json('data'));
        $expectedCounts = [
            '75' => 95,
            '79' => 168,
            '80' => 96,
            '82' => 102,
            '86' => 124,
            '91' => 102,
            '92' => 103,
            '96' => 64,
        ];
        $this->assertEqualsCanonicalizing(array_keys($expectedCounts), $provinces->pluck('code')->all());

        $totalCommunes = 0;
        foreach ($provinces as $prov) {
            $code = $prov['code'];
            $this->assertCount($expectedCounts[$code], $prov['communes'], "Province {$code} must have {$expectedCounts[$code]} communes");
            $this->assertNull($prov['centroid_latitude'], "Province {$code} must not have fabricated centroid");
            $this->assertNull($prov['centroid_longitude'], "Province {$code} must not have fabricated centroid");

            foreach ($prov['communes'] as $comm) {
                $this->assertMatchesRegularExpression('/^\d{5}$/', $comm['code']);
                $this->assertNull($comm['centroid_latitude'], "Commune {$comm['code']} must not have unverified centroid");
                $this->assertNull($comm['centroid_longitude'], "Commune {$comm['code']} must not have unverified centroid");
                $totalCommunes++;
            }
        }

        $this->assertEquals(854, $totalCommunes);
    }

    /**
     * Test 30: GPS mismatch does NOT hard-block valid coordinates with 422, but surfaces an advisory gps_mismatch_warning in Resource.
     */
    public function test_gps_mismatch_allows_valid_coordinates_with_advisory_warning(): void
    {
        $this->seed(\Database\Seeders\AdministrativeUnitSeeder::class);

        $farmer = $this->createFarmerWithCompletedProfile();
        Sanctum::actingAs($farmer);

        // 1. Submitting TP.HCM coordinates (10.8370990, 106.8302630) for Dong Thap commune 28405 is NOT hard-blocked with 422,
        //    and returns an advisory gps_mismatch_warning in the 201 response!
        $mismatchRes = $this->postJson('/api/farmer/production-areas', [
            'name' => 'Vườn Tọa Độ TP.HCM Kèm Cảnh Báo',
            'commune_code' => '28405', // Xã Mỹ Đức Tây, Tỉnh Đồng Tháp
            'area_value' => '2.50',
            'area_unit' => 'ha',
            'exact_latitude' => '10.8370990',
            'exact_longitude' => '106.8302630',
        ]);

        $mismatchRes->assertStatus(201);
        $this->assertNotNull($mismatchRes->json('data.gps_mismatch_warning'));

        // 2. Submitting the same TP.HCM coordinates for Ward Long Binh (26833, TP.HCM - 79) succeeds with null warning!
        $matchRes = $this->postJson('/api/farmer/production-areas', [
            'name' => 'Vườn Đúng Địa Bàn Long Bình TP.HCM',
            'commune_code' => '26833', // Phường Long Bình, TP. Hồ Chí Minh
            'area_value' => '2.50',
            'area_unit' => 'ha',
            'exact_latitude' => '10.8370990',
            'exact_longitude' => '106.8302630',
        ]);

        $matchRes->assertStatus(201)
            ->assertJsonPath('data.gps_mismatch_warning', null);
    }

    /**
     * Test 31: Area unit ceiling prevents accidental 1500 ha entry while allowing 1500 m2.
     */
    public function test_area_unit_ceiling_rejects_1500_ha_and_accepts_1500_m2(): void
    {
        $farmer = $this->createFarmerWithCompletedProfile();
        Sanctum::actingAs($farmer);

        // 1500 ha is rejected as unit confusion (> 500 ha ceiling)
        $this->postJson('/api/farmer/production-areas', [
            'name' => 'Vườn Nhầm Đơn Vị 1500 ha',
            'commune_code' => '28405',
            'area_value' => '1500',
            'area_unit' => 'ha',
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['area_value']);

        // 1500 m2 is accepted
        $this->postJson('/api/farmer/production-areas', [
            'name' => 'Vườn Đúng Đơn Vị 1500 m2',
            'commune_code' => '28405',
            'area_value' => '1500',
            'area_unit' => 'm2',
        ])->assertStatus(201)
            ->assertJsonPath('data.area_value', '1500.00')
            ->assertJsonPath('data.area_unit', 'm2');
    }

    /**
     * Test 32: Farmer can update commune_code on an existing production area to resolve administrative mismatch,
     * and advisory GPS mismatch warning recomputes dynamically without hard-blocking valid GPS edits.
     */
    public function test_farmer_can_update_commune_code_and_recompute_advisory_gps_warning(): void
    {
        $this->seed(\Database\Seeders\AdministrativeUnitSeeder::class);

        $farmer = $this->createFarmerWithCompletedProfile();
        Sanctum::actingAs($farmer);

        // Start with TP.HCM coordinates tagged under Dong Thap (legacy mismatch state)
        $createRes = $this->postJson('/api/farmer/production-areas', [
            'name' => 'Vườn Cần Cập Nhật Địa Bàn',
            'commune_code' => '28405', // Xã Mỹ Đức Tây, Tỉnh Đồng Tháp
            'area_value' => '2.50',
            'area_unit' => 'ha',
            'exact_latitude' => '10.8370990',
            'exact_longitude' => '106.8302630',
        ])->assertStatus(201);

        $areaId = $createRes->json('data.id');
        $this->assertNotNull($createRes->json('data.gps_mismatch_warning'));

        // Update commune_code to Phường Long Bình (26833, Thành phố Hồ Chí Minh) matching the TP.HCM GPS
        $updateMatchRes = $this->putJson("/api/farmer/production-areas/{$areaId}", [
            'commune_code' => '26833',
            'exact_latitude' => '10.8370990',
            'exact_longitude' => '106.8302630',
        ]);

        $updateMatchRes->assertStatus(200)
            ->assertJsonPath('data.commune_code', '26833')
            ->assertJsonPath('data.commune.parent.code', '79')
            ->assertJsonPath('data.gps_mismatch_warning', null);

        $this->assertDatabaseHas('production_areas', [
            'id' => $areaId,
            'commune_code' => '26833',
        ]);

        // Switching back to a mismatched commune + valid GPS is still allowed (200) with advisory warning
        $updateMismatchRes = $this->putJson("/api/farmer/production-areas/{$areaId}", [
            'commune_code' => '28405',
            'exact_latitude' => '10.8370990',
            'exact_longitude' => '106.8302630',
        ]);

        $updateMismatchRes->assertStatus(200)
            ->assertJsonPath('data.commune_code', '28405');
        $this->assertNotNull($updateMismatchRes->json('data.gps_mismatch_warning'));

        // Invalid or province-level code on update must still be rejected with 422
        $this->putJson("/api/farmer/production-areas/{$areaId}", [
            'commune_code' => '79',
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['commune_code']);
    }

    /**
     * Test 33 (P1-2 & P1-3): Partial PUT validates effective merged GPS pair & 500 ha ceiling,
     * and blocks cross-tenant IDOR validation oracle with 403 before field checks.
     */
    public function test_p1_partial_put_guards_gps_pair_and_500_ha_ceiling_and_blocks_idor_validation_oracle(): void
    {
        $owner = $this->createFarmerWithCompletedProfile();
        $intruder = $this->createFarmerWithCompletedProfile();

        // Area with existing GPS & area_value = 1500.00 m2
        $area = ProductionArea::create([
            'farmer_id' => $owner->id,
            'commune_code' => '28405',
            'name' => 'Vườn Partial PUT P1',
            'area_value' => '1500.00',
            'area_unit' => 'm2',
            'exact_latitude' => '10.3512345',
            'exact_longitude' => '105.8912345',
            'is_gps_public' => false,
            'status' => 'ACTIVE',
        ]);

        // P1-3: Intruder sending invalid partial/validation fields on owner's area MUST receive 403 (NOT 422 oracle)
        Sanctum::actingAs($intruder);
        $this->putJson("/api/farmer/production-areas/{$area->id}", [
            'area_unit' => 'ha',
        ])->assertStatus(403);
        $this->putJson("/api/farmer/production-areas/{$area->id}", [
            'exact_latitude' => null,
        ])->assertStatus(403);

        Sanctum::actingAs($owner);

        // P1-2a: Clearing ONLY exact_latitude while exact_longitude exists MUST return 422 (never HTTP 500 CHECK error)
        $this->putJson("/api/farmer/production-areas/{$area->id}", [
            'exact_latitude' => null,
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['exact_latitude']);

        // P1-2b: Changing ONLY area_unit from m2 to ha on existing 1500.00 area MUST reject > 500 ha ceiling (422)
        $this->putJson("/api/farmer/production-areas/{$area->id}", [
            'area_unit' => 'ha',
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['area_value']);

        // Confirm DB remained clean and intact
        $area->refresh();
        $this->assertEquals('m2', $area->area_unit);
        $this->assertEquals('1500.00', $area->area_value);
        $this->assertEquals('10.3512345', $area->exact_latitude);
        $this->assertEquals('105.8912345', $area->exact_longitude);

        // Area with NULL GPS: setting ONLY exact_latitude MUST return 422
        $noGpsArea = ProductionArea::create([
            'farmer_id' => $owner->id,
            'commune_code' => '28405',
            'name' => 'Vườn Chưa Có GPS P1',
            'area_value' => '2.00',
            'area_unit' => 'ha',
            'status' => 'ACTIVE',
        ]);
        $this->putJson("/api/farmer/production-areas/{$noGpsArea->id}", [
            'exact_latitude' => '10.3512345',
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['exact_latitude']);
    }
}
