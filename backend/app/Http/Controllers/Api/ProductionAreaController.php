<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreProductionAreaRequest;
use App\Http\Requests\UpdateProductionAreaRequest;
use App\Http\Resources\ProductionAreaResource;
use App\Models\CropSeason;
use App\Models\HarvestListing;
use App\Models\ProductionArea;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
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

        // Security & Defaults: both is_gps_public and is_stats_public default independently to false
        $defaults = [
            'is_gps_public' => false,
            'is_stats_public' => false,
            'status' => 'ACTIVE',
            'area_unit' => 'ha',
        ];
        foreach ($defaults as $field => $defaultValue) {
            if (! array_key_exists($field, $validated) || is_null($validated[$field])) {
                $validated[$field] = $defaultValue;
            }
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

        $substantiveAreaEdited = false;
        foreach (['commune_code', 'farming_standard'] as $field) {
            if (! array_key_exists($field, $validated)) {
                continue;
            }
            $incoming = $validated[$field] === null ? '' : trim((string) $validated[$field]);
            $current = $productionArea->getAttribute($field) === null ? '' : trim((string) $productionArea->getAttribute($field));
            if ($incoming !== $current) {
                $substantiveAreaEdited = true;
                break;
            }
        }

        DB::transaction(function () use ($productionArea, $validated, $substantiveAreaEdited) {
            $productionArea->update($validated);

            if ($substantiveAreaEdited) {
                HarvestListing::query()
                    ->whereIn(
                        'crop_season_id',
                        CropSeason::query()->where('production_area_id', $productionArea->id)->select('id')
                    )
                    ->whereNotIn('status', [
                        HarvestListing::STATUS_CANCELLED,
                        HarvestListing::STATUS_CLOSED,
                    ])
                    ->whereIn('moderation_status', [
                        HarvestListing::MODERATION_APPROVED,
                        HarvestListing::MODERATION_REJECTED,
                    ])
                    ->update([
                        'moderation_status' => HarvestListing::MODERATION_PENDING,
                        'moderated_by' => null,
                        'moderated_at' => null,
                        'moderation_note' => null,
                        'published_at' => null,
                    ]);
            }
        }, 3);

        $productionArea->load(['commune.parent']);

        // Safe logging: Never log exact GPS coordinates or sensitive personal data
        Log::info("Farmer ID {$productionArea->farmer_id} updated production area ID {$productionArea->id}");

        return new ProductionAreaResource($productionArea);
    }

    /**
     * Delete a production area owned by the authenticated farmer (blocked if crop seasons exist).
     */
    public function destroy(Request $request, int|string $id): JsonResponse
    {
        $productionArea = ProductionArea::find($id);

        if (! $productionArea) {
            return response()->json([
                'message' => 'Không tìm thấy vùng sản xuất yêu cầu.',
            ], 404);
        }

        $this->authorize('delete', $productionArea);

        if ($productionArea->cropSeasons()->exists()) {
            return response()->json([
                'message' => 'Không thể xóa vùng trồng đã có mùa vụ liên kết. Vui lòng xóa các mùa vụ của vùng trồng này trước hoặc chuyển trạng thái vùng trồng sang Tạm ngưng.',
            ], 422);
        }

        DB::transaction(function () use ($productionArea) {
            $productionArea->delete();
        }, 3);

        Log::info("Farmer ID {$request->user()->id} deleted production area ID {$id}");

        return response()->json([
            'message' => 'Đã xóa vùng trồng thành công.',
        ], 200);
    }
}
