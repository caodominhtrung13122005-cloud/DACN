<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreBuyerDemandRequest;
use App\Http\Requests\UpdateBuyerDemandRequest;
use App\Http\Resources\ApprovedHarvestSupplyResource;
use App\Http\Resources\BuyerDemandResource;
use App\Http\Resources\ProcurementAgreementResource;
use App\Http\Resources\PurchaseProposalResource;
use App\Models\BuyerDemand;
use App\Models\BuyerSavedListing;
use App\Services\BuyerDemandService;
use App\Services\PortalNotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;
use InvalidArgumentException;

class BuyerDemandController extends Controller
{
    public function __construct(
        private readonly BuyerDemandService $buyerDemandService,
        private readonly PortalNotificationService $notificationService
    ) {}

    /**
     * List authenticated Buyer's own procurement demands.
     * Endpoint: GET /api/buyer/demands
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', BuyerDemand::class);

        /** @var \App\Models\User $buyer */
        $buyer = $request->user();

        $validated = $request->validate([
            'status' => ['nullable', 'string', Rule::in(array_merge(['ALL'], BuyerDemand::STATUSES))],
            'moderation_status' => ['nullable', 'string', Rule::in(array_merge(['ALL'], BuyerDemand::MODERATION_STATUSES))],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $perPage = (int) ($validated['per_page'] ?? 15);
        $demands = $this->buyerDemandService->listForBuyer($buyer, [
            'status' => $validated['status'] ?? null,
            'moderation_status' => $validated['moderation_status'] ?? null,
        ], $perPage);

        return BuyerDemandResource::collection($demands)->additional([
            'summary' => $this->buyerDemandService->summarizeCountsForBuyer($buyer),
        ]);
    }

    /**
     * Show single demand belonging to authenticated Buyer.
     * Endpoint: GET /api/buyer/demands/{id}
     */
    public function show(int|string $id): BuyerDemandResource|JsonResponse
    {
        $demand = BuyerDemand::with(['crop.category', 'province', 'commune.parent', 'buyer.buyerProfile'])->find($id);
        if (! $demand) {
            return response()->json(['message' => 'Không tìm thấy nhu cầu thu mua yêu cầu.'], 404);
        }

        $this->authorize('view', $demand);

        return new BuyerDemandResource($demand);
    }

    /**
     * Create a new Buyer demand (always starts as PENDING moderation and OPEN business status).
     * Endpoint: POST /api/buyer/demands
     */
    public function store(StoreBuyerDemandRequest $request): JsonResponse
    {
        $this->authorize('create', BuyerDemand::class);

        /** @var \App\Models\User $buyer */
        $buyer = $request->user();

        $demand = $this->buyerDemandService->createForBuyer($buyer, $request->validated());
        $this->notificationService->notifyAdminsDemandPending($demand, false);

        Log::info('Buyer created procurement demand', [
            'actor_id' => $buyer->id,
            'buyer_demand_id' => $demand->id,
            'moderation_status' => $demand->moderation_status,
        ]);

        return (new BuyerDemandResource($demand))
            ->response()
            ->setStatusCode(201);
    }

    /**
     * Update authenticated Buyer's own procurement demand.
     * Endpoint: PUT/PATCH /api/buyer/demands/{id}
     */
    public function update(UpdateBuyerDemandRequest $request, int|string $id): BuyerDemandResource|JsonResponse
    {
        $demand = BuyerDemand::find($id);
        if (! $demand) {
            return response()->json(['message' => 'Không tìm thấy nhu cầu thu mua yêu cầu.'], 404);
        }

        $this->authorize('update', $demand);

        try {
            $previousModerationStatus = $demand->moderation_status;
            $updated = $this->buyerDemandService->updateForBuyer($demand, $request->validated());
            if (
                $previousModerationStatus !== BuyerDemand::MODERATION_PENDING
                && $updated->moderation_status === BuyerDemand::MODERATION_PENDING
            ) {
                $this->notificationService->notifyAdminsDemandPending($updated, true);
            }

            Log::info('Buyer updated procurement demand', [
                'actor_id' => $request->user()->id,
                'buyer_demand_id' => $updated->id,
                'moderation_status' => $updated->moderation_status,
            ]);

            return new BuyerDemandResource($updated);
        } catch (InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    /**
     * Delete authenticated Buyer's own unapproved/cancelled demand.
     * Endpoint: DELETE /api/buyer/demands/{id}
     */
    public function destroy(Request $request, int|string $id): JsonResponse
    {
        $demand = BuyerDemand::find($id);
        if (! $demand) {
            return response()->json(['message' => 'Không tìm thấy nhu cầu thu mua yêu cầu.'], 404);
        }

        $this->authorize('delete', $demand);

        try {
            $this->buyerDemandService->deleteForBuyer($demand);

            Log::info('Buyer deleted procurement demand', [
                'actor_id' => $request->user()->id,
                'buyer_demand_id' => (int) $id,
            ]);

            return response()->json(['message' => 'Đã xóa nhu cầu thu mua thành công.'], 200);
        } catch (InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    /**
     * Real-data dashboard overview strictly scoped to the authenticated Buyer.
     * Endpoint: GET /api/buyer/dashboard
     */
    public function dashboard(Request $request): JsonResponse
    {
        $this->authorize('viewAny', BuyerDemand::class);

        /** @var \App\Models\User $buyer */
        $buyer = $request->user();

        $summary = $this->buyerDemandService->getDashboardSummaryForBuyer($buyer);
        $savedIdMap = array_flip($summary['saved_listing_ids']);

        $featuredSupplies = ApprovedHarvestSupplyResource::collection($summary['featured_supplies'])
            ->resolve($request);
        $featuredSupplies = array_map(function (array $item) use ($savedIdMap): array {
            $item['is_saved'] = isset($savedIdMap[(int) ($item['id'] ?? 0)]);

            return $item;
        }, $featuredSupplies);

        return response()->json([
            'data' => [
                'demands' => $summary['demands'],
                'proposals' => $summary['proposals'],
                'agreements' => $summary['agreements'],
                'saved_listings_count' => $summary['saved_listings_count'],
                'action_required' => $summary['action_required'],
                'has_activity' => $summary['has_activity'],
                'featured_supplies' => $featuredSupplies,
                'upcoming_pickups' => ProcurementAgreementResource::collection($summary['upcoming_pickups'])->resolve($request),
                'recent_proposals' => PurchaseProposalResource::collection($summary['recent_proposals'])->resolve($request),
                'recent_agreements' => ProcurementAgreementResource::collection($summary['recent_agreements'])->resolve($request),
            ],
        ], 200);
    }

    /**
     * Allow Buyer to view ONLY Farmer-published and Admin-approved harvest supplies (zero private season/GPS leaks).
     * Endpoint: GET /api/buyer/approved-supplies
     */
    public function approvedSupplies(Request $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', BuyerDemand::class);

        $validated = $request->validate([
            'category' => ['nullable', 'string', 'max:50'],
            'crop_id' => ['nullable', 'integer', 'min:1'],
            'province_code' => ['nullable', 'string', 'max:20'],
            'commune_code' => ['nullable', 'string', 'max:20'],
            'farming_standard' => ['nullable', 'string', 'max:100'],
            'harvest_month' => ['nullable', 'date_format:Y-m'],
            'harvest_from' => ['nullable', 'date_format:Y-m-d'],
            'harvest_to' => array_values(array_filter([
                'nullable',
                'date_format:Y-m-d',
                $request->filled('harvest_from') ? 'after_or_equal:harvest_from' : null,
            ])),
            'min_quantity_kg' => ['nullable', 'numeric', 'min:0'],
            'max_quantity_kg' => array_values(array_filter([
                'nullable',
                'numeric',
                'min:0',
                $request->filled('min_quantity_kg') ? 'gte:min_quantity_kg' : null,
            ])),
            'only_available' => ['nullable', 'boolean'],
            'q' => ['nullable', 'string', 'max:100'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);

        $supplies = $this->buyerDemandService->listApprovedSuppliesForBuyers(
            $validated,
            (int) ($validated['per_page'] ?? 20)
        );

        /** @var \App\Models\User $buyer */
        $buyer = $request->user();
        $savedListingIds = Schema::hasTable('buyer_saved_listings')
            ? BuyerSavedListing::query()
                ->forBuyer($buyer->id)
                ->pluck('harvest_listing_id')
                ->map(fn ($id) => (int) $id)
                ->values()
                ->all()
            : [];

        return ApprovedHarvestSupplyResource::collection($supplies)->additional([
            'saved_listing_ids' => $savedListingIds,
        ]);
    }

    /**
     * Province-level summary of Admin-approved harvest supplies for authenticated Buyers'
     * output-support overview (synced with GET /api/buyer/approved-supplies).
     * Note: Public /map enforces Option B via GET /api/public/map/stats (`is_public_map_consented = true`).
     * Never leaks private GPS or farmer contact.
     * Endpoint: GET /api/buyer/supply-map-summary
     */
    public function supplyMapSummary(Request $request): JsonResponse
    {
        $this->authorize('viewAny', BuyerDemand::class);

        $validated = $request->validate([
            'province_code' => ['nullable', 'string', 'max:20'],
            'category' => ['nullable', 'string', 'max:50'],
            'crop_id' => ['nullable', 'integer', 'min:1'],
            'harvest_month' => ['nullable', 'date_format:Y-m'],
            'q' => ['nullable', 'string', 'max:100'],
        ]);

        $payload = $this->buyerDemandService->getApprovedSupplyMapSummaryForBuyers($validated);

        return response()->json($payload, 200);
    }

    /**
     * Show single Admin-approved harvest supply detail for authenticated Buyer (zero private GPS/contact leak).
     * Endpoint: GET /api/buyer/approved-supplies/{id}
     */
    public function showApprovedSupply(int|string $id): ApprovedHarvestSupplyResource|JsonResponse
    {
        $this->authorize('viewAny', BuyerDemand::class);

        $raw = (string) $id;
        if (! ctype_digit($raw)) {
            return response()->json(['message' => 'Không tìm thấy tin nguồn cung đã duyệt yêu cầu.'], 404);
        }

        $parsed = filter_var($raw, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        $supply = $parsed !== false
            ? $this->buyerDemandService->findApprovedSupplyForBuyer($parsed)
            : null;

        if (! $supply) {
            return response()->json(['message' => 'Không tìm thấy tin nguồn cung đã duyệt yêu cầu.'], 404);
        }

        return new ApprovedHarvestSupplyResource($supply);
    }
}
