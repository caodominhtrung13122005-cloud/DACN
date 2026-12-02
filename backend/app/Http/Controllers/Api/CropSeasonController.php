<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreCropSeasonRequest;
use App\Http\Requests\UpdateCropSeasonRequest;
use App\Http\Resources\CropSeasonResource;
use App\Models\CropSeason;
use App\Services\CropSeasonService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\Rule;
use InvalidArgumentException;

class CropSeasonController extends Controller
{
    public function __construct(
        private readonly CropSeasonService $cropSeasonService
    ) {}

    /**
     * List the authenticated farmer's crop seasons with separated yield statistics.
     * Endpoint: GET /api/farmer/seasons
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', CropSeason::class);

        /** @var \App\Models\User $farmer */
        $farmer = $request->user();

        $validated = $request->validate([
            'production_area_id' => ['nullable', 'integer', 'min:1'],
            'status' => ['nullable', 'string', Rule::in(array_merge(['ALL'], CropSeason::STATUSES))],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $perPage = (int) ($validated['per_page'] ?? 15);
        $filters = [
            'production_area_id' => isset($validated['production_area_id']) ? (int) $validated['production_area_id'] : null,
            'status' => $validated['status'] ?? null,
        ];

        $seasons = $this->cropSeasonService->listForFarmer($farmer, $filters, $perPage);
        $yieldStatistics = $this->cropSeasonService->summarizeYieldStatistics($farmer, $filters);

        return CropSeasonResource::collection($seasons)->additional([
            'yield_statistics' => $yieldStatistics,
        ]);
    }

    /**
     * Get non-double-counted season vs listing yield statistics for the authenticated farmer.
     * Endpoint: GET /api/farmer/seasons/statistics
     */
    public function statistics(Request $request): JsonResponse
    {
        $this->authorize('viewAny', CropSeason::class);

        /** @var \App\Models\User $farmer */
        $farmer = $request->user();

        $validated = $request->validate([
            'production_area_id' => ['nullable', 'integer', 'min:1'],
            'status' => ['nullable', 'string', Rule::in(array_merge(['ALL'], CropSeason::STATUSES))],
        ]);

        $stats = $this->cropSeasonService->summarizeYieldStatistics($farmer, [
            'production_area_id' => isset($validated['production_area_id']) ? (int) $validated['production_area_id'] : null,
            'status' => $validated['status'] ?? null,
        ]);

        return response()->json([
            'data' => $stats,
        ], 200);
    }

    /**
     * Show a single crop season belonging to the authenticated farmer.
     * Endpoint: GET /api/farmer/seasons/{id}
     */
    public function show(int|string $id): CropSeasonResource|JsonResponse
    {
        $season = CropSeason::with('productionArea')->find($id);

        if (! $season) {
            return response()->json([
                'message' => 'Không tìm thấy mùa vụ yêu cầu.',
            ], 404);
        }

        $this->authorize('view', $season);

        return new CropSeasonResource($this->cropSeasonService->loadSeasonDetails($season));
    }

    /**
     * Create a new crop season on a production area owned by the authenticated farmer.
     * Endpoint: POST /api/farmer/seasons
     */
    public function store(StoreCropSeasonRequest $request): JsonResponse
    {
        $this->authorize('create', CropSeason::class);

        /** @var \App\Models\User $farmer */
        $farmer = $request->user();

        try {
            $season = $this->cropSeasonService->createForFarmer($farmer, $request->validated());
        } catch (InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }

        Log::info('Farmer created crop season', [
            'actor_id' => $farmer->id,
            'crop_season_id' => $season->id,
            'production_area_id' => $season->production_area_id,
            'crop_id' => $season->crop_id,
        ]);

        return (new CropSeasonResource($season))
            ->response()
            ->setStatusCode(201);
    }

    /**
     * Update an existing crop season owned by the authenticated farmer.
     * Endpoint: PUT/PATCH /api/farmer/seasons/{id}
     */
    public function update(UpdateCropSeasonRequest $request, int|string $id): CropSeasonResource|JsonResponse
    {
        $season = CropSeason::with('productionArea')->find($id);

        if (! $season) {
            return response()->json([
                'message' => 'Không tìm thấy mùa vụ yêu cầu.',
            ], 404);
        }

        $this->authorize('update', $season);

        /** @var \App\Models\User $farmer */
        $farmer = $request->user();

        try {
            $updated = $this->cropSeasonService->updateForFarmer($season, $farmer, $request->validated());
        } catch (InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }

        Log::info('Farmer updated crop season', [
            'actor_id' => $farmer->id,
            'crop_season_id' => $updated->id,
        ]);

        return new CropSeasonResource($updated);
    }

    /**
     * Delete a crop season owned by the authenticated farmer (blocked if harvest listings exist).
     * Endpoint: DELETE /api/farmer/seasons/{id}
     */
    public function destroy(Request $request, int|string $id): JsonResponse
    {
        $season = CropSeason::with('productionArea')->find($id);

        if (! $season) {
            return response()->json([
                'message' => 'Không tìm thấy mùa vụ yêu cầu.',
            ], 404);
        }

        $this->authorize('delete', $season);

        try {
            $this->cropSeasonService->deleteForFarmer($season);

            Log::info('Farmer deleted crop season', [
                'actor_id' => $request->user()->id,
                'crop_season_id' => (int) $id,
            ]);

            return response()->json([
                'message' => 'Đã xóa mùa vụ thành công.',
            ], 200);
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'message' => $e->getMessage(),
            ], 422);
        }
    }
}
