<?php

namespace App\Services;

use App\Models\AdministrativeUnit;
use App\Models\BuyerDemand;
use App\Models\BuyerSavedListing;
use App\Models\Crop;
use App\Models\CropSeason;
use App\Models\HarvestListing;
use App\Models\ProcurementAgreement;
use App\Models\PurchaseProposal;
use App\Models\User;
use App\Support\SqlLikeEscape;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use InvalidArgumentException;

class BuyerDemandService
{
    /** @var array<int, string> */
    private const SUBSTANTIVE_FIELDS = [
        'crop_id',
        'title',
        'crop_name',
        'variety',
        'category',
        'required_quantity_kg',
        'province_code',
        'commune_code',
        'needed_from_date',
        'needed_to_date',
        'quality_requirements',
        'pickup_method',
        'reference_price',
        'notes',
    ];

    /** @var array<int, string> */
    public const TERMINAL_DEMAND_STATUSES = [
        BuyerDemand::STATUS_CLOSED,
        BuyerDemand::STATUS_CANCELLED,
        BuyerDemand::STATUS_FULFILLED,
    ];

    /**
     * List demands owned by a specific Buyer.
     * When filtering moderation_status=PENDING without an explicit status filter,
     * terminal business statuses (CLOSED, CANCELLED, FULFILLED) are excluded to stay
     * consistent with KPI counts and the Admin moderation queue.
     *
     * @param  array{status?: string|null, moderation_status?: string|null}  $filters
     */
    public function listForBuyer(User $buyer, array $filters = [], int $perPage = 15): LengthAwarePaginator
    {
        $query = BuyerDemand::query()
            ->forBuyer($buyer->id)
            ->with(['crop.category', 'province', 'commune.parent', 'buyer.buyerProfile'])
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        $hasExplicitStatus = ! empty($filters['status']) && $filters['status'] !== 'ALL';
        if ($hasExplicitStatus) {
            $query->where('status', (string) $filters['status']);
        }

        if (! empty($filters['moderation_status']) && $filters['moderation_status'] !== 'ALL') {
            $modStatus = (string) $filters['moderation_status'];
            $query->where('moderation_status', $modStatus);

            if ($modStatus === BuyerDemand::MODERATION_PENDING && ! $hasExplicitStatus) {
                $query->whereNotIn('status', self::TERMINAL_DEMAND_STATUSES);
            }
        }

        return $query->paginate($perPage);
    }

