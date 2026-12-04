<?php

namespace App\Services;

use App\Models\CropSeason;
use App\Models\HarvestListing;
use App\Models\ProcurementAgreement;
use App\Models\PurchaseProposal;
use App\Models\User;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use InvalidArgumentException;

class FarmerHarvestListingService
{
    /** @var array<int, string> */
    private const SUBSTANTIVE_FIELDS = [
        'crop_season_id',
        'expected_quantity_kg',
        'expected_harvest_date',
        'harvest_window_days',
        'packaging_spec',
        'reference_price',
    ];

    /**
     * Business statuses that are terminal / no longer actionable for pending moderation counts.
     *
     * @var array<int, string>
     */
    public const TERMINAL_STATUSES = [
        HarvestListing::STATUS_CANCELLED,
        HarvestListing::STATUS_CLOSED,
    ];

    /** @var array<int, string> */
    private const DETAIL_RELATIONS = [
        'cropSeason.productionArea.commune.parent',
        'moderationLogs',
    ];

    /**
     * List harvest listings belonging strictly to the authenticated Farmer.
     * When filtering moderation_status = PENDING without an explicit terminal status,
     * CANCELLED and CLOSED listings are excluded by default so the pending queue matches
     * Admin moderation and Farmer KPI counts. Full history remains queryable via ALL or status=CANCELLED/CLOSED.
     *
     * @param  array{moderation_status?: string|null, status?: string|null, crop_season_id?: int|null, include_terminal?: bool}  $filters
     */
    public function listForFarmer(User $farmer, array $filters = [], int $perPage = 15): LengthAwarePaginator
    {
        $query = HarvestListing::query()
            ->forFarmer($farmer->id)
            ->with(self::DETAIL_RELATIONS)
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        $moderationStatus = ! empty($filters['moderation_status']) && $filters['moderation_status'] !== 'ALL'
            ? (string) $filters['moderation_status']
            : null;
        $businessStatus = ! empty($filters['status']) && $filters['status'] !== 'ALL'
            ? (string) $filters['status']
            : null;
        $includeTerminal = (bool) ($filters['include_terminal'] ?? false);

        if ($moderationStatus !== null) {
            $query->where('moderation_status', $moderationStatus);

            if (
                $moderationStatus === HarvestListing::MODERATION_PENDING
                && $businessStatus === null
                && ! $includeTerminal
            ) {
                $query->whereNotIn('status', self::TERMINAL_STATUSES);
            }
        }

        if ($businessStatus !== null) {
            $query->where('status', $businessStatus);
        }

        if (! empty($filters['crop_season_id'])) {
            $query->where('crop_season_id', (int) $filters['crop_season_id']);
        }

        return $query->paginate($perPage);
    }

