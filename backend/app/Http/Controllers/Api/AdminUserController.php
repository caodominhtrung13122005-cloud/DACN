<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\StateConflictException;
use App\Http\Controllers\Controller;
use App\Http\Resources\AdminUserResource;
use App\Models\ModerationLog;
use App\Models\User;
use App\Services\AdminUserService;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\Rule;
use InvalidArgumentException;

class AdminUserController extends Controller
{
    public function __construct(
        private readonly AdminUserService $adminUserService
    ) {}

    /**
     * List Farmer & Buyer accounts with search and filters.
     * Endpoint: GET /api/admin/users
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        $validated = $request->validate([
            'role' => ['nullable', 'string', Rule::in(['ALL', 'FARMER', 'BUYER'])],
            'status' => ['nullable', 'string', Rule::in(['ALL', 'ACTIVE', 'SUSPENDED', 'PENDING_REVIEW'])],
            'q' => ['nullable', 'string', 'max:100'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);

        $users = $this->adminUserService->listAccounts(
            [
                'role' => $validated['role'] ?? null,
                'status' => $validated['status'] ?? null,
                'q' => $validated['q'] ?? null,
            ],
            (int) ($validated['per_page'] ?? 20)
        );

        return AdminUserResource::collection($users);
    }

    /**
     * Show Farmer or Buyer account detail, activity counts, and account moderation history.
     * Endpoint: GET /api/admin/users/{id}
     */
    public function show(int|string $id): JsonResponse
    {
        $userId = $this->parsePositiveId($id);
        $target = $userId !== null ? User::find($userId) : null;

        if (! $target) {
            return response()->json(['message' => 'Không tìm thấy tài khoản yêu cầu.'], 404);
        }

        try {
            $detail = $this->adminUserService->getAccountDetail($target);

            return response()->json([
                'data' => new AdminUserResource($detail['user']),
                'stats' => $detail['stats'],
                'moderation_history' => $detail['moderation_history']
                    ->map(fn (ModerationLog $log) => [
                        'id' => $log->id,
                        'action' => $log->action,
                        'reason' => $log->reason,
                        'admin_name' => $log->admin?->full_name,
                        'created_at' => $log->created_at?->toIso8601String(),
                    ])
                    ->values()
                    ->all(),
            ], 200);
        } catch (AuthorizationException $e) {
            return response()->json(['message' => $e->getMessage()], 403);
        }
    }

    /**
     * Suspend a Farmer or Buyer account with mandatory reason, revoke tokens, and record audit log.
     * Endpoint: POST /api/admin/users/{id}/suspend
     */
    public function suspend(Request $request, int|string $id): JsonResponse
    {
        $userId = $this->parsePositiveId($id);
        if ($userId === null) {
            return response()->json(['message' => 'Không tìm thấy tài khoản yêu cầu.'], 404);
        }

        $validated = $request->validate([
            'reason' => ['required', 'string', 'min:3', 'max:255'],
        ], [
            'reason.required' => 'Vui lòng nhập lý do khóa tài khoản.',
            'reason.min' => 'Lý do khóa tài khoản cần tối thiểu 3 ký tự.',
        ]);

        try {
            $updated = $this->adminUserService->suspendUser(
                $userId,
                $request->user(),
                (string) $validated['reason']
            );

            Log::info('Admin suspended user account', [
                'admin_id' => $request->user()->id,
                'target_user_id' => $updated->id,
                'target_role' => $updated->role,
            ]);

            return response()->json([
                'message' => 'Đã khóa tài khoản và thu hồi toàn bộ phiên truy cập API.',
                'data' => new AdminUserResource($updated),
            ], 200);
        } catch (ModelNotFoundException) {
            return response()->json(['message' => 'Không tìm thấy tài khoản yêu cầu.'], 404);
        } catch (AuthorizationException $e) {
            return response()->json(['message' => $e->getMessage()], 403);
        } catch (StateConflictException $e) {
            return response()->json(['message' => $e->getMessage()], 409);
        } catch (InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    /**
     * Reactivate a SUSPENDED Farmer or Buyer account with mandatory reason and record audit log.
     * Endpoint: POST /api/admin/users/{id}/activate
     */
    public function activate(Request $request, int|string $id): JsonResponse
    {
        $userId = $this->parsePositiveId($id);
        if ($userId === null) {
            return response()->json(['message' => 'Không tìm thấy tài khoản yêu cầu.'], 404);
        }

        $validated = $request->validate([
            'reason' => ['required', 'string', 'min:3', 'max:255'],
        ], [
            'reason.required' => 'Vui lòng nhập lý do mở khóa tài khoản.',
            'reason.min' => 'Lý do mở khóa tài khoản cần tối thiểu 3 ký tự.',
        ]);

        try {
            $updated = $this->adminUserService->activateUser(
                $userId,
                $request->user(),
                (string) $validated['reason']
            );

            Log::info('Admin reactivated user account', [
                'admin_id' => $request->user()->id,
                'target_user_id' => $updated->id,
                'target_role' => $updated->role,
            ]);

            return response()->json([
                'message' => 'Đã mở khóa tài khoản thành công.',
                'data' => new AdminUserResource($updated),
            ], 200);
        } catch (ModelNotFoundException) {
            return response()->json(['message' => 'Không tìm thấy tài khoản yêu cầu.'], 404);
        } catch (AuthorizationException $e) {
            return response()->json(['message' => $e->getMessage()], 403);
        } catch (StateConflictException $e) {
            return response()->json(['message' => $e->getMessage()], 409);
        } catch (InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    private function parsePositiveId(int|string $id): ?int
    {
        $raw = (string) $id;
        if (! ctype_digit($raw)) {
            return null;
        }

        $parsed = filter_var($raw, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);

        return $parsed === false ? null : $parsed;
    }
}
