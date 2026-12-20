<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\LoginRequest;
use App\Http\Requests\RegisterRequest;
use App\Mail\PasswordResetOtpMail;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Laravel\Sanctum\PersonalAccessToken;
use Throwable;

class AuthController extends Controller
{
    /**
     * Register a new FARMER or BUYER user.
     * Sanctum SPA cookie session auth is used.
     */
    public function register(RegisterRequest $request): JsonResponse
    {
        $validated = $request->validated();

        $role = $validated['role'];
        $accountType = $role === 'FARMER' ? $validated['account_type'] : null;

        $user = User::create([
            'phone' => $validated['phone'],
            'email' => $validated['email'] ?? null,
            'password' => Hash::make($validated['password']),
            'role' => $role,
            'account_type' => $accountType,
            'full_name' => $validated['full_name'],
            'status' => 'ACTIVE',
        ]);

        Auth::login($user);

        if ($request->hasSession()) {
            $request->session()->regenerate();
        }

        return response()->json([
            'message' => 'Đăng ký tài khoản thành công.',
            'user' => $user,
        ], 201);
    }

    /**
     * Authenticate user with phone and password.
     * Regenerates session on success, enforces rate limiting, and rejects suspended accounts.
     */
    public function login(LoginRequest $request): JsonResponse
    {
        $loginInput = trim($request->input('phone'));
        $throttleKey = Str::transliterate(Str::lower($loginInput) . '|' . $request->ip());

        if (RateLimiter::tooManyAttempts($throttleKey, 5)) {
            $seconds = RateLimiter::availableIn($throttleKey);

            return response()->json([
                'message' => 'Bạn đã thử đăng nhập quá nhiều lần. Vui lòng thử lại sau ' . $seconds . ' giây.',
                'retry_after' => $seconds,
            ], 429);
        }

        $isEmail = (bool) filter_var($loginInput, FILTER_VALIDATE_EMAIL);
        $credentials = [
            $isEmail ? 'email' : 'phone' => $loginInput,
            'password' => $request->input('password'),
        ];

        if (! Auth::guard('web')->attempt($credentials, $request->boolean('remember'))) {
            RateLimiter::hit($throttleKey, 60);

            return response()->json([
                'message' => 'Thông tin đăng nhập không chính xác.',
                'errors' => [
                    'credentials' => ['Thông tin đăng nhập không chính xác.'],
                ],
            ], 422);
        }

        /** @var \App\Models\User $user */
        $user = Auth::user();

        if ($user->status === 'SUSPENDED') {
            Auth::guard('web')->logout();

            if ($request->hasSession()) {
                $request->session()->invalidate();
                $request->session()->regenerateToken();
            }

            return response()->json([
                'message' => 'Tài khoản của bạn đã bị tạm khóa. Vui lòng liên hệ quản trị viên.',
                'code' => 'ACCOUNT_SUSPENDED',
            ], 403);
        }

        RateLimiter::clear($throttleKey);

        if ($request->hasSession()) {
            $request->session()->regenerate();
        }

        $user->load(['farmerProfile.commune.parent', 'buyerProfile.commune.parent']);

        return response()->json([
            'message' => 'Đăng nhập thành công.',
            'user' => $user,
            'is_profile_completed' => $user->isProfileComplete(),
        ], 200);
    }

    /**
     * Log out current user, invalidate session, and regenerate CSRF token.
     */
    public function logout(Request $request): JsonResponse
    {
        Auth::guard('web')->logout();

        if ($request->hasSession()) {
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }

        Auth::forgetGuards();

        return response()->json([
            'message' => 'Đăng xuất thành công.',
        ], 200);
    }

    /**
     * Get the authenticated user with profile status.
     */
    public function me(Request $request): JsonResponse
    {
        /** @var \App\Models\User $user */
        $user = $request->user();
        $user->load(['farmerProfile.commune.parent', 'buyerProfile.commune.parent']);

        return response()->json([
            'user' => $user,
            'is_profile_completed' => $user->isProfileComplete(),
            'profile' => $user->isFarmer() ? $user->farmerProfile : ($user->isBuyer() ? $user->buyerProfile : null),
        ], 200);
    }

