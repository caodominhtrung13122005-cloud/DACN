<?php

namespace App\Services;

use App\Models\BuyerDemand;
use App\Models\CropSeason;
use App\Models\FarmingLog;
use App\Models\HarvestListing;
use App\Models\ProcurementAgreement;
use App\Models\ProductionArea;
use App\Models\PurchaseProposal;
use App\Models\User;
use Carbon\Carbon;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class FarmerPortalAnalyticsService
{
    /** @var array<int, string> */
    private const TRACKED_SEASON_STATUSES = [
        CropSeason::STATUS_ACTIVE,
        CropSeason::STATUS_HARVESTING,
        CropSeason::STATUS_PLANNING,
    ];

    public function __construct(
        private readonly CropSeasonService $cropSeasonService,
        private readonly FarmerHarvestListingService $harvestListingService
    ) {}

    /**
     * Unified real-data payload for GET /api/farmer/dashboard.
     * Uses the exact same KPI definitions as Reports, Seasons, and Harvest Listings.
     *
     * @return array<string, mixed>
     */
    public function getDashboard(User $farmer): array
    {
        $areas = ProductionArea::query()
            ->forFarmer($farmer->id)
            ->with('commune.parent')
            ->orderByDesc('id')
            ->get();

        $totalAreaHa = 0.0;
        $activeAreaHa = 0.0;
        $activeAreasCount = 0;

        foreach ($areas as $area) {
            $ha = $this->convertAreaToHa((float) $area->area_value, (string) $area->area_unit);
            $totalAreaHa += $ha;
            if ($area->status === ProductionArea::STATUS_ACTIVE) {
                $activeAreasCount++;
                $activeAreaHa += $ha;
            }
        }

        $yieldStats = $this->cropSeasonService->summarizeYieldStatistics($farmer);
        $listingCounts = $this->harvestListingService->summarizeCountsForFarmer($farmer);

        $allSeasons = CropSeason::query()
            ->forFarmer($farmer->id)
            ->with(['productionArea.commune.parent', 'crop'])
            ->withCount(['activeHarvestListings as active_harvest_listings_count'])
            ->withSum(['activeHarvestListings as listed_harvest_quantity_kg'], 'expected_quantity_kg')
            ->orderByDesc('id')
            ->get();

        $trackedPool = $allSeasons->filter(
            fn (CropSeason $s) => in_array($s->status, self::TRACKED_SEASON_STATUSES, true)
        );
        $priorityRank = [
            CropSeason::STATUS_ACTIVE => 1,
            CropSeason::STATUS_HARVESTING => 2,
            CropSeason::STATUS_PLANNING => 3,
            CropSeason::STATUS_COMPLETED => 4,
            CropSeason::STATUS_CANCELLED => 5,
        ];

        $sortedTracked = ($trackedPool->isNotEmpty() ? $trackedPool : $allSeasons)
            ->sort(function (CropSeason $a, CropSeason $b) use ($priorityRank): int {
                $rankDiff = ($priorityRank[$a->status] ?? 99) <=> ($priorityRank[$b->status] ?? 99);
                if ($rankDiff !== 0) {
                    return $rankDiff;
                }
                $dateA = $a->expected_harvest_start?->format('Y-m-d') ?? $a->start_date?->format('Y-m-d') ?? '9999-12-31';
                $dateB = $b->expected_harvest_start?->format('Y-m-d') ?? $b->start_date?->format('Y-m-d') ?? '9999-12-31';
                if ($dateA !== $dateB) {
                    return strcmp($dateA, $dateB);
                }

                return $b->id <=> $a->id;
            })
            ->values();

        $todayStr = CarbonImmutable::today()->format('Y-m-d');
        $in30DaysStr = CarbonImmutable::today()->addDays(30)->format('Y-m-d');

        $upcomingHarvestSeasons = $trackedPool
            ->filter(fn (CropSeason $s) => $s->expected_harvest_start !== null)
            ->sortBy(fn (CropSeason $s) => $s->expected_harvest_start?->format('Y-m-d') ?? '9999-12-31')
            ->values();

        $nearestHarvest = $upcomingHarvestSeasons->first(
            fn (CropSeason $s) => ($s->expected_harvest_start?->format('Y-m-d') ?? '') >= $todayStr
        ) ?? $upcomingHarvestSeasons->first();

        $upcomingWithin30DaysCount = $upcomingHarvestSeasons->filter(function (CropSeason $s) use ($todayStr, $in30DaysStr): bool {
            $d = $s->expected_harvest_start?->format('Y-m-d');

            return $d !== null && $d >= $todayStr && $d <= $in30DaysStr;
        })->count();

        $proposalStats = PurchaseProposal::query()
            ->forFarmer($farmer->id)
            ->selectRaw("
                COUNT(*) as total,
                SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END) as pending_count,
                SUM(CASE WHEN status = 'ACCEPTED' THEN 1 ELSE 0 END) as accepted_count
            ")
            ->first();

        $agreementStats = ProcurementAgreement::query()
            ->forFarmer($farmer->id)
            ->selectRaw("
                COUNT(*) as total,
                SUM(CASE WHEN status = 'PENDING_CONFIRMATION' THEN 1 ELSE 0 END) as pending_confirmation_count,
                SUM(CASE WHEN status = 'CONFIRMED' THEN 1 ELSE 0 END) as confirmed_count,
                SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END) as completed_count,
                COALESCE(SUM(CASE WHEN status IN ('CONFIRMED', 'COMPLETED') THEN agreed_quantity_kg ELSE 0 END), 0) as committed_kg
            ")
            ->first();

        $demandsOpenCount = BuyerDemand::query()
            ->where('moderation_status', BuyerDemand::MODERATION_APPROVED)
            ->where('status', BuyerDemand::STATUS_OPEN)
            ->where(function ($q) use ($todayStr) {
                $q->whereNull('needed_to_date')
                    ->orWhereDate('needed_to_date', '>=', $todayStr);
            })
            ->count();

        $logsTotal = FarmingLog::query()->forFarmer($farmer->id)->count();
        $recentLogs = FarmingLog::query()
            ->forFarmer($farmer->id)
            ->with(['cropSeason.productionArea'])
            ->orderByDesc('log_date')
            ->orderByDesc('id')
            ->limit(5)
            ->get();

        $remindersSummary = $this->summarizeRemindersIfAvailable($farmer);

        $farmerProfile = $farmer->farmerProfile()->first();
        $profileCompleted = $farmerProfile !== null
            && ! empty($farmerProfile->farm_name)
            && ! empty($farmerProfile->contact_person)
            && ! empty($farmerProfile->commune_code)
            && ! empty($farmerProfile->phone_contact);

        return [
            'profile_completed' => $profileCompleted,
            'has_eligible_supply_season' => $allSeasons->contains(
                fn (CropSeason $s) => in_array($s->status, self::TRACKED_SEASON_STATUSES, true)
                    && $s->productionArea?->status !== ProductionArea::STATUS_INACTIVE
            ),
            'has_loggable_season' => $allSeasons->contains(
                fn (CropSeason $s) => $s->status !== CropSeason::STATUS_CANCELLED
            ),
            'kpis' => [
                'production_areas' => [
                    'total' => $areas->count(),
                    'active' => $activeAreasCount,
                    'total_area_ha' => round($totalAreaHa, 2),
                    'active_area_ha' => round($activeAreaHa, 2),
                ],
                'seasons' => [
                    'total' => (int) ($yieldStats['seasons_count'] ?? 0),
                    'active_tracked' => (int) ($yieldStats['active_seasons_count'] ?? 0),
                    'upcoming_harvest_30d' => $upcomingWithin30DaysCount,
                ],
                'harvest_listings' => $listingCounts,
                'proposals' => [
                    'total' => (int) ($proposalStats->total ?? 0),
                    'pending' => (int) ($proposalStats->pending_count ?? 0),
                    'accepted' => (int) ($proposalStats->accepted_count ?? 0),
                ],
                'agreements' => [
                    'total' => (int) ($agreementStats->total ?? 0),
                    'pending_confirmation' => (int) ($agreementStats->pending_confirmation_count ?? 0),
                    'confirmed' => (int) ($agreementStats->confirmed_count ?? 0),
                    'completed' => (int) ($agreementStats->completed_count ?? 0),
                    'committed_quantity_kg' => number_format((float) ($agreementStats->committed_kg ?? 0), 2, '.', ''),
                ],
                'demands_approved_open_count' => $demandsOpenCount,
                'farming_logs_total' => $logsTotal,
                'reminders' => $remindersSummary,
            ],
            'yield_output' => $yieldStats,
            'tracked_seasons' => $sortedTracked->take(4)->map(fn (CropSeason $s) => [
                'id' => $s->id,
                'season_name' => $s->season_name,
                'crop_name' => $s->crop?->common_name ?: ($s->crop_name ?: 'Chưa rõ'),
                'crop_slug' => $s->crop?->slug,
                'variety' => $s->variety,
                'status' => $s->status,
                'production_area_id' => $s->production_area_id,
                'production_area_name' => $s->productionArea?->name,
                'area_value' => $s->productionArea?->area_value,
                'area_unit' => $s->productionArea?->area_unit,
                'start_date' => $s->start_date?->format('Y-m-d'),
                'expected_harvest_start' => $s->expected_harvest_start?->format('Y-m-d'),
                'expected_harvest_end' => $s->expected_harvest_end?->format('Y-m-d'),
                'expected_yield_kg' => $s->expected_yield_kg !== null ? number_format((float) $s->expected_yield_kg, 2, '.', '') : null,
                'listed_quantity_kg' => number_format((float) ($s->listed_harvest_quantity_kg ?? 0), 2, '.', ''),
                'active_listings_count' => (int) ($s->active_harvest_listings_count ?? 0),
            ])->all(),
            'attention_items' => [
                'upcoming_harvest_season' => $nearestHarvest ? [
                    'id' => $nearestHarvest->id,
                    'season_name' => $nearestHarvest->season_name,
                    'crop_name' => $nearestHarvest->crop?->common_name ?: ($nearestHarvest->crop_name ?: 'Chưa rõ'),
                    'production_area_name' => $nearestHarvest->productionArea?->name,
                    'expected_harvest_start' => $nearestHarvest->expected_harvest_start?->format('Y-m-d'),
                    'expected_harvest_end' => $nearestHarvest->expected_harvest_end?->format('Y-m-d'),
                ] : null,
                'pending_proposals_count' => (int) ($proposalStats->pending_count ?? 0),
                'pending_agreements_count' => (int) ($agreementStats->pending_confirmation_count ?? 0),
                'overdue_reminders_count' => (int) ($remindersSummary['overdue'] ?? 0),
                'latest_log' => $recentLogs->first() ? [
                    'id' => $recentLogs->first()->id,
                    'title' => $recentLogs->first()->title,
                    'activity_type' => $recentLogs->first()->activity_type,
                    'log_date' => $recentLogs->first()->log_date?->format('Y-m-d'),
                    'season_name' => $recentLogs->first()->cropSeason?->season_name,
                ] : null,
            ],
            'recent_logs' => $recentLogs->map(fn (FarmingLog $log) => [
                'id' => $log->id,
                'crop_season_id' => $log->crop_season_id,
                'season_name' => $log->cropSeason?->season_name,
                'production_area_name' => $log->cropSeason?->productionArea?->name,
                'log_date' => $log->log_date?->format('Y-m-d'),
                'activity_type' => $log->activity_type,
                'title' => $log->title,
                'description' => $log->description,
            ])->all(),
        ];
    }

    /**
     * Real-data farming analytics for GET /api/farmer/reports?months=3|6|12.
     * Strictly avoids area double-counting and separates season expected yield vs listed supply quantity.
     *
     * @return array<string, mixed>
     */
    public function getReports(User $farmer, int $months = 6, ?int $productionAreaId = null): array
    {
        $months = in_array($months, [3, 6, 12], true) ? $months : 6;

        $areaQuery = ProductionArea::query()
            ->forFarmer($farmer->id)
            ->with('commune.parent')
            ->orderByDesc('id');

        if ($productionAreaId !== null) {
            $areaQuery->where('id', $productionAreaId);
        }

        $areas = $areaQuery->get();
        $areaIds = $areas->pluck('id')->all();

        $totalAreaHa = 0.0;
        $activeAreaHa = 0.0;
        $activeAreasCount = 0;

        foreach ($areas as $area) {
            $ha = $this->convertAreaToHa((float) $area->area_value, (string) $area->area_unit);
            $totalAreaHa += $ha;
            if ($area->status === ProductionArea::STATUS_ACTIVE) {
                $activeAreasCount++;
                $activeAreaHa += $ha;
            }
        }

        $yieldStats = $this->cropSeasonService->summarizeYieldStatistics($farmer, [
            'production_area_id' => $productionAreaId,
        ]);

        $listingCounts = $productionAreaId === null
            ? $this->harvestListingService->summarizeCountsForFarmer($farmer)
            : $this->summarizeListingsForAreas($farmer->id, $areaIds);

        $seasons = CropSeason::query()
            ->forFarmer($farmer->id)
            ->when($productionAreaId !== null, fn ($q) => $q->where('production_area_id', $productionAreaId))
            ->with(['productionArea.commune.parent', 'crop'])
            ->withSum(['activeHarvestListings as listed_harvest_quantity_kg'], 'expected_quantity_kg')
            ->withSum(['activeHarvestListings as committed_harvest_quantity_kg'], 'committed_quantity_kg')
            ->withCount('farmingLogs as farming_logs_count')
            ->get();

        // Area breakdown (each area counted once, no join duplication)
        $seasonsByArea = $seasons->groupBy('production_area_id');
        $areasBreakdown = $areas->map(function (ProductionArea $area) use ($seasonsByArea): array {
            $areaSeasons = $seasonsByArea->get($area->id, collect());
            $nonCancelled = $areaSeasons->filter(fn (CropSeason $s) => $s->status !== CropSeason::STATUS_CANCELLED);
            $expectedYield = (float) $nonCancelled->sum(fn (CropSeason $s) => (float) ($s->expected_yield_kg ?? 0));
            $listedKg = (float) $nonCancelled->sum(fn (CropSeason $s) => (float) ($s->listed_harvest_quantity_kg ?? 0));
            $logsCount = (int) $areaSeasons->sum(fn (CropSeason $s) => (int) ($s->farming_logs_count ?? 0));

            return [
                'id' => $area->id,
                'name' => $area->name,
                'status' => $area->status,
                'commune_name' => $area->commune?->name,
                'province_name' => $area->commune?->parent?->name,
                'area_value' => number_format((float) $area->area_value, 2, '.', ''),
                'area_unit' => $area->area_unit,
                'area_ha' => round($this->convertAreaToHa((float) $area->area_value, (string) $area->area_unit), 4),
                'seasons_count' => $areaSeasons->count(),
                'expected_yield_kg' => number_format($expectedYield, 2, '.', ''),
                'listed_quantity_kg' => number_format($listedKg, 2, '.', ''),
                'logs_count' => $logsCount,
            ];
        })->sortByDesc('area_ha')->values()->all();

        // Crop breakdown (non-cancelled seasons)
        $cropsMap = [];
        foreach ($seasons as $season) {
            if ($season->status === CropSeason::STATUS_CANCELLED) {
                continue;
            }
            $cropName = trim((string) ($season->crop?->common_name ?: ($season->crop_name ?: 'Chưa phân loại')));
            if (! isset($cropsMap[$cropName])) {
                $cropsMap[$cropName] = [
                    'crop_name' => $cropName,
                    'seasons_count' => 0,
                    'expected_yield_kg' => 0.0,
                    'listed_quantity_kg' => 0.0,
                    'committed_quantity_kg' => 0.0,
                ];
            }
            $cropsMap[$cropName]['seasons_count']++;
            $cropsMap[$cropName]['expected_yield_kg'] += (float) ($season->expected_yield_kg ?? 0);
            $cropsMap[$cropName]['listed_quantity_kg'] += (float) ($season->listed_harvest_quantity_kg ?? 0);
            $cropsMap[$cropName]['committed_quantity_kg'] += (float) ($season->committed_harvest_quantity_kg ?? 0);
        }

        $cropsBreakdown = collect($cropsMap)
            ->sortByDesc('expected_yield_kg')
            ->values()
            ->map(fn (array $row): array => [
                'crop_name' => $row['crop_name'],
                'seasons_count' => $row['seasons_count'],
                'expected_yield_kg' => number_format($row['expected_yield_kg'], 2, '.', ''),
                'listed_quantity_kg' => number_format($row['listed_quantity_kg'], 2, '.', ''),
                'committed_quantity_kg' => number_format($row['committed_quantity_kg'], 2, '.', ''),
            ])
            ->all();

        // Farming logs activity breakdown
        $activityCounts = FarmingLog::query()
            ->forFarmer($farmer->id)
            ->when($productionAreaId !== null, function ($q) use ($productionAreaId) {
                $q->whereHas('cropSeason', fn ($sq) => $sq->where('production_area_id', $productionAreaId));
            })
            ->selectRaw('activity_type, COUNT(*) as count')
            ->groupBy('activity_type')
            ->pluck('count', 'activity_type')
            ->map(fn ($v) => (int) $v)
            ->all();

        $farmingLogsTotal = array_sum($activityCounts);

        // Monthly series over N recent months (real DB data only)
        $endMonth = Carbon::now()->startOfMonth();
        $startMonth = (clone $endMonth)->subMonths($months - 1);
        $startDate = $startMonth->format('Y-m-d');
        $endDate = (clone $endMonth)->endOfMonth()->format('Y-m-d');

        $buckets = [];
        for ($i = 0; $i < $months; $i++) {
            $cursor = (clone $startMonth)->addMonths($i);
            $key = $cursor->format('Y-m');
            $buckets[$key] = [
                'month' => $key,
                'label' => 'T' . $cursor->format('n/Y'),
                'logs_count' => 0,
                'seasons_started_count' => 0,
                'listings_created_count' => 0,
                'listed_quantity_kg' => 0.0,
                'committed_quantity_kg' => 0.0,
            ];
        }

        $logsInRange = FarmingLog::query()
            ->forFarmer($farmer->id)
            ->when($productionAreaId !== null, function ($q) use ($productionAreaId) {
                $q->whereHas('cropSeason', fn ($sq) => $sq->where('production_area_id', $productionAreaId));
            })
            ->whereBetween('log_date', [$startDate, $endDate])
            ->get(['log_date']);

        foreach ($logsInRange as $log) {
            $key = $log->log_date?->format('Y-m');
            if ($key !== null && isset($buckets[$key])) {
                $buckets[$key]['logs_count']++;
            }
        }

        foreach ($seasons as $season) {
            if ($season->status === CropSeason::STATUS_CANCELLED) {
                continue;
            }
            $key = $season->start_date?->format('Y-m');
            if ($key !== null && isset($buckets[$key])) {
                $buckets[$key]['seasons_started_count']++;
            }
        }

        $listingsInRange = HarvestListing::query()
            ->forFarmer($farmer->id)
            ->where('status', '!=', HarvestListing::STATUS_CANCELLED)
            ->when($productionAreaId !== null, function ($q) use ($productionAreaId) {
                $q->whereHas('cropSeason', fn ($sq) => $sq->where('production_area_id', $productionAreaId));
            })
            ->whereBetween('created_at', [$startMonth->copy()->startOfDay(), $endMonth->copy()->endOfMonth()->endOfDay()])
            ->get(['created_at', 'expected_quantity_kg', 'committed_quantity_kg']);

        foreach ($listingsInRange as $listing) {
            $key = $listing->created_at?->format('Y-m');
            if ($key !== null && isset($buckets[$key])) {
                $buckets[$key]['listings_created_count']++;
                $buckets[$key]['listed_quantity_kg'] += (float) ($listing->expected_quantity_kg ?? 0);
                $buckets[$key]['committed_quantity_kg'] += (float) ($listing->committed_quantity_kg ?? 0);
            }
        }

        $hasMonthlyActivity = false;
        $monthlySeries = collect($buckets)->values()->map(function (array $row) use (&$hasMonthlyActivity): array {
            if (
                $row['logs_count'] > 0
                || $row['seasons_started_count'] > 0
                || $row['listings_created_count'] > 0
            ) {
                $hasMonthlyActivity = true;
            }

            return [
                'month' => $row['month'],
                'label' => $row['label'],
                'logs_count' => $row['logs_count'],
                'seasons_started_count' => $row['seasons_started_count'],
                'listings_created_count' => $row['listings_created_count'],
                'listed_quantity_kg' => number_format($row['listed_quantity_kg'], 2, '.', ''),
                'committed_quantity_kg' => number_format($row['committed_quantity_kg'], 2, '.', ''),
            ];
        })->all();

        $seasonExpectedKg = (float) ($yieldStats['season_expected_yield_total_kg'] ?? 0);
        $listedTotalKg = (float) ($yieldStats['listed_harvest_quantity_total_kg'] ?? 0);
        $supplyRegistrationRatePct = $seasonExpectedKg > 0
            ? round(min(999.9, ($listedTotalKg / $seasonExpectedKg) * 100), 1)
            : null;

        return [
            'months' => $months,
            'production_area_id' => $productionAreaId,
            'generated_at' => Carbon::now()->toIso8601String(),
            'summary' => [
                'total_areas' => $areas->count(),
                'active_areas' => $activeAreasCount,
                'total_area_ha' => round($totalAreaHa, 2),
                'active_area_ha' => round($activeAreaHa, 2),
                'seasons_count' => (int) ($yieldStats['seasons_count'] ?? 0),
                'active_seasons_count' => (int) ($yieldStats['active_seasons_count'] ?? 0),
                'season_expected_yield_total_kg' => (string) ($yieldStats['season_expected_yield_total_kg'] ?? '0.00'),
                'listed_harvest_quantity_total_kg' => (string) ($yieldStats['listed_harvest_quantity_total_kg'] ?? '0.00'),
                'committed_harvest_quantity_total_kg' => (string) ($yieldStats['committed_harvest_quantity_total_kg'] ?? '0.00'),
                'reserved_harvest_quantity_total_kg' => (string) ($yieldStats['reserved_harvest_quantity_total_kg'] ?? '0.00'),
                'supply_registration_rate_pct' => $supplyRegistrationRatePct,
                'farming_logs_count' => $farmingLogsTotal,
                'listings_total' => (int) ($listingCounts['total'] ?? 0),
                'listings_approved' => (int) ($listingCounts['approved'] ?? 0),
                'listings_pending' => (int) ($listingCounts['pending'] ?? 0),
                'listings_terminal' => (int) ($listingCounts['terminal'] ?? 0),
                'double_counting_prevented' => true,
            ],
            'areas_breakdown' => $areasBreakdown,
            'crops_breakdown' => $cropsBreakdown,
            'activity_breakdown' => $activityCounts,
            'monthly_series' => $monthlySeries,
            'has_monthly_activity' => $hasMonthlyActivity,
        ];
    }

    /**
     * Real-data calendar aggregation for GET /api/farmer/calendar?month=YYYY-MM.
     * Aggregates seasons, farming logs, harvest listings, agreements, and (when enabled) farmer reminders.
     *
     * @return array<string, mixed>
     */
    public function getCalendar(User $farmer, ?string $month = null, ?int $productionAreaId = null): array
    {
        $monthAnchor = ($month !== null && preg_match('/^\d{4}-\d{2}$/', $month))
            ? CarbonImmutable::createFromFormat('Y-m-d', $month . '-01')
            : CarbonImmutable::today()->startOfMonth();

        $startDate = $monthAnchor->startOfMonth()->format('Y-m-d');
        $endDate = $monthAnchor->endOfMonth()->format('Y-m-d');
        $todayStr = CarbonImmutable::today()->format('Y-m-d');
        $upcomingEndStr = CarbonImmutable::today()->addDays(45)->format('Y-m-d');

        $events = [];

        // 1. Farming logs in month
        $logs = FarmingLog::query()
            ->forFarmer($farmer->id)
            ->when($productionAreaId !== null, function ($q) use ($productionAreaId) {
                $q->whereHas('cropSeason', fn ($sq) => $sq->where('production_area_id', $productionAreaId));
            })
            ->with(['cropSeason.productionArea'])
            ->whereBetween('log_date', [$startDate, $endDate])
            ->orderBy('log_date')
            ->orderBy('id')
            ->get();

        foreach ($logs as $log) {
            $events[] = [
                'id' => 'log-' . $log->id,
                'source_id' => $log->id,
                'date' => $log->log_date?->format('Y-m-d'),
                'type' => 'FARMING_LOG',
                'title' => $log->title,
                'subtitle' => implode(' · ', array_filter([
                    $log->cropSeason?->season_name,
                    $log->cropSeason?->productionArea?->name,
                ])),
                'status' => $log->activity_type,
                'crop_season_id' => $log->crop_season_id,
                'production_area_id' => $log->cropSeason?->production_area_id,
            ];
        }

        // 2. Crop season milestones (start & harvest window)
        $seasons = CropSeason::query()
            ->forFarmer($farmer->id)
            ->where('status', '!=', CropSeason::STATUS_CANCELLED)
            ->when($productionAreaId !== null, fn ($q) => $q->where('production_area_id', $productionAreaId))
            ->with(['productionArea', 'crop'])
            ->get();

        $upcomingMilestones = [];

        foreach ($seasons as $season) {
            $cropLabel = $season->crop?->common_name ?: ($season->crop_name ?: '');
            $areaName = $season->productionArea?->name ?: '';

            $startStr = $season->start_date?->format('Y-m-d');
            if ($startStr !== null && $startStr >= $startDate && $startStr <= $endDate) {
                $events[] = [
                    'id' => 'season-start-' . $season->id,
                    'source_id' => $season->id,
                    'date' => $startStr,
                    'type' => 'SEASON_START',
                    'title' => 'Bắt đầu vụ: ' . $season->season_name,
                    'subtitle' => implode(' · ', array_filter([$cropLabel, $areaName])),
                    'status' => $season->status,
                    'crop_season_id' => $season->id,
                    'production_area_id' => $season->production_area_id,
                ];
            }

            $harvestStartStr = $season->expected_harvest_start?->format('Y-m-d');
            if ($harvestStartStr !== null) {
                if ($harvestStartStr >= $startDate && $harvestStartStr <= $endDate) {
                    $events[] = [
                        'id' => 'harvest-start-' . $season->id,
                        'source_id' => $season->id,
                        'date' => $harvestStartStr,
                        'type' => 'HARVEST_START',
                        'title' => 'Dự kiến thu hoạch: ' . $season->season_name,
                        'subtitle' => implode(' · ', array_filter([$cropLabel, $areaName])),
                        'status' => $season->status,
                        'crop_season_id' => $season->id,
                        'production_area_id' => $season->production_area_id,
                    ];
                }

                if (
                    in_array($season->status, self::TRACKED_SEASON_STATUSES, true)
                    && $harvestStartStr >= $todayStr
                    && $harvestStartStr <= $upcomingEndStr
                ) {
                    $upcomingMilestones[] = [
                        'id' => 'milestone-harvest-' . $season->id,
                        'date' => $harvestStartStr,
                        'type' => 'HARVEST_START',
                        'title' => 'Thu hoạch dự kiến: ' . $season->season_name,
                        'subtitle' => implode(' · ', array_filter([$cropLabel, $areaName])),
                        'crop_season_id' => $season->id,
                        'production_area_id' => $season->production_area_id,
                    ];
                }
            }
        }

        // 3. Active harvest listings expected harvest dates
        $listings = HarvestListing::query()
            ->forFarmer($farmer->id)
            ->whereNotIn('status', FarmerHarvestListingService::TERMINAL_STATUSES)
            ->when($productionAreaId !== null, function ($q) use ($productionAreaId) {
                $q->whereHas('cropSeason', fn ($sq) => $sq->where('production_area_id', $productionAreaId));
            })
            ->with(['cropSeason.productionArea', 'cropSeason.crop'])
            ->whereBetween('expected_harvest_date', [$startDate, $endDate])
            ->get();

        foreach ($listings as $listing) {
            $events[] = [
                'id' => 'supply-' . $listing->id,
                'source_id' => $listing->id,
                'date' => $listing->expected_harvest_date?->format('Y-m-d'),
                'type' => 'SUPPLY_HARVEST',
                'title' => 'Nguồn cung dự kiến (' . number_format((float) $listing->expected_quantity_kg, 0, ',', '.') . ' kg)',
                'subtitle' => implode(' · ', array_filter([
                    $listing->cropSeason?->crop?->common_name ?: $listing->cropSeason?->crop_name,
                    $listing->cropSeason?->season_name,
                ])),
                'status' => $listing->moderation_status,
                'crop_season_id' => $listing->crop_season_id,
                'production_area_id' => $listing->cropSeason?->production_area_id,
            ];
        }

        // 4. Procurement agreements pickup dates
        $agreements = ProcurementAgreement::query()
            ->forFarmer($farmer->id)
            ->whereIn('status', [
                ProcurementAgreement::STATUS_PENDING_CONFIRMATION,
                ProcurementAgreement::STATUS_CONFIRMED,
            ])
            ->with(['listing.cropSeason.productionArea', 'listing.cropSeason.crop'])
            ->get();

        foreach ($agreements as $agreement) {
            $pickupDate = $agreement->agreed_pickup_date?->format('Y-m-d');
            if ($pickupDate === null) {
                continue;
            }
            $areaId = $agreement->listing?->cropSeason?->production_area_id;
            if ($productionAreaId !== null && (int) $areaId !== $productionAreaId) {
                continue;
            }
            $cropTitle = $agreement->listing?->cropSeason?->crop?->common_name
                ?: ($agreement->listing?->cropSeason?->crop_name ?: 'Nông sản');
            $qtyStr = number_format((float) $agreement->agreed_quantity_kg, 0, ',', '.') . ' kg';

            if ($pickupDate >= $startDate && $pickupDate <= $endDate) {
                $events[] = [
                    'id' => 'agreement-' . $agreement->id,
                    'source_id' => $agreement->id,
                    'date' => $pickupDate,
                    'type' => 'AGREEMENT_PICKUP',
                    'title' => 'Lịch nhận hàng thỏa thuận: ' . $cropTitle,
                    'subtitle' => $qtyStr . ' · ' . $agreement->code,
                    'status' => $agreement->status,
                    'crop_season_id' => $agreement->listing?->crop_season_id,
                    'production_area_id' => $areaId,
                ];
            }

            if ($pickupDate >= $todayStr && $pickupDate <= $upcomingEndStr) {
                $upcomingMilestones[] = [
                    'id' => 'milestone-agreement-' . $agreement->id,
                    'date' => $pickupDate,
                    'type' => 'AGREEMENT_PICKUP',
                    'title' => 'Lịch nhận hàng: ' . $cropTitle . ' (' . $qtyStr . ')',
                    'subtitle' => 'Mã thỏa thuận ' . $agreement->code,
                    'crop_season_id' => $agreement->listing?->crop_season_id,
                    'production_area_id' => $areaId,
                ];
            }
        }

        // 5. Farmer personal reminders (automatically integrated once farmer_reminders migration exists)
        $remindersSupported = Schema::hasTable('farmer_reminders');
        if ($remindersSupported) {
            $reminderRows = DB::table('farmer_reminders')
                ->where('farmer_id', $farmer->id)
                ->when($productionAreaId !== null, fn ($q) => $q->where('production_area_id', $productionAreaId))
                ->whereBetween('due_date', [$startDate, $endDate])
                ->orderBy('due_date')
                ->orderBy('due_time')
                ->get();

            foreach ($reminderRows as $rem) {
                $events[] = [
                    'id' => 'reminder-' . $rem->id,
                    'source_id' => (int) $rem->id,
                    'date' => (string) $rem->due_date,
                    'time' => $rem->due_time ? substr((string) $rem->due_time, 0, 5) : null,
                    'type' => 'REMINDER',
                    'title' => (string) $rem->title,
                    'subtitle' => $rem->note ? (string) $rem->note : (string) $rem->reminder_type,
                    'status' => (string) $rem->status,
                    'reminder_type' => (string) $rem->reminder_type,
                    'crop_season_id' => $rem->crop_season_id ? (int) $rem->crop_season_id : null,
                    'production_area_id' => $rem->production_area_id ? (int) $rem->production_area_id : null,
                ];
            }
        }

        usort($events, static fn (array $a, array $b): int => strcmp((string) ($a['date'] ?? ''), (string) ($b['date'] ?? '')));
        usort($upcomingMilestones, static fn (array $a, array $b): int => strcmp((string) ($a['date'] ?? ''), (string) ($b['date'] ?? '')));

        $countsByType = [];
        foreach ($events as $ev) {
            $type = (string) $ev['type'];
            $countsByType[$type] = ($countsByType[$type] ?? 0) + 1;
        }

        return [
            'month' => $monthAnchor->format('Y-m'),
            'start_date' => $startDate,
            'end_date' => $endDate,
            'reminders_supported' => $remindersSupported,
            'counts_by_type' => $countsByType,
            'events' => $events,
            'upcoming_milestones' => array_slice($upcomingMilestones, 0, 10),
        ];
    }

    private function convertAreaToHa(float $value, string $unit): float
    {
        if ($value <= 0) {
            return 0.0;
        }

        return $unit === 'm2' ? $value / 10000.0 : $value;
    }

    /**
     * @param  array<int, int>  $areaIds
     * @return array<string, int>
     */
    private function summarizeListingsForAreas(int $farmerId, array $areaIds): array
    {
        if (empty($areaIds)) {
            return [
                'total' => 0,
                'pending' => 0,
                'approved' => 0,
                'approved_total' => 0,
                'rejected' => 0,
                'hidden' => 0,
                'flagged' => 0,
                'cancelled' => 0,
                'closed' => 0,
                'terminal' => 0,
            ];
        }

        $stats = HarvestListing::query()
            ->forFarmer($farmerId)
            ->whereHas('cropSeason', fn ($q) => $q->whereIn('production_area_id', $areaIds))
            ->selectRaw("
                COUNT(*) as total,
                SUM(CASE WHEN moderation_status = 'PENDING' AND status NOT IN ('CANCELLED', 'CLOSED') THEN 1 ELSE 0 END) as pending_count,
                SUM(CASE WHEN moderation_status = 'APPROVED' AND status NOT IN ('CANCELLED', 'CLOSED') THEN 1 ELSE 0 END) as approved_active_count,
                SUM(CASE WHEN moderation_status = 'APPROVED' THEN 1 ELSE 0 END) as approved_total_count,
                SUM(CASE WHEN moderation_status = 'REJECTED' THEN 1 ELSE 0 END) as rejected_count,
                SUM(CASE WHEN moderation_status = 'HIDDEN' AND status NOT IN ('CANCELLED', 'CLOSED') THEN 1 ELSE 0 END) as hidden_count,
                SUM(CASE WHEN moderation_status = 'FLAGGED' AND status NOT IN ('CANCELLED', 'CLOSED') THEN 1 ELSE 0 END) as flagged_count,
                SUM(CASE WHEN status = 'CANCELLED' THEN 1 ELSE 0 END) as cancelled_count,
                SUM(CASE WHEN status = 'CLOSED' THEN 1 ELSE 0 END) as closed_count,
                SUM(CASE WHEN status IN ('CANCELLED', 'CLOSED') THEN 1 ELSE 0 END) as terminal_count
            ")
            ->first();

        return [
            'total' => (int) ($stats->total ?? 0),
            'pending' => (int) ($stats->pending_count ?? 0),
            'approved' => (int) ($stats->approved_active_count ?? 0),
            'approved_total' => (int) ($stats->approved_total_count ?? 0),
            'rejected' => (int) ($stats->rejected_count ?? 0),
            'hidden' => (int) ($stats->hidden_count ?? 0),
            'flagged' => (int) ($stats->flagged_count ?? 0),
            'cancelled' => (int) ($stats->cancelled_count ?? 0),
            'closed' => (int) ($stats->closed_count ?? 0),
            'terminal' => (int) ($stats->terminal_count ?? 0),
        ];
    }

    /**
     * @return array{supported: bool, pending: int, overdue: int, due_today: int}
     */
    private function summarizeRemindersIfAvailable(User $farmer): array
    {
        if (! Schema::hasTable('farmer_reminders')) {
            return [
                'supported' => false,
                'pending' => 0,
                'overdue' => 0,
                'due_today' => 0,
            ];
        }

        $today = CarbonImmutable::today()->format('Y-m-d');
        $stats = DB::table('farmer_reminders')
            ->where('farmer_id', $farmer->id)
            ->selectRaw("
                SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END) as pending_count,
                SUM(CASE WHEN status = 'PENDING' AND due_date < ? THEN 1 ELSE 0 END) as overdue_count,
                SUM(CASE WHEN status = 'PENDING' AND due_date = ? THEN 1 ELSE 0 END) as due_today_count
            ", [$today, $today])
            ->first();

        return [
            'supported' => true,
            'pending' => (int) ($stats->pending_count ?? 0),
            'overdue' => (int) ($stats->overdue_count ?? 0),
            'due_today' => (int) ($stats->due_today_count ?? 0),
        ];
    }
}
