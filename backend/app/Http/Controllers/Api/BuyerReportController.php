<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\BuyerDemand;
use App\Services\BuyerPortalAnalyticsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class BuyerReportController extends Controller
{
    public function __construct(
        private readonly BuyerPortalAnalyticsService $analyticsService
    ) {}

    /**
     * Real-data procurement analytics strictly scoped to authenticated Buyer.
     * Endpoint: GET /api/buyer/reports?months=3|6|12
     */
    public function show(Request $request): JsonResponse
    {
        $this->authorize('viewAny', BuyerDemand::class);

        $validated = $request->validate([
            'months' => ['nullable', 'integer', Rule::in([3, 6, 12])],
        ]);

        /** @var \App\Models\User $buyer */
        $buyer = $request->user();
        $months = (int) ($validated['months'] ?? 6);

        return response()->json([
            'data' => $this->analyticsService->getReport($buyer, $months),
        ], 200);
    }
}
