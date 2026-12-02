<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\LoginRequest;
use App\Http\Requests\RegisterRequest;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Laravel\Sanctum\PersonalAccessToken;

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
}
