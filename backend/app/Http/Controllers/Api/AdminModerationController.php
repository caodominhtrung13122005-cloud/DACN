<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\AdminHarvestListingResource;
use App\Http\Resources\BuyerDemandResource;
use App\Models\BuyerDemand;
use App\Models\HarvestListing;
use App\Services\AdminReportService;
use App\Services\BuyerDemandModerationService;
use App\Services\HarvestListingModerationService;
use App\Services\PortalNotificationService;
use App\Support\SqlLikeEscape;
use DomainException;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use InvalidArgumentException;

class AdminModerationController extends Controller
{
    /** @var array<int, string> */
    private const HARVEST_LISTING_REVIEW_RELATIONS = [
        'cropSeason.productionArea.commune.parent',
        'farmer.farmerProfile',
        'moderator:id,full_name',
        'moderationLogs.admin:id,full_name',
    ];

    public function __construct(
        private readonly HarvestListingModerationService $moderationService,
        private readonly BuyerDemandModerationService $demandModerationService,
        private readonly PortalNotificationService $notificationService
    ) {}

    /**
     * List harvest listings for Admin review queue (defaults to PENDING, supports ALL).
     */
    public function indexHarvestListings(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'moderation_status' => [
                'nullable',
                'string',
                Rule::in(array_merge(['ALL'], HarvestListing::MODERATION_STATUSES)),
            ],
            'q' => ['nullable', 'string', 'max:120'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);

        $filterStatus = $validated['moderation_status'] ?? HarvestListing::MODERATION_PENDING;

        $query = HarvestListing::with(self::HARVEST_LISTING_REVIEW_RELATIONS)
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        if ($filterStatus !== 'ALL') {
            $query->where('moderation_status', $filterStatus);
            if ($filterStatus === HarvestListing::MODERATION_PENDING) {
                $query->whereNotIn('status', AdminReportService::LISTING_NON_ACTIONABLE_STATUSES);
            }
        }

        if (! empty($validated['q'])) {
            $keyword = SqlLikeEscape::contains((string) $validated['q']);
            if ($keyword !== null) {
                $query->where(function (Builder $q) use ($keyword) {
                    $q->where('code', 'like', $keyword)
                        ->orWhere('trace_code', 'like', $keyword)
                        ->orWhere('packaging_spec', 'like', $keyword)
                        ->orWhereHas('cropSeason', function (Builder $cs) use ($keyword) {
                            $cs->where('crop_name', 'like', $keyword)
                                ->orWhere('variety', 'like', $keyword)
                                ->orWhere('season_name', 'like', $keyword);
                        })
                        ->orWhereHas('cropSeason.productionArea', fn (Builder $pa) => $pa->where('name', 'like', $keyword))
                        ->orWhereHas('cropSeason.productionArea.commune', fn (Builder $c) => $c->where('name', 'like', $keyword))
                        ->orWhereHas('cropSeason.productionArea.commune.parent', fn (Builder $p) => $p->where('name', 'like', $keyword))
                        ->orWhereHas('farmer', fn (Builder $u) => $u->where('full_name', 'like', $keyword)->orWhere('phone', 'like', $keyword))
                        ->orWhereHas('farmer.farmerProfile', fn (Builder $fp) => $fp->where('farm_name', 'like', $keyword));
                });
            }
        }

        $listings = $query->paginate((int) ($validated['per_page'] ?? 20));

        return AdminHarvestListingResource::collection($listings)->response();
    }

