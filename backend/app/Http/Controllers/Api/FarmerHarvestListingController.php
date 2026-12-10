<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreHarvestListingRequest;
use App\Http\Requests\UpdateHarvestListingRequest;
use App\Http\Requests\UpdateHarvestListingStatusRequest;
use App\Http\Resources\FarmerHarvestListingResource;
use App\Models\HarvestListing;
use App\Services\FarmerHarvestListingService;
use App\Services\PortalNotificationService;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\Rule;
use InvalidArgumentException;

class FarmerHarvestListingController extends Controller
{
    public function __construct(
        private readonly FarmerHarvestListingService $listingService,
        private readonly PortalNotificationService $notificationService
    ) {}

    /**
     * List harvest listings owned by the authenticated Farmer.
     * Endpoint: GET /api/farmer/harvest-listings
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', HarvestListing::class);

        $validated = $request->validate([
            'moderation_status' => [
                'nullable',
                'string',
                Rule::in(array_merge(['ALL'], HarvestListing::MODERATION_STATUSES)),
            ],
            'status' => [
                'nullable',
                'string',
                Rule::in(array_merge(['ALL'], HarvestListing::STATUSES)),
            ],
            'crop_season_id' => ['nullable', 'integer', 'min:1'],
            'include_terminal' => ['nullable', 'boolean'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);

        /** @var \App\Models\User $farmer */
        $farmer = $request->user();

        $listings = $this->listingService->listForFarmer(
            $farmer,
            [
                'moderation_status' => $validated['moderation_status'] ?? null,
                'status' => $validated['status'] ?? null,
                'crop_season_id' => isset($validated['crop_season_id']) ? (int) $validated['crop_season_id'] : null,
                'include_terminal' => filter_var($validated['include_terminal'] ?? false, FILTER_VALIDATE_BOOLEAN),
            ],
            (int) ($validated['per_page'] ?? 15)
        );

        return FarmerHarvestListingResource::collection($listings)->additional([
            'summary' => $this->listingService->summarizeCountsForFarmer($farmer),
        ]);
    }

    /**
     * Show a single harvest listing belonging to the authenticated Farmer.
     * Endpoint: GET /api/farmer/harvest-listings/{id}
     */
    public function show(int|string $id): FarmerHarvestListingResource|JsonResponse
    {
        $listingId = $this->parsePositiveId($id);
        $listing = $listingId !== null ? HarvestListing::find($listingId) : null;

        if (! $listing) {
            return response()->json([
                'message' => 'Không tìm thấy tin nguồn cung yêu cầu.',
            ], 404);
        }

        $this->authorize('view', $listing);

        return new FarmerHarvestListingResource($this->listingService->loadDetails($listing));
    }

    /**
     * Create a new harvest listing (defaults strictly to PENDING moderation).
     * Endpoint: POST /api/farmer/harvest-listings
     */
    public function store(StoreHarvestListingRequest $request): JsonResponse
    {
        $this->authorize('create', HarvestListing::class);

        /** @var \App\Models\User $farmer */
        $farmer = $request->user();

        try {
            $result = $this->listingService->createForFarmer($farmer, $request->validated());
            $this->notificationService->notifyAdminsListingPending($result['listing'], false);

            Log::info('Farmer created harvest listing', [
                'actor_id' => $farmer->id,
                'harvest_listing_id' => $result['listing']->id,
                'crop_season_id' => $result['listing']->crop_season_id,
                'moderation_status' => $result['listing']->moderation_status,
            ]);

            return response()->json([
                'message' => 'Đã gửi tin nguồn cung thành công. Tin đang ở trạng thái chờ Quản trị viên kiểm duyệt.',
                'data' => new FarmerHarvestListingResource($result['listing']),
                'season_supply_summary' => $result['season_supply_summary'],
                'advisory_warnings' => $result['advisory_warnings'],
            ], 201);
        } catch (ModelNotFoundException $e) {
            return response()->json(['message' => $e->getMessage()], 404);
        } catch (InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    /**
     * Update an existing harvest listing owned by the authenticated Farmer.
     * Substantive edits on APPROVED/REJECTED listings reset moderation to PENDING.
     * Endpoint: PUT/PATCH /api/farmer/harvest-listings/{id}
     */
    public function update(UpdateHarvestListingRequest $request, int|string $id): JsonResponse
    {
        $listingId = $this->parsePositiveId($id);
        $listing = $listingId !== null ? HarvestListing::find($listingId) : null;

        if (! $listing) {
            return response()->json([
                'message' => 'Không tìm thấy tin nguồn cung yêu cầu.',
            ], 404);
        }

        $this->authorize('update', $listing);

        /** @var \App\Models\User $farmer */
        $farmer = $request->user();

        try {
            $result = $this->listingService->updateForFarmer($listing, $farmer, $request->validated());
            if (! empty($result['remoderation_triggered'])) {
                $this->notificationService->notifyAdminsListingPending($result['listing'], true);
            }

            Log::info('Farmer updated harvest listing', [
                'actor_id' => $farmer->id,
                'harvest_listing_id' => $result['listing']->id,
                'remoderation_triggered' => $result['remoderation_triggered'],
            ]);

            $message = $result['remoderation_triggered']
                ? 'Đã cập nhật tin nguồn cung. Do nội dung thay đổi, tin đã chuyển về trạng thái chờ Quản trị viên duyệt lại.'
                : 'Đã cập nhật tin nguồn cung thành công.';

            return response()->json([
                'message' => $message,
                'data' => new FarmerHarvestListingResource($result['listing']),
                'remoderation_triggered' => $result['remoderation_triggered'],
                'season_supply_summary' => $result['season_supply_summary'],
                'advisory_warnings' => $result['advisory_warnings'],
            ], 200);
        } catch (ModelNotFoundException $e) {
            return response()->json(['message' => $e->getMessage()], 404);
        } catch (InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    /**
     * Close (CLOSED) or Cancel (CANCELLED) an owned harvest listing.
     * Endpoint: PATCH /api/farmer/harvest-listings/{id}/status
     */
    public function updateStatus(UpdateHarvestListingStatusRequest $request, int|string $id): JsonResponse
    {
        $listingId = $this->parsePositiveId($id);
        $listing = $listingId !== null ? HarvestListing::find($listingId) : null;

        if (! $listing) {
            return response()->json([
                'message' => 'Không tìm thấy tin nguồn cung yêu cầu.',
            ], 404);
        }

        $this->authorize('update', $listing);

        /** @var \App\Models\User $farmer */
        $farmer = $request->user();
        $targetStatus = (string) $request->validated('status');

        try {
            $updated = $this->listingService->updateStatusForFarmer($listing, $farmer, $targetStatus);

            Log::info('Farmer changed harvest listing status', [
                'actor_id' => $farmer->id,
                'harvest_listing_id' => $updated->id,
                'status' => $updated->status,
            ]);

            $message = $targetStatus === HarvestListing::STATUS_CLOSED
                ? 'Đã đóng tin nguồn cung thành công.'
                : 'Đã hủy tin nguồn cung thành công.';

            return response()->json([
                'message' => $message,
                'data' => new FarmerHarvestListingResource($updated),
            ], 200);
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
