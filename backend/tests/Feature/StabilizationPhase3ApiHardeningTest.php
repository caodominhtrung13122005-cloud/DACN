<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\AdministrativeUnit;
use App\Models\Crop;
use App\Models\CropCategory;
use App\Models\FarmerProfile;
use App\Models\ProductionArea;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class StabilizationPhase3ApiHardeningTest extends TestCase
{
    use RefreshDatabase;

    private User $farmerA;
    private User $farmerB;
    private ProductionArea $areaA;

    protected function setUp(): void
    {
        parent::setUp();

        AdministrativeUnit::firstOrCreate(
            ['code' => '82'],
            ['name' => 'Tỉnh Đồng Tháp', 'level' => 'PROVINCE', 'parent_code' => null]
        );
        AdministrativeUnit::firstOrCreate(
            ['code' => '82001'],
            ['name' => 'Xã Mỹ Xương', 'level' => 'COMMUNE', 'parent_code' => '82']
        );

        $this->farmerA = User::create([
            'full_name' => 'Farmer P3 A',
            'email' => 'farmer.p3a@mekagreen.test',
            'phone' => '0900334401',
            'password' => Hash::make('Password123!'),
            'role' => 'FARMER',
            'status' => 'ACTIVE',
        ]);
        FarmerProfile::create([
            'user_id' => $this->farmerA->id,
            'farm_name' => 'Vườn P3 A',
            'contact_person' => 'Farmer A',
            'phone_contact' => '0900334401',
            'commune_code' => '82001',
            'address_detail' => 'Ấp 1',
        ]);

        $this->farmerB = User::create([
            'full_name' => 'Farmer P3 B',
            'email' => 'farmer.p3b@mekagreen.test',
            'phone' => '0900334402',
            'password' => Hash::make('Password123!'),
            'role' => 'FARMER',
            'status' => 'ACTIVE',
        ]);

        $this->areaA = ProductionArea::create([
            'farmer_id' => $this->farmerA->id,
            'commune_code' => '82001',
            'name' => 'Vườn P3 Hợp Lệ',
            'area_value' => 1.00,
            'area_unit' => 'ha',
            'is_gps_public' => false,
            'is_stats_public' => false,
            'status' => 'ACTIVE',
        ]);
    }

    public function test_p3_02_numeric_id_constraints_handle_valid_missing_malformed_and_idor_cleanly(): void
    {
        // Unauthenticated -> 401 on valid numeric ID, 404 on malformed ID
        $this->getJson("/api/farmer/production-areas/{$this->areaA->id}")->assertStatus(401);
        $this->getJson('/api/farmer/production-areas/not-a-number')->assertStatus(404);
        $this->getJson('/api/buyer/approved-supplies/abc')->assertStatus(404);
        $this->getJson('/api/admin/users/abc')->assertStatus(404);

        // Authenticated Owner (Farmer A)
        Sanctum::actingAs($this->farmerA);
        $this->getJson("/api/farmer/production-areas/{$this->areaA->id}")
            ->assertStatus(200)
            ->assertJsonPath('data.id', $this->areaA->id);

        // Non-existent numeric ID -> 404
        $this->getJson('/api/farmer/production-areas/999999')->assertStatus(404);

        // Malformed non-numeric IDs -> 404 cleanly (never 500)
        $this->getJson('/api/farmer/production-areas/abc')->assertStatus(404);
        $this->getJson('/api/farmer/seasons/abc')->assertStatus(404);
        $this->getJson('/api/farmer/reminders/abc')->assertStatus(404);
        $this->getJson('/api/agreements/abc')->assertStatus(404);

        // IDOR protection still intact: Farmer B accessing Farmer A's numeric ID -> 403
        app('auth')->forgetGuards();
        Sanctum::actingAs($this->farmerB);
        $this->getJson("/api/farmer/production-areas/{$this->areaA->id}")->assertStatus(403);
    }

    public function test_p3_02_string_slug_crop_route_remains_unaffected_by_where_number(): void
    {
        $cat = CropCategory::firstOrCreate(
            ['key' => 'fruit'],
            ['name' => 'Cây ăn trái', 'slug' => 'cay-an-trai', 'display_order' => 1]
        );

        Crop::create([
            'category_id' => $cat->id,
            'code' => 'BUOI_P3',
            'common_name' => 'Bưởi da xanh P3',
            'scientific_name' => 'Citrus maxima',
            'slug' => 'buoi-da-xanh-p3',
            'short_description' => 'Mô tả kiểm thử slug P3.',
            'authoring_status' => 'verified',
            'is_public' => true,
            'reviewed_by' => 'Agronomist QA',
            'reviewed_at' => now(),
        ]);

        $this->getJson('/api/crops/buoi-da-xanh-p3')
            ->assertStatus(200)
            ->assertJsonPath('data.slug', 'buoi-da-xanh-p3');
    }
}