    /**
     * Summarize Farmer harvest listing counts with unified actionable rules:
     * CANCELLED and CLOSED listings are excluded from pending (actionable) and active approved counts,
     * while total & terminal counts keep full historical visibility.
     *
     * @return array<string, int>
     */
    public function summarizeCountsForFarmer(User $farmer): array
    {
        $stats = HarvestListing::query()
            ->forFarmer($farmer->id)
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
     * Load full detail relations for a Farmer-owned harvest listing.
     */
    public function loadDetails(HarvestListing $listing): HarvestListing
    {
        return $listing->load(self::DETAIL_RELATIONS);
    }

    /**
     * Create a new harvest listing from an owned, active crop season.
     * Always defaults to status = AVAILABLE, moderation_status = PENDING, published_at = NULL.
     * Serializes against the locked CropSeason row to prevent race-condition duplicate listings.
     *
     * @param  array<string, mixed>  $validated
     * @return array{
     *   listing: HarvestListing,
     *   season_supply_summary: array<string, mixed>,
     *   advisory_warnings: array<int, string>
     * }
     */
    public function createForFarmer(User $farmer, array $validated): array
    {
        $seasonId = (int) $validated['crop_season_id'];
        $publicStatsConsent = array_key_exists('public_stats_consent', $validated)
            ? (bool) $validated['public_stats_consent']
            : null;
        $payload = $this->normalizePayload($validated, isCreate: true);

        return DB::transaction(function () use ($farmer, $seasonId, $payload, $publicStatsConsent) {
            /** @var CropSeason $season */
            $season = CropSeason::with('productionArea')
                ->where('id', $seasonId)
                ->lockForUpdate()
                ->first();

            if (! $season) {
                throw new ModelNotFoundException('Không tìm thấy mùa vụ canh tác yêu cầu.');
            }

            $this->assertEligibleSeasonForFarmer($season, $farmer);

            $this->assertNoExactDuplicatePendingListing(
                seasonId: $season->id,
                expectedHarvestDate: $payload['expected_harvest_date'],
                expectedQuantityKg: $payload['expected_quantity_kg'],
                packagingSpec: $payload['packaging_spec']
            );

            $listing = new HarvestListing();
            $listing->code = $this->generateUniqueCode();
            $listing->trace_code = $this->generateUniqueTraceCode();
            $listing->crop_season_id = $season->id;
            $listing->farmer_id = $farmer->id;
            $listing->expected_quantity_kg = $payload['expected_quantity_kg'];
            $listing->committed_quantity_kg = '0.00';
            $listing->reserved_quantity_kg = '0.00';
            $listing->expected_harvest_date = $payload['expected_harvest_date'];
            $listing->harvest_window_days = $payload['harvest_window_days'];
            $listing->packaging_spec = $payload['packaging_spec'];
            $listing->reference_price = $payload['reference_price'];
            $listing->status = HarvestListing::STATUS_AVAILABLE;
            $listing->moderation_status = HarvestListing::MODERATION_PENDING;
            $listing->moderated_by = null;
            $listing->moderated_at = null;
            $listing->moderation_note = null;
            $listing->published_at = null;
            // Independent listing-level public map consent (never mutates production_areas/crop_seasons.is_stats_public)
            $listing->is_public_map_consented = $publicStatsConsent === true;
            $listing->save();

            // Refresh so MySQL STORED GENERATED column available_quantity_kg is hydrated
            $fresh = $listing->fresh(self::DETAIL_RELATIONS);
            $summary = $this->buildSeasonSupplySummary($season, $fresh);

            return [
                'listing' => $fresh,
                'season_supply_summary' => $summary['summary'],
                'advisory_warnings' => $summary['warnings'],
            ];
        }, 3);
    }

    /**
     * Update an owned harvest listing with row-level locking against concurrent commitments/reserves.
     * Substantive edits on APPROVED or REJECTED listings reset moderation to PENDING (published_at = NULL)
     * while permanently preserving moderation_logs history.
     *
     * @param  array<string, mixed>  $validated
     * @return array{
     *   listing: HarvestListing,
     *   remoderation_triggered: bool,
     *   season_supply_summary: array<string, mixed>,
     *   advisory_warnings: array<int, string>
     * }
     */
    public function updateForFarmer(HarvestListing $listing, User $farmer, array $validated): array
    {
        $publicStatsConsent = array_key_exists('public_stats_consent', $validated)
            ? (bool) $validated['public_stats_consent']
            : null;
        $payload = $this->normalizePayload($validated, isCreate: false);

        return DB::transaction(function () use ($listing, $farmer, $payload, $publicStatsConsent) {
            /** @var HarvestListing $locked */
            $locked = HarvestListing::where('id', $listing->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (! $locked->belongsToFarmer($farmer)) {
                throw new AuthorizationException('Bạn chỉ có quyền chỉnh sửa tin nguồn cung của chính mình.');
            }

            if (in_array($locked->moderation_status, [
                HarvestListing::MODERATION_HIDDEN,
                HarvestListing::MODERATION_FLAGGED,
            ], true)) {
                throw new InvalidArgumentException(
                    'Tin nguồn cung đang bị Quản trị viên tạm ẩn hoặc gắn cờ, không thể tự chỉnh sửa để công bố lại.'
                );
            }

            if (in_array($locked->status, [
                HarvestListing::STATUS_CLOSED,
                HarvestListing::STATUS_CANCELLED,
            ], true)) {
                throw new InvalidArgumentException(
                    'Tin nguồn cung đã đóng hoặc đã hủy, không thể chỉnh sửa.'
                );
            }

            $committed = (float) $locked->committed_quantity_kg;
            $reserved = (float) $locked->reserved_quantity_kg;
            $lockedFloor = $committed + $reserved;

            if (array_key_exists('expected_quantity_kg', $payload)) {
                $incomingQty = (float) $payload['expected_quantity_kg'];
                if ($incomingQty + 1e-9 < $lockedFloor) {
                    $floorFormatted = number_format($lockedFloor, 2, '.', '');
                    throw new InvalidArgumentException(
                        "Khối lượng dự kiến cung ứng không được nhỏ hơn tổng khối lượng đã cam kết và giữ chỗ ({$floorFormatted} kg)."
                    );
                }
            }

            $targetSeasonId = array_key_exists('crop_season_id', $payload)
                ? (int) $payload['crop_season_id']
                : (int) $locked->crop_season_id;

            if ($targetSeasonId !== (int) $locked->crop_season_id && $lockedFloor > 0.0) {
                throw new InvalidArgumentException(
                    'Không thể thay đổi mùa vụ liên kết khi tin nguồn cung đã có khối lượng cam kết hoặc giữ chỗ.'
                );
            }

            /** @var CropSeason $targetSeason */
            $targetSeason = CropSeason::with('productionArea')
                ->where('id', $targetSeasonId)
                ->lockForUpdate()
                ->first();

            if (! $targetSeason) {
                throw new ModelNotFoundException('Không tìm thấy mùa vụ canh tác yêu cầu.');
            }

            $this->assertEligibleSeasonForFarmer($targetSeason, $farmer);

            // Independent listing-level consent update (never alters production_areas or crop_seasons.is_stats_public)
            if ($publicStatsConsent !== null) {
                $locked->is_public_map_consented = $publicStatsConsent;
            }

            $substantiveEdited = false;
            foreach (self::SUBSTANTIVE_FIELDS as $field) {
                if (! array_key_exists($field, $payload)) {
                    continue;
                }
                $incoming = $this->normalizeForCompare($payload[$field], $field);
                $current = $this->normalizeForCompare($locked->getAttribute($field), $field);
                if ($incoming !== $current) {
                    $substantiveEdited = true;
                    break;
                }
            }

            $effectiveDate = $payload['expected_harvest_date'] ?? $locked->expected_harvest_date?->format('Y-m-d');
            $effectiveQty = $payload['expected_quantity_kg'] ?? number_format((float) $locked->expected_quantity_kg, 2, '.', '');
            $effectiveSpec = $payload['packaging_spec'] ?? $locked->packaging_spec;

            $willBePending = $locked->moderation_status === HarvestListing::MODERATION_PENDING
                || ($substantiveEdited && in_array($locked->moderation_status, [
                    HarvestListing::MODERATION_APPROVED,
                    HarvestListing::MODERATION_REJECTED,
                ], true));

            if ($willBePending && $effectiveDate !== null) {
                $this->assertNoExactDuplicatePendingListing(
                    seasonId: $targetSeason->id,
                    expectedHarvestDate: $effectiveDate,
                    expectedQuantityKg: $effectiveQty,
                    packagingSpec: $effectiveSpec,
                    ignoreListingId: $locked->id
                );
            }

            foreach (self::SUBSTANTIVE_FIELDS as $field) {
                if (array_key_exists($field, $payload)) {
                    $locked->setAttribute($field, $payload[$field]);
                }
            }

            $remoderationTriggered = false;
            if ($substantiveEdited && in_array($locked->moderation_status, [
                HarvestListing::MODERATION_APPROVED,
                HarvestListing::MODERATION_REJECTED,
            ], true)) {
                $locked->moderation_status = HarvestListing::MODERATION_PENDING;
                $locked->moderated_by = null;
                $locked->moderated_at = null;
                $locked->moderation_note = null;
                $locked->published_at = null;
                $remoderationTriggered = true;
            }

            $locked->save();

            $fresh = $locked->fresh(self::DETAIL_RELATIONS);
            $summary = $this->buildSeasonSupplySummary($targetSeason, $fresh);

            return [
                'listing' => $fresh,
                'remoderation_triggered' => $remoderationTriggered,
                'season_supply_summary' => $summary['summary'],
                'advisory_warnings' => $summary['warnings'],
            ];
        }, 3);
    }

    /**
     * Close (CLOSED) or Cancel (CANCELLED) a Farmer-owned harvest listing under row-level lock.
     * Blocks CANCELLED whenever committed or reserved quantities exist.
     */
    public function updateStatusForFarmer(HarvestListing $listing, User $farmer, string $targetStatus): HarvestListing
    {
        if (! in_array($targetStatus, [HarvestListing::STATUS_CLOSED, HarvestListing::STATUS_CANCELLED], true)) {
            throw new InvalidArgumentException('Trạng thái chuyển đổi không hợp lệ.');
        }

        return DB::transaction(function () use ($listing, $farmer, $targetStatus) {
            /** @var HarvestListing $locked */
            $locked = HarvestListing::where('id', $listing->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (! $locked->belongsToFarmer($farmer)) {
                throw new AuthorizationException('Bạn chỉ có quyền cập nhật trạng thái tin nguồn cung của chính mình.');
            }

            if (in_array($locked->status, [
                HarvestListing::STATUS_CLOSED,
                HarvestListing::STATUS_CANCELLED,
            ], true)) {
                throw new InvalidArgumentException(
                    'Tin nguồn cung đã ở trạng thái kết thúc (CLOSED hoặc CANCELLED), không thể chuyển tiếp.'
                );
            }

            $committed = (float) $locked->committed_quantity_kg;
            $reserved = (float) $locked->reserved_quantity_kg;

            // BR-053a (PO-003): Block closing or cancelling while an actual PENDING_CONFIRMATION agreement exists
            $hasPendingAgreement = ProcurementAgreement::where('listing_id', $locked->id)
                ->where('status', ProcurementAgreement::STATUS_PENDING_CONFIRMATION)
                ->exists();

            if ($hasPendingAgreement) {
                throw new InvalidArgumentException(
                    'Không thể đóng hoặc hủy tin nguồn cung khi đang có thỏa thuận thu mua chờ hai bên xác nhận. Vui lòng hoàn tất xác nhận hoặc hủy thỏa thuận trước.'
                );
            }

            if ($targetStatus === HarvestListing::STATUS_CANCELLED && ($committed > 0.0 || $reserved > 0.0)) {
                throw new InvalidArgumentException(
                    'Không thể hủy tin nguồn cung đã có khối lượng cam kết hoặc giữ chỗ. Bạn có thể chọn đóng tin (CLOSED) để ngừng tiếp nhận đề nghị mới.'
                );
            }

            $locked->status = $targetStatus;
            $locked->save();

            // BR-043a: Permanently expire remaining PENDING proposals once listing is CLOSED or CANCELLED
            $now = now();
            $expireMessage = $targetStatus === HarvestListing::STATUS_CLOSED
                ? 'Tin nguồn cung đã được nhà vườn đóng tiếp nhận.'
                : 'Tin nguồn cung đã được nhà vườn hủy bỏ.';

            PurchaseProposal::where('listing_id', $locked->id)
                ->where('status', PurchaseProposal::STATUS_PENDING)
                ->lockForUpdate()
                ->update([
                    'status' => PurchaseProposal::STATUS_EXPIRED,
                    'expired_reason' => $expireMessage,
                    'responded_at' => $now,
                    'updated_at' => $now,
                ]);

            return $locked->fresh(self::DETAIL_RELATIONS);
        }, 3);
    }

    /**
     * Verify the crop season belongs to the Farmer and both area and season are eligible.
     */
    private function assertEligibleSeasonForFarmer(CropSeason $season, User $farmer): void
    {
        $area = $season->productionArea;
        if (! $area || (int) $area->farmer_id !== (int) $farmer->id) {
            throw new AuthorizationException('Bạn chỉ có quyền đăng nguồn cung từ mùa vụ thuộc vùng trồng của mình.');
        }

        if ($area->status !== 'ACTIVE') {
            throw new InvalidArgumentException('Vùng trồng của mùa vụ này hiện không hoạt động (ACTIVE), không thể đăng nguồn cung.');
        }

        if (in_array($season->status, [
            CropSeason::STATUS_CANCELLED,
            CropSeason::STATUS_COMPLETED,
        ], true)) {
            throw new InvalidArgumentException('Chỉ có thể đăng nguồn cung từ mùa vụ đang lập kế hoạch, đang canh tác hoặc đang thu hoạch.');
        }
    }

    /**
     * Reject exact duplicate PENDING listing on the same season, date, quantity, and packaging spec.
     */
    private function assertNoExactDuplicatePendingListing(
        int $seasonId,
        string $expectedHarvestDate,
        string $expectedQuantityKg,
        string $packagingSpec,
        ?int $ignoreListingId = null
    ): void {
        $query = HarvestListing::query()
            ->where('crop_season_id', $seasonId)
            ->where('moderation_status', HarvestListing::MODERATION_PENDING)
            ->whereNotIn('status', [HarvestListing::STATUS_CLOSED, HarvestListing::STATUS_CANCELLED])
            ->whereDate('expected_harvest_date', $expectedHarvestDate)
            ->where('expected_quantity_kg', $expectedQuantityKg)
            ->where('packaging_spec', $packagingSpec);

        if ($ignoreListingId !== null) {
            $query->where('id', '!=', $ignoreListingId);
        }

        if ($query->exists()) {
            throw new InvalidArgumentException(
                'Đã tồn tại tin nguồn cung chờ duyệt giống hệt cho mùa vụ, ngày thu hoạch và khối lượng này.'
            );
        }
    }

    /**
     * Compute separated season vs listed supply summary and non-blocking duplicate/over-supply warnings.
     * Strictly NEVER adds crop_seasons.expected_yield_kg and harvest_listings.expected_quantity_kg together.
     *
     * @return array{summary: array<string, mixed>, warnings: array<int, string>}
     */
    private function buildSeasonSupplySummary(CropSeason $season, HarvestListing $currentListing): array
    {
        $activeListings = HarvestListing::query()
            ->where('crop_season_id', $season->id)
            ->whereNotIn('status', [HarvestListing::STATUS_CANCELLED, HarvestListing::STATUS_CLOSED])
            ->get(['id', 'code', 'expected_quantity_kg', 'expected_harvest_date', 'harvest_window_days']);

        $totalListedKg = (float) $activeListings->sum(fn (HarvestListing $l) => (float) $l->expected_quantity_kg);
        $seasonExpectedYield = $season->expected_yield_kg !== null ? (float) $season->expected_yield_kg : null;

        $exceedsSeasonYield = $seasonExpectedYield !== null && $totalListedKg > $seasonExpectedYield + 1e-6;

        $hasOverlap = false;
        $currentDate = $currentListing->expected_harvest_date
            ? CarbonImmutable::parse($currentListing->expected_harvest_date)
            : null;
        $currentWindow = (int) $currentListing->harvest_window_days;

        if ($currentDate !== null) {
            $curStart = $currentDate->subDays($currentWindow);
            $curEnd = $currentDate->addDays($currentWindow);

            foreach ($activeListings as $other) {
                if ($other->id === $currentListing->id || ! $other->expected_harvest_date) {
                    continue;
                }
                $otherDate = CarbonImmutable::parse($other->expected_harvest_date);
                $otherWindow = (int) $other->harvest_window_days;
                $otherStart = $otherDate->subDays($otherWindow);
                $otherEnd = $otherDate->addDays($otherWindow);

                if ($curStart->lte($otherEnd) && $otherStart->lte($curEnd)) {
                    $hasOverlap = true;
                    break;
                }
            }
        }

        $warnings = [];
        if ($exceedsSeasonYield) {
            $listedStr = number_format($totalListedKg, 2, '.', '');
            $yieldStr = number_format($seasonExpectedYield, 2, '.', '');
            $warnings[] = "Lưu ý: Tổng khối lượng dự kiến cung ứng của các tin đang mở trong mùa vụ này ({$listedStr} kg) đang vượt sản lượng dự kiến cả mùa vụ ({$yieldStr} kg). Vui lòng kiểm tra để tránh đăng trùng sản lượng.";
        }

        if ($hasOverlap) {
            $warnings[] = 'Lưu ý: Mùa vụ này đã có tin nguồn cung khác trùng khoảng ngày thu hoạch dự kiến. Hãy đảm bảo đây là đợt thu hoạch riêng biệt để tránh đăng trùng khối lượng.';
        }

        return [
            'summary' => [
                'crop_season_id' => $season->id,
                'season_expected_yield_kg' => $seasonExpectedYield !== null
                    ? number_format($seasonExpectedYield, 2, '.', '')
                    : null,
                'active_listings_count' => $activeListings->count(),
                'total_active_listed_quantity_kg' => number_format($totalListedKg, 2, '.', ''),
                'exceeds_season_expected_yield' => $exceedsSeasonYield,
                'has_overlapping_harvest_window' => $hasOverlap,
                'accounting_note' => 'Khối lượng dự kiến cung ứng của tin nguồn cung và sản lượng ước tính toàn mùa vụ là hai chỉ số tách biệt, không cộng gộp và không mặc định là hàng đã thu hoạch trong kho.',
            ],
            'warnings' => $warnings,
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    private function normalizePayload(array $data, bool $isCreate): array
    {
        $normalized = [];

        if (array_key_exists('crop_season_id', $data)) {
            $normalized['crop_season_id'] = (int) $data['crop_season_id'];
        }

        if (array_key_exists('expected_quantity_kg', $data)) {
            $normalized['expected_quantity_kg'] = number_format((float) $data['expected_quantity_kg'], 2, '.', '');
        }

        if (array_key_exists('expected_harvest_date', $data)) {
            $normalized['expected_harvest_date'] = trim((string) $data['expected_harvest_date']);
        }

        if (array_key_exists('harvest_window_days', $data)) {
            $normalized['harvest_window_days'] = $data['harvest_window_days'] !== null
                ? (int) $data['harvest_window_days']
                : 5;
        } elseif ($isCreate) {
            $normalized['harvest_window_days'] = 5;
        }

        if (array_key_exists('packaging_spec', $data)) {
            $normalized['packaging_spec'] = trim((string) $data['packaging_spec']);
        }

        if (array_key_exists('reference_price', $data)) {
            $trimmed = $data['reference_price'] !== null ? trim((string) $data['reference_price']) : '';
            $normalized['reference_price'] = $trimmed !== '' ? $trimmed : null;
        } elseif ($isCreate) {
            $normalized['reference_price'] = null;
        }

        return $normalized;
    }

    private function normalizeForCompare(mixed $value, string $field): string
    {
        if ($value instanceof CarbonInterface) {
            return $value->format('Y-m-d');
        }

        if ($value === null) {
            return '';
        }

        if ($field === 'expected_quantity_kg') {
            return number_format((float) $value, 2, '.', '');
        }

        return trim((string) $value);
    }

    private function generateUniqueCode(): string
    {
        do {
            $code = 'HL-' . now()->format('Y') . '-' . strtoupper(Str::random(6));
        } while (HarvestListing::where('code', $code)->exists());

        return $code;
    }

    private function generateUniqueTraceCode(): string
    {
        do {
            $traceCode = 'MKG_TR_' . strtoupper(Str::random(20));
        } while (HarvestListing::where('trace_code', $traceCode)->exists());

        return $traceCode;
    }
}
