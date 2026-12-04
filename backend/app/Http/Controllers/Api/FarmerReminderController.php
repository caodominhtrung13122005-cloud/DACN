<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CropSeason;
use App\Models\FarmerReminder;
use App\Models\ProductionArea;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class FarmerReminderController extends Controller
{
    /**
     * List reminders owned by the authenticated Farmer with status/time filtering and summary counts.
     * Endpoint: GET /api/farmer/reminders
     */
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'status' => ['nullable', 'string', Rule::in(['ALL', 'PENDING', 'DONE', 'DISMISSED', 'OVERDUE', 'UPCOMING'])],
            'reminder_type' => ['nullable', 'string', Rule::in(array_merge(['ALL'], FarmerReminder::TYPES))],
            'production_area_id' => ['nullable', 'integer', 'min:1'],
            'crop_season_id' => ['nullable', 'integer', 'min:1'],
            'from_date' => ['nullable', 'date_format:Y-m-d'],
            'to_date' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:from_date'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        /** @var User $farmer */
        $farmer = $request->user();
        $today = CarbonImmutable::today()->format('Y-m-d');
        $statusFilter = $validated['status'] ?? 'ALL';

        $query = FarmerReminder::query()
            ->forFarmer($farmer->id)
            ->with(['productionArea', 'cropSeason'])
            ->orderByRaw("CASE WHEN status = 'PENDING' THEN 0 ELSE 1 END ASC")
            ->orderBy('due_date', 'asc')
            ->orderBy('due_time', 'asc')
            ->orderByDesc('id');

        if ($statusFilter === 'OVERDUE') {
            $query->where('status', FarmerReminder::STATUS_PENDING)
                ->whereDate('due_date', '<', $today);
        } elseif ($statusFilter === 'UPCOMING') {
            $query->where('status', FarmerReminder::STATUS_PENDING)
                ->whereDate('due_date', '>=', $today);
        } elseif ($statusFilter !== 'ALL') {
            $query->where('status', $statusFilter);
        }

        if (! empty($validated['reminder_type']) && $validated['reminder_type'] !== 'ALL') {
            $query->where('reminder_type', $validated['reminder_type']);
        }

        if (! empty($validated['production_area_id'])) {
            $query->where('production_area_id', (int) $validated['production_area_id']);
        }

        if (! empty($validated['crop_season_id'])) {
            $query->where('crop_season_id', (int) $validated['crop_season_id']);
        }

        if (! empty($validated['from_date'])) {
            $query->whereDate('due_date', '>=', $validated['from_date']);
        }

        if (! empty($validated['to_date'])) {
            $query->whereDate('due_date', '<=', $validated['to_date']);
        }

        $perPage = (int) ($validated['per_page'] ?? 50);
        $paginator = $query->paginate($perPage);

        $summaryRow = FarmerReminder::query()
            ->forFarmer($farmer->id)
            ->selectRaw("
                COUNT(*) as total,
                SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END) as pending_count,
                SUM(CASE WHEN status = 'PENDING' AND due_date < ? THEN 1 ELSE 0 END) as overdue_count,
                SUM(CASE WHEN status = 'PENDING' AND due_date = ? THEN 1 ELSE 0 END) as due_today_count,
                SUM(CASE WHEN status = 'PENDING' AND due_date >= ? THEN 1 ELSE 0 END) as upcoming_count,
                SUM(CASE WHEN status = 'DONE' THEN 1 ELSE 0 END) as done_count
            ", [$today, $today, $today])
            ->first();

        return response()->json([
            'data' => collect($paginator->items())->map(fn (FarmerReminder $r) => $this->serializeReminder($r, $today))->values()->all(),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
            'summary' => [
                'total' => (int) ($summaryRow->total ?? 0),
                'pending' => (int) ($summaryRow->pending_count ?? 0),
                'overdue' => (int) ($summaryRow->overdue_count ?? 0),
                'due_today' => (int) ($summaryRow->due_today_count ?? 0),
                'upcoming' => (int) ($summaryRow->upcoming_count ?? 0),
                'done' => (int) ($summaryRow->done_count ?? 0),
            ],
        ], 200);
    }

    /**
     * Create a new personal reminder for the authenticated Farmer.
     * Endpoint: POST /api/farmer/reminders
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'min:2', 'max:150'],
            'reminder_type' => ['nullable', 'string', Rule::in(FarmerReminder::TYPES)],
            'due_date' => ['required', 'date_format:Y-m-d'],
            'due_time' => ['nullable', 'regex:/^([01]\d|2[0-3]):[0-5]\d$/'],
            'note' => ['nullable', 'string', 'max:1000'],
            'production_area_id' => ['nullable', 'integer', 'min:1'],
            'crop_season_id' => ['nullable', 'integer', 'min:1'],
        ]);

        /** @var User $farmer */
        $farmer = $request->user();

        $resolved = $this->resolveOwnedAreaAndSeason(
            $farmer,
            isset($validated['production_area_id']) ? (int) $validated['production_area_id'] : null,
            isset($validated['crop_season_id']) ? (int) $validated['crop_season_id'] : null
        );
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }

        $reminder = FarmerReminder::create([
            'farmer_id' => $farmer->id,
            'production_area_id' => $resolved['production_area_id'],
            'crop_season_id' => $resolved['crop_season_id'],
            'title' => trim((string) $validated['title']),
            'reminder_type' => $validated['reminder_type'] ?? FarmerReminder::TYPE_OTHER,
            'due_date' => $validated['due_date'],
            'due_time' => $validated['due_time'] ?? null,
            'note' => isset($validated['note']) && trim((string) $validated['note']) !== ''
                ? trim((string) $validated['note'])
                : null,
            'status' => FarmerReminder::STATUS_PENDING,
        ]);

        $reminder->load(['productionArea', 'cropSeason']);
        $today = CarbonImmutable::today()->format('Y-m-d');

        return response()->json([
            'message' => 'Đã tạo nhắc việc thành công.',
            'data' => $this->serializeReminder($reminder, $today),
        ], 201);
    }

    /**
     * Update an owned reminder.
     * Endpoint: PATCH/PUT /api/farmer/reminders/{id}
     */
    public function update(Request $request, int|string $id): JsonResponse
    {
        /** @var User $farmer */
        $farmer = $request->user();
        $reminder = $this->findOwnedReminder($farmer, $id);
        if ($reminder instanceof JsonResponse) {
            return $reminder;
        }

        $validated = $request->validate([
            'title' => ['sometimes', 'required', 'string', 'min:2', 'max:150'],
            'reminder_type' => ['sometimes', 'string', Rule::in(FarmerReminder::TYPES)],
            'due_date' => ['sometimes', 'required', 'date_format:Y-m-d'],
            'due_time' => ['nullable', 'regex:/^([01]\d|2[0-3]):[0-5]\d$/'],
            'note' => ['nullable', 'string', 'max:1000'],
            'production_area_id' => ['nullable', 'integer', 'min:1'],
            'crop_season_id' => ['nullable', 'integer', 'min:1'],
            'status' => ['sometimes', 'string', Rule::in(FarmerReminder::STATUSES)],
        ]);

        $areaId = array_key_exists('production_area_id', $validated)
            ? ($validated['production_area_id'] !== null ? (int) $validated['production_area_id'] : null)
            : $reminder->production_area_id;
        $seasonId = array_key_exists('crop_season_id', $validated)
            ? ($validated['crop_season_id'] !== null ? (int) $validated['crop_season_id'] : null)
            : $reminder->crop_season_id;

        if (array_key_exists('production_area_id', $validated) || array_key_exists('crop_season_id', $validated)) {
            $resolved = $this->resolveOwnedAreaAndSeason($farmer, $areaId, $seasonId);
            if ($resolved instanceof JsonResponse) {
                return $resolved;
            }
            $reminder->production_area_id = $resolved['production_area_id'];
            $reminder->crop_season_id = $resolved['crop_season_id'];
        }

        if (array_key_exists('title', $validated)) {
            $reminder->title = trim((string) $validated['title']);
        }
        if (array_key_exists('reminder_type', $validated)) {
            $reminder->reminder_type = (string) $validated['reminder_type'];
        }
        if (array_key_exists('due_date', $validated)) {
            $reminder->due_date = $validated['due_date'];
        }
        if (array_key_exists('due_time', $validated)) {
            $reminder->due_time = $validated['due_time'];
        }
        if (array_key_exists('note', $validated)) {
            $reminder->note = $validated['note'] !== null && trim((string) $validated['note']) !== ''
                ? trim((string) $validated['note'])
                : null;
        }
        if (array_key_exists('status', $validated)) {
            $reminder->status = (string) $validated['status'];
            $reminder->completed_at = $reminder->status === FarmerReminder::STATUS_DONE ? now() : null;
        }

        $reminder->save();
        $reminder->load(['productionArea', 'cropSeason']);
        $today = CarbonImmutable::today()->format('Y-m-d');

        return response()->json([
            'message' => 'Đã cập nhật nhắc việc thành công.',
            'data' => $this->serializeReminder($reminder, $today),
        ], 200);
    }

    /**
     * Mark an owned reminder as DONE (or toggle back to PENDING / DISMISSED if specified).
     * Endpoint: PATCH /api/farmer/reminders/{id}/complete
     */
    public function complete(Request $request, int|string $id): JsonResponse
    {
        /** @var User $farmer */
        $farmer = $request->user();
        $reminder = $this->findOwnedReminder($farmer, $id);
        if ($reminder instanceof JsonResponse) {
            return $reminder;
        }

        $validated = $request->validate([
            'status' => ['nullable', 'string', Rule::in(FarmerReminder::STATUSES)],
        ]);

        $targetStatus = $validated['status'] ?? FarmerReminder::STATUS_DONE;
        $reminder->status = $targetStatus;
        $reminder->completed_at = $targetStatus === FarmerReminder::STATUS_DONE ? now() : null;
        $reminder->save();
        $reminder->load(['productionArea', 'cropSeason']);
        $today = CarbonImmutable::today()->format('Y-m-d');

        return response()->json([
            'message' => $targetStatus === FarmerReminder::STATUS_DONE
                ? 'Đã đánh dấu hoàn thành nhắc việc.'
                : 'Đã cập nhật trạng thái nhắc việc.',
            'data' => $this->serializeReminder($reminder, $today),
        ], 200);
    }

    /**
     * Delete an owned reminder.
     * Endpoint: DELETE /api/farmer/reminders/{id}
     */
    public function destroy(Request $request, int|string $id): JsonResponse
    {
        /** @var User $farmer */
        $farmer = $request->user();
        $reminder = $this->findOwnedReminder($farmer, $id);
        if ($reminder instanceof JsonResponse) {
            return $reminder;
        }

        $reminder->delete();

        return response()->json([
            'message' => 'Đã xóa nhắc việc thành công.',
        ], 200);
    }

    private function findOwnedReminder(User $farmer, int|string $id): FarmerReminder|JsonResponse
    {
        if (! ctype_digit((string) $id) || (int) $id < 1) {
            return response()->json(['message' => 'Không tìm thấy nhắc việc yêu cầu.'], 404);
        }

        $reminder = FarmerReminder::find((int) $id);
        if (! $reminder) {
            return response()->json(['message' => 'Không tìm thấy nhắc việc yêu cầu.'], 404);
        }

        if (! $reminder->belongsToFarmer($farmer)) {
            return response()->json(['message' => 'Bạn không có quyền truy cập nhắc việc này.'], 403);
        }

        return $reminder;
    }

    /**
     * @return array{production_area_id: ?int, crop_season_id: ?int}|JsonResponse
     */
    private function resolveOwnedAreaAndSeason(User $farmer, ?int $areaId, ?int $seasonId): array|JsonResponse
    {
        if ($areaId !== null) {
            $area = ProductionArea::find($areaId);
            if (! $area || (int) $area->farmer_id !== (int) $farmer->id) {
                return response()->json([
                    'message' => 'Vùng trồng được chọn không tồn tại hoặc không thuộc quyền sở hữu của bạn.',
                ], 422);
            }
        }

        if ($seasonId !== null) {
            $season = CropSeason::with('productionArea')->find($seasonId);
            if (! $season || ! $season->belongsToFarmer($farmer)) {
                return response()->json([
                    'message' => 'Mùa vụ được chọn không tồn tại hoặc không thuộc quyền sở hữu của bạn.',
                ], 422);
            }
            if ($areaId === null) {
                $areaId = (int) $season->production_area_id;
            } elseif ((int) $season->production_area_id !== $areaId) {
                return response()->json([
                    'message' => 'Mùa vụ được chọn không thuộc vùng trồng đã chọn.',
                ], 422);
            }
        }

        return [
            'production_area_id' => $areaId,
            'crop_season_id' => $seasonId,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeReminder(FarmerReminder $r, string $today): array
    {
        $dueStr = $r->due_date?->format('Y-m-d') ?? '';
        $isOverdue = $r->status === FarmerReminder::STATUS_PENDING && $dueStr !== '' && $dueStr < $today;
        $isDueToday = $r->status === FarmerReminder::STATUS_PENDING && $dueStr === $today;

        return [
            'id' => $r->id,
            'title' => $r->title,
            'reminder_type' => $r->reminder_type,
            'due_date' => $dueStr,
            'due_time' => $r->due_time,
            'note' => $r->note,
            'status' => $r->status,
            'is_overdue' => $isOverdue,
            'is_due_today' => $isDueToday,
            'completed_at' => $r->completed_at?->toIso8601String(),
            'production_area_id' => $r->production_area_id,
            'production_area_name' => $r->productionArea?->name,
            'crop_season_id' => $r->crop_season_id,
            'crop_season_name' => $r->cropSeason?->season_name,
            'created_at' => $r->created_at?->toIso8601String(),
            'updated_at' => $r->updated_at?->toIso8601String(),
        ];
    }
}
