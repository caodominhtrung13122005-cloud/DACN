<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\BuyerDemand;
use App\Services\OutputMatchingService;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class BuyerOutputMatchController extends Controller
{
    public function __construct(
        private readonly OutputMatchingService $matchingService
    ) {}

    /**
     * Advisory matching between authenticated Buyer's OPEN demands and Admin-approved,
     * publicly visible HarvestListings with available_quantity_kg > 0.
     * Endpoint: GET /api/buyer/output-matches?demand_id={optional}
     */
    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', BuyerDemand::class);

        $validated = $request->validate([
            'demand_id' => ['nullable', 'integer', 'min:1'],
        ]);

        /** @var \App\Models\User $buyer */
        $buyer = $request->user();
        $demandId = isset($validated['demand_id']) ? (int) $validated['demand_id'] : null;

        try {
            $result = $this->matchingService->matchForBuyer($buyer, $request, $demandId);

            return response()->json(['data' => $result], 200);
        } catch (ModelNotFoundException) {
            return response()->json(['message' => 'Không tìm thấy nhu cầu thu mua yêu cầu.'], 404);
        } catch (AuthorizationException $e) {
            return response()->json(['message' => $e->getMessage()], 403);
        }
    }
}