    /**
     * Approve a PENDING/REJECTED/HIDDEN harvest listing so it becomes publicly visible.
     */
    public function approveHarvestListing(Request $request, int|string $id): JsonResponse
    {
        $listingId = $this->parsePositiveId($id);
        if ($listingId === null) {
            return response()->json(['message' => 'Không tìm thấy tin thu hoạch yêu cầu.'], 404);
        }

        $validated = $request->validate([
            'reason' => ['nullable', 'string', 'max:255'],
        ]);

        try {
            $listing = $this->moderationService->approve(
                $listingId,
                $request->user(),
                $validated['reason'] ?? null
            );
            $this->notificationService->notifyListingModerated($listing, 'APPROVED', $validated['reason'] ?? null);

            return response()->json([
                'message' => 'Đã duyệt công bố tin thu hoạch.',
                'listing' => new AdminHarvestListingResource($listing->load(self::HARVEST_LISTING_REVIEW_RELATIONS)),
            ], 200);
        } catch (ModelNotFoundException) {
            return response()->json(['message' => 'Không tìm thấy tin thu hoạch yêu cầu.'], 404);
        } catch (DomainException $e) {
            return response()->json(['message' => $e->getMessage()], 409);
        } catch (InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    /**
     * Reject a harvest listing with a mandatory reason and ensure published_at remains NULL.
     */
    public function rejectHarvestListing(Request $request, int|string $id): JsonResponse
    {
        $listingId = $this->parsePositiveId($id);
        if ($listingId === null) {
            return response()->json(['message' => 'Không tìm thấy tin thu hoạch yêu cầu.'], 404);
        }

        $validated = $request->validate([
            'reason' => ['required', 'string', 'max:255'],
        ], [
            'reason.required' => 'Vui lòng nhập lý do từ chối tin thu hoạch.',
        ]);

        try {
            $listing = $this->moderationService->reject(
                $listingId,
                $request->user(),
                $validated['reason']
            );
            $this->notificationService->notifyListingModerated($listing, 'REJECTED', $validated['reason']);

            return response()->json([
                'message' => 'Đã từ chối tin thu hoạch.',
                'listing' => new AdminHarvestListingResource($listing->load(self::HARVEST_LISTING_REVIEW_RELATIONS)),
            ], 200);
        } catch (ModelNotFoundException) {
            return response()->json(['message' => 'Không tìm thấy tin thu hoạch yêu cầu.'], 404);
        } catch (DomainException $e) {
            return response()->json(['message' => $e->getMessage()], 409);
        } catch (InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    /**
     * List buyer demands for Admin review queue (defaults to PENDING).
     * Endpoint: GET /api/admin/buyer-demands
     */
    public function indexBuyerDemands(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'moderation_status' => [
                'nullable',
                'string',
                Rule::in(array_merge(['ALL'], BuyerDemand::MODERATION_STATUSES)),
            ],
            'q' => ['nullable', 'string', 'max:120'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);

        $filterStatus = $validated['moderation_status'] ?? BuyerDemand::MODERATION_PENDING;

        $query = BuyerDemand::with(['crop.category', 'province', 'commune.parent', 'buyer.buyerProfile', 'moderationLogs.admin:id,full_name'])
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        if ($filterStatus !== 'ALL') {
            $query->where('moderation_status', $filterStatus);
            if ($filterStatus === BuyerDemand::MODERATION_PENDING) {
                $query->whereNotIn('status', AdminReportService::DEMAND_NON_ACTIONABLE_STATUSES);
            }
        }

        if (! empty($validated['q'])) {
            $keyword = SqlLikeEscape::contains((string) $validated['q']);
            if ($keyword !== null) {
                $query->where(function (Builder $q) use ($keyword) {
                    $q->where('code', 'like', $keyword)
                        ->orWhere('title', 'like', $keyword)
                        ->orWhere('crop_name', 'like', $keyword)
                        ->orWhere('variety', 'like', $keyword)
                        ->orWhere('quality_requirements', 'like', $keyword)
                        ->orWhereHas('province', fn (Builder $p) => $p->where('name', 'like', $keyword))
                        ->orWhereHas('commune', fn (Builder $c) => $c->where('name', 'like', $keyword))
                        ->orWhereHas('buyer', fn (Builder $u) => $u->where('full_name', 'like', $keyword)->orWhere('phone', 'like', $keyword))
                        ->orWhereHas('buyer.buyerProfile', fn (Builder $bp) => $bp->where('company_name', 'like', $keyword));
                });
            }
        }

        $demands = $query->paginate((int) ($validated['per_page'] ?? 20));

        return BuyerDemandResource::collection($demands)->response();
    }

    /**
     * Temporarily hide an approved/flagged harvest listing (BR-002: business status untouched).
     * Endpoint: POST /api/admin/harvest-listings/{id}/hide
     */
    public function hideHarvestListing(Request $request, int|string $id): JsonResponse
    {
        $listingId = $this->parsePositiveId($id);
        if ($listingId === null) {
            return response()->json(['message' => 'Không tìm thấy tin thu hoạch yêu cầu.'], 404);
        }

        $validated = $request->validate([
            'reason' => ['required', 'string', 'min:3', 'max:255'],
        ], [
            'reason.required' => 'Vui lòng nhập lý do tạm ẩn tin nguồn cung.',
            'reason.min' => 'Lý do tạm ẩn cần tối thiểu 3 ký tự.',
        ]);

        try {
            $listing = $this->moderationService->hide(
                $listingId,
                $request->user(),
                (string) $validated['reason']
            );
            $this->notificationService->notifyListingModerated($listing, 'HIDDEN', (string) $validated['reason']);

            return response()->json([
                'message' => 'Đã tạm ẩn tin nguồn cung khỏi danh sách công bố.',
                'listing' => new AdminHarvestListingResource($listing->load(self::HARVEST_LISTING_REVIEW_RELATIONS)),
            ], 200);
        } catch (ModelNotFoundException) {
            return response()->json(['message' => 'Không tìm thấy tin thu hoạch yêu cầu.'], 404);
        } catch (DomainException $e) {
            return response()->json(['message' => $e->getMessage()], 409);
        } catch (InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    /**
     * Restore a HIDDEN harvest listing back to APPROVED.
     * Endpoint: POST /api/admin/harvest-listings/{id}/restore
     */
    public function restoreHarvestListing(Request $request, int|string $id): JsonResponse
    {
        $listingId = $this->parsePositiveId($id);
        if ($listingId === null) {
            return response()->json(['message' => 'Không tìm thấy tin thu hoạch yêu cầu.'], 404);
        }

        $validated = $request->validate([
            'reason' => ['nullable', 'string', 'max:255'],
        ]);

        try {
            $listing = $this->moderationService->restore(
                $listingId,
                $request->user(),
                $validated['reason'] ?? null
            );
            $this->notificationService->notifyListingModerated($listing, 'RESTORED', $validated['reason'] ?? null);

            return response()->json([
                'message' => 'Đã khôi phục công bố tin nguồn cung.',
                'listing' => new AdminHarvestListingResource($listing->load(self::HARVEST_LISTING_REVIEW_RELATIONS)),
            ], 200);
        } catch (ModelNotFoundException) {
            return response()->json(['message' => 'Không tìm thấy tin thu hoạch yêu cầu.'], 404);
        } catch (DomainException $e) {
            return response()->json(['message' => $e->getMessage()], 409);
        } catch (InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    /**
     * Temporarily hide an approved BuyerDemand without changing its business status.
     * Endpoint: POST /api/admin/buyer-demands/{id}/hide
     */
    public function hideBuyerDemand(Request $request, int|string $id): JsonResponse
    {
        $demandId = $this->parsePositiveId($id);
        if ($demandId === null) {
            return response()->json(['message' => 'Không tìm thấy nhu cầu thu mua yêu cầu.'], 404);
        }

        $validated = $request->validate([
            'reason' => ['required', 'string', 'min:3', 'max:255'],
        ], [
            'reason.required' => 'Vui lòng nhập lý do tạm ẩn nhu cầu thu mua.',
            'reason.min' => 'Lý do tạm ẩn cần tối thiểu 3 ký tự.',
        ]);

        try {
            $demand = $this->demandModerationService->hide(
                $demandId,
                $request->user(),
                (string) $validated['reason']
            );
            $this->notificationService->notifyDemandModerated($demand, 'HIDDEN', (string) $validated['reason']);

            return response()->json([
                'message' => 'Đã tạm ẩn nhu cầu thu mua.',
                'demand' => new BuyerDemandResource($demand),
            ], 200);
        } catch (ModelNotFoundException) {
            return response()->json(['message' => 'Không tìm thấy nhu cầu thu mua yêu cầu.'], 404);
        } catch (InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    /**
     * Restore a HIDDEN BuyerDemand back to APPROVED.
     * Endpoint: POST /api/admin/buyer-demands/{id}/restore
     */
    public function restoreBuyerDemand(Request $request, int|string $id): JsonResponse
    {
        $demandId = $this->parsePositiveId($id);
        if ($demandId === null) {
            return response()->json(['message' => 'Không tìm thấy nhu cầu thu mua yêu cầu.'], 404);
        }

        $validated = $request->validate([
            'reason' => ['nullable', 'string', 'max:255'],
        ]);

        try {
            $demand = $this->demandModerationService->restore(
                $demandId,
                $request->user(),
                $validated['reason'] ?? null
            );
            $this->notificationService->notifyDemandModerated($demand, 'RESTORED', $validated['reason'] ?? null);

            return response()->json([
                'message' => 'Đã khôi phục công bố nhu cầu thu mua.',
                'demand' => new BuyerDemandResource($demand),
            ], 200);
        } catch (ModelNotFoundException) {
            return response()->json(['message' => 'Không tìm thấy nhu cầu thu mua yêu cầu.'], 404);
        } catch (InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    /**
     * Approve a BuyerDemand for public discovery & output matching.
     * Endpoint: POST /api/admin/buyer-demands/{id}/approve
     */
    public function approveBuyerDemand(Request $request, int|string $id): JsonResponse
    {
        $demandId = $this->parsePositiveId($id);
        if ($demandId === null) {
            return response()->json(['message' => 'Không tìm thấy nhu cầu thu mua yêu cầu.'], 404);
        }

        $validated = $request->validate([
            'reason' => ['nullable', 'string', 'max:255'],
        ]);

        try {
            $demand = $this->demandModerationService->approve(
                $demandId,
                $request->user(),
                $validated['reason'] ?? null
            );
            $this->notificationService->notifyDemandModerated($demand, 'APPROVED', $validated['reason'] ?? null);

            return response()->json([
                'message' => 'Đã duyệt công bố nhu cầu thu mua.',
                'demand' => new BuyerDemandResource($demand),
            ], 200);
        } catch (ModelNotFoundException) {
            return response()->json(['message' => 'Không tìm thấy nhu cầu thu mua yêu cầu.'], 404);
        } catch (InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    /**
     * Reject a BuyerDemand with mandatory reason and keep published_at NULL.
     * Endpoint: POST /api/admin/buyer-demands/{id}/reject
     */
    public function rejectBuyerDemand(Request $request, int|string $id): JsonResponse
    {
        $demandId = $this->parsePositiveId($id);
        if ($demandId === null) {
            return response()->json(['message' => 'Không tìm thấy nhu cầu thu mua yêu cầu.'], 404);
        }

        $validated = $request->validate([
            'reason' => ['required', 'string', 'max:255'],
        ], [
            'reason.required' => 'Vui lòng nhập lý do từ chối nhu cầu thu mua.',
        ]);

        try {
            $demand = $this->demandModerationService->reject(
                $demandId,
                $request->user(),
                $validated['reason']
            );
            $this->notificationService->notifyDemandModerated($demand, 'REJECTED', $validated['reason']);

            return response()->json([
                'message' => 'Đã từ chối nhu cầu thu mua.',
                'demand' => new BuyerDemandResource($demand),
            ], 200);
        } catch (ModelNotFoundException) {
            return response()->json(['message' => 'Không tìm thấy nhu cầu thu mua yêu cầu.'], 404);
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
