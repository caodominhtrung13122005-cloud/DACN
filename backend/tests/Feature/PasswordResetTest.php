<?php

namespace Tests\Feature;

use App\Mail\PasswordResetOtpMail;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\RateLimiter;
use Tests\TestCase;

class PasswordResetTest extends TestCase
{
    use RefreshDatabase;

    private function createActiveUser(array $overrides = []): User
    {
        return User::create(array_merge([
            'phone' => '0912345678',
            'email' => 'farmer.reset@mekagreen.local',
            'password' => Hash::make('OldPassword123'),
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Nguyễn Văn An',
            'status' => 'ACTIVE',
        ], $overrides));
    }

    public function test_forgot_password_sends_6_digit_otp_and_stores_hashed_token(): void
    {
        Mail::fake();
        $user = $this->createActiveUser();

        $response = $this->postJson('/api/forgot-password', [
            'email' => 'FARMER.RESET@MEKAGREEN.LOCAL',
        ]);

        $response->assertStatus(200)
            ->assertJsonPath('expires_in_minutes', 15);

        $capturedOtp = null;
        Mail::assertSent(PasswordResetOtpMail::class, function (PasswordResetOtpMail $mail) use ($user, &$capturedOtp) {
            $capturedOtp = $mail->otpCode;

            return $mail->hasTo($user->email)
                && preg_match('/^\d{6}$/', $mail->otpCode) === 1
                && $mail->recipientName === $user->full_name;
        });

        $record = DB::table('password_reset_tokens')->where('email', 'farmer.reset@mekagreen.local')->first();
        $this->assertNotNull($record);
        $this->assertNotSame($capturedOtp, $record->token, 'OTP must be stored hashed, never plaintext.');
        $this->assertTrue(Hash::check((string) $capturedOtp, (string) $record->token));
        $this->assertSame(0, (int) $record->attempts);
    }

    public function test_forgot_password_unknown_email_returns_neutral_200_without_sending_mail(): void
    {
        Mail::fake();

        $response = $this->postJson('/api/forgot-password', [
            'email' => 'khongtontai@mekagreen.local',
        ]);

        $response->assertStatus(200);
        Mail::assertNothingSent();
        $this->assertDatabaseCount('password_reset_tokens', 0);
    }

    public function test_forgot_password_rejects_suspended_account_without_sending_mail(): void
    {
        Mail::fake();
        $this->createActiveUser([
            'phone' => '0988111222',
            'email' => 'suspended@mekagreen.local',
            'status' => 'SUSPENDED',
        ]);

        $response = $this->postJson('/api/forgot-password', [
            'email' => 'suspended@mekagreen.local',
        ]);

        $response->assertStatus(403)
            ->assertJsonPath('code', 'ACCOUNT_SUSPENDED');
        Mail::assertNothingSent();
        $this->assertDatabaseCount('password_reset_tokens', 0);
    }

    public function test_reset_password_with_valid_otp_updates_password_revokes_tokens_and_invalidates_otp(): void
    {
        Mail::fake();
        $user = $this->createActiveUser();
        $user->createToken('old-device');
        $this->assertSame(1, $user->tokens()->count());

        $this->postJson('/api/forgot-password', ['email' => $user->email])->assertStatus(200);

        $capturedOtp = '';
        Mail::assertSent(PasswordResetOtpMail::class, function (PasswordResetOtpMail $mail) use (&$capturedOtp) {
            $capturedOtp = $mail->otpCode;

            return true;
        });

        $resetRes = $this->postJson('/api/reset-password', [
            'email' => $user->email,
            'otp' => $capturedOtp,
            'password' => 'NewSecret123',
            'password_confirmation' => 'NewSecret123',
        ]);

        $resetRes->assertStatus(200);

        $user->refresh();
        $this->assertTrue(Hash::check('NewSecret123', $user->password));
        $this->assertFalse(Hash::check('OldPassword123', $user->password));
        $this->assertSame(0, $user->tokens()->count(), 'All old Sanctum tokens must be revoked.');
        $this->assertDatabaseMissing('password_reset_tokens', ['email' => $user->email]);

        // Reusing the same OTP must fail
        $this->postJson('/api/reset-password', [
            'email' => $user->email,
            'otp' => $capturedOtp,
            'password' => 'AnotherPass123',
            'password_confirmation' => 'AnotherPass123',
        ])->assertStatus(422);

        // New password works for login
        $this->postJson('/api/login', [
            'phone' => $user->email,
            'password' => 'NewSecret123',
        ])->assertStatus(200);
    }

    public function test_reset_password_rejects_expired_otp_and_cleans_up(): void
    {
        $user = $this->createActiveUser();

        DB::table('password_reset_tokens')->insert([
            'email' => $user->email,
            'token' => Hash::make('123456'),
            'attempts' => 0,
            'expires_at' => Carbon::now()->subMinute(),
            'created_at' => Carbon::now()->subMinutes(16),
        ]);

        $this->postJson('/api/reset-password', [
            'email' => $user->email,
            'otp' => '123456',
            'password' => 'NewSecret123',
            'password_confirmation' => 'NewSecret123',
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['otp']);

        $this->assertDatabaseMissing('password_reset_tokens', ['email' => $user->email]);
    }

    public function test_reset_password_invalidates_otp_after_five_wrong_attempts(): void
    {
        $user = $this->createActiveUser();

        DB::table('password_reset_tokens')->insert([
            'email' => $user->email,
            'token' => Hash::make('654321'),
            'attempts' => 4,
            'expires_at' => Carbon::now()->addMinutes(10),
            'created_at' => Carbon::now(),
        ]);

        $this->postJson('/api/reset-password', [
            'email' => $user->email,
            'otp' => '000000',
            'password' => 'NewSecret123',
            'password_confirmation' => 'NewSecret123',
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['otp']);

        $this->assertDatabaseMissing('password_reset_tokens', ['email' => $user->email]);
    }

    public function test_forgot_password_rate_limits_excessive_requests(): void
    {
        Mail::fake();
        $user = $this->createActiveUser([
            'phone' => '0977111222',
            'email' => 'ratelimit@mekagreen.local',
        ]);
        RateLimiter::clear('password-reset-send|' . $user->email . '|127.0.0.1');

        for ($i = 0; $i < 3; $i++) {
            $this->postJson('/api/forgot-password', ['email' => $user->email])->assertStatus(200);
        }

        $this->postJson('/api/forgot-password', ['email' => $user->email])
            ->assertStatus(429);
    }
}
