<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\FarmerPortalAnalyticsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class FarmerReportController extends Controller
{
    public function __construct(
        private readonly FarmerPortalAnalyticsService $analyticsService
    ) {}

    /**
     * Real-data farming analytics & monthly trends for the authenticated Farmer.
     * Endpoint: GET /api/farmer/reports?months=3|6|12&production_area_id=...
     */
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'months' => ['nullable', 'integer', Rule::in([3, 6, 12])],
            'production_area_id' => ['nullable', 'integer', 'min:1'],
        ]);

        /** @var \App\Models\User $farmer */
        $farmer = $request->user();
        $months = (int) ($validated['months'] ?? 6);
        $areaId = isset($validated['production_area_id']) ? (int) $validated['production_area_id'] : null;

        return response()->json([
            'data' => $this->analyticsService->getReports($farmer, $months, $areaId),
        ], 200);
    }
}