    /**
     * Change password for the currently authenticated active user (FARMER, BUYER, or ADMIN).
     * Endpoint: POST /api/change-password
     */
    public function changePassword(Request $request): JsonResponse
    {
        /** @var \App\Models\User $user */
        $user = $request->user();

        $validated = $request->validate([
            'current_password' => ['required', 'string'],
            'password' => ['required', 'string', 'min:8', 'max:128', 'confirmed', 'different:current_password'],
        ], [
            'current_password.required' => 'Vui lòng nhập mật khẩu hiện tại.',
            'password.required' => 'Vui lòng nhập mật khẩu mới.',
            'password.min' => 'Mật khẩu mới cần tối thiểu 8 ký tự.',
            'password.confirmed' => 'Mật khẩu xác nhận không khớp.',
            'password.different' => 'Mật khẩu mới phải khác mật khẩu hiện tại.',
        ]);

        if (! Hash::check($validated['current_password'], $user->password)) {
            return response()->json([
                'message' => 'Mật khẩu hiện tại không chính xác.',
                'errors' => [
                    'current_password' => ['Mật khẩu hiện tại không chính xác.'],
                ],
            ], 422);
        }

        $user->password = Hash::make($validated['password']);
        $user->save();

        // Revoke any other API bearer tokens while keeping the current session/token intact.
        // Note: Sanctum SPA cookie sessions attach a TransientToken (which has no ->id property).
        $currentToken = $user->currentAccessToken();
        if ($currentToken instanceof PersonalAccessToken) {
            $user->tokens()->where('id', '!=', $currentToken->id)->delete();
        } else {
            $user->tokens()->delete();
        }

        if ($request->hasSession()) {
            $request->session()->regenerate();
        }

        return response()->json([
            'message' => 'Đổi mật khẩu thành công.',
        ], 200);
    }

