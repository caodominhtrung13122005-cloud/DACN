<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\UpdateBuyerProfileRequest;
use App\Http\Requests\UpdateFarmerProfileRequest;
use App\Models\AdministrativeUnit;
use App\Models\BuyerProfile;
use App\Models\FarmerProfile;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\Rule;

class ProfileController extends Controller
{
    /**
     * Get the authenticated user's profile and onboarding completion status.
     */
    public function getProfile(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        if ($user->isFarmer()) {
            $profile = FarmerProfile::with('commune.parent')->where('user_id', $user->id)->first();
        } elseif ($user->isBuyer()) {
            $profile = BuyerProfile::with('commune.parent')->where('user_id', $user->id)->first();
        } else {
            $profile = null;
        }

        return response()->json([
            'user' => $user,
            'role' => $user->role,
            'is_profile_completed' => $user->isProfileComplete(),
            'profile_status' => $user->profile_status,
            'profile' => $profile,
        ], 200);
    }

    /**
     * Get Farmer profile for the current authenticated farmer.
     */
    public function getFarmerProfile(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        if (! $user->isFarmer()) {
            return response()->json([
                'message' => 'Bạn không có quyền truy cập hồ sơ nông dân.',
            ], 403);
        }

        $profile = FarmerProfile::with('commune.parent')->where('user_id', $user->id)->first();

        return response()->json([
            'profile' => $profile,
            'is_profile_completed' => $user->isProfileComplete(),
            'profile_status' => $user->profile_status,
        ], 200);
    }

    /**
     * Create or update Farmer profile for current authenticated user.
     * Prevents User A from altering User B's profile.
     */
    public function updateFarmerProfile(UpdateFarmerProfileRequest $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        if (! $user->isFarmer()) {
            return response()->json([
                'message' => 'Chỉ tài khoản Nông dân mới có thể cập nhật hồ sơ nông dân.',
            ], 403);
        }

        $validated = $request->validated();

        $profile = FarmerProfile::updateOrCreate(
            ['user_id' => $user->id],
            $validated
        );

        $profile->load('commune.parent');
        $user->refresh();

        return response()->json([
            'message' => 'Cập nhật hồ sơ nông dân thành công.',
            'profile' => $profile,
            'is_profile_completed' => true,
            'profile_status' => 'COMPLETED',
        ], 200);
    }

    /**
     * Get Buyer profile for the current authenticated buyer.
     */
    public function getBuyerProfile(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        if (! $user->isBuyer()) {
            return response()->json([
                'message' => 'Bạn không có quyền truy cập hồ sơ thương nhân.',
            ], 403);
        }

        $profile = BuyerProfile::with('commune.parent')->where('user_id', $user->id)->first();

        return response()->json([
            'profile' => $profile,
            'is_profile_completed' => $user->isProfileComplete(),
            'profile_status' => $user->profile_status,
        ], 200);
    }

    /**
     * Create or update Buyer profile for current authenticated user.
     * Prevents User A from altering User B's profile.
     */
    public function updateBuyerProfile(UpdateBuyerProfileRequest $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        if (! $user->isBuyer()) {
            return response()->json([
                'message' => 'Chỉ tài khoản Thương nhân mới có thể cập nhật hồ sơ thương nhân.',
            ], 403);
        }

        $validated = $request->validated();

        $profile = BuyerProfile::updateOrCreate(
            ['user_id' => $user->id],
            $validated
        );

        $profile->load('commune.parent');
        $user->refresh();

        return response()->json([
            'message' => 'Cập nhật hồ sơ thương nhân thành công.',
            'profile' => $profile,
            'is_profile_completed' => true,
            'profile_status' => 'COMPLETED',
        ], 200);
    }

    /**
     * Get hierarchical list of administrative units (Provinces -> Communes).
     */
    public function getAdministrativeUnits(): JsonResponse
    {
        $provinces = AdministrativeUnit::where('level', 'PROVINCE')
            ->with(['communes' => fn ($q) => $q->orderBy('name')])
            ->orderBy('name')
            ->get();

        return response()->json([
            'data' => $provinces,
            'total_provinces' => $provinces->count(),
            'notice' => 'Danh mục hành chính chuẩn hóa 8 tỉnh/thành Nam Bộ sau sáp nhập theo QĐ 19/2025/QĐ-TTg (TP. Hồ Chí Minh, Đồng Nai, Tây Ninh, Đồng Tháp, Vĩnh Long, TP. Cần Thơ, An Giang, Cà Mau).',
        ], 200);
    }

