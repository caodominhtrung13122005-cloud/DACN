<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\BuyerDemandResource;
use App\Models\CropSeason;
use App\Services\BuyerDemandService;
use App\Services\OutputMatchingService;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class FarmerOutputController extends Controller
{
    public function __construct(
        private readonly BuyerDemandService $buyerDemandService,
        private readonly OutputMatchingService $outputMatchingService
    ) {}

    /**
     * List ONLY Admin-approved, OPEN, non-expired buyer demands for Farmers.
     * Endpoint: GET /api/farmer/buyer-demands
     */
    public function demands(Request $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', CropSeason::class);

        $validated = $request->validate([
            'category' => ['nullable', 'string', 'max:50'],
            'province_code' => ['nullable', 'string', 'max:20'],
            'q' => ['nullable', 'string', 'max:100'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);

        $demands = $this->buyerDemandService->listApprovedActiveForFarmers(
            $validated,
            (int) ($validated['per_page'] ?? 20)
        );

        return BuyerDemandResource::collection($demands);
    }

    /**
     * Match Admin-approved OPEN buyer demands strictly with the authenticated Farmer's own crop seasons.
     * Endpoint: GET /api/farmer/output-matches
     */
    public function matches(Request $request): JsonResponse
    {
        $this->authorize('viewAny', CropSeason::class);

        $validated = $request->validate([
            'crop_season_id' => ['nullable', 'integer', 'min:1'],
        ]);

        /** @var \App\Models\User $farmer */
        $farmer = $request->user();
        $seasonId = isset($validated['crop_season_id']) ? (int) $validated['crop_season_id'] : null;

        try {
            $result = $this->outputMatchingService->matchForFarmer($farmer, $request, $seasonId);

            return response()->json([
                'data' => $result['matches'],
                'meta' => [
                    'evaluated_seasons_count' => $result['evaluated_seasons_count'],
                    'evaluated_demands_count' => $result['evaluated_demands_count'],
                    'advisory_disclaimer' => $result['advisory_disclaimer'],
                ],
            ], 200);
        } catch (ModelNotFoundException) {
            return response()->json(['message' => 'Không tìm thấy mùa vụ yêu cầu.'], 404);
        }
    }
}
