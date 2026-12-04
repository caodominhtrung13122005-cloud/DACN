<?php

namespace App\Services;

use App\Models\BuyerDemand;
use App\Models\CropSeason;
use App\Models\HarvestListing;
use App\Models\ProcurementAgreement;
use App\Models\ProductionArea;
use App\Models\PurchaseProposal;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

class AdminReportService
{
    /**
     * Business statuses that are terminal / no longer actionable for Admin moderation queue or active publication counts.
     *
     * @var array<int, string>
     */
    public const LISTING_NON_ACTIONABLE_STATUSES = [
        HarvestListing::STATUS_CANCELLED,
        HarvestListing::STATUS_CLOSED,
    ];

    /**
     * Business statuses that are terminal / no longer actionable for BuyerDemand moderation queue or active publication counts.
     *
     * @var array<int, string>
     */
    public const DEMAND_NON_ACTIONABLE_STATUSES = [
        BuyerDemand::STATUS_CANCELLED,
        BuyerDemand::STATUS_CLOSED,
        BuyerDemand::STATUS_FULFILLED,
    ];

    /**
     * Shared real-data account, moderation, and connection summaries used by both
     * GET /api/admin/dashboard and GET /api/admin/reports so numbers are guaranteed identical.
     *
     * @return array<string, mixed>
     */
    public function getCoreSummaries(): array
    {
        $userStats = User::query()
            ->selectRaw("
                COUNT(*) as total,
                SUM(CASE WHEN role = 'FARMER' THEN 1 ELSE 0 END) as farmers_total,
                SUM(CASE WHEN role = 'FARMER' AND status = 'ACTIVE' THEN 1 ELSE 0 END) as farmers_active,
                SUM(CASE WHEN role = 'FARMER' AND status = 'SUSPENDED' THEN 1 ELSE 0 END) as farmers_suspended,
                SUM(CASE WHEN role = 'BUYER' THEN 1 ELSE 0 END) as buyers_total,
                SUM(CASE WHEN role = 'BUYER' AND status = 'ACTIVE' THEN 1 ELSE 0 END) as buyers_active,
                SUM(CASE WHEN role = 'BUYER' AND status = 'SUSPENDED' THEN 1 ELSE 0 END) as buyers_suspended,
                SUM(CASE WHEN role = 'ADMIN' THEN 1 ELSE 0 END) as admins_total
            ")
            ->first();

        $listingStats = HarvestListing::query()
            ->selectRaw("
                COUNT(*) as total,
                SUM(CASE WHEN moderation_status = 'PENDING' AND status NOT IN ('CANCELLED', 'CLOSED') THEN 1 ELSE 0 END) as pending_count,
                SUM(CASE WHEN moderation_status = 'APPROVED' AND status NOT IN ('CANCELLED', 'CLOSED') THEN 1 ELSE 0 END) as approved_count,
                SUM(CASE WHEN moderation_status = 'HIDDEN' AND status NOT IN ('CANCELLED', 'CLOSED') THEN 1 ELSE 0 END) as hidden_count,
                SUM(CASE WHEN moderation_status = 'REJECTED' THEN 1 ELSE 0 END) as rejected_count,
                SUM(CASE WHEN moderation_status = 'FLAGGED' AND status NOT IN ('CANCELLED', 'CLOSED') THEN 1 ELSE 0 END) as flagged_count,
                SUM(CASE WHEN status IN ('CANCELLED', 'CLOSED') THEN 1 ELSE 0 END) as terminal_count,
                COALESCE(SUM(CASE WHEN status NOT IN ('CANCELLED', 'CLOSED') AND moderation_status != 'REJECTED' THEN expected_quantity_kg ELSE 0 END), 0) as registered_supply_kg,
                COALESCE(SUM(CASE WHEN moderation_status = 'APPROVED' AND status NOT IN ('CANCELLED', 'CLOSED') THEN expected_quantity_kg ELSE 0 END), 0) as approved_supply_kg
            ")
            ->first();

        $demandStats = BuyerDemand::query()
            ->selectRaw("
                COUNT(*) as total,
                SUM(CASE WHEN moderation_status = 'PENDING' AND status NOT IN ('CANCELLED', 'CLOSED', 'FULFILLED') THEN 1 ELSE 0 END) as pending_count,
                SUM(CASE WHEN moderation_status = 'APPROVED' AND status NOT IN ('CANCELLED', 'CLOSED', 'FULFILLED') THEN 1 ELSE 0 END) as approved_count,
                SUM(CASE WHEN moderation_status = 'HIDDEN' AND status NOT IN ('CANCELLED', 'CLOSED', 'FULFILLED') THEN 1 ELSE 0 END) as hidden_count,
                SUM(CASE WHEN moderation_status = 'REJECTED' THEN 1 ELSE 0 END) as rejected_count,
                SUM(CASE WHEN status IN ('CANCELLED', 'CLOSED', 'FULFILLED') THEN 1 ELSE 0 END) as terminal_count
            ")
            ->first();

        $proposalStats = PurchaseProposal::query()
            ->selectRaw("
                COUNT(*) as total,
                SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END) as pending_count,
                SUM(CASE WHEN status = 'ACCEPTED' THEN 1 ELSE 0 END) as accepted_count,
                SUM(CASE WHEN status = 'REJECTED' THEN 1 ELSE 0 END) as rejected_count,
                SUM(CASE WHEN status = 'WITHDRAWN' THEN 1 ELSE 0 END) as withdrawn_count,
                SUM(CASE WHEN status = 'EXPIRED' THEN 1 ELSE 0 END) as expired_count
            ")
            ->first();

        $agreementStats = ProcurementAgreement::query()
            ->selectRaw("
                COUNT(*) as total,
                SUM(CASE WHEN status = 'PENDING_CONFIRMATION' THEN 1 ELSE 0 END) as pending_confirmation,
                SUM(CASE WHEN status = 'CONFIRMED' THEN 1 ELSE 0 END) as confirmed_count,
                SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END) as completed_count,
                SUM(CASE WHEN status = 'CANCELLED' THEN 1 ELSE 0 END) as cancelled_count,
                COALESCE(SUM(CASE WHEN status IN ('CONFIRMED', 'COMPLETED') THEN agreed_quantity_kg ELSE 0 END), 0) as committed_kg,
                COALESCE(SUM(CASE WHEN status = 'PENDING_CONFIRMATION' THEN agreed_quantity_kg ELSE 0 END), 0) as reserved_kg
            ")
            ->first();

        $farmersTotal = (int) ($userStats->farmers_total ?? 0);
        $buyersTotal = (int) ($userStats->buyers_total ?? 0);
        $pendingListings = (int) ($listingStats->pending_count ?? 0);
        $pendingDemands = (int) ($demandStats->pending_count ?? 0);
        $pendingConf = (int) ($agreementStats->pending_confirmation ?? 0);
        $confirmed = (int) ($agreementStats->confirmed_count ?? 0);

        return [
            'accounts' => [
                'total' => (int) ($userStats->total ?? 0),
                'total_managed' => $farmersTotal + $buyersTotal,
                'farmers_total' => $farmersTotal,
                'farmers_active' => (int) ($userStats->farmers_active ?? 0),
                'farmers_suspended' => (int) ($userStats->farmers_suspended ?? 0),
                'buyers_total' => $buyersTotal,
                'buyers_active' => (int) ($userStats->buyers_active ?? 0),
                'buyers_suspended' => (int) ($userStats->buyers_suspended ?? 0),
                'admins_total' => (int) ($userStats->admins_total ?? 0),
            ],
            'moderation' => [
                'pending_listings' => $pendingListings,
                'approved_listings' => (int) ($listingStats->approved_count ?? 0),
                'hidden_listings' => (int) ($listingStats->hidden_count ?? 0),
                'rejected_listings' => (int) ($listingStats->rejected_count ?? 0),
                'flagged_listings' => (int) ($listingStats->flagged_count ?? 0),
                'terminal_listings' => (int) ($listingStats->terminal_count ?? 0),
                'total_listings' => (int) ($listingStats->total ?? 0),
                'pending_demands' => $pendingDemands,
                'approved_demands' => (int) ($demandStats->approved_count ?? 0),
                'hidden_demands' => (int) ($demandStats->hidden_count ?? 0),
                'rejected_demands' => (int) ($demandStats->rejected_count ?? 0),
                'terminal_demands' => (int) ($demandStats->terminal_count ?? 0),
                'total_demands' => (int) ($demandStats->total ?? 0),
                'total_pending' => $pendingListings + $pendingDemands,
            ],
            'connections' => [
                'proposals_total' => (int) ($proposalStats->total ?? 0),
                'proposals_pending' => (int) ($proposalStats->pending_count ?? 0),
                'proposals_accepted' => (int) ($proposalStats->accepted_count ?? 0),
                'proposals_rejected' => (int) ($proposalStats->rejected_count ?? 0),
                'proposals_withdrawn' => (int) ($proposalStats->withdrawn_count ?? 0),
                'proposals_expired' => (int) ($proposalStats->expired_count ?? 0),
                'agreements_total' => (int) ($agreementStats->total ?? 0),
                'agreements_pending_confirmation' => $pendingConf,
                'agreements_confirmed' => $confirmed,
                'agreements_completed' => (int) ($agreementStats->completed_count ?? 0),
                'agreements_cancelled' => (int) ($agreementStats->cancelled_count ?? 0),
                'agreements_active' => $pendingConf + $confirmed,
                'total_committed_quantity_kg' => number_format((float) ($agreementStats->committed_kg ?? 0), 2, '.', ''),
                'total_reserved_quantity_kg' => number_format((float) ($agreementStats->reserved_kg ?? 0), 2, '.', ''),
            ],
            'supply_totals' => [
                'registered_supply_kg' => number_format((float) ($listingStats->registered_supply_kg ?? 0), 2, '.', ''),
                'approved_supply_kg' => number_format((float) ($listingStats->approved_supply_kg ?? 0), 2, '.', ''),
            ],
        ];
    }

    /**
     * Full read-only system analytics report for GET /api/admin/reports.
     * Strictly aggregates real Database tables with zero N+1 queries and zero PII/GPS exposure.
     *
     * @return array<string, mixed>
     */
    public function buildReport(int $months = 6): array
    {
        $core = $this->getCoreSummaries();

        return [
            'period_months' => $months,
            'generated_at' => now()->toIso8601String(),
            'accounts' => $core['accounts'],
            'moderation' => $core['moderation'],
            'cultivation' => $this->getCultivationReport(
                $core['supply_totals']['registered_supply_kg'],
                $core['supply_totals']['approved_supply_kg']
            ),
            'connections' => $core['connections'],
            'monthly_trends' => $this->getMonthlyTrends($months),
        ];
    }

    /**
     * System-wide cultivation statistics without double-counting area across crop seasons
     * and normalizing m2 -> ha accurately.
     *
     * @return array<string, mixed>
     */
    private function getCultivationReport(string $registeredSupplyKg, string $approvedSupplyKg): array
    {
        // 1. Production Areas direct aggregate (NEVER joined to crop_seasons to avoid double-counting)
        $areaStats = ProductionArea::query()
            ->selectRaw("
                COUNT(*) as total_areas,
                SUM(CASE WHEN status = 'ACTIVE' THEN 1 ELSE 0 END) as active_areas,
                SUM(CASE WHEN status = 'INACTIVE' THEN 1 ELSE 0 END) as inactive_areas,
                COALESCE(SUM(CASE
                    WHEN status = 'ACTIVE' AND area_unit = 'm2' THEN area_value / 10000.0
                    WHEN status = 'ACTIVE' THEN area_value
                    ELSE 0
                END), 0) as total_area_ha
            ")
            ->first();

        // 2. Crop Seasons status breakdown (cancelled excluded from total_seasons_non_cancelled)
        $seasonStats = CropSeason::query()
            ->selectRaw("
                SUM(CASE WHEN status != 'CANCELLED' THEN 1 ELSE 0 END) as non_cancelled_total,
                SUM(CASE WHEN status = 'PLANNING' THEN 1 ELSE 0 END) as planning_count,
                SUM(CASE WHEN status = 'ACTIVE' THEN 1 ELSE 0 END) as active_count,
                SUM(CASE WHEN status = 'HARVESTING' THEN 1 ELSE 0 END) as harvesting_count,
                SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END) as completed_count,
                SUM(CASE WHEN status = 'CANCELLED' THEN 1 ELSE 0 END) as cancelled_count
            ")
            ->first();

        // 3. Crop Structure (non-cancelled seasons; distinct active production areas per crop to avoid double-counting area)
        $cropSeasonsAgg = DB::table('crop_seasons as cs')
            ->leftJoin('crops as c', 'cs.crop_id', '=', 'c.id')
            ->where('cs.status', '!=', CropSeason::STATUS_CANCELLED)
            ->selectRaw("
                LOWER(TRIM(COALESCE(c.common_name, cs.crop_name))) as crop_key,
                MAX(TRIM(COALESCE(c.common_name, cs.crop_name))) as crop_name,
                COUNT(cs.id) as seasons_count
            ")
            ->groupByRaw('LOWER(TRIM(COALESCE(c.common_name, cs.crop_name)))')
            ->orderByDesc('seasons_count')
            ->orderBy('crop_name')
            ->limit(12)
            ->get();

        // Distinct (crop_key, production_area_id) pairs for accurate area_ha per crop without multi-season double count
        $distinctCropAreaSub = DB::table('crop_seasons as cs')
            ->leftJoin('crops as c', 'cs.crop_id', '=', 'c.id')
            ->where('cs.status', '!=', CropSeason::STATUS_CANCELLED)
            ->selectRaw('DISTINCT LOWER(TRIM(COALESCE(c.common_name, cs.crop_name))) as crop_key, cs.production_area_id');

        $cropAreaByKey = DB::query()
            ->fromSub($distinctCropAreaSub, 'dca')
            ->join('production_areas as pa', 'dca.production_area_id', '=', 'pa.id')
            ->where('pa.status', ProductionArea::STATUS_ACTIVE)
            ->selectRaw("
                dca.crop_key,
                COUNT(pa.id) as active_areas_count,
                COALESCE(SUM(CASE WHEN pa.area_unit = 'm2' THEN pa.area_value / 10000.0 ELSE pa.area_value END), 0) as area_ha
            ")
            ->groupBy('dca.crop_key')
            ->get()
            ->keyBy('crop_key');

        $cropStructure = $cropSeasonsAgg->map(function (object $row) use ($cropAreaByKey) {
            $areaInfo = $cropAreaByKey->get($row->crop_key);

            return [
                'crop_name' => (string) $row->crop_name,
                'seasons_count' => (int) $row->seasons_count,
                'active_areas_count' => (int) ($areaInfo->active_areas_count ?? 0),
                'area_ha' => number_format((float) ($areaInfo->area_ha ?? 0), 2, '.', ''),
            ];
        })->values()->all();

        // 4. Province Breakdown (two independent SQL aggregates merged by province_code so areas are never double-counted)
        $provinceAreas = DB::table('production_areas as pa')
            ->join('administrative_units as comm', 'pa.commune_code', '=', 'comm.code')
            ->join('administrative_units as prov', 'comm.parent_code', '=', 'prov.code')
            ->where('pa.status', ProductionArea::STATUS_ACTIVE)
            ->selectRaw("
                prov.code as province_code,
                prov.name as province_name,
                COUNT(pa.id) as areas_count,
                COALESCE(SUM(CASE WHEN pa.area_unit = 'm2' THEN pa.area_value / 10000.0 ELSE pa.area_value END), 0) as area_ha
            ")
            ->groupBy('prov.code', 'prov.name')
            ->get()
            ->keyBy('province_code');

        $provinceSeasons = DB::table('crop_seasons as cs')
            ->join('production_areas as pa', 'cs.production_area_id', '=', 'pa.id')
            ->join('administrative_units as comm', 'pa.commune_code', '=', 'comm.code')
            ->join('administrative_units as prov', 'comm.parent_code', '=', 'prov.code')
            ->where('cs.status', '!=', CropSeason::STATUS_CANCELLED)
            ->selectRaw('prov.code as province_code, prov.name as province_name, COUNT(cs.id) as seasons_count')
            ->groupBy('prov.code', 'prov.name')
            ->get()
            ->keyBy('province_code');

        $allProvinceCodes = $provinceAreas->keys()->merge($provinceSeasons->keys())->unique();

        $byProvince = $allProvinceCodes->map(function (string $code) use ($provinceAreas, $provinceSeasons) {
            $a = $provinceAreas->get($code);
            $s = $provinceSeasons->get($code);

            return [
                'province_code' => $code,
                'province_name' => (string) ($a->province_name ?? $s->province_name ?? $code),
                'areas_count' => (int) ($a->areas_count ?? 0),
                'area_ha' => number_format((float) ($a->area_ha ?? 0), 2, '.', ''),
                'seasons_count' => (int) ($s->seasons_count ?? 0),
            ];
        })
            ->sortByDesc(fn (array $item) => [(float) $item['area_ha'], $item['seasons_count']])
            ->values()
            ->all();

        return [
            'total_areas_count' => (int) ($areaStats->total_areas ?? 0),
            'active_areas_count' => (int) ($areaStats->active_areas ?? 0),
            'inactive_areas_count' => (int) ($areaStats->inactive_areas ?? 0),
            'total_area_ha' => number_format((float) ($areaStats->total_area_ha ?? 0), 2, '.', ''),
            'total_seasons_non_cancelled' => (int) ($seasonStats->non_cancelled_total ?? 0),
            'seasons_by_status' => [
                'PLANNING' => (int) ($seasonStats->planning_count ?? 0),
                'ACTIVE' => (int) ($seasonStats->active_count ?? 0),
                'HARVESTING' => (int) ($seasonStats->harvesting_count ?? 0),
                'COMPLETED' => (int) ($seasonStats->completed_count ?? 0),
                'CANCELLED' => (int) ($seasonStats->cancelled_count ?? 0),
            ],
            'registered_supply_kg' => $registeredSupplyKg,
            'approved_supply_kg' => $approvedSupplyKg,
            'crop_structure' => $cropStructure,
            'by_province' => $byProvince,
        ];
    }

    /**
     * Monthly trend aggregates over the last N months from real created_at timestamps.
     *
     * @return array<int, array<string, mixed>>
     */
    private function getMonthlyTrends(int $months): array
    {
        $startMonth = Carbon::now()->startOfMonth()->subMonths(max(1, $months) - 1);
        $ymExpr = DB::connection()->getDriverName() === 'sqlite'
            ? "strftime('%Y-%m', created_at)"
            : "DATE_FORMAT(created_at, '%Y-%m')";

        $userRows = DB::table('users')
            ->whereIn('role', ['FARMER', 'BUYER'])
            ->where('created_at', '>=', $startMonth)
            ->selectRaw("
                {$ymExpr} as ym,
                SUM(CASE WHEN role = 'FARMER' THEN 1 ELSE 0 END) as new_farmers,
                SUM(CASE WHEN role = 'BUYER' THEN 1 ELSE 0 END) as new_buyers
            ")
            ->groupByRaw($ymExpr)
            ->get()
            ->keyBy('ym');

        $seasonRows = DB::table('crop_seasons')
            ->where('status', '!=', CropSeason::STATUS_CANCELLED)
            ->where('created_at', '>=', $startMonth)
            ->selectRaw("{$ymExpr} as ym, COUNT(*) as new_seasons")
            ->groupByRaw($ymExpr)
            ->get()
            ->keyBy('ym');

        $listingRows = DB::table('harvest_listings')
            ->whereNotIn('status', self::LISTING_NON_ACTIONABLE_STATUSES)
            ->where('created_at', '>=', $startMonth)
            ->selectRaw("{$ymExpr} as ym, COUNT(*) as new_listings")
            ->groupByRaw($ymExpr)
            ->get()
            ->keyBy('ym');

        $agreementRows = DB::table('procurement_agreements')
            ->where('status', '!=', ProcurementAgreement::STATUS_CANCELLED)
            ->where('created_at', '>=', $startMonth)
            ->selectRaw("
                {$ymExpr} as ym,
                COUNT(*) as new_agreements,
                COALESCE(SUM(CASE WHEN status IN ('CONFIRMED', 'COMPLETED') THEN agreed_quantity_kg ELSE 0 END), 0) as committed_kg
            ")
            ->groupByRaw($ymExpr)
            ->get()
            ->keyBy('ym');

        $series = [];
        for ($i = 0; $i < $months; $i++) {
            $bucket = $startMonth->copy()->addMonths($i);
            $ym = $bucket->format('Y-m');
            $u = $userRows->get($ym);
            $s = $seasonRows->get($ym);
            $l = $listingRows->get($ym);
            $a = $agreementRows->get($ym);

            $series[] = [
                'month' => $ym,
                'label' => $bucket->format('m/Y'),
                'new_farmers' => (int) ($u->new_farmers ?? 0),
                'new_buyers' => (int) ($u->new_buyers ?? 0),
                'new_seasons' => (int) ($s->new_seasons ?? 0),
                'new_listings' => (int) ($l->new_listings ?? 0),
                'new_agreements' => (int) ($a->new_agreements ?? 0),
                'committed_kg' => number_format((float) ($a->committed_kg ?? 0), 2, '.', ''),
            ];
        }

        return $series;
    }
}