    /**
     * Admin view another user's profile.
     */
    public function adminGetUserProfile(Request $request, User $user): JsonResponse
    {
        if (! $request->user() || ! $request->user()->isAdmin()) {
            return response()->json([
                'message' => 'Bạn không có quyền thực hiện thao tác quản trị.',
            ], 403);
        }

        if ($user->isFarmer()) {
            $profile = FarmerProfile::with('commune.parent')->where('user_id', $user->id)->first();
        } elseif ($user->isBuyer()) {
            $profile = BuyerProfile::with('commune.parent')->where('user_id', $user->id)->first();
        } else {
            $profile = null;
        }

        return response()->json([
            'user' => $user,
            'profile' => $profile,
            'is_profile_completed' => $user->isProfileComplete(),
            'profile_status' => $user->profile_status,
        ], 200);
    }

    /**
     * Admin update another user's profile.
     */
    public function adminUpdateUserProfile(Request $request, User $user): JsonResponse
    {
        if (! $request->user() || ! $request->user()->isAdmin()) {
            return response()->json([
                'message' => 'Bạn không có quyền thực hiện thao tác quản trị.',
            ], 403);
        }

        if ($user->isFarmer()) {
            $validated = $request->validate([
                'farm_name' => ['required', 'string', 'max:150'],
                'contact_person' => ['required', 'string', 'max:100'],
                'phone_contact' => ['required', 'string', 'regex:/^0[35789][0-9]{8}$/'],
                'zalo_phone' => ['nullable', 'string', 'regex:/^0[35789][0-9]{8}$/'],
                'facebook_url' => ['nullable', 'url:http,https', 'max:255'],
                'commune_code' => ['required', 'string', 'max:20', AdministrativeUnit::communeExistsRule()],
                'address_detail' => ['nullable', 'string', 'max:255'],
            ]);

            $profile = FarmerProfile::updateOrCreate(['user_id' => $user->id], $validated);
            $profile->load('commune.parent');

            // Audit log: actor_id, target_user_id, timestamp, operation type, changed field names
            // Strictly exclude sensitive values (passwords, tokens, phone numbers, addresses)
            Log::info('Admin updated farmer profile', [
                'action' => 'ADMIN_UPDATE_PROFILE',
                'actor_id' => $request->user()->id,
                'target_user_id' => $user->id,
                'target_role' => $user->role,
                'timestamp' => now()->toIso8601String(),
                'changed_fields' => array_keys($validated),
            ]);

            return response()->json([
                'message' => 'Admin cập nhật hồ sơ nông dân thành công.',
                'profile' => $profile,
            ], 200);
        }

        if ($user->isBuyer()) {
            $validated = $request->validate([
                'company_name' => ['required', 'string', 'max:150'],
                'buyer_type' => [
                    'required',
                    Rule::in([
                        'TRADER',
                        'PURCHASING_COMPANY',
                        'WHOLESALER',
                        'PROCESSOR',
                        'EXPORTER',
                        'COOPERATIVE_BUYER',
                        'OTHER',
                    ]),
                ],
                'commune_code' => ['required', 'string', 'max:20', AdministrativeUnit::communeExistsRule()],
                'address_detail' => ['required', 'string', 'max:255'],
                'tax_code' => ['nullable', 'string', 'max:30'],
                'warehouse_info' => ['nullable', 'string', 'max:1000'],
                'target_crops' => ['nullable', 'string', 'max:500'],
            ]);

            $profile = BuyerProfile::updateOrCreate(['user_id' => $user->id], $validated);
            $profile->load('commune.parent');

            // Audit log: actor_id, target_user_id, timestamp, operation type, changed field names
            // Strictly exclude sensitive values (passwords, tokens, phone numbers, addresses)
            Log::info('Admin updated buyer profile', [
                'action' => 'ADMIN_UPDATE_PROFILE',
                'actor_id' => $request->user()->id,
                'target_user_id' => $user->id,
                'target_role' => $user->role,
                'timestamp' => now()->toIso8601String(),
                'changed_fields' => array_keys($validated),
            ]);

            return response()->json([
                'message' => 'Admin cập nhật hồ sơ thương nhân thành công.',
                'profile' => $profile,
            ], 200);
        }

        return response()->json(['message' => 'Loại tài khoản không có hồ sơ nghiệp vụ.'], 400);
    }
}
