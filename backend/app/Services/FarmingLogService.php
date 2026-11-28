<?php

namespace App\Services;

use App\Models\CropSeason;
use App\Models\FarmingLog;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class FarmingLogService
{
    /** @var array<int, string> */
    private const DETAIL_RELATIONS = [
        'cropSeason.productionArea.commune.parent',
    ];

    /**
     * List farming logs strictly belonging to the authenticated Farmer.
     *
     * @param  array{
     *   crop_season_id?: int|null,
     *   production_area_id?: int|null,
     *   activity_type?: string|null,
     *   from_date?: string|null,
     *   to_date?: string|null
     * }  $filters
     */
    public function listForFarmer(User $farmer, array $filters = [], int $perPage = 15): LengthAwarePaginator
    {
        $query = FarmingLog::query()
            ->forFarmer($farmer->id)
            ->with(self::DETAIL_RELATIONS)
            ->orderByDesc('log_date')
            ->orderByDesc('id');

        if (! empty($filters['crop_season_id'])) {
            $query->where('crop_season_id', (int) $filters['crop_season_id']);
        }

        if (! empty($filters['production_area_id'])) {
            $areaId = (int) $filters['production_area_id'];
            $query->whereHas('cropSeason', function ($q) use ($areaId) {
                $q->where('production_area_id', $areaId);
            });
        }

        if (! empty($filters['activity_type']) && $filters['activity_type'] !== 'ALL') {
            $query->where('activity_type', (string) $filters['activity_type']);
        }

        if (! empty($filters['from_date'])) {
            $query->whereDate('log_date', '>=', (string) $filters['from_date']);
        }

        if (! empty($filters['to_date'])) {
            $query->whereDate('log_date', '<=', (string) $filters['to_date']);
        }

        return $query->paginate($perPage);
    }

    /**
     * Load detail relations for a Farmer-owned farming log.
     */
    public function loadDetails(FarmingLog $log): FarmingLog
    {
        return $log->load(self::DETAIL_RELATIONS);
    }

    /**
     * Create a new farming log on an eligible CropSeason owned by the authenticated Farmer.
     *
     * @param  array<string, mixed>  $validated
     */
    public function createForFarmer(User $farmer, array $validated): FarmingLog
    {
        $seasonId = (int) $validated['crop_season_id'];
        $logDate = (string) $validated['log_date'];

        return DB::transaction(function () use ($farmer, $seasonId, $logDate, $validated) {
            $season = $this->resolveOwnedSeason($seasonId, $farmer);
            $this->assertSeasonAndDateRules($season, $logDate, isCreate: true);

            $log = new FarmingLog();
            $log->crop_season_id = $season->id;
            $log->log_date = $logDate;
            $log->activity_type = (string) $validated['activity_type'];
            $log->title = (string) $validated['title'];
            $log->description = (string) $validated['description'];
            $log->save();

            return $log->fresh(self::DETAIL_RELATIONS);
        });
    }

    /**
     * Update an existing farming log owned by the authenticated Farmer.
     * Enforces target season ownership, CANCELLED season guard, and COMPLETED future-date guard.
     *
     * @param  array<string, mixed>  $validated
     */
    public function updateForFarmer(FarmingLog $log, User $farmer, array $validated): FarmingLog
    {
        return DB::transaction(function () use ($log, $farmer, $validated) {
            /** @var FarmingLog $locked */
            $locked = FarmingLog::with('cropSeason.productionArea')
                ->where('id', $log->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (! $locked->belongsToFarmer($farmer)) {
                throw new AuthorizationException('Bạn không có quyền chỉnh sửa nhật ký canh tác này.');
            }

            $targetSeasonId = array_key_exists('crop_season_id', $validated)
                ? (int) $validated['crop_season_id']
                : $locked->crop_season_id;

            $targetSeason = $targetSeasonId === $locked->crop_season_id && $locked->cropSeason !== null
                ? $locked->cropSeason
                : $this->resolveOwnedSeason($targetSeasonId, $farmer);

            if (! $targetSeason->belongsToFarmer($farmer)) {
                throw new AuthorizationException('Mùa vụ canh tác không thuộc quyền sở hữu của bạn.');
            }

            $targetDate = array_key_exists('log_date', $validated)
                ? (string) $validated['log_date']
                : $locked->log_date->format('Y-m-d');

            $this->assertSeasonAndDateRules($targetSeason, $targetDate, isCreate: false);

            if (array_key_exists('crop_season_id', $validated)) {
                $locked->crop_season_id = $targetSeason->id;
            }
            if (array_key_exists('log_date', $validated)) {
                $locked->log_date = $targetDate;
            }
            if (array_key_exists('activity_type', $validated)) {
                $locked->activity_type = (string) $validated['activity_type'];
            }
            if (array_key_exists('title', $validated)) {
                $locked->title = (string) $validated['title'];
            }
            if (array_key_exists('description', $validated)) {
                $locked->description = (string) $validated['description'];
            }

            $locked->save();

            return $locked->fresh(self::DETAIL_RELATIONS);
        });
    }

    /**
     * Delete a farming log owned by the authenticated Farmer.
     */
    public function deleteForFarmer(FarmingLog $log, User $farmer): void
    {
        DB::transaction(function () use ($log, $farmer) {
            /** @var FarmingLog $locked */
            $locked = FarmingLog::with('cropSeason.productionArea')
                ->where('id', $log->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (! $locked->belongsToFarmer($farmer)) {
                throw new AuthorizationException('Bạn không có quyền xóa nhật ký canh tác này.');
            }

            $locked->delete();
        });
    }

    private function resolveOwnedSeason(int $seasonId, User $farmer): CropSeason
    {
        $season = CropSeason::with('productionArea')->find($seasonId);

        if (! $season) {
            throw new ModelNotFoundException('Không tìm thấy mùa vụ canh tác yêu cầu.');
        }

        if (! $season->belongsToFarmer($farmer)) {
            throw new AuthorizationException('Mùa vụ canh tác không thuộc quyền sở hữu của bạn.');
        }

        return $season;
    }

    private function assertSeasonAndDateRules(CropSeason $season, string $logDate, bool $isCreate): void
    {
        if ($season->status === CropSeason::STATUS_CANCELLED) {
            $message = $isCreate
                ? 'Không thể tạo nhật ký mới cho mùa vụ đã hủy.'
                : 'Không thể lưu hoặc chuyển nhật ký sang mùa vụ đã hủy.';

            throw ValidationException::withMessages([
                'crop_season_id' => [$message],
            ]);
        }

        if ($season->status === CropSeason::STATUS_COMPLETED) {
            $parsedDate = CarbonImmutable::createFromFormat('Y-m-d', $logDate)->startOfDay();
            $today = CarbonImmutable::today();

            if ($parsedDate->gt($today)) {
                throw ValidationException::withMessages([
                    'log_date' => [
                        'Mùa vụ đã hoàn thành chỉ cho phép ghi bổ sung nhật ký lịch sử với ngày thực hiện không nằm trong tương lai.',
                    ],
                ]);
            }
        }
    }
}
