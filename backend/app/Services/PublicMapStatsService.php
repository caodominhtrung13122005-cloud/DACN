<?php

namespace App\Services;

use App\Models\AdministrativeUnit;
use App\Models\Crop;
use App\Models\CropCategory;
use App\Models\CropSeason;
use App\Models\HarvestListing;
use App\Support\PublicMapDisclosureSolver;
use App\Support\SouthernVietnamGeo;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class PublicMapStatsService
{
    public const MIN_FARMERS_THRESHOLD = 3;
    public const DISCLOSURE_LEVEL_PRESENCE_ONLY = 'PRESENCE_ONLY';

    public function __construct(
        private readonly ?PublicMapDisclosureSolver $solver = null
    ) {}

    private function solver(): PublicMapDisclosureSolver
    {
        return $this->solver ?? new PublicMapDisclosureSolver();
    }

    /** @var array<int, string> */
    public const ACTIVE_SEASON_STATUSES = [
        CropSeason::STATUS_PLANNING,
        CropSeason::STATUS_ACTIVE,
        CropSeason::STATUS_HARVESTING,
    ];

    /** @var array<int, string> */
    public const PUBLIC_SUPPLY_STATUSES = [
        HarvestListing::STATUS_AVAILABLE,
        HarvestListing::STATUS_PARTIALLY_COMMITTED,
        HarvestListing::STATUS_FULLY_COMMITTED,
    ];

    /**
     * Public map filter options: 8 post-2025 Southern Vietnam provinces, 6 crop categories,
     * and ONLY verified Owner-approved crops (Publication Safety Gate).
     *
     * @return array<string, mixed>
     */
    public function getMapOptions(): array
    {
        $provinces = AdministrativeUnit::query()
            ->where('level', 'PROVINCE')
            ->whereIn('code', SouthernVietnamGeo::PROVINCE_CODES)
            ->orderBy('code')
            ->get()
            ->map(function (AdministrativeUnit $province) {
                $coordsVerified = $province->centroid_latitude !== null && $province->centroid_longitude !== null;

                return [
                    'code' => $province->code,
                    'name' => $province->name,
                    'historical_names' => $province->historical_names,
                    'centroid_latitude' => $coordsVerified ? (float) $province->centroid_latitude : null,
                    'centroid_longitude' => $coordsVerified ? (float) $province->centroid_longitude : null,
                    'coordinates_verified' => $coordsVerified,
                    'boundary_geojson' => null,
                ];
            })
            ->values()
            ->all();

        $categories = CropCategory::query()
            ->orderBy('display_order')
            ->get(['key', 'name', 'slug'])
            ->toArray();

        $publishedCrops = Crop::published()
            ->with('category:id,key,name')
            ->orderBy('common_name')
            ->get(['id', 'slug', 'common_name', 'scientific_name', 'category_id'])
            ->map(fn (Crop $c) => [
                'id' => $c->id,
                'slug' => $c->slug,
                'common_name' => $c->common_name,
                'scientific_name' => $c->scientific_name,
                'category_key' => $c->category?->key,
                'category_name' => $c->category?->name,
            ])
            ->values()
            ->all();

        return [
            'provinces' => $provinces,
            'categories' => $categories,
            'crops' => $publishedCrops,
            'meta' => [
                'scope' => 'SOUTHERN_VIETNAM_ONLY',
                'aggregation_level' => 'PROVINCE',
                'harvest_granularity' => 'MONTH',
                'min_farmers_threshold' => self::MIN_FARMERS_THRESHOLD,
                'coordinates_verified' => collect($provinces)->contains('coordinates_verified', true),
                'geo_status' => 'UNVERIFIED_CENTROIDS_OMITTED',
                'notice' => 'Danh mục 8 tỉnh/thành Nam Bộ chuẩn hóa sau sáp nhập theo QĐ 19/2025/QĐ-TTg. Tọa độ tâm và ranh giới bản đồ chỉ được điền khi có nguồn GIS chính thức đã xác minh.',
            ],
        ];
    }

    /**
     * Aggregate province-level public map metrics with strict opt-in consent,
     * anti-double-counting, k >= 3 farmer anonymity, and overlapping-filter anti-inference guards.
     *
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function getMapStats(array $filters = []): array
    {
        $provinceCodes = ! empty($filters['province_code'])
            ? [(string) $filters['province_code']]
            : SouthernVietnamGeo::PROVINCE_CODES;

        $provincesCatalog = AdministrativeUnit::query()
            ->where('level', 'PROVINCE')
            ->whereIn('code', $provinceCodes)
            ->orderBy('code')
            ->get()
            ->keyBy('code');

        $hasSeasonFilters = $this->hasSeasonDimensionFilters($filters);

        // 1. Fetch each metric grain independently (prevents M:N JOIN multiplication)
        // Parcel-level area_stats is evaluated strictly on province baseline without crop/time slicing.
        $areaByProvince = $hasSeasonFilters
            ? collect()
            : $this->fetchAreasByProvinceAndFarmer($provinceCodes)->groupBy('province_code');

        $seasonByProvince = $this->fetchSeasonCellRows($provinceCodes)->groupBy('province_code');
        $supplyByProvince = $this->fetchSupplyCellRows($provinceCodes)->groupBy('province_code');

        $disclosedProvinces = [];
        $supplyPresenceProvinces = [];
        foreach ($provincesCatalog as $code => $provinceModel) {
            $provinceSupplyRows = $supplyByProvince->get($code, collect());
            $provinceEntry = $this->buildProvinceEntry(
                $provinceModel,
                $hasSeasonFilters,
                $areaByProvince->get($code, collect()),
                $seasonByProvince->get($code, collect()),
                $provinceSupplyRows,
                $filters
            );

            if ($provinceEntry !== null) {
                $disclosedProvinces[] = $provinceEntry;
            }

            // Level 1 (Presence): strictly province-level without detailed crop/category/month filters,
            // ONLY when 1..2 independent consented farmers have approved public harvest listings
            // (and Level 2 aggregate supply_stats is NOT already disclosed). Never returns counts or quantities.
            $supplyAggregateDisclosed = (bool) ($provinceEntry['published_supply_stats']['disclosed'] ?? false);
            if (! $hasSeasonFilters && ! $supplyAggregateDisclosed) {
                $supplyFarmersCount = $provinceSupplyRows
                    ->pluck('farmer_id')
                    ->map(fn ($v) => (int) $v)
                    ->unique()
                    ->count();

                if ($supplyFarmersCount >= 1 && $supplyFarmersCount < self::MIN_FARMERS_THRESHOLD) {
                    $supplyPresenceProvinces[] = [
                        'province_code' => $provinceModel->code,
                        'province_name' => $provinceModel->name,
                        'disclosure_level' => self::DISCLOSURE_LEVEL_PRESENCE_ONLY,
                    ];
                }
            }
        }

        $hasData = count($disclosedProvinces) > 0;
        $hasSupplyPresence = count($supplyPresenceProvinces) > 0;
        $summary = $hasData ? $this->buildSummaryFromDisclosedProvinces($disclosedProvinces) : null;
        $coordsVerified = collect($disclosedProvinces)->contains('coordinates_verified', true);

        return [
            'data' => [
                'provinces' => $disclosedProvinces,
                'supply_presence_provinces' => $supplyPresenceProvinces,
                'summary' => $summary,
            ],
            'meta' => [
                'scope' => 'SOUTHERN_VIETNAM_ONLY',
                'aggregation_level' => 'PROVINCE',
                'min_farmers_threshold' => self::MIN_FARMERS_THRESHOLD,
                'has_sufficient_data' => $hasData,
                'has_supply_presence' => $hasSupplyPresence,
                'anti_inference_active' => true,
                'anti_inference_mode' => 'GLOBAL_PARTITION_LINEAR_SOLVER',
                'coordinates_verified' => $coordsVerified,
                'geo_status' => $coordsVerified ? 'PARTIAL_VERIFIED_CENTROIDS' : 'UNVERIFIED_CENTROIDS_OMITTED',
                'double_counting_prevented' => true,
                'accounting_rule' => 'Diện tích/số vùng trồng (production_areas), sản lượng dự kiến mùa vụ (crop_seasons.expected_yield_kg) và nguồn cung đã công bố (harvest_listings đã duyệt) là 3 đại lượng độc lập, không cộng gộp và không nhân bản khi JOIN.',
                'privacy_notice' => 'Công bố công khai cấp tỉnh/thành theo 2 mức tại Nam Bộ: (1) Mức Presence chỉ báo trạng thái có nguồn cung đã duyệt khi có 1–2 nông dân đồng ý chia sẻ (production_areas.is_stats_public = true, crop_seasons.is_stats_public = true) và không áp dụng bộ lọc nhóm/cây/tháng, không trả số hộ hay sản lượng; (2) Mức Aggregate chỉ công bố số liệu tổng hợp chi tiết khi đạt tối thiểu 3 nông dân độc lập (k ≥ 3) và vượt qua kiểm tra ma trận chống suy luận chéo truy vấn. Không trả GPS chính xác hay thông tin cá nhân; danh sách nguồn cung cho Thương nhân đăng nhập hoạt động độc lập theo kiểm duyệt.',
                'message' => $hasData
                    ? 'Đã tổng hợp dữ liệu thống kê nông nghiệp công khai cấp tỉnh/thành tại Nam Bộ.'
                    : ($hasSupplyPresence
                        ? 'Một số tỉnh/thành đã có nguồn cung được duyệt công bố (Mức 1 — Presence); số liệu tổng hợp chi tiết chỉ hiển thị khi đạt tối thiểu 3 nông dân độc lập (k ≥ 3).'
                        : 'Chưa có dữ liệu thống kê đủ điều kiện công bố trên bản đồ (yêu cầu tối thiểu 3 nông dân độc lập đồng ý chia sẻ dữ liệu và vượt qua kiểm tra chống suy luận ngược).'),
                'filters' => [
                    'province_code' => $filters['province_code'] ?? null,
                    'category' => $filters['category'] ?? null,
                    'crop_id' => $filters['crop_id'] ?? null,
                    'harvest_month' => $filters['harvest_month'] ?? null,
                    'applied_harvest_window' => $filters['harvest_window'] ?? null,
                ],
            ],
        ];
    }

    /**
     * Grain 1: Active, stats-consented production areas normalized to hectares (province level only).
     */
    private function baseAreasQuery(array $provinceCodes): Builder
    {
        return DB::table('production_areas as pa')
            ->join('administrative_units as comm', 'pa.commune_code', '=', 'comm.code')
            ->join('administrative_units as prov', 'comm.parent_code', '=', 'prov.code')
            ->join('users as u', 'pa.farmer_id', '=', 'u.id')
            ->where('u.role', 'FARMER')
            ->where('u.status', 'ACTIVE')
            ->where('pa.status', 'ACTIVE')
            ->where('pa.is_stats_public', true)
            ->where('comm.level', 'COMMUNE')
            ->where('prov.level', 'PROVINCE')
            ->whereIn('prov.code', $provinceCodes);
    }

    private function fetchAreasByProvinceAndFarmer(array $provinceCodes): Collection
    {
        return $this->baseAreasQuery($provinceCodes)
            ->selectRaw(
                'prov.code as province_code, ' .
                'pa.farmer_id, ' .
                'COUNT(pa.id) as areas_count, ' .
                "SUM(CASE WHEN pa.area_unit = 'm2' THEN pa.area_value / 10000.0 ELSE pa.area_value END) as planted_area_ha"
            )
            ->groupByRaw('prov.code, pa.farmer_id')
            ->get();
    }

    /**
     * Grain 2: Stats-consented active crop seasons (area + season both opted in)
     * grouped at atomic cell + farmer grain so the disclosure solver evaluates the full lattice.
     */
    private function baseSeasonsQuery(array $provinceCodes): Builder
    {
        return DB::table('crop_seasons as cs')
            ->join('production_areas as pa', 'cs.production_area_id', '=', 'pa.id')
            ->join('administrative_units as comm', 'pa.commune_code', '=', 'comm.code')
            ->join('administrative_units as prov', 'comm.parent_code', '=', 'prov.code')
            ->join('users as u', 'pa.farmer_id', '=', 'u.id')
            ->leftJoin('crops as c', function ($join) {
                $join->on('cs.crop_id', '=', 'c.id')
                    ->where('c.authoring_status', '=', 'verified')
                    ->where('c.is_public', '=', true)
                    ->whereNotNull('c.reviewed_by')
                    ->where('c.reviewed_by', '!=', '')
                    ->whereNotNull('c.reviewed_at');
            })
            ->where('u.role', 'FARMER')
            ->where('u.status', 'ACTIVE')
            ->where('pa.status', 'ACTIVE')
            ->where('pa.is_stats_public', true)
            ->where('cs.is_stats_public', true)
            ->whereIn('cs.status', self::ACTIVE_SEASON_STATUSES)
            ->where('comm.level', 'COMMUNE')
            ->where('prov.level', 'PROVINCE')
            ->whereIn('prov.code', $provinceCodes);
    }

    private function fetchSeasonCellRows(array $provinceCodes): Collection
    {
        return $this->baseSeasonsQuery($provinceCodes)
            ->selectRaw(
                'prov.code as province_code, ' .
                'pa.farmer_id, ' .
                'cs.category, ' .
                'CASE WHEN c.id IS NOT NULL THEN cs.crop_id ELSE NULL END as published_crop_id, ' .
                'LOWER(TRIM(COALESCE(c.common_name, cs.crop_name))) as crop_key, ' .
                'MAX(TRIM(COALESCE(c.common_name, cs.crop_name))) as crop_name, ' .
                "DATE_FORMAT(cs.expected_harvest_start, '%Y-%m') as harvest_month, " .
                'COUNT(cs.id) as seasons_count, ' .
                'SUM(CASE WHEN cs.expected_yield_kg IS NOT NULL THEN 1 ELSE 0 END) as seasons_with_yield_count, ' .
                'SUM(COALESCE(cs.expected_yield_kg, 0)) as expected_yield_kg'
            )
            ->groupByRaw(
                'prov.code, pa.farmer_id, cs.category, ' .
                'CASE WHEN c.id IS NOT NULL THEN cs.crop_id ELSE NULL END, ' .
                'LOWER(TRIM(COALESCE(c.common_name, cs.crop_name))), ' .
                "DATE_FORMAT(cs.expected_harvest_start, '%Y-%m')"
            )
            ->get();
    }

    /**
     * Grain 3: Admin-approved, non-cancelled/closed public harvest listings from
     * stats-consented production areas & crop seasons (both is_stats_public = true).
     * Excludes cancelled seasons, inactive areas, unconsented records, and suspended farmers.
     * Note: Authenticated Buyer discovery (HarvestListing::scopePublicVisible) remains independent.
     */
    private function baseSupplyQuery(array $provinceCodes): Builder
    {
        return DB::table('harvest_listings as hl')
            ->join('crop_seasons as cs', 'hl.crop_season_id', '=', 'cs.id')
            ->join('production_areas as pa', 'cs.production_area_id', '=', 'pa.id')
            ->join('administrative_units as comm', 'pa.commune_code', '=', 'comm.code')
            ->join('administrative_units as prov', 'comm.parent_code', '=', 'prov.code')
            ->join('users as u', 'hl.farmer_id', '=', 'u.id')
            ->leftJoin('crops as c', function ($join) {
                $join->on('cs.crop_id', '=', 'c.id')
                    ->where('c.authoring_status', '=', 'verified')
                    ->where('c.is_public', '=', true)
                    ->whereNotNull('c.reviewed_by')
                    ->where('c.reviewed_by', '!=', '')
                    ->whereNotNull('c.reviewed_at');
            })
            ->where('u.role', 'FARMER')
            ->where('u.status', 'ACTIVE')
            ->where('pa.status', 'ACTIVE')
            ->where('pa.is_stats_public', true)
            ->where('cs.is_stats_public', true)
            ->where('cs.status', '!=', CropSeason::STATUS_CANCELLED)
            ->whereColumn('hl.farmer_id', 'pa.farmer_id')
            ->where('hl.moderation_status', HarvestListing::MODERATION_APPROVED)
            ->whereNotNull('hl.published_at')
            ->whereIn('hl.status', self::PUBLIC_SUPPLY_STATUSES)
            ->where('comm.level', 'COMMUNE')
            ->where('prov.level', 'PROVINCE')
            ->whereIn('prov.code', $provinceCodes);
    }

    private function fetchSupplyCellRows(array $provinceCodes): Collection
    {
        return $this->baseSupplyQuery($provinceCodes)
            ->selectRaw(
                'prov.code as province_code, ' .
                'hl.farmer_id, ' .
                'cs.category, ' .
                'CASE WHEN c.id IS NOT NULL THEN cs.crop_id ELSE NULL END as published_crop_id, ' .
                'LOWER(TRIM(COALESCE(c.common_name, cs.crop_name))) as crop_key, ' .
                'MAX(TRIM(COALESCE(c.common_name, cs.crop_name))) as crop_name, ' .
                "DATE_FORMAT(hl.expected_harvest_date, '%Y-%m') as harvest_month, " .
                'COUNT(hl.id) as listings_count, ' .
                'SUM(hl.expected_quantity_kg) as expected_quantity_kg, ' .
                'SUM(hl.available_quantity_kg) as available_quantity_kg'
            )
            ->groupByRaw(
                'prov.code, hl.farmer_id, cs.category, ' .
                'CASE WHEN c.id IS NOT NULL THEN cs.crop_id ELSE NULL END, ' .
                'LOWER(TRIM(COALESCE(c.common_name, cs.crop_name))), ' .
                "DATE_FORMAT(hl.expected_harvest_date, '%Y-%m')"
            )
            ->get();
    }

    private function hasSeasonDimensionFilters(array $filters): bool
    {
        return ! empty($filters['category'])
            || ! empty($filters['crop_id'])
            || ! empty($filters['harvest_month']);
    }

    private function buildProvinceEntry(
        AdministrativeUnit $provinceModel,
        bool $hasSeasonFilters,
        Collection $areaRows,
        Collection $seasonRows,
        Collection $supplyRows,
        array $filters
    ): ?array {
        $areaFarmersCount = $areaRows->pluck('farmer_id')->map(fn ($v) => (int) $v)->unique()->count();
        $areaDisclosed = ! $hasSeasonFilters && $areaFarmersCount >= self::MIN_FARMERS_THRESHOLD;

        $seasonSolved = $this->solveAndMatchGrain($seasonRows, $filters, 'seasons');
        $supplySolved = $this->solveAndMatchGrain($supplyRows, $filters, 'supply');

        if (! $areaDisclosed && ! $seasonSolved['disclosed'] && ! $supplySolved['disclosed']) {
            return null;
        }

        $areaStats = $areaDisclosed ? [
            'disclosed' => true,
            'contributing_farmers_count' => $areaFarmersCount,
            'production_areas_count' => (int) $areaRows->sum('areas_count'),
            'total_planted_area_ha' => $this->formatDecimal((float) $areaRows->sum('planted_area_ha')),
        ] : [
            'disclosed' => false,
            'contributing_farmers_count' => null,
            'production_areas_count' => null,
            'total_planted_area_ha' => null,
        ];

        $seasonStats = $seasonSolved['disclosed'] ? $seasonSolved['stats'] : [
            'disclosed' => false,
            'contributing_farmers_count' => null,
            'active_seasons_count' => null,
            'seasons_with_expected_yield_count' => null,
            'expected_yield_kg' => null,
        ];

        $supplyStats = $supplySolved['disclosed'] ? $supplySolved['stats'] : [
            'disclosed' => false,
            'contributing_farmers_count' => null,
            'approved_listings_count' => null,
            'published_expected_quantity_kg' => null,
            'published_available_quantity_kg' => null,
        ];

        $coordsVerified = $provinceModel->centroid_latitude !== null && $provinceModel->centroid_longitude !== null;

        return [
            'province_code' => $provinceModel->code,
            'province_name' => $provinceModel->name,
            'historical_names' => $provinceModel->historical_names,
            'centroid_latitude' => $coordsVerified ? (float) $provinceModel->centroid_latitude : null,
            'centroid_longitude' => $coordsVerified ? (float) $provinceModel->centroid_longitude : null,
            'coordinates_verified' => $coordsVerified,
            'boundary_geojson' => null,
            'area_stats' => $areaStats,
            'season_stats' => $seasonStats,
            'published_supply_stats' => $supplyStats,
            'crop_breakdown' => $seasonSolved['crop_breakdown'],
            'harvest_month_breakdown' => $seasonSolved['harvest_breakdown'],
            'breakdown_disclosure' => $seasonSolved['breakdown_disclosure'],
        ];
    }

    /**
     * Group province rows into disjoint atomic cells, solve global cross-query disclosure,
     * and extract metrics strictly if the requested filter signature is proven safe.
     *
     * @return array<string, mixed>
     */
    private function solveAndMatchGrain(Collection $rows, array $filters, string $grain): array
    {
        $emptyResult = [
            'disclosed' => false,
            'stats' => [],
            'crop_breakdown' => [],
            'harvest_breakdown' => [],
            'breakdown_disclosure' => [
                'crop_breakdown_disclosed' => false,
                'harvest_breakdown_disclosed' => false,
                'suppression_reason' => null,
            ],
        ];

        if ($rows->isEmpty()) {
            return $emptyResult;
        }

        $cellMap = [];
        foreach ($rows as $row) {
            $pubCropId = $row->published_crop_id !== null ? (int) $row->published_crop_id : null;
            $key = $row->category . '|' . ($pubCropId ?? 'null') . '|' . $row->crop_key . '|' . $row->harvest_month;

            if (! isset($cellMap[$key])) {
                $cellMap[$key] = [
                    'category' => (string) $row->category,
                    'crop_id' => $pubCropId,
                    'crop_key' => (string) $row->crop_key,
                    'crop_name' => (string) $row->crop_name,
                    'harvest_month' => (string) $row->harvest_month,
                    'farmers' => [],
                    'seasons_count' => 0,
                    'seasons_with_yield_count' => 0,
                    'expected_yield_kg' => 0.0,
                    'listings_count' => 0,
                    'expected_quantity_kg' => 0.0,
                    'available_quantity_kg' => 0.0,
                ];
            }

            $cellMap[$key]['farmers'][(int) $row->farmer_id] = true;
            if ($grain === 'seasons') {
                $cellMap[$key]['seasons_count'] += (int) $row->seasons_count;
                $cellMap[$key]['seasons_with_yield_count'] += (int) $row->seasons_with_yield_count;
                $cellMap[$key]['expected_yield_kg'] += (float) $row->expected_yield_kg;
            } else {
                $cellMap[$key]['listings_count'] += (int) $row->listings_count;
                $cellMap[$key]['expected_quantity_kg'] += (float) $row->expected_quantity_kg;
                $cellMap[$key]['available_quantity_kg'] += (float) $row->available_quantity_kg;
            }
        }

        ksort($cellMap);
        $cells = array_values($cellMap);

        $solver = $this->solver();
        $solved = $solver->solveProvince($cells);

        $sig = $solver->matchFilterSignature(
            $cells,
            $filters['category'] ?? null,
            $filters['crop_id'] ?? null,
            $filters['harvest_month'] ?? null
        );

        if ($sig === null || ! isset($solved['admitted_signatures'][$sig])) {
            return $emptyResult;
        }

        $admitted = $solved['admitted_signatures'][$sig];
        $matchedCells = array_map(fn (int $idx) => $cells[$idx], $admitted['indices']);

        if ($grain === 'supply') {
            $listingsCount = 0;
            $expectedQty = 0.0;
            $availableQty = 0.0;
            foreach ($matchedCells as $cell) {
                $listingsCount += $cell['listings_count'];
                $expectedQty += $cell['expected_quantity_kg'];
                $availableQty += $cell['available_quantity_kg'];
            }

            return [
                'disclosed' => true,
                'stats' => [
                    'disclosed' => true,
                    'contributing_farmers_count' => count($admitted['farmer_ids']),
                    'approved_listings_count' => $listingsCount,
                    'published_expected_quantity_kg' => $this->formatDecimal($expectedQty),
                    'published_available_quantity_kg' => $this->formatDecimal($availableQty),
                ],
                'crop_breakdown' => [],
                'harvest_breakdown' => [],
                'breakdown_disclosure' => [
                    'crop_breakdown_disclosed' => false,
                    'harvest_breakdown_disclosed' => false,
                    'suppression_reason' => null,
                ],
            ];
        }

        $seasonsCount = 0;
        $seasonsWithYield = 0;
        $expectedYield = 0.0;
        foreach ($matchedCells as $cell) {
            $seasonsCount += $cell['seasons_count'];
            $seasonsWithYield += $cell['seasons_with_yield_count'];
            $expectedYield += $cell['expected_yield_kg'];
        }

        $cropItems = $this->buildDisclosedBreakdownItems($cells, $admitted['crop_breakdown'], 'crop');
        $harvestItems = $this->buildDisclosedBreakdownItems($cells, $admitted['harvest_breakdown'], 'harvest_month');

        return [
            'disclosed' => true,
            'stats' => [
                'disclosed' => true,
                'contributing_farmers_count' => count($admitted['farmer_ids']),
                'active_seasons_count' => $seasonsCount,
                'seasons_with_expected_yield_count' => $seasonsWithYield,
                'expected_yield_kg' => $this->formatDecimal($expectedYield),
            ],
            'crop_breakdown' => $cropItems,
            'harvest_breakdown' => $harvestItems,
            'breakdown_disclosure' => [
                'crop_breakdown_disclosed' => $admitted['crop_breakdown']['disclosed'],
                'harvest_breakdown_disclosed' => $admitted['harvest_breakdown']['disclosed'],
                'suppression_reason' => $admitted['crop_breakdown']['reason'] ?? $admitted['harvest_breakdown']['reason'],
            ],
        ];
    }

    /**
     * @param  array<int, array<string, mixed>>  $cells
     * @param  array<string, mixed>  $breakdownMeta
     * @return array<int, array<string, mixed>>
     */
    private function buildDisclosedBreakdownItems(array $cells, array $breakdownMeta, string $mode): array
    {
        if (! $breakdownMeta['disclosed'] || empty($breakdownMeta['bucket_indices'])) {
            return [];
        }

        $items = [];
        foreach ($breakdownMeta['bucket_indices'] as $indices) {
            $farmerSet = [];
            $seasonsCount = 0;
            $expectedYield = 0.0;
            $firstCell = $cells[$indices[0]];

            foreach ($indices as $idx) {
                $cell = $cells[$idx];
                foreach (array_keys($cell['farmers']) as $fid) {
                    $farmerSet[$fid] = true;
                }
                $seasonsCount += $cell['seasons_count'];
                $expectedYield += $cell['expected_yield_kg'];
            }

            $base = [
                'seasons_count' => $seasonsCount,
                'expected_yield_kg' => $this->formatDecimal($expectedYield),
                'contributing_farmers_count' => count($farmerSet),
            ];

            if ($mode === 'crop') {
                $items[] = array_merge([
                    'crop_key' => $firstCell['crop_key'],
                    'crop_name' => $firstCell['crop_name'],
                    'category' => $firstCell['category'],
                ], $base);
            } else {
                $items[] = array_merge([
                    'harvest_month' => $firstCell['harvest_month'],
                ], $base);
            }
        }

        usort($items, function (array $a, array $b) use ($mode) {
            if ($mode === 'harvest_month') {
                return strcmp((string) $a['harvest_month'], (string) $b['harvest_month']);
            }

            return (float) $b['expected_yield_kg'] <=> (float) $a['expected_yield_kg'];
        });

        return $items;
    }

    /**
     * @param  array<int, array<string, mixed>>  $provinces
     * @return array<string, mixed>
     */
    private function buildSummaryFromDisclosedProvinces(array $provinces): array
    {
        $totalAreas = 0;
        $totalHa = 0.0;
        $hasArea = false;

        $totalSeasons = 0;
        $totalSeasonYield = 0.0;
        $hasSeason = false;

        $totalListings = 0;
        $totalSupplyExpected = 0.0;
        $totalSupplyAvailable = 0.0;
        $hasSupply = false;

        foreach ($provinces as $p) {
            if ($p['area_stats']['disclosed']) {
                $hasArea = true;
                $totalAreas += (int) $p['area_stats']['production_areas_count'];
                $totalHa += (float) $p['area_stats']['total_planted_area_ha'];
            }
            if ($p['season_stats']['disclosed']) {
                $hasSeason = true;
                $totalSeasons += (int) $p['season_stats']['active_seasons_count'];
                $totalSeasonYield += (float) $p['season_stats']['expected_yield_kg'];
            }
            if ($p['published_supply_stats']['disclosed']) {
                $hasSupply = true;
                $totalListings += (int) $p['published_supply_stats']['approved_listings_count'];
                $totalSupplyExpected += (float) $p['published_supply_stats']['published_expected_quantity_kg'];
                $totalSupplyAvailable += (float) $p['published_supply_stats']['published_available_quantity_kg'];
            }
        }

        return [
            'disclosed_provinces_count' => count($provinces),
            'total_production_areas_count' => $hasArea ? $totalAreas : null,
            'total_planted_area_ha' => $hasArea ? $this->formatDecimal($totalHa) : null,
            'total_active_seasons_count' => $hasSeason ? $totalSeasons : null,
            'total_season_expected_yield_kg' => $hasSeason ? $this->formatDecimal($totalSeasonYield) : null,
            'total_approved_listings_count' => $hasSupply ? $totalListings : null,
            'total_published_supply_expected_kg' => $hasSupply ? $this->formatDecimal($totalSupplyExpected) : null,
            'total_published_supply_available_kg' => $hasSupply ? $this->formatDecimal($totalSupplyAvailable) : null,
        ];
    }

    private function formatDecimal(float $value): string
    {
        return number_format($value, 2, '.', '');
    }
}
