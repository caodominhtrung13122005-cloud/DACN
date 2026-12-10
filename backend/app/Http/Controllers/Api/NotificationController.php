<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\PortalNotificationResource;
use App\Models\PortalNotification;
use App\Services\PortalNotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class NotificationController extends Controller
{
    public function __construct(
        private readonly PortalNotificationService $notificationService
    ) {
    }

    /**
     * List authenticated user's persisted notifications (newest first) + unread_count.
     * Endpoint: GET /api/notifications
     */
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'filter' => ['nullable', 'string', Rule::in(['all', 'unread'])],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:30'],
        ]);

        /** @var \App\Models\User $user */
        $user = $request->user();

        // Persist any due scheduled reminders/pickups/flagged items safely with dedup_key
        $this->notificationService->syncScheduledNotificationsForUser($user);

        $filter = $validated['filter'] ?? 'all';
        $perPage = (int) ($validated['per_page'] ?? 20);

        $query = PortalNotification::query()
            ->forUser($user->id)
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        if ($filter === 'unread') {
            $query->unread();
        }

        $paginator = $query->paginate($perPage);
        $unreadCount = PortalNotification::query()
            ->forUser($user->id)
            ->unread()
            ->count();

        return response()->json([
            'data' => PortalNotificationResource::collection($paginator->items())->resolve($request),
            'unread_count' => $unreadCount,
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ], 200);
    }

    /**
     * Lightweight endpoint for periodic badge polling.
     * Endpoint: GET /api/notifications/unread-count
     */
    public function unreadCount(Request $request): JsonResponse
    {
        /** @var \App\Models\User $user */
        $user = $request->user();

        $this->notificationService->syncScheduledNotificationsForUser($user);

        $unreadCount = PortalNotification::query()
            ->forUser($user->id)
            ->unread()
            ->count();

        return response()->json([
            'unread_count' => $unreadCount,
        ], 200);
    }

    /**
     * Mark a single notification owned by the authenticated user as read.
     * Endpoint: PATCH /api/notifications/{id}/read
     */
    public function markAsRead(Request $request, int|string $id): JsonResponse
    {
        $raw = (string) $id;
        if (! ctype_digit($raw)) {
            return response()->json(['message' => 'Không tìm thấy thông báo yêu cầu.'], 404);
        }

        $notifId = filter_var($raw, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        if ($notifId === false) {
            return response()->json(['message' => 'Không tìm thấy thông báo yêu cầu.'], 404);
        }

        /** @var \App\Models\User $user */
        $user = $request->user();

        $notification = PortalNotification::query()
            ->forUser($user->id)
            ->where('id', $notifId)
            ->first();

        if (! $notification) {
            return response()->json(['message' => 'Không tìm thấy thông báo yêu cầu.'], 404);
        }

        if ($notification->read_at === null) {
            $notification->read_at = now();
            $notification->save();
        }

        $unreadCount = PortalNotification::query()
            ->forUser($user->id)
            ->unread()
            ->count();

        return response()->json([
            'message' => 'Đã đánh dấu thông báo là đã đọc.',
            'data' => new PortalNotificationResource($notification),
            'unread_count' => $unreadCount,
        ], 200);
    }

    /**
     * Mark all unread notifications owned by the authenticated user as read.
     * Endpoint: PATCH /api/notifications/read-all
     */
    public function markAllAsRead(Request $request): JsonResponse
    {
        /** @var \App\Models\User $user */
        $user = $request->user();

        $updatedCount = PortalNotification::query()
            ->forUser($user->id)
            ->unread()
            ->update(['read_at' => now()]);

        return response()->json([
            'message' => 'Đã đánh dấu tất cả thông báo là đã đọc.',
            'updated_count' => $updatedCount,
            'unread_count' => 0,
        ], 200);
    }
}
