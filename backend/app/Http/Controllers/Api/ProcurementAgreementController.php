<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\StateConflictException;
use App\Http\Controllers\Controller;
use App\Http\Requests\AccessAgreementContactRequest;
use App\Http\Requests\CancelProcurementAgreementRequest;
use App\Http\Resources\ContactAccessLogResource;
use App\Http\Resources\ProcurementAgreementResource;
use App\Models\ProcurementAgreement;
use App\Services\ContactAccessService;
use App\Services\PortalNotificationService;
use App\Services\ProcurementAgreementService;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\Rule;
use InvalidArgumentException;

class ProcurementAgreementController extends Controller
{
    public function __construct(
        private readonly ProcurementAgreementService $agreementService,
        private readonly ContactAccessService $contactAccessService,
        private readonly PortalNotificationService $notificationService
    ) {}

    /**
     * List procurement agreements belonging to the authenticated Farmer.
     * Endpoint: GET /api/farmer/agreements
     */
    public function indexForFarmer(Request $request): AnonymousResourceCollection
    {
        $this->authorize('viewAnyAsFarmer', ProcurementAgreement::class);

        $validated = $this->validateListFilters($request);

        /** @var \App\Models\User $farmer */
        $farmer = $request->user();

        $agreements = $this->agreementService->listForFarmer(
            $farmer,
            [
                'status' => $validated['status'] ?? null,
                'listing_id' => isset($validated['listing_id']) ? (int) $validated['listing_id'] : null,
            ],
            (int) ($validated['per_page'] ?? 15)
        );

        return ProcurementAgreementResource::collection($agreements);
    }

    /**
     * List procurement agreements belonging to the authenticated Buyer.
     * Endpoint: GET /api/buyer/agreements
     */
    public function indexForBuyer(Request $request): AnonymousResourceCollection
    {
        $this->authorize('viewAnyAsBuyer', ProcurementAgreement::class);

        $validated = $this->validateListFilters($request);

        /** @var \App\Models\User $buyer */
        $buyer = $request->user();

        $agreements = $this->agreementService->listForBuyer(
            $buyer,
            [
                'status' => $validated['status'] ?? null,
                'listing_id' => isset($validated['listing_id']) ? (int) $validated['listing_id'] : null,
            ],
            (int) ($validated['per_page'] ?? 15)
        );

        return ProcurementAgreementResource::collection($agreements);
    }

    /**
     * Show a single procurement agreement to either participating party (Farmer or Buyer).
     * Endpoint: GET /api/agreements/{id}
     */
    public function show(int|string $id): ProcurementAgreementResource|JsonResponse
    {
        $agreement = $this->findAgreement($id);
        if (! $agreement) {
            return response()->json(['message' => 'Không tìm thấy thỏa thuận thu mua yêu cầu.'], 404);
        }

        $this->authorize('view', $agreement);

        return new ProcurementAgreementResource($this->agreementService->loadDetails($agreement));
    }

