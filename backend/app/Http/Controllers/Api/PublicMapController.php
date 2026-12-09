<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\PublicMapStatsRequest;
use App\Services\PublicMapStatsService;
use Illuminate\Http\JsonResponse;

class PublicMapController extends Controller
{
    public function __construct(
        private readonly PublicMapStatsService $publicMapStatsService
    ) {}

    /**
     * Public metadata & filter options for Southern Vietnam agricultural map.
     * Endpoint: GET /api/public/map/options
     */
    public function options(): JsonResponse
    {
        return response()->json($this->publicMapStatsService->getMapOptions(), 200);
    }

    /**
     * Public province-level agricultural distribution & supply statistics for /map (Guest, Farmer, Buyer).
     * Enforces Admin moderation + explicit listing-level opt-in consent (`is_public_map_consented = true`)
     * for supplies, `is_stats_public = true` for area/season aggregates, MIN_FARMERS_THRESHOLD = 1,
     * anti-inference filter restrictions, and zero private GPS / PII exposure.
     * Endpoint: GET /api/public/map/stats
     */
    public function stats(PublicMapStatsRequest $request): JsonResponse
    {
        $payload = $this->publicMapStatsService->getMapStats($request->resolvedFilters());

        return response()->json($payload, 200);
    }
}