    /**
     * Request a 6-digit password reset OTP sent to the user's registered email address.
     * Endpoint: POST /api/forgot-password
     */
    public function forgotPassword(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'string', 'email', 'max:255'],
        ], [
            'email.required' => 'Vui lòng nhập địa chỉ email đã đăng ký.',
            'email.email' => 'Địa chỉ email không đúng định dạng.',
        ]);

        $normalizedEmail = Str::lower(trim($validated['email']));
        $throttleKey = 'password-reset-send|' . $normalizedEmail . '|' . $request->ip();

        if (RateLimiter::tooManyAttempts($throttleKey, 3)) {
            $seconds = RateLimiter::availableIn($throttleKey);

            return response()->json([
                'message' => 'Bạn đã yêu cầu gửi mã quá nhiều lần. Vui lòng thử lại sau ' . $seconds . ' giây.',
                'retry_after' => $seconds,
            ], 429);
        }

        RateLimiter::hit($throttleKey, 60);

        $user = User::whereRaw('LOWER(email) = ?', [$normalizedEmail])->first();

        if ($user instanceof User && $user->status === 'SUSPENDED') {
            return response()->json([
                'message' => 'Tài khoản của bạn đang bị tạm khóa. Vui lòng liên hệ quản trị viên.',
                'code' => 'ACCOUNT_SUSPENDED',
            ], 403);
        }

        if ($user instanceof User && $user->status === 'ACTIVE' && ! empty($user->email)) {
            $otpCode = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
            $expiresInMinutes = 15;
            $now = Carbon::now();

            DB::table('password_reset_tokens')->updateOrInsert(
                ['email' => $normalizedEmail],
                [
                    'token' => Hash::make($otpCode),
                    'attempts' => 0,
                    'expires_at' => $now->copy()->addMinutes($expiresInMinutes),
                    'created_at' => $now,
                ]
            );

            try {
                Mail::to($user->email)->send(
                    new PasswordResetOtpMail($user->full_name, $otpCode, $expiresInMinutes)
                );
            } catch (Throwable $e) {
                DB::table('password_reset_tokens')->where('email', $normalizedEmail)->delete();
                Log::warning('Password reset OTP email dispatch failed', [
                    'exception' => get_class($e),
                    'email_hash' => hash('sha256', $normalizedEmail),
                ]);

                return response()->json([
                    'message' => 'Hệ thống gửi email hiện đang tạm gián đoạn. Vui lòng kiểm tra cấu hình email hoặc thử lại sau ít phút.',
                ], 503);
            }
        }

        return response()->json([
            'message' => 'Nếu email này đã được đăng ký trong hệ thống MEKAGREEN, mã xác nhận 6 số đã được gửi tới hộp thư của bạn (có hiệu lực 15 phút).',
            'expires_in_minutes' => 15,
        ], 200);
    }

    /**
     * Verify the 6-digit email OTP and reset the user's password.
     * Endpoint: POST /api/reset-password
     */
    public function resetPassword(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'string', 'email', 'max:255'],
            'otp' => ['required', 'string', 'regex:/^\d{6}$/'],
            'password' => ['required', 'string', 'min:8', 'max:128', 'confirmed'],
        ], [
            'email.required' => 'Vui lòng nhập địa chỉ email.',
            'email.email' => 'Địa chỉ email không đúng định dạng.',
            'otp.required' => 'Vui lòng nhập mã xác nhận 6 số.',
            'otp.regex' => 'Mã xác nhận phải gồm đúng 6 chữ số.',
            'password.required' => 'Vui lòng nhập mật khẩu mới.',
            'password.min' => 'Mật khẩu mới cần tối thiểu 8 ký tự.',
            'password.confirmed' => 'Mật khẩu xác nhận không khớp.',
        ]);

        $normalizedEmail = Str::lower(trim($validated['email']));
        $throttleKey = 'password-reset-verify|' . $normalizedEmail . '|' . $request->ip();

        if (RateLimiter::tooManyAttempts($throttleKey, 5)) {
            $seconds = RateLimiter::availableIn($throttleKey);

            return response()->json([
                'message' => 'Bạn đã thử xác nhận quá nhiều lần. Vui lòng thử lại sau ' . $seconds . ' giây.',
                'retry_after' => $seconds,
            ], 429);
        }

        $record = DB::table('password_reset_tokens')->where('email', $normalizedEmail)->first();

        if (! $record) {
            RateLimiter::hit($throttleKey, 60);

            return response()->json([
                'message' => 'Mã xác nhận không tồn tại hoặc đã được sử dụng. Vui lòng yêu cầu gửi lại mã mới.',
                'errors' => [
                    'otp' => ['Mã xác nhận không tồn tại hoặc đã được sử dụng.'],
                ],
            ], 422);
        }

        if (Carbon::parse($record->expires_at)->isPast()) {
            DB::table('password_reset_tokens')->where('email', $normalizedEmail)->delete();

            return response()->json([
                'message' => 'Mã xác nhận đã hết hạn. Vui lòng yêu cầu gửi lại mã mới.',
                'errors' => [
                    'otp' => ['Mã xác nhận đã hết hạn.'],
                ],
            ], 422);
        }

        if ((int) $record->attempts >= 5) {
            DB::table('password_reset_tokens')->where('email', $normalizedEmail)->delete();

            return response()->json([
                'message' => 'Bạn đã nhập sai mã xác nhận quá 5 lần. Vui lòng yêu cầu gửi lại mã mới.',
                'errors' => [
                    'otp' => ['Mã xác nhận đã bị hủy do nhập sai quá số lần cho phép.'],
                ],
            ], 422);
        }

        if (! Hash::check($validated['otp'], (string) $record->token)) {
            $nextAttempts = ((int) $record->attempts) + 1;
            RateLimiter::hit($throttleKey, 60);

            if ($nextAttempts >= 5) {
                DB::table('password_reset_tokens')->where('email', $normalizedEmail)->delete();

                return response()->json([
                    'message' => 'Bạn đã nhập sai mã xác nhận 5 lần. Mã cũ đã bị hủy, vui lòng yêu cầu gửi lại mã mới.',
                    'errors' => [
                        'otp' => ['Bạn đã nhập sai mã xác nhận 5 lần.'],
                    ],
                ], 422);
            }

            DB::table('password_reset_tokens')
                ->where('email', $normalizedEmail)
                ->update(['attempts' => $nextAttempts]);

            return response()->json([
                'message' => 'Mã xác nhận không chính xác. Bạn còn ' . (5 - $nextAttempts) . ' lần thử.',
                'errors' => [
                    'otp' => ['Mã xác nhận không chính xác.'],
                ],
            ], 422);
        }

        $user = User::whereRaw('LOWER(email) = ?', [$normalizedEmail])->first();

        if (! $user instanceof User) {
            DB::table('password_reset_tokens')->where('email', $normalizedEmail)->delete();

            return response()->json([
                'message' => 'Không tìm thấy tài khoản tương ứng.',
            ], 422);
        }

        if ($user->status === 'SUSPENDED') {
            DB::table('password_reset_tokens')->where('email', $normalizedEmail)->delete();

            return response()->json([
                'message' => 'Tài khoản của bạn đang bị tạm khóa. Vui lòng liên hệ quản trị viên.',
                'code' => 'ACCOUNT_SUSPENDED',
            ], 403);
        }

        DB::transaction(function () use ($user, $validated, $normalizedEmail): void {
            $user->password = Hash::make($validated['password']);
            $user->save();

            // Revoke all existing API tokens so compromised sessions are invalidated
            $user->tokens()->delete();

            // Strict single-use OTP
            DB::table('password_reset_tokens')->where('email', $normalizedEmail)->delete();
        });

        RateLimiter::clear($throttleKey);

        return response()->json([
            'message' => 'Đặt lại mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới.',
        ], 200);
    }
}
