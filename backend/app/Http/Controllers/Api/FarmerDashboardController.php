<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\FarmerPortalAnalyticsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class FarmerDashboardController extends Controller
{
    public function __construct(
        private readonly FarmerPortalAnalyticsService $analyticsService
    ) {}

    /**
     * Unified real-data overview for the authenticated Farmer.
     * Endpoint: GET /api/farmer/dashboard
     */
    public function index(Request $request): JsonResponse
    {
        /** @var \App\Models\User $farmer */
        $farmer = $request->user();

        return response()->json([
            'data' => $this->analyticsService->getDashboard($farmer),
        ], 200);
    }
}