    /**
     * Independent party confirmation of a PENDING_CONFIRMATION agreement.
     * Endpoint: POST /api/agreements/{id}/confirm
     */
    public function confirm(Request $request, int|string $id): JsonResponse
    {
        $agreement = $this->findAgreement($id);
        if (! $agreement) {
            return response()->json(['message' => 'Không tìm thấy thỏa thuận thu mua yêu cầu.'], 404);
        }

        $this->authorize('confirm', $agreement);

        /** @var \App\Models\User $actor */
        $actor = $request->user();

        try {
            $result = $this->agreementService->confirmForParty($agreement, $actor);
            $this->notificationService->notifyAgreementConfirmed($result['agreement'], $actor, (bool) $result['fully_confirmed']);

            Log::info('Party confirmed procurement agreement', [
                'actor_id' => $actor->id,
                'actor_role' => $actor->role,
                'agreement_id' => $result['agreement']->id,
                'fully_confirmed' => $result['fully_confirmed'],
                'expired_proposals_count' => $result['expired_proposals_count'],
            ]);

            $message = $result['fully_confirmed']
                ? 'Cả hai bên đã xác nhận thỏa thuận. Khối lượng đã chuyển sang cam kết và quyền xem thông tin liên hệ đã được mở.'
                : 'Đã ghi nhận xác nhận của bạn. Thỏa thuận đang chờ phía còn lại xác nhận.';

            return response()->json([
                'message' => $message,
                'fully_confirmed' => $result['fully_confirmed'],
                'expired_proposals_count' => $result['expired_proposals_count'],
                'data' => new ProcurementAgreementResource($result['agreement']),
            ], 200);
        } catch (StateConflictException $e) {
            return response()->json(['message' => $e->getMessage()], 409);
        } catch (InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    /**
     * Cancel an unconfirmed (PENDING_CONFIRMATION) agreement and release reserved quantity once.
     * Endpoint: POST /api/agreements/{id}/cancel
     */
    public function cancel(CancelProcurementAgreementRequest $request, int|string $id): JsonResponse
    {
        $agreement = $this->findAgreement($id);
        if (! $agreement) {
            return response()->json(['message' => 'Không tìm thấy thỏa thuận thu mua yêu cầu.'], 404);
        }

        $this->authorize('cancel', $agreement);

        /** @var \App\Models\User $actor */
        $actor = $request->user();

        try {
            $updated = $this->agreementService->cancelForParty(
                $agreement,
                $actor,
                (string) $request->validated('cancellation_reason'),
                $request->validated('cancellation_note')
            );
            $this->notificationService->notifyAgreementCancelled($updated, $actor);

            Log::info('Party cancelled pending procurement agreement', [
                'actor_id' => $actor->id,
                'actor_role' => $actor->role,
                'agreement_id' => $updated->id,
                'listing_id' => $updated->listing_id,
            ]);

            return response()->json([
                'message' => 'Đã hủy thỏa thuận và giải phóng khối lượng giữ chỗ về nguồn cung.',
                'data' => new ProcurementAgreementResource($updated),
            ], 200);
        } catch (StateConflictException $e) {
            return response()->json(['message' => $e->getMessage()], 409);
        } catch (InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    /**
     * Independent dual-party completion confirmation on a CONFIRMED agreement.
     * Moves to COMPLETED strictly once BOTH Farmer and Buyer confirm, without refunding committed quantity.
     * Endpoint: POST /api/agreements/{id}/complete
     */
    public function complete(Request $request, int|string $id): JsonResponse
    {
        $agreement = $this->findAgreement($id);
        if (! $agreement) {
            return response()->json(['message' => 'Không tìm thấy thỏa thuận thu mua yêu cầu.'], 404);
        }

        $this->authorize('complete', $agreement);

        /** @var \App\Models\User $actor */
        $actor = $request->user();

        try {
            $result = $this->agreementService->completeForParty($agreement, $actor);
            $this->notificationService->notifyAgreementCompleted($result['agreement'], $actor, (bool) $result['fully_completed']);

            Log::info('Party confirmed completion of procurement agreement', [
                'actor_id' => $actor->id,
                'actor_role' => $actor->role,
                'agreement_id' => $result['agreement']->id,
                'listing_id' => $result['agreement']->listing_id,
                'fully_completed' => $result['fully_completed'],
            ]);

            $message = $result['fully_completed']
                ? 'Cả hai bên đã xác nhận hoàn tất giao nhận. Thỏa thuận đã chuyển sang trạng thái Hoàn tất.'
                : 'Đã ghi nhận xác nhận hoàn tất của bạn. Thỏa thuận đang chờ phía còn lại xác nhận hoàn tất.';

            return response()->json([
                'message' => $message,
                'fully_completed' => $result['fully_completed'],
                'data' => new ProcurementAgreementResource($result['agreement']),
            ], 200);
        } catch (StateConflictException $e) {
            return response()->json(['message' => $e->getMessage()], 409);
        }
    }

    /**
     * Unlock counterparty contact details strictly after dual confirmation and log every access.
     * Endpoint: POST /api/agreements/{id}/contact-access
     */
    public function accessContact(AccessAgreementContactRequest $request, int|string $id): JsonResponse
    {
        $agreement = $this->findAgreement($id);
        if (! $agreement) {
            return response()->json(['message' => 'Không tìm thấy thỏa thuận thu mua yêu cầu.'], 404);
        }

        $this->authorize('accessContact', $agreement);

        /** @var \App\Models\User $actor */
        $actor = $request->user();

        try {
            $result = $this->contactAccessService->accessCounterpartyContact(
                $agreement,
                $actor,
                $request->validated('contact_type'),
                $request->ip()
            );

            Log::info('Party accessed agreement counterparty contact', [
                'actor_id' => $actor->id,
                'actor_role' => $actor->role,
                'agreement_id' => $agreement->id,
                'listing_id' => $agreement->listing_id,
                'logged_channels' => $result['logged_channels'],
            ]);

            return response()->json([
                'message' => 'Đã mở thông tin liên hệ và ghi nhận lịch sử truy cập.',
                'data' => $result,
            ], 200);
        } catch (AuthorizationException $e) {
            return response()->json(['message' => $e->getMessage()], 403);
        } catch (InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    /**
     * View contact access audit logs for this agreement's participating parties.
     * Endpoint: GET /api/agreements/{id}/contact-access-logs
     */
    public function contactAccessLogs(Request $request, int|string $id): AnonymousResourceCollection|JsonResponse
    {
        $agreement = $this->findAgreement($id);
        if (! $agreement) {
            return response()->json(['message' => 'Không tìm thấy thỏa thuận thu mua yêu cầu.'], 404);
        }

        $this->authorize('accessContact', $agreement);

        if (! $agreement->isDualConfirmed()) {
            return response()->json([
                'message' => 'Nhật ký truy cập liên hệ chỉ khả dụng sau khi cả hai bên đã xác nhận thỏa thuận.',
            ], 403);
        }

        $validated = $request->validate([
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);

        /** @var \App\Models\User $actor */
        $actor = $request->user();

        $logs = $this->contactAccessService->listLogsForAgreement(
            $agreement,
            $actor,
            (int) ($validated['per_page'] ?? 20)
        );

        return ContactAccessLogResource::collection($logs);
    }

    /**
     * @return array<string, mixed>
     */
    private function validateListFilters(Request $request): array
    {
        return $request->validate([
            'status' => [
                'nullable',
                'string',
                Rule::in(array_merge(['ALL'], ProcurementAgreement::STATUSES)),
            ],
            'listing_id' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);
    }

    private function findAgreement(int|string $id): ?ProcurementAgreement
    {
        $raw = (string) $id;
        if (! ctype_digit($raw)) {
            return null;
        }

        $parsed = filter_var($raw, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        if ($parsed === false) {
            return null;
        }

        return ProcurementAgreement::find($parsed);
    }
}
