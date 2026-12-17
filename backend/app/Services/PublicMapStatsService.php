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
    /**
     * Owner Decisions (MAP-OUTPUT-INTEGRATION-027 & Stabilization Phase 2 P2-04 Option B):
     * Uses Admin moderation + explicit listing-level Farmer opt-in consent (`harvest_listings.is_public_map_consented`)
     * for public supply map stats (and `is_stats_public` for area/season stats) across all roles on `/map`.
     * Even 1 Admin-approved, Farmer-consented supply listing is aggregated at province level
     * while strictly withholding farmer identity, phone/Zalo, and exact garden GPS.
     */
    public const MIN_FARMERS_THRESHOLD = 1;
    public const DISCLOSURE_LEVEL_PRESENCE_ONLY = 'PRESENCE_ONLY';

    public function __construct(
        private readonly ?PublicMapDisclosureSolver $solver = null
    ) {}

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
     * and ONLY verified public crops.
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

        $categoryNameByKey = collect($categories)->pluck('name', 'key');

        $supplyCrops = $this->baseSupplyQuery(SouthernVietnamGeo::PROVINCE_CODES)
            ->selectRaw(
                'LOWER(TRIM(COALESCE(c.common_name, cs.crop_name))) as crop_key, ' .
                'MAX(TRIM(COALESCE(c.common_name, cs.crop_name))) as crop_name, ' .
                'MAX(cs.category) as category_key, ' .
                'MAX(CASE WHEN c.id IS NOT NULL THEN cs.crop_id ELSE NULL END) as published_crop_id, ' .
                'COUNT(hl.id) as listings_count'
            )
            ->groupByRaw('LOWER(TRIM(COALESCE(c.common_name, cs.crop_name)))')
            ->orderByDesc('listings_count')
            ->orderBy('crop_name')
            ->get()
            ->map(function (object $row) use ($categoryNameByKey) {
                $catKey = $row->category_key ? (string) $row->category_key : null;

                return [
                    'crop_key' => (string) $row->crop_key,
                    'crop_name' => (string) $row->crop_name,
                    'category_key' => $catKey,
                    'category_name' => $catKey ? ($categoryNameByKey->get($catKey) ?? null) : null,
                    'published_crop_id' => $row->published_crop_id !== null ? (int) $row->published_crop_id : null,
                    'listings_count' => (int) $row->listings_count,
                ];
            })
            ->values()
            ->all();

        return [
            'provinces' => $provinces,
            'categories' => $categories,
            'crops' => $publishedCrops,
            'supply_crops' => $supplyCrops,
            'meta' => [
                'scope' => 'SOUTHERN_VIETNAM_ONLY',
                'aggregation_level' => 'PROVINCE',
                'harvest_granularity' => 'MONTH',
                'min_farmers_threshold' => self::MIN_FARMERS_THRESHOLD,
                'coordinates_verified' => collect($provinces)->contains('coordinates_verified', true),
                'geo_status' => 'UNVERIFIED_CENTROIDS_OMITTED',
                'notice' => 'Danh mục 8 tỉnh/thành Nam Bộ chuẩn hóa sau sáp nhập theo QĐ 19/2025/QĐ-TTg. Thống kê tổng hợp cấp tỉnh/thành dựa trên nguồn cung đã duyệt và quyền đồng ý chia sẻ của nhà vườn.',
            ],
        ];
    }

    /**
     * Aggregate province-level public map metrics with strict Admin moderation,
     * listing-level opt-in consent (`is_public_map_consented = true`) for supplies,
     * `is_stats_public = true` for area/season stats, anti-double-counting, and zero PII/GPS exposure.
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

        // 1. Fetch each metric grain independently (prevents M:N JOIN multiplication).
        // Each row carries both province_code and commune_code so province-level totals and
        // verified administrative-center commune clusters share the exact same consented dataset.
        $areaRowsAll = $hasSeasonFilters
            ? collect()
            : $this->fetchAreasByCommuneAndFarmer($provinceCodes);
        $seasonRowsAll = $this->fetchSeasonCellRows($provinceCodes);
        $supplyRowsAll = $this->fetchSupplyCellRows($provinceCodes);

        $areaByProvince = $areaRowsAll->groupBy('province_code');
        $seasonByProvince = $seasonRowsAll->groupBy('province_code');
        $supplyByProvince = $supplyRowsAll->groupBy('province_code');

        $disclosedProvinces = [];
        foreach ($provincesCatalog as $code => $provinceModel) {
            $provinceEntry = $this->buildProvinceEntry(
                $provinceModel,
                $hasSeasonFilters,
                $areaByProvince->get($code, collect()),
                $seasonByProvince->get($code, collect()),
                $supplyByProvince->get($code, collect()),
                $filters
            );

            if ($provinceEntry !== null) {
                $disclosedProvinces[] = $provinceEntry;
            }
        }

        $areaByCommune = collect();
        foreach ($areaRowsAll as $r) {
            $k = (string) $r->commune_code;
            $areaByCommune->put($k, ($areaByCommune->get($k) ?? collect())->push($r));
        }
        $seasonByCommune = collect();
        foreach ($seasonRowsAll as $r) {
            $k = (string) $r->commune_code;
            $seasonByCommune->put($k, ($seasonByCommune->get($k) ?? collect())->push($r));
        }
        $supplyByCommune = collect();
        foreach ($supplyRowsAll as $r) {
            $k = (string) $r->commune_code;
            $supplyByCommune->put($k, ($supplyByCommune->get($k) ?? collect())->push($r));
        }

        // 2. Build commune-level aggregated clusters STRICTLY for communes that have verified
        // administrative centroids (NEVER uses farmer exact_latitude/exact_longitude).
        // Communes lacking verified centroids remain aggregated inside data.provinces.
        $disclosedCommunes = $this->buildDisclosedCommunes(
            $provinceCodes,
            $provincesCatalog,
            $hasSeasonFilters,
            $areaByCommune,
            $seasonByCommune,
            $supplyByCommune,
            $filters
        );

        $hasData = count($disclosedProvinces) > 0;
        $summary = $hasData ? $this->buildSummaryFromDisclosedProvinces($disclosedProvinces) : null;
        $coordsVerified = collect($disclosedProvinces)->contains('coordinates_verified', true)
            || count($disclosedCommunes) > 0;

        return [
            'data' => [
                'provinces' => $disclosedProvinces,
                'communes' => $disclosedCommunes,
                'supply_presence_provinces' => [],
                'summary' => $summary,
            ],
            'meta' => [
                'scope' => 'SOUTHERN_VIETNAM_ONLY',
                'aggregation_level' => 'PROVINCE',
                'commune_clusters_available' => count($disclosedCommunes) > 0,
                'commune_clusters_count' => count($disclosedCommunes),
                'min_farmers_threshold' => self::MIN_FARMERS_THRESHOLD,
                'has_sufficient_data' => $hasData,
                'has_supply_presence' => false,
                'anti_inference_active' => false,
                'anti_inference_mode' => 'ADMIN_MODERATION_AND_FARMER_CONSENT',
                'coordinates_verified' => $coordsVerified,
                'geo_status' => $coordsVerified ? 'PARTIAL_VERIFIED_CENTROIDS' : 'UNVERIFIED_CENTROIDS_OMITTED',
                'double_counting_prevented' => true,
                'accounting_rule' => 'Diện tích/số vùng trồng (production_areas), sản lượng dự kiến mùa vụ (crop_seasons.expected_yield_kg) và nguồn cung đã công bố (harvest_listings đã duyệt) là 3 đại lượng độc lập, không cộng gộp và không nhân bản khi JOIN.',
                'privacy_notice' => 'Thống kê công khai tại Nam Bộ chỉ tổng hợp nguồn cung đã được Quản trị viên duyệt và dữ liệu canh tác được nhà vườn chủ động đồng ý chia sẻ theo trung tâm hành chính xã/phường hoặc tỉnh/thành. Tuyệt đối không công khai SĐT, Zalo hay tọa độ GPS chính xác của nhà vườn.',
                'message' => $hasData
                    ? 'Đã tổng hợp dữ liệu thống kê nông nghiệp công khai tại Nam Bộ.'
                    : 'Chưa có nguồn cung đã duyệt hoặc dữ liệu canh tác công khai phù hợp với bộ lọc hiện tại.',
                'filters' => [
                    'province_code' => $filters['province_code'] ?? null,
                    'category' => $filters['category'] ?? null,
                    'crop_id' => $filters['crop_id'] ?? null,
                    'crop_name' => $filters['crop_name'] ?? null,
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

    private function fetchAreasByCommuneAndFarmer(array $provinceCodes): Collection
    {
        return $this->baseAreasQuery($provinceCodes)
            ->selectRaw(
                'prov.code as province_code, ' .
                'comm.code as commune_code, ' .
                'pa.farmer_id, ' .
                'COUNT(pa.id) as areas_count, ' .
                "SUM(CASE WHEN pa.area_unit = 'm2' THEN pa.area_value / 10000.0 ELSE pa.area_value END) as planted_area_ha"
            )
            ->groupByRaw('prov.code, comm.code, pa.farmer_id')
            ->get();
    }

    /**
     * Grain 2: Stats-consented active crop seasons (area + season both opted in).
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
                'comm.code as commune_code, ' .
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
                'prov.code, comm.code, pa.farmer_id, cs.category, ' .
                'CASE WHEN c.id IS NOT NULL THEN cs.crop_id ELSE NULL END, ' .
                'LOWER(TRIM(COALESCE(c.common_name, cs.crop_name))), ' .
                "DATE_FORMAT(cs.expected_harvest_start, '%Y-%m')"
            )
            ->get();
    }

    /**
     * Grain 3: Admin-approved, non-cancelled/closed public harvest listings with explicit
     * listing-level public map consent (`hl.is_public_map_consented = true`).
     * Completely independent of `production_areas.is_stats_public` and `crop_seasons.is_stats_public`.
     * Never exposes unconsented old records or unapproved listings to Guests.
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
            ->where('cs.status', '!=', CropSeason::STATUS_CANCELLED)
            ->whereColumn('hl.farmer_id', 'pa.farmer_id')
            ->where('hl.is_public_map_consented', true)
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
                'comm.code as commune_code, ' .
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
                'prov.code, comm.code, hl.farmer_id, cs.category, ' .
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
            || ! empty($filters['crop_name'])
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

        $seasonAgg = $this->aggregateFilteredGrain($seasonRows, $filters, 'seasons');
        $supplyAgg = $this->aggregateFilteredGrain($supplyRows, $filters, 'supply');

        if (! $areaDisclosed && ! $seasonAgg['disclosed'] && ! $supplyAgg['disclosed']) {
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

        $seasonStats = $seasonAgg['disclosed'] ? $seasonAgg['stats'] : [
            'disclosed' => false,
            'contributing_farmers_count' => null,
            'active_seasons_count' => null,
            'seasons_with_expected_yield_count' => null,
            'expected_yield_kg' => null,
        ];

        $supplyStats = $supplyAgg['disclosed'] ? $supplyAgg['stats'] : [
            'disclosed' => false,
            'contributing_farmers_count' => null,
            'approved_listings_count' => null,
            'published_expected_quantity_kg' => null,
            'published_available_quantity_kg' => null,
            'crops' => [],
            'harvest_months' => [],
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
            'crop_breakdown' => $seasonAgg['crop_breakdown'],
            'harvest_month_breakdown' => $seasonAgg['harvest_breakdown'],
            'breakdown_disclosure' => $seasonAgg['breakdown_disclosure'],
        ];
    }

    /**
     * Build commune-level aggregated map entries strictly for communes that have verified
     * administrative center coordinates in `administrative_units` (never reads farmer exact GPS).
     * Communes without verified centroids are intentionally omitted here and remain aggregated
     * inside `data.provinces` so no synthetic or random markers are ever generated.
     *
     * @param  array<int, string>  $provinceCodes
     * @param  Collection<string, AdministrativeUnit>  $provincesCatalog
     * @param  Collection<string, Collection<int, object>>  $areaByCommune
     * @param  Collection<string, Collection<int, object>>  $seasonByCommune
     * @param  Collection<string, Collection<int, object>>  $supplyByCommune
     * @param  array<string, mixed>  $filters
     * @return array<int, array<string, mixed>>
     */
    private function buildDisclosedCommunes(
        array $provinceCodes,
        Collection $provincesCatalog,
        bool $hasSeasonFilters,
        Collection $areaByCommune,
        Collection $seasonByCommune,
        Collection $supplyByCommune,
        array $filters
    ): array {
        $candidateCodes = $areaByCommune->keys()
            ->merge($seasonByCommune->keys())
            ->merge($supplyByCommune->keys())
            ->map(fn ($v) => trim((string) $v))
            ->filter(fn (string $v) => $v !== '')
            ->unique()
            ->values()
            ->all();

        if ($candidateCodes === []) {
            return [];
        }

        $communesCatalog = AdministrativeUnit::query()
            ->where('level', 'COMMUNE')
            ->whereIn('parent_code', $provinceCodes)
            ->whereIn('code', $candidateCodes)
            ->whereNotNull('centroid_latitude')
            ->whereNotNull('centroid_longitude')
            ->orderBy('parent_code')
            ->orderBy('code')
            ->get();

        $results = [];
        foreach ($communesCatalog as $communeModel) {
            $provCode = (string) $communeModel->parent_code;
            $lat = (float) $communeModel->centroid_latitude;
            $lng = (float) $communeModel->centroid_longitude;

            // Defense-in-depth: never emit commune coordinates outside official province bounds
            $bounds = SouthernVietnamGeo::PROVINCE_BOUNDS[$provCode] ?? null;
            if (
                $bounds === null ||
                $lat < $bounds['min_lat'] || $lat > $bounds['max_lat'] ||
                $lng < $bounds['min_lng'] || $lng > $bounds['max_lng']
            ) {
                continue;
            }

            $code = (string) $communeModel->code;
            $areaRows = $areaByCommune->get($code, collect());
            $seasonRows = $seasonByCommune->get($code, collect());
            $supplyRows = $supplyByCommune->get($code, collect());

            $areaFarmersCount = $areaRows->pluck('farmer_id')->map(fn ($v) => (int) $v)->unique()->count();
            $areaDisclosed = ! $hasSeasonFilters && $areaFarmersCount >= self::MIN_FARMERS_THRESHOLD;
            $seasonAgg = $this->aggregateFilteredGrain($seasonRows, $filters, 'seasons');
            $supplyAgg = $this->aggregateFilteredGrain($supplyRows, $filters, 'supply');

            if (! $areaDisclosed && ! $seasonAgg['disclosed'] && ! $supplyAgg['disclosed']) {
                continue;
            }

            $provinceModel = $provincesCatalog->get($provCode);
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

            $seasonStats = $seasonAgg['disclosed'] ? $seasonAgg['stats'] : [
                'disclosed' => false,
                'contributing_farmers_count' => null,
                'active_seasons_count' => null,
                'seasons_with_expected_yield_count' => null,
                'expected_yield_kg' => null,
            ];

            $supplyStats = $supplyAgg['disclosed'] ? $supplyAgg['stats'] : [
                'disclosed' => false,
                'contributing_farmers_count' => null,
                'approved_listings_count' => null,
                'published_expected_quantity_kg' => null,
                'published_available_quantity_kg' => null,
                'crops' => [],
                'harvest_months' => [],
            ];

            $results[] = [
                'commune_code' => $code,
                'commune_name' => $communeModel->name,
                'province_code' => $provCode,
                'province_name' => $provinceModel?->name ?? '',
                'centroid_latitude' => $lat,
                'centroid_longitude' => $lng,
                'coordinates_verified' => true,
                'coordinate_source' => 'ADMINISTRATIVE_CENTER',
                'area_stats' => $areaStats,
                'season_stats' => $seasonStats,
                'published_supply_stats' => $supplyStats,
                'crop_breakdown' => $seasonAgg['crop_breakdown'],
                'harvest_month_breakdown' => $seasonAgg['harvest_breakdown'],
                'breakdown_disclosure' => $seasonAgg['breakdown_disclosure'],
            ];
        }

        return $results;
    }

    /**
     * Direct province-level aggregation over consented, Admin-approved records matching filters.
     * Replaces k >= 3 suppression per Owner decision while strictly preserving opt-in consent and zero PII.
     *
     * @return array<string, mixed>
     */
    private function aggregateFilteredGrain(Collection $rows, array $filters, string $grain): array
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

        $filterCategory = ! empty($filters['category']) ? (string) $filters['category'] : null;
        $filterCropId = ! empty($filters['crop_id']) ? (int) $filters['crop_id'] : null;
        $filterCropName = ! empty($filters['crop_name']) ? mb_strtolower(trim((string) $filters['crop_name'])) : null;
        $filterHarvestMonth = ! empty($filters['harvest_month']) ? (string) $filters['harvest_month'] : null;

        $matchedRows = $rows->filter(function (object $row) use ($filterCategory, $filterCropId, $filterCropName, $filterHarvestMonth) {
            if ($filterCategory !== null && (string) $row->category !== $filterCategory) {
                return false;
            }
            if ($filterCropId !== null && (int) ($row->published_crop_id ?? 0) !== $filterCropId) {
                return false;
            }
            if ($filterCropName !== null && mb_strtolower(trim((string) ($row->crop_key ?? ''))) !== $filterCropName) {
                return false;
            }
            if ($filterHarvestMonth !== null && (string) $row->harvest_month !== $filterHarvestMonth) {
                return false;
            }

            return true;
        });

        if ($matchedRows->isEmpty()) {
            return $emptyResult;
        }

        $farmerSet = [];
        foreach ($matchedRows as $row) {
            $farmerSet[(int) $row->farmer_id] = true;
        }

        if (count($farmerSet) < self::MIN_FARMERS_THRESHOLD) {
            return $emptyResult;
        }

        if ($grain === 'supply') {
            $listingsCount = 0;
            $expectedQty = 0.0;
            $availableQty = 0.0;
            $supplyCropBuckets = [];
            $supplyMonthBuckets = [];

            foreach ($matchedRows as $row) {
                $rowListings = (int) $row->listings_count;
                $rowExpected = (float) $row->expected_quantity_kg;
                $rowAvailable = (float) $row->available_quantity_kg;

                $listingsCount += $rowListings;
                $expectedQty += $rowExpected;
                $availableQty += $rowAvailable;

                $cKey = (string) $row->crop_key;
                if (! isset($supplyCropBuckets[$cKey])) {
                    $supplyCropBuckets[$cKey] = [
                        'crop_key' => $cKey,
                        'crop_name' => (string) $row->crop_name,
                        'category' => (string) $row->category,
                        'listings_count' => 0,
                        'expected_quantity_kg' => 0.0,
                        'available_quantity_kg' => 0.0,
                    ];
                }
                $supplyCropBuckets[$cKey]['listings_count'] += $rowListings;
                $supplyCropBuckets[$cKey]['expected_quantity_kg'] += $rowExpected;
                $supplyCropBuckets[$cKey]['available_quantity_kg'] += $rowAvailable;

                if (! empty($row->harvest_month)) {
                    $mKey = (string) $row->harvest_month;
                    if (! isset($supplyMonthBuckets[$mKey])) {
                        $supplyMonthBuckets[$mKey] = [
                            'harvest_month' => $mKey,
                            'listings_count' => 0,
                            'expected_quantity_kg' => 0.0,
                            'available_quantity_kg' => 0.0,
                        ];
                    }
                    $supplyMonthBuckets[$mKey]['listings_count'] += $rowListings;
                    $supplyMonthBuckets[$mKey]['expected_quantity_kg'] += $rowExpected;
                    $supplyMonthBuckets[$mKey]['available_quantity_kg'] += $rowAvailable;
                }
            }

            $supplyCropsList = collect($supplyCropBuckets)
                ->sortByDesc('available_quantity_kg')
                ->map(fn (array $bucket) => [
                    'crop_key' => $bucket['crop_key'],
                    'crop_name' => $bucket['crop_name'],
                    'category' => $bucket['category'],
                    'listings_count' => $bucket['listings_count'],
                    'expected_quantity_kg' => $this->formatDecimal($bucket['expected_quantity_kg']),
                    'available_quantity_kg' => $this->formatDecimal($bucket['available_quantity_kg']),
                ])
                ->values()
                ->all();

            $supplyMonthsList = collect($supplyMonthBuckets)
                ->sortKeys()
                ->map(fn (array $bucket) => [
                    'harvest_month' => $bucket['harvest_month'],
                    'listings_count' => $bucket['listings_count'],
                    'expected_quantity_kg' => $this->formatDecimal($bucket['expected_quantity_kg']),
                    'available_quantity_kg' => $this->formatDecimal($bucket['available_quantity_kg']),
                ])
                ->values()
                ->all();

            return [
                'disclosed' => true,
                'stats' => [
                    'disclosed' => true,
                    'contributing_farmers_count' => count($farmerSet),
                    'approved_listings_count' => $listingsCount,
                    'published_expected_quantity_kg' => $this->formatDecimal($expectedQty),
                    'published_available_quantity_kg' => $this->formatDecimal($availableQty),
                    'crops' => $supplyCropsList,
                    'harvest_months' => $supplyMonthsList,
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
        $cropBuckets = [];
        $monthBuckets = [];

        foreach ($matchedRows as $row) {
            $sCount = (int) $row->seasons_count;
            $sWithYield = (int) $row->seasons_with_yield_count;
            $yield = (float) $row->expected_yield_kg;
            $fid = (int) $row->farmer_id;

            $seasonsCount += $sCount;
            $seasonsWithYield += $sWithYield;
            $expectedYield += $yield;

            $cKey = (string) $row->crop_key;
            if (! isset($cropBuckets[$cKey])) {
                $cropBuckets[$cKey] = [
                    'crop_key' => $cKey,
                    'crop_name' => (string) $row->crop_name,
                    'category' => (string) $row->category,
                    'seasons_count' => 0,
                    'expected_yield_kg' => 0.0,
                    'farmers' => [],
                ];
            }
            $cropBuckets[$cKey]['seasons_count'] += $sCount;
            $cropBuckets[$cKey]['expected_yield_kg'] += $yield;
            $cropBuckets[$cKey]['farmers'][$fid] = true;

            $mKey = (string) $row->harvest_month;
            if ($mKey !== '') {
                if (! isset($monthBuckets[$mKey])) {
                    $monthBuckets[$mKey] = [
                        'harvest_month' => $mKey,
                        'seasons_count' => 0,
                        'expected_yield_kg' => 0.0,
                        'farmers' => [],
                    ];
                }
                $monthBuckets[$mKey]['seasons_count'] += $sCount;
                $monthBuckets[$mKey]['expected_yield_kg'] += $yield;
                $monthBuckets[$mKey]['farmers'][$fid] = true;
            }
        }

        $cropItems = array_values(array_map(fn (array $b) => [
            'crop_key' => $b['crop_key'],
            'crop_name' => $b['crop_name'],
            'category' => $b['category'],
            'seasons_count' => $b['seasons_count'],
            'expected_yield_kg' => $this->formatDecimal((float) $b['expected_yield_kg']),
            'contributing_farmers_count' => count($b['farmers']),
        ], $cropBuckets));

        usort($cropItems, fn (array $a, array $b) => (float) $b['expected_yield_kg'] <=> (float) $a['expected_yield_kg']);

        $harvestItems = array_values(array_map(fn (array $b) => [
            'harvest_month' => $b['harvest_month'],
            'seasons_count' => $b['seasons_count'],
            'expected_yield_kg' => $this->formatDecimal((float) $b['expected_yield_kg']),
            'contributing_farmers_count' => count($b['farmers']),
        ], $monthBuckets));

        usort($harvestItems, fn (array $a, array $b) => strcmp((string) $a['harvest_month'], (string) $b['harvest_month']));

        return [
            'disclosed' => true,
            'stats' => [
                'disclosed' => true,
                'contributing_farmers_count' => count($farmerSet),
                'active_seasons_count' => $seasonsCount,
                'seasons_with_expected_yield_count' => $seasonsWithYield,
                'expected_yield_kg' => $this->formatDecimal($expectedYield),
            ],
            'crop_breakdown' => $cropItems,
            'harvest_breakdown' => $harvestItems,
            'breakdown_disclosure' => [
                'crop_breakdown_disclosed' => count($cropItems) > 0,
                'harvest_breakdown_disclosed' => count($harvestItems) > 0,
                'suppression_reason' => null,
            ],
        ];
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
