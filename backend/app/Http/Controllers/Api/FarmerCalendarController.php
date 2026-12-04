<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\FarmerPortalAnalyticsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class FarmerCalendarController extends Controller
{
    public function __construct(
        private readonly FarmerPortalAnalyticsService $analyticsService
    ) {}

    /**
     * Real-data farming calendar aggregating seasons, logs, listings, agreements, and reminders.
     * Endpoint: GET /api/farmer/calendar?month=YYYY-MM&production_area_id=...
     */
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'month' => ['nullable', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'],
            'production_area_id' => ['nullable', 'integer', 'min:1'],
        ]);

        /** @var \App\Models\User $farmer */
        $farmer = $request->user();
        $month = isset($validated['month']) ? (string) $validated['month'] : null;
        $areaId = isset($validated['production_area_id']) ? (int) $validated['production_area_id'] : null;

        return response()->json([
            'data' => $this->analyticsService->getCalendar($farmer, $month, $areaId),
        ], 200);
    }
}
