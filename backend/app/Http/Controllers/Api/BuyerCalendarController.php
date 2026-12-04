<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\BuyerDemand;
use App\Services\BuyerPortalAnalyticsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class BuyerCalendarController extends Controller
{
    public function __construct(
        private readonly BuyerPortalAnalyticsService $analyticsService
    ) {}

    /**
     * Real-data pickup schedule calendar strictly scoped to authenticated Buyer.
     * Endpoint: GET /api/buyer/calendar?month=YYYY-MM&include_cancelled=0|1
     */
    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', BuyerDemand::class);

        $validated = $request->validate([
            'month' => ['nullable', 'date_format:Y-m'],
            'include_cancelled' => ['nullable', 'boolean'],
        ]);

        /** @var \App\Models\User $buyer */
        $buyer = $request->user();

        return response()->json([
            'data' => $this->analyticsService->getCalendar(
                $buyer,
                $validated['month'] ?? null,
                (bool) ($validated['include_cancelled'] ?? false)
            ),
        ], 200);
    }
}
