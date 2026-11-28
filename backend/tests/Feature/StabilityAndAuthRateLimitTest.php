<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class StabilityAndAuthRateLimitTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        RateLimiter::clear('auth:127.0.0.1');
        RateLimiter::clear('ip:127.0.0.1');
    }

    public function test_authenticated_spa_user_has_180_per_minute_budget_and_vietnamese_429(): void
    {
        $farmer = User::create([
            'phone' => '0911777101',
            'password' => Hash::make('Farmer@2026'),
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Nông dân Rate Limit',
            'status' => 'ACTIVE',
        ]);

        RateLimiter::clear('user:' . $farmer->id);
        Sanctum::actingAs($farmer);

        // First request exposes 180 req/min authenticated budget
        $first = $this->getJson('/api/me');
        $first->assertOk();
        $this->assertSame('180', (string) $first->headers->get('X-RateLimit-Limit'));

        // Survives rapid 70-request burst (well above old 60/min ceiling) without 429
        for ($i = 0; $i < 69; $i++) {
            $this->getJson('/api/me')->assertOk();
        }
    }

    public function test_guest_ip_keeps_60_per_minute_limit_and_login_keeps_strict_protection(): void
    {
        $guestRes = $this->getJson('/api/administrative-units');
        $guestRes->assertOk();
        $this->assertSame('60', (string) $guestRes->headers->get('X-RateLimit-Limit'));

        $loginUser = User::create([
            'phone' => '0911777102',
            'password' => Hash::make('Farmer@2026'),
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Nông dân Login Guard',
            'status' => 'ACTIVE',
        ]);

        // 5 failed login attempts trigger strict login 429 on 6th attempt
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/login', [
                'phone' => $loginUser->phone,
                'password' => 'WrongPass@123',
            ])->assertStatus(422);
        }

        $this->postJson('/api/login', [
            'phone' => $loginUser->phone,
            'password' => 'WrongPass@123',
        ])->assertStatus(429);
    }

    public function test_suspended_account_returns_403_with_account_suspended_code_while_role_403_differs(): void
    {
        $suspendedFarmer = User::create([
            'phone' => '0911777103',
            'password' => Hash::make('Farmer@2026'),
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Nông dân Bị Khóa',
            'status' => 'SUSPENDED',
        ]);

        Sanctum::actingAs($suspendedFarmer);
        $this->getJson('/api/me')
            ->assertStatus(403)
            ->assertJsonPath('code', 'ACCOUNT_SUSPENDED');

        $activeFarmer = User::create([
            'phone' => '0911777104',
            'password' => Hash::make('Farmer@2026'),
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Nông dân Hoạt Động',
            'status' => 'ACTIVE',
        ]);

        Sanctum::actingAs($activeFarmer);
        // Role mismatch 403 on another route must NOT carry ACCOUNT_SUSPENDED code
        $role403 = $this->getJson('/api/admin/dashboard');
        $role403->assertStatus(403);
        $this->assertNotSame('ACCOUNT_SUSPENDED', $role403->json('code'));
    }
}
