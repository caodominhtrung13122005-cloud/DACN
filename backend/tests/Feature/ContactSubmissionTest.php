<?php

namespace Tests\Feature;

use App\Models\ContactSubmission;
use App\Models\PortalNotification;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class ContactSubmissionTest extends TestCase
{
    use RefreshDatabase;

    private function createUser(string $role, string $email): User
    {
        return User::create([
            'full_name' => 'Test ' . $role,
            'email' => $email,
            'phone' => '09' . random_int(10000000, 99999999),
            'password' => Hash::make('Password@123'),
            'role' => $role,
            'account_type' => 'INDIVIDUAL',
            'status' => 'ACTIVE',
        ]);
    }

    public function test_guest_can_submit_contact_form_and_notify_active_admins(): void
    {
        $admin = $this->createUser('ADMIN', 'admin-contact@test.local');

        $response = $this->postJson('/api/contact-submissions', [
            'full_name' => 'Nguyễn Văn Minh',
            'email' => 'MINH.VUON@Example.COM',
            'phone' => '0912 345 678',
            'message' => 'Tôi ở Đồng Tháp muốn tìm hiểu cách đăng ký vùng trồng xoài trên MEKAGREEN.',
        ]);

        $response->assertStatus(201)
            ->assertJsonPath('data.full_name', 'Nguyễn Văn Minh')
            ->assertJsonPath('data.status', ContactSubmission::STATUS_NEW);

        $refCode = (string) $response->json('data.reference_code');
        $this->assertMatchesRegularExpression('/^LH-\d{4}-[A-Z0-9]{6}$/', $refCode);

        $this->assertDatabaseHas('contact_submissions', [
            'reference_code' => $refCode,
            'email' => 'minh.vuon@example.com',
            'phone' => '0912 345 678',
            'status' => ContactSubmission::STATUS_NEW,
        ]);

        $this->assertDatabaseHas('portal_notifications', [
            'user_id' => $admin->id,
            'type' => 'CONTACT_SUBMISSION_NEW',
            'action_url' => '/admin/contacts',
        ]);
    }

    public function test_public_contact_form_validates_invalid_payload(): void
    {
        $response = $this->postJson('/api/contact-submissions', [
            'full_name' => 'A',
            'email' => 'not-an-email',
            'phone' => 'abc',
            'message' => 'Ngắn',
        ]);

        $response->assertStatus(422)
            ->assertJsonValidationErrors(['full_name', 'email', 'phone', 'message']);
    }

    public function test_admin_can_list_search_and_update_contact_submissions_while_non_admin_is_blocked(): void
    {
        $admin = $this->createUser('ADMIN', 'admin-inbox@test.local');
        $farmer = $this->createUser('FARMER', 'farmer-inbox@test.local');

        $first = ContactSubmission::create([
            'reference_code' => 'LH-2026-AAA111',
            'full_name' => 'Lê Thị Hoa',
            'email' => 'hoa@vinhlong.vn',
            'phone' => '0909111222',
            'message' => 'Hợp tác xã bưởi da xanh Vĩnh Long cần trao đổi kết nối đầu ra.',
            'status' => ContactSubmission::STATUS_NEW,
        ]);

        ContactSubmission::create([
            'reference_code' => 'LH-2026-BBB222',
            'full_name' => 'Trần Quốc Bảo',
            'email' => 'bao@cantho.vn',
            'phone' => '0909333444',
            'message' => 'Đơn vị thu mua lúa gạo tại Cần Thơ muốn hợp tác.',
            'status' => ContactSubmission::STATUS_RESOLVED,
        ]);

        $this->getJson('/api/admin/contact-submissions')->assertStatus(401);
        $this->actingAs($farmer, 'sanctum')
            ->getJson('/api/admin/contact-submissions')
            ->assertStatus(403);

        $searchRes = $this->actingAs($admin, 'sanctum')
            ->getJson('/api/admin/contact-submissions?status=NEW&search=AAA111');

        $searchRes->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.reference_code', 'LH-2026-AAA111')
            ->assertJsonPath('summary.total', 2)
            ->assertJsonPath('summary.new_count', 1)
            ->assertJsonPath('summary.resolved_count', 1);

        $updateRes = $this->actingAs($admin, 'sanctum')
            ->patchJson('/api/admin/contact-submissions/' . $first->id, [
                'status' => ContactSubmission::STATUS_IN_PROGRESS,
                'admin_note' => 'Đã gọi điện xác nhận nhu cầu hợp tác xã.',
            ]);

        $updateRes->assertStatus(200)
            ->assertJsonPath('data.status', ContactSubmission::STATUS_IN_PROGRESS)
            ->assertJsonPath('data.admin_note', 'Đã gọi điện xác nhận nhu cầu hợp tác xã.')
            ->assertJsonPath('data.handler.id', $admin->id);
    }

    public function test_public_contact_endpoint_enforces_rate_limit(): void
    {
        $payload = [
            'full_name' => 'Người dùng kiểm thử',
            'email' => 'ratelimit@test.local',
            'phone' => '0988777666',
            'message' => 'Nội dung kiểm thử giới hạn tần suất gửi liên hệ.',
        ];

        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/contact-submissions', $payload)->assertStatus(201);
        }

        $this->postJson('/api/contact-submissions', $payload)->assertStatus(429);
        $this->assertSame(5, ContactSubmission::count());
        $this->assertSame(0, PortalNotification::count());
    }
}
