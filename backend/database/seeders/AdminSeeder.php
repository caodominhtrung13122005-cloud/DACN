<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class AdminSeeder extends Seeder
{
    /**
     * Provision or verify the ADMIN account strictly from environment configuration.
     * Never hardcodes passwords or fallback credentials; skips safely when ENV is missing.
     */
    public function run(): void
    {
        $phone = trim((string) config('mekagreen.admin_seed.phone', ''));
        $password = (string) config('mekagreen.admin_seed.password', '');
        $email = config('mekagreen.admin_seed.email');
        $email = $email !== null && trim((string) $email) !== '' ? trim((string) $email) : null;
        $fullName = trim((string) config('mekagreen.admin_seed.full_name', ''));

        if ($phone === '' || $password === '') {
            $this->command?->warn('AdminSeeder skipped: ADMIN_PHONE or ADMIN_PASSWORD is not configured in ENV. Owner setup required.');
            return;
        }

        if (! preg_match('/^0[35789][0-9]{8}$/', $phone)) {
            $this->command?->warn('AdminSeeder skipped: ADMIN_PHONE format is invalid (expected 10-digit VN mobile number).');
            return;
        }

        if (strlen($password) < 8) {
            $this->command?->warn('AdminSeeder skipped: ADMIN_PASSWORD must be at least 8 characters.');
            return;
        }

        if ($fullName === '') {
            $this->command?->warn('AdminSeeder skipped: ADMIN_FULL_NAME is not configured in ENV. Owner setup required.');
            return;
        }

        $existingByPhone = User::where('phone', $phone)->first();
        if ($existingByPhone) {
            if (! $existingByPhone->isAdmin()) {
                $this->command?->error("AdminSeeder aborted: existing account (id={$existingByPhone->id}) with this phone has non-ADMIN role '{$existingByPhone->role}'.");
                return;
            }

            $this->command?->info("AdminSeeder: existing ADMIN account verified (id={$existingByPhone->id}).");
            return;
        }

        if ($email !== null) {
            $existingByEmail = User::where('email', $email)->first();
            if ($existingByEmail) {
                $this->command?->error("AdminSeeder aborted: ADMIN_EMAIL collides with existing user (id={$existingByEmail->id}).");
                return;
            }
        }

        $admin = User::create([
            'phone' => $phone,
            'email' => $email,
            'password' => Hash::make($password),
            'role' => 'ADMIN',
            'account_type' => null,
            'full_name' => $fullName,
            'status' => 'ACTIVE',
        ]);

        $this->command?->info("AdminSeeder: created ADMIN account (id={$admin->id}).");
    }
}
