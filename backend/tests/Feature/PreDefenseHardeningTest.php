<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\AdministrativeUnit;
use App\Models\FarmerProfile;
use App\Models\User;
use App\Services\MekaAi\MekaAiService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * Pre-defense regression tests for M4, L2, and L3 hardening fixes.
 * Runs exclusively on isolated `mekagreen_testing` DB with zero real Gemini API calls.
 */
class PreDefenseHardeningTest extends TestCase
{
    use RefreshDatabase;

    private function seedAdministrativeCommune(): AdministrativeUnit
    {
        AdministrativeUnit::create([
            'code' => '82',
            'name' => 'Tỉnh Đồng Tháp',
            'level' => 'PROVINCE',
            'parent_code' => null,
            'is_active' => true,
        ]);

        return AdministrativeUnit::create([
            'code' => '82001',
            'name' => 'Xã Mỹ Xương',
            'level' => 'COMMUNE',
            'parent_code' => '82',
            'is_active' => true,
        ]);
    }

    public function test_m4_guest_is_blocked_from_drive_url_while_public_ai_greeting_still_works(): void
    {
        $called = 0;
        $stub = new class($called) extends MekaAiService {
            public function __construct(private int &$calledCount)
            {
                parent::__construct('fake-key', 'https://generativelanguage.googleapis.com/v1beta/openai', 'gemini-3.5-flash');
            }

            protected function requestNativeGenerateContent(string $endpoint, string $apiKey, array $payload, int $timeoutSeconds = 22): array
            {
                $this->calledCount++;
                return ['httpCode' => 200, 'rawResponse' => '{}', 'curlError' => ''];
            }
        };
        $this->app->instance(MekaAiService::class, $stub);

        // Guest attempting drive_url MUST be rejected with HTTP 401 before any outbound fetch or AI call
        $blocked = $this->postJson('/api/farming/ai-assistant', [
            'crop_name' => 'Xoài',
            'question' => 'Đọc giúp file này',
            'drive_url' => 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view',
        ]);
        $blocked->assertStatus(401)->assertJsonPath('success', false);
        $this->assertSame(0, $called);

        // Guest attempting camelCase driveUrl is also blocked
        $blockedCamel = $this->postJson('/api/farming/ai-assistant', [
            'crop_name' => 'Xoài',
            'question' => 'Đọc giúp file này',
            'driveUrl' => 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view',
        ]);
        $blockedCamel->assertStatus(401)->assertJsonPath('success', false);

        // Guest normal text question (fast-path greeting, 0 Gemini call) MUST continue working
        $allowedGreeting = $this->postJson('/api/farming/ai-assistant', [
            'crop_name' => 'Xoài',
            'question' => 'Xin chào',
        ]);
        $allowedGreeting->assertStatus(200)->assertJsonPath('success', true);
        $this->assertSame(0, $called);
    }

    public function test_l2_strict_http_url_schemes_and_max_lengths_are_enforced(): void
    {
        $commune = $this->seedAdministrativeCommune();

        $farmer = User::factory()->create([
            'role' => 'FARMER',
            'status' => 'ACTIVE',
        ]);
        Sanctum::actingAs($farmer);

        $badFarmerUrl = $this->putJson('/api/farmer/profile', [
            'farm_name' => 'Vườn Xoài Mẫu',
            'contact_person' => 'Nguyễn Văn A',
            'phone_contact' => '0912345678',
            'facebook_url' => 'ftp://invalid-scheme.example/profile',
            'commune_code' => $commune->code,
        ]);
        $badFarmerUrl->assertStatus(422)->assertJsonValidationErrors(['facebook_url']);

        $buyer = User::factory()->create([
            'role' => 'BUYER',
            'status' => 'ACTIVE',
        ]);
        Sanctum::actingAs($buyer);

        $oversizedBuyer = $this->putJson('/api/buyer/profile', [
            'company_name' => 'Công ty Thu Mua Mẫu',
            'buyer_type' => 'PURCHASING_COMPANY',
            'commune_code' => $commune->code,
            'address_detail' => 'Số 10 Đường ABC',
            'warehouse_info' => str_repeat('a', 1001),
            'target_crops' => str_repeat('b', 501),
        ]);
        $oversizedBuyer->assertStatus(422)->assertJsonValidationErrors(['warehouse_info', 'target_crops']);

        $admin = User::factory()->create([
            'role' => 'ADMIN',
            'status' => 'ACTIVE',
        ]);
        Sanctum::actingAs($admin);

        $adminBadFarmerUrl = $this->putJson("/api/admin/users/{$farmer->id}/profile", [
            'farm_name' => 'Vườn Xoài Mẫu',
            'contact_person' => 'Nguyễn Văn A',
            'phone_contact' => '0912345678',
            'facebook_url' => 'javascript:alert(1)',
            'commune_code' => $commune->code,
        ]);
        $adminBadFarmerUrl->assertStatus(422)->assertJsonValidationErrors(['facebook_url']);

        $adminOversizedBuyer = $this->putJson("/api/admin/users/{$buyer->id}/profile", [
            'company_name' => 'Công ty Thu Mua Mẫu',
            'buyer_type' => 'PURCHASING_COMPANY',
            'commune_code' => $commune->code,
            'address_detail' => 'Số 10 Đường ABC',
            'warehouse_info' => str_repeat('a', 1001),
            'target_crops' => str_repeat('b', 501),
        ]);
        $adminOversizedBuyer->assertStatus(422)->assertJsonValidationErrors(['warehouse_info', 'target_crops']);

        $badSourceUrl = $this->postJson('/api/admin/knowledge-sources', [
            'code' => 'src-test-bad-url',
            'title' => 'Tài liệu kiểm thử URL scheme',
            'author_organization' => 'SOFRI',
            'publisher' => 'Bộ NN&PTNT',
            'url' => 'ftp://files.example.org/doc.pdf',
        ]);
        $badSourceUrl->assertStatus(422)->assertJsonValidationErrors(['url']);

        $oversizedContactSearch = $this->getJson('/api/admin/contact-submissions?search=' . str_repeat('x', 151));
        $oversizedContactSearch->assertStatus(422)->assertJsonValidationErrors(['search']);
    }

    public function test_l3_farmer_dashboard_profile_completed_matches_user_is_profile_complete(): void
    {
        $commune = $this->seedAdministrativeCommune();

        $farmer = User::factory()->create([
            'role' => 'FARMER',
            'status' => 'ACTIVE',
        ]);

        // Missing contact_person -> BOTH User::isProfileComplete() and /api/farmer/dashboard must return false
        $profile = FarmerProfile::create([
            'user_id' => $farmer->id,
            'farm_name' => 'Vườn Thiếu Người Liên Hệ',
            'contact_person' => '',
            'phone_contact' => '0912345678',
            'commune_code' => $commune->code,
        ]);

        $this->assertFalse($farmer->fresh()->isProfileComplete());

        Sanctum::actingAs($farmer);
        $dashBefore = $this->getJson('/api/farmer/dashboard');
        $dashBefore->assertStatus(200)->assertJsonPath('data.profile_completed', false);

        // Once contact_person is populated -> BOTH return true
        $profile->contact_person = 'Nguyễn Văn B';
        $profile->save();

        $this->assertTrue($farmer->fresh()->isProfileComplete());
        $dashAfter = $this->getJson('/api/farmer/dashboard');
        $dashAfter->assertStatus(200)->assertJsonPath('data.profile_completed', true);
    }
}
