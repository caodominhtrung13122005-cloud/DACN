<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreProductionAreaRequest;
use App\Http\Requests\UpdateProductionAreaRequest;
use App\Http\Resources\ProductionAreaResource;
use App\Models\ProductionArea;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Log;

class ProductionAreaController extends Controller
{
    /**
     * Display a paginated listing of the authenticated farmer's production areas.
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', ProductionArea::class);

        /** @var \App\Models\User $farmer */
        $farmer = $request->user();

        $perPage = (int) $request->input('per_page', 15);
        if ($perPage < 1 || $perPage > 100) {
            $perPage = 15;
        }

        $productionAreas = ProductionArea::with(['commune.parent'])
            ->where('farmer_id', $farmer->id)
            ->orderBy('id', 'desc')
            ->paginate($perPage);

        return ProductionAreaResource::collection($productionAreas);
    }

    /**
     * Display the specified production area belonging to the authenticated farmer.
     */
    public function show(Request $request, int|string $id): ProductionAreaResource|JsonResponse
    {
        $productionArea = ProductionArea::with(['commune.parent'])->find($id);

        if (! $productionArea) {
            return response()->json([
                'message' => 'Không tìm thấy vùng sản xuất yêu cầu.',
            ], 404);
        }

        $this->authorize('view', $productionArea);

        return new ProductionAreaResource($productionArea);
    }

    /**
     * Store a newly created production area for the authenticated farmer.
     */
    public function store(StoreProductionAreaRequest $request): JsonResponse
    {
        $this->authorize('create', ProductionArea::class);

        /** @var \App\Models\User $farmer */
        $farmer = $request->user();

        $validated = $request->validated();

        // Security: Always bind farmer_id from authenticated session, discard any client-provided farmer_id
        unset($validated['farmer_id']);
        $validated['farmer_id'] = $farmer->id;

        // Security & Defaults: is_gps_public defaults to false, status defaults to ACTIVE
        if (! array_key_exists('is_gps_public', $validated) || is_null($validated['is_gps_public'])) {
            $validated['is_gps_public'] = false;
        }

        if (! array_key_exists('status', $validated) || is_null($validated['status'])) {
            $validated['status'] = 'ACTIVE';
        }

        if (! array_key_exists('area_unit', $validated) || is_null($validated['area_unit'])) {
            $validated['area_unit'] = 'ha';
        }

        // Store area_value as exact numeric string to avoid float precision loss
        $validated['area_value'] = (string) $validated['area_value'];

        $productionArea = ProductionArea::create($validated);
        $productionArea->load(['commune.parent']);

        // Safe logging: Never log exact GPS coordinates or sensitive personal data
        Log::info("Farmer ID {$farmer->id} created production area ID {$productionArea->id}");

        return (new ProductionAreaResource($productionArea))
            ->response()
            ->setStatusCode(201);
    }

    /**
     * Update the specified production area for the authenticated farmer.
     */
    public function update(UpdateProductionAreaRequest $request, int|string $id): ProductionAreaResource|JsonResponse
    {
        $productionArea = ProductionArea::find($id);

        if (! $productionArea) {
            return response()->json([
                'message' => 'Không tìm thấy vùng sản xuất yêu cầu.',
            ], 404);
        }

        $this->authorize('update', $productionArea);

        $validated = $request->validated();

        // Security: Never allow altering farmer_id or id
        unset($validated['farmer_id'], $validated['id']);

        if (array_key_exists('area_value', $validated)) {
            $validated['area_value'] = (string) $validated['area_value'];
        }

        $productionArea->update($validated);
        $productionArea->load(['commune.parent']);

        // Safe logging: Never log exact GPS coordinates or sensitive personal data
        Log::info("Farmer ID {$productionArea->farmer_id} updated production area ID {$productionArea->id}");

        return new ProductionAreaResource($productionArea);
    }
}