    /**
     * Single source of truth for Buyer demand KPI counts across Dashboard, Demands list, and Reports.
     * Strictly excludes CLOSED, CANCELLED, and FULFILLED from pending_moderation.
     *
     * @return array{total: int, open: int, pending_moderation: int, approved_open: int, rejected: int, closed_or_cancelled: int}
     */
    public function summarizeCountsForBuyer(User $buyer): array
    {
        $today = now()->toDateString();

        $counts = BuyerDemand::query()
            ->forBuyer($buyer->id)
            ->selectRaw("
                COUNT(*) as total,
                SUM(CASE WHEN status = 'OPEN' THEN 1 ELSE 0 END) as open_count,
                SUM(CASE WHEN moderation_status = 'PENDING' AND status NOT IN ('CLOSED', 'CANCELLED', 'FULFILLED') THEN 1 ELSE 0 END) as pending_moderation,
                SUM(CASE WHEN moderation_status = 'APPROVED' AND status = 'OPEN' AND (needed_to_date IS NULL OR needed_to_date >= ?) THEN 1 ELSE 0 END) as approved_open,
                SUM(CASE WHEN moderation_status = 'REJECTED' THEN 1 ELSE 0 END) as rejected_count,
                SUM(CASE WHEN status IN ('CLOSED', 'CANCELLED', 'FULFILLED') THEN 1 ELSE 0 END) as closed_or_cancelled
            ", [$today])
            ->first();

        return [
            'total' => (int) ($counts->total ?? 0),
            'open' => (int) ($counts->open_count ?? 0),
            'pending_moderation' => (int) ($counts->pending_moderation ?? 0),
            'approved_open' => (int) ($counts->approved_open ?? 0),
            'rejected' => (int) ($counts->rejected_count ?? 0),
            'closed_or_cancelled' => (int) ($counts->closed_or_cancelled ?? 0),
        ];
    }

    /**
     * List Admin-approved & active OPEN buyer demands for Farmer browsing.
     *
     * @param  array{category?: string|null, province_code?: string|null, q?: string|null}  $filters
     */
    public function listApprovedActiveForFarmers(array $filters = [], int $perPage = 20): LengthAwarePaginator
    {
        $query = BuyerDemand::query()
            ->publishedActive()
            ->with(['crop.category', 'province', 'commune.parent', 'buyer.buyerProfile'])
            ->orderBy('needed_from_date', 'asc')
            ->orderByDesc('id');

        if (! empty($filters['category']) && $filters['category'] !== 'ALL') {
            $query->where('category', (string) $filters['category']);
        }

        if (! empty($filters['province_code']) && $filters['province_code'] !== 'ALL') {
            $query->where('province_code', (string) $filters['province_code']);
        }

        if (! empty($filters['q'])) {
            $keyword = SqlLikeEscape::contains((string) $filters['q']);
            if ($keyword !== null) {
                $query->where(function (Builder $q) use ($keyword) {
                    $q->where('title', 'like', $keyword)
                        ->orWhere('crop_name', 'like', $keyword)
                        ->orWhere('variety', 'like', $keyword);
                });
            }
        }

        return $query->paginate($perPage);
    }

    /**
     * List ONLY Farmer-published & Admin-approved harvest listings for Buyer supply discovery.
     * Strictly hides private crop seasons, unapproved listings, and private Farmer GPS/contacts.
     *
     * @param  array{category?: string|null, province_code?: string|null, farming_standard?: string|null, q?: string|null, harvest_from?: string|null}  $filters
     */
    public function listApprovedSuppliesForBuyers(array $filters = [], int $perPage = 20): LengthAwarePaginator
    {
        $query = HarvestListing::query()
            ->publicVisible()
            ->with([
                'farmer.farmerProfile',
                'cropSeason.productionArea.commune.parent',
            ])
            ->orderBy('expected_harvest_date', 'asc')
            ->orderByDesc('id');

        if (! empty($filters['category']) && $filters['category'] !== 'ALL') {
            $cat = (string) $filters['category'];
            $query->whereHas('cropSeason', fn (Builder $q) => $q->where('category', $cat));
        }

        if (! empty($filters['crop_id'])) {
            $cropId = (int) $filters['crop_id'];
            $query->whereHas('cropSeason', fn (Builder $q) => $q->where('crop_id', $cropId));
        }

        if (! empty($filters['province_code']) && $filters['province_code'] !== 'ALL') {
            $prov = (string) $filters['province_code'];
            $query->whereHas('cropSeason.productionArea.commune', fn (Builder $q) => $q->where('parent_code', $prov));
        }

        if (! empty($filters['commune_code']) && $filters['commune_code'] !== 'ALL') {
            $commune = (string) $filters['commune_code'];
            $query->whereHas('cropSeason.productionArea', fn (Builder $q) => $q->where('commune_code', $commune));
        }

        if (! empty($filters['farming_standard']) && $filters['farming_standard'] !== 'ALL') {
            $standard = trim((string) $filters['farming_standard']);
            $like = SqlLikeEscape::contains($standard);
            if ($like !== null) {
                $query->whereHas('cropSeason.productionArea', function (Builder $q) use ($standard, $like) {
                    if (strcasecmp($standard, 'Organic') === 0) {
                        $q->where(function (Builder $sub) use ($like) {
                            $sub->where('farming_standard', 'like', $like)
                                ->orWhere('farming_standard', 'like', '%hữu cơ%');
                        });
                    } else {
                        $q->where('farming_standard', 'like', $like);
                    }
                });
            }
        }

        if (! empty($filters['harvest_month']) && empty($filters['harvest_from']) && empty($filters['harvest_to'])) {
            $monthStart = \Carbon\CarbonImmutable::createFromFormat('Y-m', (string) $filters['harvest_month'])->startOfMonth();
            $query->whereDate('expected_harvest_date', '>=', $monthStart->format('Y-m-d'))
                ->whereDate('expected_harvest_date', '<=', $monthStart->endOfMonth()->format('Y-m-d'));
        }

        if (! empty($filters['harvest_from'])) {
            $query->whereDate('expected_harvest_date', '>=', (string) $filters['harvest_from']);
        }

        if (! empty($filters['harvest_to'])) {
            $query->whereDate('expected_harvest_date', '<=', (string) $filters['harvest_to']);
        }

        if (isset($filters['min_quantity_kg']) && $filters['min_quantity_kg'] !== '' && $filters['min_quantity_kg'] !== null) {
            $query->where('available_quantity_kg', '>=', (float) $filters['min_quantity_kg']);
        }

        if (isset($filters['max_quantity_kg']) && $filters['max_quantity_kg'] !== '' && $filters['max_quantity_kg'] !== null) {
            $query->where('available_quantity_kg', '<=', (float) $filters['max_quantity_kg']);
        }

        if (! empty($filters['only_available'])) {
            $query->where('available_quantity_kg', '>', 0)
                ->whereIn('status', [
                    HarvestListing::STATUS_AVAILABLE,
                    HarvestListing::STATUS_PARTIALLY_COMMITTED,
                ]);
        }

        if (! empty($filters['q'])) {
            $keyword = SqlLikeEscape::contains((string) $filters['q']);
            if ($keyword !== null) {
                $query->whereHas('cropSeason', function (Builder $q) use ($keyword) {
                    $q->where('crop_name', 'like', $keyword)
                        ->orWhere('variety', 'like', $keyword);
                });
            }
        }

        return $query->paginate($perPage);
    }

    /**
     * Find a single Admin-approved, publicly visible harvest listing for Buyer detail view.
     * Returns null if listing is pending, rejected, closed, cancelled, or belongs to a suspended Farmer.
     */
    public function findApprovedSupplyForBuyer(int $listingId): ?HarvestListing
    {
        return HarvestListing::query()
            ->publicVisible()
            ->with([
                'farmer.farmerProfile',
                'cropSeason.productionArea.commune.parent',
            ])
            ->where('id', $listingId)
            ->first();
    }

    /**
     * Province-level summary of Admin-approved harvest supplies matching the exact visibility scope
     * of GET /api/buyer/approved-supplies (for authenticated Buyer overview; NOT public /map, which
     * enforces Option B `is_public_map_consented = true` via PublicMapStatsService).
     * Strictly province-level; zero farmer contact or private GPS.
     *
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function getApprovedSupplyMapSummaryForBuyers(array $filters = []): array
    {
        $query = HarvestListing::query()
            ->publicVisible()
            ->with([
                'cropSeason.productionArea.commune.parent',
            ]);

        if (! empty($filters['province_code']) && $filters['province_code'] !== 'ALL') {
            $prov = (string) $filters['province_code'];
            $query->whereHas('cropSeason.productionArea.commune', fn (Builder $q) => $q->where('parent_code', $prov));
        }

        if (! empty($filters['category']) && $filters['category'] !== 'ALL') {
            $cat = (string) $filters['category'];
            $query->whereHas('cropSeason', fn (Builder $q) => $q->where('category', $cat));
        }

        if (! empty($filters['crop_id'])) {
            $cropId = (int) $filters['crop_id'];
            $query->whereHas('cropSeason', fn (Builder $q) => $q->where('crop_id', $cropId));
        }

        if (! empty($filters['harvest_month'])) {
            $monthStart = \Carbon\CarbonImmutable::createFromFormat('Y-m', (string) $filters['harvest_month'])->startOfMonth();
            $query->whereDate('expected_harvest_date', '>=', $monthStart->format('Y-m-d'))
                ->whereDate('expected_harvest_date', '<=', $monthStart->endOfMonth()->format('Y-m-d'));
        }

        if (! empty($filters['q'])) {
            $keyword = SqlLikeEscape::contains((string) $filters['q']);
            if ($keyword !== null) {
                $query->whereHas('cropSeason', function (Builder $q) use ($keyword) {
                    $q->where('crop_name', 'like', $keyword)
                        ->orWhere('variety', 'like', $keyword);
                });
            }
        }

        $listings = $query->get();

        $byProvince = [];
        $allFarmerIds = [];
        $totalListings = 0;
        $totalExpected = 0.0;
        $totalAvailable = 0.0;

        foreach ($listings as $listing) {
            $season = $listing->cropSeason;
            $province = $season?->productionArea?->commune?->parent;
            if (! $province) {
                continue;
            }

            $code = (string) $province->code;
            if (! isset($byProvince[$code])) {
                $byProvince[$code] = [
                    'province_code' => $code,
                    'province_name' => (string) $province->name,
                    'farmer_ids' => [],
                    'approved_listings_count' => 0,
                    'available_listings_count' => 0,
                    'published_expected_quantity_kg' => 0.0,
                    'published_available_quantity_kg' => 0.0,
                    'crops_map' => [],
                ];
            }

            $expected = (float) $listing->expected_quantity_kg;
            $available = (float) $listing->available_quantity_kg;
            $isOpenForProposal = in_array($listing->status, [
                HarvestListing::STATUS_AVAILABLE,
                HarvestListing::STATUS_PARTIALLY_COMMITTED,
            ], true) && $available > 0.0;

            $farmerId = (int) $listing->farmer_id;
            $byProvince[$code]['farmer_ids'][$farmerId] = true;
            $allFarmerIds[$farmerId] = true;

            $byProvince[$code]['approved_listings_count']++;
            if ($isOpenForProposal) {
                $byProvince[$code]['available_listings_count']++;
            }
            $byProvince[$code]['published_expected_quantity_kg'] += $expected;
            $byProvince[$code]['published_available_quantity_kg'] += $available;

            $cropName = trim((string) ($season?->crop_name ?? 'Nông sản'));
            $cropKey = mb_strtolower($cropName);
            if (! isset($byProvince[$code]['crops_map'][$cropKey])) {
                $byProvince[$code]['crops_map'][$cropKey] = [
                    'crop_name' => $cropName,
                    'category' => (string) ($season?->category ?? ''),
                    'listings_count' => 0,
                    'available_quantity_kg' => 0.0,
                ];
            }
            $byProvince[$code]['crops_map'][$cropKey]['listings_count']++;
            $byProvince[$code]['crops_map'][$cropKey]['available_quantity_kg'] += $available;

            $totalListings++;
            $totalExpected += $expected;
            $totalAvailable += $available;
        }

        ksort($byProvince);

        $provinces = array_values(array_map(function (array $item) {
            $crops = array_values($item['crops_map']);
            usort($crops, fn (array $a, array $b) => $b['available_quantity_kg'] <=> $a['available_quantity_kg']);
            $crops = array_map(fn (array $c) => [
                'crop_name' => $c['crop_name'],
                'category' => $c['category'],
                'listings_count' => $c['listings_count'],
                'available_quantity_kg' => number_format((float) $c['available_quantity_kg'], 2, '.', ''),
            ], $crops);

            return [
                'province_code' => $item['province_code'],
                'province_name' => $item['province_name'],
                'contributing_farmers_count' => count($item['farmer_ids']),
                'approved_listings_count' => $item['approved_listings_count'],
                'available_listings_count' => $item['available_listings_count'],
                'published_expected_quantity_kg' => number_format((float) $item['published_expected_quantity_kg'], 2, '.', ''),
                'published_available_quantity_kg' => number_format((float) $item['published_available_quantity_kg'], 2, '.', ''),
                'crops' => $crops,
            ];
        }, $byProvince));

        return [
            'data' => [
                'provinces' => $provinces,
                'summary' => [
                    'provinces_with_supply_count' => count($provinces),
                    'total_contributing_farmers_count' => count($allFarmerIds),
                    'total_approved_listings_count' => $totalListings,
                    'total_published_expected_quantity_kg' => number_format($totalExpected, 2, '.', ''),
                    'total_published_available_quantity_kg' => number_format($totalAvailable, 2, '.', ''),
                ],
            ],
            'meta' => [
                'scope' => 'SOUTHERN_VIETNAM_ONLY',
                'aggregation_level' => 'PROVINCE',
                'visibility' => 'BUYER_APPROVED_SUPPLIES_ONLY',
            ],
        ];
    }

    /**
     * Real-data dashboard overview strictly scoped to the authenticated Buyer.
     *
     * @return array<string, mixed>
     */
    public function getDashboardSummaryForBuyer(User $buyer): array
    {
        $proposalsBase = PurchaseProposal::query()->forBuyer($buyer->id);
        $agreementsBase = ProcurementAgreement::query()->forBuyer($buyer->id);

        $demandSummary = $this->summarizeCountsForBuyer($buyer);

        $proposalCounts = (clone $proposalsBase)
            ->selectRaw("
                COUNT(*) as total,
                SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END) as pending_count,
                SUM(CASE WHEN status = 'ACCEPTED' THEN 1 ELSE 0 END) as accepted_count,
                SUM(CASE WHEN status = 'REJECTED' THEN 1 ELSE 0 END) as rejected_count,
                SUM(CASE WHEN status = 'WITHDRAWN' THEN 1 ELSE 0 END) as withdrawn_count,
                SUM(CASE WHEN status = 'EXPIRED' THEN 1 ELSE 0 END) as expired_count
            ")
            ->first();

        $agreementCounts = (clone $agreementsBase)
            ->selectRaw("
                COUNT(*) as total,
                SUM(CASE WHEN status = 'PENDING_CONFIRMATION' THEN 1 ELSE 0 END) as pending_confirmation,
                SUM(CASE WHEN status = 'PENDING_CONFIRMATION' AND buyer_confirmed_at IS NULL THEN 1 ELSE 0 END) as waiting_my_confirm,
                SUM(CASE WHEN status = 'CONFIRMED' THEN 1 ELSE 0 END) as confirmed_count,
                SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END) as completed_count,
                SUM(CASE WHEN status = 'CANCELLED' THEN 1 ELSE 0 END) as cancelled_count,
                COALESCE(SUM(CASE WHEN status IN ('CONFIRMED', 'COMPLETED') THEN agreed_quantity_kg ELSE 0 END), 0) as committed_kg,
                COALESCE(SUM(CASE WHEN status = 'CONFIRMED' THEN agreed_quantity_kg ELSE 0 END), 0) as confirmed_only_kg,
                COALESCE(SUM(CASE WHEN status = 'COMPLETED' THEN agreed_quantity_kg ELSE 0 END), 0) as completed_only_kg,
                COALESCE(SUM(CASE WHEN status = 'PENDING_CONFIRMATION' THEN agreed_quantity_kg ELSE 0 END), 0) as reserved_kg
            ")
            ->first();

        $recentProposals = (clone $proposalsBase)
            ->with(PurchaseProposalService::DETAIL_RELATIONS)
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(5)
            ->get();

        $recentAgreements = (clone $agreementsBase)
            ->with(ProcurementAgreementService::DETAIL_RELATIONS)
            ->orderByDesc('updated_at')
            ->orderByDesc('id')
            ->limit(5)
            ->get();

        $savedListingIds = Schema::hasTable('buyer_saved_listings')
            ? BuyerSavedListing::query()
                ->forBuyer($buyer->id)
                ->pluck('harvest_listing_id')
                ->map(fn ($id) => (int) $id)
                ->all()
            : [];

        $featuredSupplies = HarvestListing::query()
            ->publicVisible()
            ->where('available_quantity_kg', '>', 0)
            ->whereIn('status', [
                HarvestListing::STATUS_AVAILABLE,
                HarvestListing::STATUS_PARTIALLY_COMMITTED,
            ])
            ->with([
                'farmer.farmerProfile',
                'cropSeason.productionArea.commune.parent',
            ])
            ->orderBy('expected_harvest_date', 'asc')
            ->orderByDesc('id')
            ->limit(4)
            ->get();

        $todayStr = CarbonImmutable::today()->format('Y-m-d');
        $in7DaysStr = CarbonImmutable::today()->addDays(7)->format('Y-m-d');

        $upcomingPickups = (clone $agreementsBase)
            ->whereIn('status', [
                ProcurementAgreement::STATUS_CONFIRMED,
                ProcurementAgreement::STATUS_PENDING_CONFIRMATION,
            ])
            ->whereNotNull('agreed_pickup_date')
            ->whereDate('agreed_pickup_date', '>=', $todayStr)
            ->with(ProcurementAgreementService::DETAIL_RELATIONS)
            ->orderBy('agreed_pickup_date', 'asc')
            ->orderByDesc('id')
            ->limit(4)
            ->get();

        $upcomingPickups7dCount = (clone $agreementsBase)
            ->whereIn('status', [
                ProcurementAgreement::STATUS_CONFIRMED,
                ProcurementAgreement::STATUS_PENDING_CONFIRMATION,
            ])
            ->whereNotNull('agreed_pickup_date')
            ->whereDate('agreed_pickup_date', '>=', $todayStr)
            ->whereDate('agreed_pickup_date', '<=', $in7DaysStr)
            ->count();

        $pendingConf = (int) ($agreementCounts->pending_confirmation ?? 0);
        $confirmed = (int) ($agreementCounts->confirmed_count ?? 0);
        $proposalsTotal = (int) ($proposalCounts->total ?? 0);
        $agreementsTotal = (int) ($agreementCounts->total ?? 0);

        return [
            'demands' => $demandSummary,
            'proposals' => [
                'total' => $proposalsTotal,
                'pending' => (int) ($proposalCounts->pending_count ?? 0),
                'accepted' => (int) ($proposalCounts->accepted_count ?? 0),
                'rejected' => (int) ($proposalCounts->rejected_count ?? 0),
                'withdrawn' => (int) ($proposalCounts->withdrawn_count ?? 0),
                'expired' => (int) ($proposalCounts->expired_count ?? 0),
            ],
            'agreements' => [
                'total' => $agreementsTotal,
                'pending_confirmation' => $pendingConf,
                'confirmed' => $confirmed,
                'completed' => (int) ($agreementCounts->completed_count ?? 0),
                'cancelled' => (int) ($agreementCounts->cancelled_count ?? 0),
                'active_count' => $pendingConf + $confirmed,
                'total_committed_quantity_kg' => number_format((float) ($agreementCounts->committed_kg ?? 0), 2, '.', ''),
                'confirmed_committed_quantity_kg' => number_format((float) ($agreementCounts->confirmed_only_kg ?? 0), 2, '.', ''),
                'completed_quantity_kg' => number_format((float) ($agreementCounts->completed_only_kg ?? 0), 2, '.', ''),
                'total_reserved_quantity_kg' => number_format((float) ($agreementCounts->reserved_kg ?? 0), 2, '.', ''),
            ],
            'saved_listings_count' => count($savedListingIds),
            'saved_listing_ids' => $savedListingIds,
            'action_required' => [
                'pending_proposals' => (int) ($proposalCounts->pending_count ?? 0),
                'agreements_waiting_my_confirm' => (int) ($agreementCounts->waiting_my_confirm ?? 0),
                'upcoming_pickups_7d' => $upcomingPickups7dCount,
            ],
            'has_activity' => ($demandSummary['total'] + $proposalsTotal + $agreementsTotal) > 0,
            'featured_supplies' => $featuredSupplies,
            'upcoming_pickups' => $upcomingPickups,
            'recent_proposals' => $recentProposals,
            'recent_agreements' => $recentAgreements,
        ];
    }

    /**
     * Create a new buyer demand; strictly defaults to OPEN business status and PENDING moderation.
     *
     * @param  array<string, mixed>  $validated
     */
    public function createForBuyer(User $buyer, array $validated): BuyerDemand
    {
        $payload = $this->normalizeDemandPayload($validated);

        $demand = DB::transaction(function () use ($buyer, $payload) {
            $demand = new BuyerDemand($payload);
            $demand->buyer_id = $buyer->id;
            $demand->code = $this->generateUniqueCode();
            $demand->status = BuyerDemand::STATUS_OPEN;
            $demand->moderation_status = BuyerDemand::MODERATION_PENDING;
            $demand->published_at = null;
            $demand->save();

            return $demand;
        }, 3);

        return $demand->load(['crop.category', 'province', 'commune.parent', 'buyer.buyerProfile']);
    }

    /**
     * Update an existing buyer demand. Substantive edits on APPROVED/REJECTED demands reset
     * moderation back to PENDING so Admin reviews changes before public visibility.
     *
     * @param  array<string, mixed>  $validated
     */
    public function updateForBuyer(BuyerDemand $demand, array $validated): BuyerDemand
    {
        if ($demand->moderation_status === BuyerDemand::MODERATION_HIDDEN) {
            throw new InvalidArgumentException(
                'Nhu cầu đang bị Quản trị viên tạm ẩn, không thể tự chỉnh sửa để công bố lại.'
            );
        }

        if (in_array($demand->status, [
            BuyerDemand::STATUS_CANCELLED,
            BuyerDemand::STATUS_FULFILLED,
        ], true)) {
            throw new InvalidArgumentException(
                'Nhu cầu thu mua đã kết thúc hoặc đã hủy, không thể chỉnh sửa hoặc mở lại.'
            );
        }

        $payload = $this->normalizeDemandPayload($validated, $demand);
        $substantiveEdited = false;

        foreach (self::SUBSTANTIVE_FIELDS as $field) {
            if (! array_key_exists($field, $payload)) {
                continue;
            }

            $incoming = $this->normalizeFieldForComparison($payload[$field], $field);
            $current = $this->normalizeFieldForComparison($demand->getAttribute($field), $field);
            if ($incoming !== $current) {
                $substantiveEdited = true;
                break;
            }
        }

        $resultingStatus = (string) ($payload['status'] ?? $demand->status);
        $wasClosed = $demand->status === BuyerDemand::STATUS_CLOSED;

        DB::transaction(function () use ($demand, $payload, $substantiveEdited, $resultingStatus, $wasClosed) {
            $demand->fill($payload);

            // Only reset moderation_status back to PENDING when the demand will be OPEN
            // and substantive fields changed (never re-queue CLOSED/CANCELLED/FULFILLED demands).
            $shouldResetModeration = $substantiveEdited
                && $resultingStatus === BuyerDemand::STATUS_OPEN
                && ! ($wasClosed && $resultingStatus === BuyerDemand::STATUS_CLOSED)
                && in_array($demand->moderation_status, [
                    BuyerDemand::MODERATION_APPROVED,
                    BuyerDemand::MODERATION_REJECTED,
                ], true);

            if ($shouldResetModeration) {
                $demand->moderation_status = BuyerDemand::MODERATION_PENDING;
                $demand->moderated_by = null;
                $demand->moderated_at = null;
                $demand->moderation_note = null;
                $demand->published_at = null;
            }

            $demand->save();
        }, 3);

        return $demand->fresh(['crop.category', 'province', 'commune.parent', 'buyer.buyerProfile']);
    }

    /**
     * Delete only unapproved (PENDING/REJECTED) or CANCELLED demands; otherwise require closing/cancelling.
     */
    public function deleteForBuyer(BuyerDemand $demand): void
    {
        $deletableModeration = in_array($demand->moderation_status, [
            BuyerDemand::MODERATION_PENDING,
            BuyerDemand::MODERATION_REJECTED,
        ], true);

        if (! $deletableModeration && $demand->status !== BuyerDemand::STATUS_CANCELLED) {
            throw new InvalidArgumentException(
                'Nhu cầu đã duyệt công bố cần được chuyển trạng thái sang CANCELLED trước khi xóa.'
            );
        }

        DB::transaction(function () use ($demand) {
            $demand->delete();
        }, 3);
    }

    /**
     * Normalize strings, hydrate crop defaults, and resolve parent province if only commune_code was given.
     *
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    private function normalizeDemandPayload(array $data, ?BuyerDemand $existing = null): array
    {
        if (array_key_exists('required_quantity_kg', $data) && $data['required_quantity_kg'] !== null) {
            $data['required_quantity_kg'] = number_format((float) $data['required_quantity_kg'], 2, '.', '');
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

        $effectiveCommune = array_key_exists('commune_code', $data)
            ? $data['commune_code']
            : $existing?->commune_code;

        if (
            ! empty($effectiveCommune)
            && ! array_key_exists('province_code', $data)
            && (! $existing || array_key_exists('commune_code', $data))
        ) {
            $commune = AdministrativeUnit::where('code', $effectiveCommune)->first();
            if ($commune && $commune->parent_code) {
                $data['province_code'] = $commune->parent_code;
            }
        }

        foreach (['title', 'crop_name', 'variety', 'category', 'reference_price', 'quality_requirements', 'notes'] as $textField) {
            if (isset($data[$textField])) {
                $data[$textField] = trim((string) $data[$textField]);
            }
        }

        return $data;
    }

    private function normalizeFieldForComparison(mixed $value, string $field): string
    {
        if ($value instanceof CarbonInterface) {
            return $value->format('Y-m-d');
        }

        if ($value === null) {
            return '';
        }

        if ($field === 'required_quantity_kg') {
            return number_format((float) $value, 2, '.', '');
        }

        return trim((string) $value);
    }

    private function generateUniqueCode(): string
    {
        do {
            $code = 'BD-' . now()->format('Y') . '-' . strtoupper(Str::random(6));
        } while (BuyerDemand::where('code', $code)->exists());

        return $code;
    }
}
