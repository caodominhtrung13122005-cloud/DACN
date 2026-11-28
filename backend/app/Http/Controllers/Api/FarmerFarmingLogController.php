<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreFarmingLogRequest;
use App\Http\Requests\UpdateFarmingLogRequest;
use App\Http\Resources\FarmingLogResource;
use App\Models\FarmingLog;
use App\Services\FarmingLogService;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\Rule;

class FarmerFarmingLogController extends Controller
{
    public function __construct(
        private readonly FarmingLogService $farmingLogService
    ) {}

    /**
     * List farming logs owned by the authenticated Farmer.
     * Endpoint: GET /api/farmer/farming-logs
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', FarmingLog::class);

        $validated = $request->validate([
            'crop_season_id' => ['nullable', 'integer', 'min:1'],
            'production_area_id' => ['nullable', 'integer', 'min:1'],
            'activity_type' => [
                'nullable',
                'string',
                Rule::in(array_merge(['ALL'], FarmingLog::ACTIVITY_TYPES)),
            ],
            'from_date' => ['nullable', 'date_format:Y-m-d'],
            'to_date' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:from_date'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);

        /** @var \App\Models\User $farmer */
        $farmer = $request->user();

        $logs = $this->farmingLogService->listForFarmer(
            $farmer,
            [
                'crop_season_id' => isset($validated['crop_season_id']) ? (int) $validated['crop_season_id'] : null,
                'production_area_id' => isset($validated['production_area_id']) ? (int) $validated['production_area_id'] : null,
                'activity_type' => $validated['activity_type'] ?? null,
                'from_date' => $validated['from_date'] ?? null,
                'to_date' => $validated['to_date'] ?? null,
            ],
            (int) ($validated['per_page'] ?? 15)
        );

        return FarmingLogResource::collection($logs);
    }

    /**
     * Show a single farming log owned by the authenticated Farmer.
     * Endpoint: GET /api/farmer/farming-logs/{id}
     */
    public function show(int|string $id): FarmingLogResource|JsonResponse
    {
        $logId = $this->parsePositiveId($id);
        $log = $logId !== null ? FarmingLog::find($logId) : null;

        if (! $log) {
            return response()->json([
                'message' => 'Không tìm thấy nhật ký canh tác yêu cầu.',
            ], 404);
        }

        $this->authorize('view', $log);

        return new FarmingLogResource($this->farmingLogService->loadDetails($log));
    }

    /**
     * Create a new farming log attached to an owned CropSeason.
     * Endpoint: POST /api/farmer/farming-logs
     */
    public function store(StoreFarmingLogRequest $request): JsonResponse
    {
        $this->authorize('create', FarmingLog::class);

        /** @var \App\Models\User $farmer */
        $farmer = $request->user();

        try {
            $log = $this->farmingLogService->createForFarmer($farmer, $request->validated());

            Log::info('Farmer created farming log', [
                'actor_id' => $farmer->id,
                'farming_log_id' => $log->id,
                'crop_season_id' => $log->crop_season_id,
                'activity_type' => $log->activity_type,
            ]);

            return response()->json([
                'message' => 'Đã lưu nhật ký canh tác thành công.',
                'data' => new FarmingLogResource($log),
            ], 201);
        } catch (ModelNotFoundException $e) {
            return response()->json(['message' => $e->getMessage()], 404);
        }
    }

    /**
     * Update an existing farming log owned by the authenticated Farmer.
     * Endpoint: PUT/PATCH /api/farmer/farming-logs/{id}
     */
    public function update(UpdateFarmingLogRequest $request, int|string $id): JsonResponse
    {
        $logId = $this->parsePositiveId($id);
        $log = $logId !== null ? FarmingLog::find($logId) : null;

        if (! $log) {
            return response()->json([
                'message' => 'Không tìm thấy nhật ký canh tác yêu cầu.',
            ], 404);
        }

        $this->authorize('update', $log);

        /** @var \App\Models\User $farmer */
        $farmer = $request->user();

        try {
            $updated = $this->farmingLogService->updateForFarmer($log, $farmer, $request->validated());

            Log::info('Farmer updated farming log', [
                'actor_id' => $farmer->id,
                'farming_log_id' => $updated->id,
                'crop_season_id' => $updated->crop_season_id,
            ]);

            return response()->json([
                'message' => 'Đã cập nhật nhật ký canh tác thành công.',
                'data' => new FarmingLogResource($updated),
            ], 200);
        } catch (ModelNotFoundException $e) {
            return response()->json(['message' => $e->getMessage()], 404);
        }
    }

    /**
     * Delete a farming log owned by the authenticated Farmer.
     * Endpoint: DELETE /api/farmer/farming-logs/{id}
     */
    public function destroy(Request $request, int|string $id): JsonResponse
    {
        $logId = $this->parsePositiveId($id);
        $log = $logId !== null ? FarmingLog::find($logId) : null;

        if (! $log) {
            return response()->json([
                'message' => 'Không tìm thấy nhật ký canh tác yêu cầu.',
            ], 404);
        }

        $this->authorize('delete', $log);

        /** @var \App\Models\User $farmer */
        $farmer = $request->user();

        $this->farmingLogService->deleteForFarmer($log, $farmer);

        Log::info('Farmer deleted farming log', [
            'actor_id' => $farmer->id,
            'farming_log_id' => $logId,
        ]);

        return response()->json([
            'message' => 'Đã xóa nhật ký canh tác thành công.',
        ], 200);
    }

    private function parsePositiveId(int|string $id): ?int
    {
        $raw = (string) $id;
        if (! ctype_digit($raw)) {
            return null;
        }

        $parsed = filter_var($raw, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);

        return $parsed === false ? null : $parsed;
    }
}
