<?php

namespace App\Services;

use App\Models\Crop;
use App\Models\CropSeason;
use App\Models\HarvestListing;
use App\Models\ProductionArea;
use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class CropSeasonService
{
    /**
     * List seasons owned by a farmer with filters and non-double-counted listing aggregates.
     *
     * @param  array{production_area_id?: int|null, status?: string|null}  $filters
     */
    public function listForFarmer(User $farmer, array $filters = [], int $perPage = 15): LengthAwarePaginator
    {
        $query = $this->buildFilteredQuery($farmer, $filters)
            ->with(['productionArea.commune.parent', 'crop.category'])
            ->withCount([
                'activeHarvestListings as active_harvest_listings_count',
                'harvestListings as total_harvest_listings_count',
            ])
            ->withSum(['activeHarvestListings as listed_harvest_quantity_kg'], 'expected_quantity_kg')
            ->withSum(['activeHarvestListings as committed_harvest_quantity_kg'], 'committed_quantity_kg')
            ->withSum(['activeHarvestListings as reserved_harvest_quantity_kg'], 'reserved_quantity_kg')
            ->orderByDesc('start_date')
            ->orderByDesc('id');

        return $query->paginate($perPage);
    }

    /**
     * Load aggregates and relations needed by CropSeasonResource on a single model.
     */
    public function loadSeasonDetails(CropSeason $season): CropSeason
    {
        return $season->load(['productionArea.commune.parent', 'crop.category'])
            ->loadCount([
                'activeHarvestListings as active_harvest_listings_count',
                'harvestListings as total_harvest_listings_count',
            ])
            ->loadSum(['activeHarvestListings as listed_harvest_quantity_kg'], 'expected_quantity_kg')
            ->loadSum(['activeHarvestListings as committed_harvest_quantity_kg'], 'committed_quantity_kg')
            ->loadSum(['activeHarvestListings as reserved_harvest_quantity_kg'], 'reserved_quantity_kg');
    }

    /**
     * Create a crop season for an area owned by the authenticated farmer.
     *
     * @param  array<string, mixed>  $validated
     */
    public function createForFarmer(User $farmer, array $validated): CropSeason
    {
        $area = ProductionArea::findOrFail((int) $validated['production_area_id']);
        if ($area->farmer_id !== $farmer->id) {
            throw new AuthorizationException('Bạn chỉ có quyền tạo mùa vụ trên vùng trồng thuộc sở hữu của mình.');
        }
        if ($area->status !== ProductionArea::STATUS_ACTIVE) {
            throw new InvalidArgumentException('Không thể tạo mùa vụ trên vùng trồng đang tạm ngưng hoạt động. Vui lòng kích hoạt lại vùng trồng trước.');
        }

        $payload = $this->resolveCropMetadata($validated);
        $payload['status'] = $payload['status'] ?? CropSeason::STATUS_ACTIVE;
        $payload['is_stats_public'] = (bool) ($payload['is_stats_public'] ?? false);

        $season = DB::transaction(function () use ($payload) {
            return CropSeason::create($payload);
        }, 3);

        return $this->loadSeasonDetails($season);
    }

    /**
     * Update an existing crop season owned by the authenticated farmer.
     *
     * @param  array<string, mixed>  $validated
     */
    public function updateForFarmer(CropSeason $season, User $farmer, array $validated): CropSeason
    {
        if (isset($validated['production_area_id']) && (int) $validated['production_area_id'] !== $season->production_area_id) {
            $newArea = ProductionArea::findOrFail((int) $validated['production_area_id']);
            if ($newArea->farmer_id !== $farmer->id) {
                throw new AuthorizationException('Bạn chỉ có quyền chuyển mùa vụ sang vùng trồng thuộc sở hữu của mình.');
            }
            if ($newArea->status !== ProductionArea::STATUS_ACTIVE) {
                throw new InvalidArgumentException('Không thể chuyển mùa vụ sang vùng trồng đang tạm ngưng hoạt động.');
            }
        }

        $payload = $this->resolveCropMetadata($validated);

        $substantiveSupplyEdited = false;
        foreach (['production_area_id', 'crop_id', 'crop_name', 'variety', 'category'] as $field) {
            if (! array_key_exists($field, $payload)) {
                continue;
            }
            $incoming = $payload[$field] === null ? '' : trim((string) $payload[$field]);
            $current = $season->getAttribute($field) === null ? '' : trim((string) $season->getAttribute($field));
            if ($incoming !== $current) {
                $substantiveSupplyEdited = true;
                break;
            }
        }

        DB::transaction(function () use ($season, $payload, $substantiveSupplyEdited) {
            $season->update($payload);

            if ($substantiveSupplyEdited) {
                HarvestListing::query()
                    ->where('crop_season_id', $season->id)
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

        return $this->loadSeasonDetails($season->fresh());
    }

    /**
     * Delete a season only if no harvest_listings depend on it (respects ON DELETE RESTRICT).
     */
    public function deleteForFarmer(CropSeason $season): void
    {
        if ($season->harvestListings()->exists()) {
            throw new InvalidArgumentException(
                'Không thể xóa mùa vụ đã có bản tin nguồn thu hoạch liên kết. Bạn có thể chuyển trạng thái mùa vụ sang CANCELLED nếu cần.'
            );
        }

        DB::transaction(function () use ($season) {
            $season->delete();
        }, 3);
    }

    /**
     * Compute yield statistics for a farmer while strictly preventing double-counting between:
     * - crop_seasons.expected_yield_kg (whole-season expected estimate)
     * - harvest_listings.expected_quantity_kg (per-batch output support listings from seasons)
     *
     * @param  array{production_area_id?: int|null, status?: string|null}  $filters
     * @return array<string, mixed>
     */
    public function summarizeYieldStatistics(User $farmer, array $filters = []): array
    {
        $seasonQuery = $this->buildFilteredQuery($farmer, $filters);

        $requestedStatus = $filters['status'] ?? null;
        $excludeCancelled = $requestedStatus !== CropSeason::STATUS_CANCELLED;

        $aggregateSeasonQuery = clone $seasonQuery;
        if ($excludeCancelled) {
            $aggregateSeasonQuery->where('status', '!=', CropSeason::STATUS_CANCELLED);
        }

        $seasonsCount = (clone $seasonQuery)->count();
        $activeSeasonsCount = (clone $seasonQuery)
            ->whereIn('status', [
                CropSeason::STATUS_PLANNING,
                CropSeason::STATUS_ACTIVE,
                CropSeason::STATUS_HARVESTING,
            ])
            ->count();
        $seasonsWithExpectedYieldCount = (clone $aggregateSeasonQuery)
            ->whereNotNull('expected_yield_kg')
            ->count();

        // Metric 1: Season-level expected yield ONLY (never adds harvest_listings.expected_quantity_kg)
        $seasonExpectedYieldTotal = (float) ((clone $aggregateSeasonQuery)->sum('expected_yield_kg') ?? 0);

        // Metric 2: Per-listing expected quantity ONLY (non-cancelled listings across matching seasons)
        $listingTotals = HarvestListing::query()
            ->where('status', '!=', HarvestListing::STATUS_CANCELLED)
            ->whereIn('crop_season_id', (clone $aggregateSeasonQuery)->select('id'))
            ->selectRaw(
                'COUNT(*) as listings_count, ' .
                'COALESCE(SUM(expected_quantity_kg), 0) as total_expected_kg, ' .
                'COALESCE(SUM(committed_quantity_kg), 0) as total_committed_kg, ' .
                'COALESCE(SUM(reserved_quantity_kg), 0) as total_reserved_kg'
            )
            ->first();

        return [
            'seasons_count' => $seasonsCount,
            'active_seasons_count' => $activeSeasonsCount,
            'seasons_with_expected_yield_count' => $seasonsWithExpectedYieldCount,
            'season_expected_yield_total_kg' => $this->formatKg($seasonExpectedYieldTotal),
            'active_harvest_listings_count' => (int) ($listingTotals->listings_count ?? 0),
            'listed_harvest_quantity_total_kg' => $this->formatKg((float) ($listingTotals->total_expected_kg ?? 0)),
            'committed_harvest_quantity_total_kg' => $this->formatKg((float) ($listingTotals->total_committed_kg ?? 0)),
            'reserved_harvest_quantity_total_kg' => $this->formatKg((float) ($listingTotals->total_reserved_kg ?? 0)),
            'double_counting_prevented' => true,
            'accounting_rule' => 'crop_seasons.expected_yield_kg (ước tính toàn vụ) và harvest_listings.expected_quantity_kg (tổng sản lượng các đợt đã đăng hỗ trợ đầu ra) là hai chỉ số tách biệt, tuyệt đối không cộng gộp.',
        ];
    }

    /**
     * @param  array{production_area_id?: int|null, status?: string|null}  $filters
     */
    private function buildFilteredQuery(User $farmer, array $filters): Builder
    {
        $query = CropSeason::query()->forFarmer($farmer->id);

        if (! empty($filters['production_area_id'])) {
            $query->where('production_area_id', (int) $filters['production_area_id']);
        }

        if (! empty($filters['status']) && $filters['status'] !== 'ALL') {
            $query->where('status', (string) $filters['status']);
        }

        return $query;
    }

    /**
     * Hydrate crop_name and category defaults from verified published Crop if linked,
     * while preserving explicit farmer-entered values.
     *
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    private function resolveCropMetadata(array $data): array
    {
        if (array_key_exists('expected_yield_kg', $data) && $data['expected_yield_kg'] !== null) {
            $data['expected_yield_kg'] = number_format((float) $data['expected_yield_kg'], 2, '.', '');
        }

        if (! empty($data['crop_id'])) {
            $crop = Crop::published()->with('category')->findOrFail((int) $data['crop_id']);

            if (empty($data['crop_name'])) {
                $data['crop_name'] = mb_substr($crop->common_name, 0, 100);
            }
            if (empty($data['category'])) {
                $data['category'] = mb_substr((string) ($crop->category?->key ?? 'other'), 0, 50);
            }
        }

        if (isset($data['season_name'])) {
            $data['season_name'] = trim((string) $data['season_name']);
        }
        if (isset($data['crop_name'])) {
            $data['crop_name'] = trim((string) $data['crop_name']);
        }
        if (isset($data['variety'])) {
            $data['variety'] = trim((string) $data['variety']);
        }
        if (isset($data['category'])) {
            $data['category'] = trim((string) $data['category']);
        }

        return $data;
    }

    private function formatKg(float $value): string
    {
        return number_format($value, 2, '.', '');
    }
}
