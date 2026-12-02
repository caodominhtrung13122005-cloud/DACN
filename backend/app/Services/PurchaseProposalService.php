<?php

namespace App\Services;

use App\Exceptions\StateConflictException;
use App\Models\CropSeason;
use App\Models\HarvestListing;
use App\Models\ProcurementAgreement;
use App\Models\PurchaseProposal;
use App\Models\User;
use DomainException;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use InvalidArgumentException;

class PurchaseProposalService
{
    /** @var array<int, string> */
    public const DETAIL_RELATIONS = [
        'listing.cropSeason.productionArea.commune.parent',
        'farmer.farmerProfile',
        'buyer.buyerProfile',
        'agreement',
    ];

    /**
     * List proposals submitted by the authenticated Buyer.
     *
     * @param  array{status?: string|null, listing_id?: int|null}  $filters
     */
    public function listForBuyer(User $buyer, array $filters = [], int $perPage = 15): LengthAwarePaginator
    {
        $query = PurchaseProposal::query()
            ->forBuyer($buyer->id)
            ->with(self::DETAIL_RELATIONS)
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        $this->applyCommonFilters($query, $filters);

        return $query->paginate($perPage);
    }

    /**
     * List proposals received on listings owned by the authenticated Farmer.
     *
     * @param  array{status?: string|null, listing_id?: int|null}  $filters
     */
    public function listForFarmer(User $farmer, array $filters = [], int $perPage = 15): LengthAwarePaginator
    {
        $query = PurchaseProposal::query()
            ->forFarmer($farmer->id)
            ->with(self::DETAIL_RELATIONS)
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        $this->applyCommonFilters($query, $filters);

        return $query->paginate($perPage);
    }

    public function loadDetails(PurchaseProposal $proposal): PurchaseProposal
    {
        return $proposal->load(self::DETAIL_RELATIONS);
    }

    /**
     * Buyer submits a new PENDING purchase proposal on an APPROVED, open harvest listing.
     * Does NOT hold soft-reserve (reserved_quantity_kg unchanged until Farmer accepts).
     *
     * @param  array<string, mixed>  $validated
     */
    public function createForBuyer(User $buyer, array $validated): PurchaseProposal
    {
        if (! $buyer->isBuyer() || ! $buyer->isActive()) {
            throw new AuthorizationException('Chỉ tài khoản Thương nhân đang hoạt động mới được gửi đề nghị thu mua.');
        }

        $listingId = (int) $validated['listing_id'];
        $proposedCenti = $this->toCenti($validated['proposed_quantity_kg']);
        if ($proposedCenti <= 0) {
            throw new InvalidArgumentException('Khối lượng đề nghị thu mua phải lớn hơn 0 kg.');
        }

        $proposedPrice = trim((string) $validated['proposed_price']);
        $pickupDate = trim((string) $validated['pickup_date']);
        $pickupMethod = (string) $validated['pickup_method'];
        $note = isset($validated['note']) && trim((string) $validated['note']) !== ''
            ? trim((string) $validated['note'])
            : null;

        return DB::transaction(function () use (
            $buyer,
            $listingId,
            $proposedCenti,
            $proposedPrice,
            $pickupDate,
            $pickupMethod,
            $note
        ) {
            /** @var HarvestListing|null $listing */
            $listing = HarvestListing::with(['farmer', 'cropSeason.productionArea'])
                ->where('id', $listingId)
                ->lockForUpdate()
                ->first();

            if (! $listing) {
                throw new ModelNotFoundException('Không tìm thấy tin nguồn cung yêu cầu.');
            }

            $this->assertListingEligibleForNewProposal($listing, $buyer);

            // Concurrency serialization: locking the existing parent `harvest_listings` row above
            // (`lockForUpdate()`) serializes all concurrent proposal submissions for the same listing,
            // preventing TOCTOU race conditions when checking for an existing PENDING proposal below.
            $hasOpenPendingProposal = PurchaseProposal::query()
                ->where('listing_id', $listing->id)
                ->where('buyer_id', $buyer->id)
                ->where('status', PurchaseProposal::STATUS_PENDING)
                ->exists();

            if ($hasOpenPendingProposal) {
                throw new DomainException(
                    'Bạn đã có đề nghị thu mua đang chờ phản hồi cho nguồn cung này. Vui lòng chờ nhà vườn phản hồi hoặc rút đề nghị cũ trước khi gửi đề nghị mới.'
                );
            }

            $availableCenti = $this->computeAvailableCenti($listing);
            if ($availableCenti <= 0) {
                throw new InvalidArgumentException(
                    'Tin nguồn cung này hiện không còn khối lượng khả dụng để tiếp nhận đề nghị mới.'
                );
            }

            if ($proposedCenti > $availableCenti) {
                $availStr = $this->fromCenti($availableCenti);
                throw new InvalidArgumentException(
                    "Khối lượng đề nghị vượt quá khối lượng khả dụng hiện tại của nguồn cung ({$availStr} kg)."
                );
            }

            $proposal = new PurchaseProposal();
            $proposal->listing_id = $listing->id;
            $proposal->buyer_id = $buyer->id;
            $proposal->farmer_id = $listing->farmer_id;
            $proposal->proposed_quantity_kg = $this->fromCenti($proposedCenti);
            $proposal->proposed_price = $proposedPrice;
            $proposal->pickup_date = $pickupDate;
            $proposal->pickup_method = $pickupMethod;
            $proposal->note = $note;
            $proposal->status = PurchaseProposal::STATUS_PENDING;
            $proposal->expired_reason = null;
            $proposal->responded_at = null;
            $proposal->save();

            return $proposal->fresh(self::DETAIL_RELATIONS);
        }, 3);
    }

    /**
     * Buyer withdraws an owned PENDING proposal.
     * PENDING proposals do not hold soft-reserve, so listing quantities remain untouched.
     */
    public function withdrawForBuyer(PurchaseProposal $proposal, User $buyer, ?string $reason = null): PurchaseProposal
    {
        $cleanReason = $reason !== null && trim($reason) !== ''
            ? mb_substr(trim($reason), 0, 255)
            : null;

        return DB::transaction(function () use ($proposal, $buyer, $cleanReason) {
            /** @var PurchaseProposal $locked */
            $locked = PurchaseProposal::where('id', $proposal->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (! $locked->belongsToBuyer($buyer)) {
                throw new AuthorizationException('Bạn chỉ có quyền rút đề nghị thu mua do chính mình gửi.');
            }

            if ($locked->status !== PurchaseProposal::STATUS_PENDING) {
                throw new StateConflictException(
                    'Chỉ có thể rút đề nghị đang ở trạng thái chờ phản hồi.'
                );
            }

            $locked->status = PurchaseProposal::STATUS_WITHDRAWN;
            $locked->expired_reason = $cleanReason;
            $locked->responded_at = now();
            $locked->save();

            return $locked->fresh(self::DETAIL_RELATIONS);
        }, 3);
    }

    /**
     * Farmer rejects a PENDING proposal with a mandatory reason.
     */
    public function rejectForFarmer(PurchaseProposal $proposal, User $farmer, string $reason): PurchaseProposal
    {
        $cleanReason = trim($reason);
        if ($cleanReason === '') {
            throw new InvalidArgumentException('Lý do từ chối đề nghị thu mua là bắt buộc.');
        }

        return DB::transaction(function () use ($proposal, $farmer, $cleanReason) {
            /** @var PurchaseProposal $locked */
            $locked = PurchaseProposal::where('id', $proposal->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (! $locked->belongsToFarmer($farmer)) {
                throw new AuthorizationException('Bạn chỉ có quyền từ chối đề nghị gửi đến nguồn cung của mình.');
            }

            if ($locked->status !== PurchaseProposal::STATUS_PENDING) {
                throw new StateConflictException(
                    'Chỉ có thể từ chối đề nghị đang ở trạng thái chờ phản hồi.'
                );
            }

            $locked->status = PurchaseProposal::STATUS_REJECTED;
            $locked->expired_reason = mb_substr($cleanReason, 0, 255);
            $locked->responded_at = now();
            $locked->save();

            return $locked->fresh(self::DETAIL_RELATIONS);
        }, 3);
    }

    /**
     * Farmer accepts a PENDING proposal under strict lock ordering:
     * harvest_listings -> procurement_agreements -> purchase_proposals.
     *
     * Soft-reserves agreed_quantity_kg into reserved_quantity_kg and creates a frozen
     * ProcurementAgreement in PENDING_CONFIRMATION WITHOUT auto-confirming (BR-044).
     *
     * @return array{proposal: PurchaseProposal, agreement: ProcurementAgreement}
     */
    public function acceptForFarmer(PurchaseProposal $proposal, User $farmer): array
    {
        $listingId = (int) $proposal->listing_id;

        return DB::transaction(function () use ($proposal, $farmer, $listingId) {
            // Fixed Lock Ordering (BR-052): 1. harvest_listings -> 2. purchase_proposals
            /** @var HarvestListing $lockedListing */
            $lockedListing = HarvestListing::with(['cropSeason.productionArea'])
                ->where('id', $listingId)
                ->lockForUpdate()
                ->firstOrFail();

            /** @var PurchaseProposal $lockedProposal */
            $lockedProposal = PurchaseProposal::where('id', $proposal->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (! $lockedProposal->belongsToFarmer($farmer) || (int) $lockedListing->farmer_id !== (int) $farmer->id) {
                throw new AuthorizationException('Bạn chỉ có quyền chấp nhận đề nghị gửi đến nguồn cung của mình.');
            }

            if ($lockedProposal->status !== PurchaseProposal::STATUS_PENDING) {
                throw new StateConflictException(
                    'Đề nghị thu mua không còn ở trạng thái chờ phản hồi để chấp nhận.'
                );
            }

            if (ProcurementAgreement::where('proposal_id', $lockedProposal->id)->exists()) {
                throw new StateConflictException(
                    'Đề nghị này đã có thỏa thuận thu mua được khởi tạo trước đó.'
                );
            }

            $buyerActive = User::where('id', $lockedProposal->buyer_id)
                ->where('role', 'BUYER')
                ->where('status', 'ACTIVE')
                ->exists();

            if (! $buyerActive) {
                throw new InvalidArgumentException(
                    'Tài khoản Thương nhân gửi đề nghị hiện không còn hoạt động, không thể chấp nhận.'
                );
            }

            if (
                $lockedListing->moderation_status !== HarvestListing::MODERATION_APPROVED
                || $lockedListing->published_at === null
            ) {
                throw new StateConflictException(
                    'Tin nguồn cung hiện không ở trạng thái đã duyệt công bố, không thể chấp nhận đề nghị.'
                );
            }

            if (! in_array($lockedListing->status, [
                HarvestListing::STATUS_AVAILABLE,
                HarvestListing::STATUS_PARTIALLY_COMMITTED,
            ], true)) {
                throw new StateConflictException(
                    'Tin nguồn cung đã đóng, đã hủy hoặc đã cam kết đủ khối lượng, không thể chấp nhận đề nghị mới.'
                );
            }

            $season = $lockedListing->cropSeason;
            $area = $season?->productionArea;
            if (! $season || $season->status === CropSeason::STATUS_CANCELLED || ! $area || $area->status !== 'ACTIVE') {
                throw new StateConflictException(
                    'Mùa vụ hoặc vùng trồng của tin nguồn cung hiện không còn hiệu lực.'
                );
            }

            $expectedCenti = $this->toCenti($lockedListing->expected_quantity_kg);
            $committedCenti = $this->toCenti($lockedListing->committed_quantity_kg);
            $reservedCenti = $this->toCenti($lockedListing->reserved_quantity_kg);
            $availableCenti = $expectedCenti - $committedCenti - $reservedCenti;
            $uncommittedCenti = $expectedCenti - $committedCenti;
            $proposedCenti = $this->toCenti($lockedProposal->proposed_quantity_kg);

            if ($proposedCenti > $uncommittedCenti) {
                throw new StateConflictException(
                    'Nguồn cung không còn đủ khối lượng chưa cam kết để chấp nhận đề nghị này.'
                );
            }

            if ($proposedCenti > $availableCenti) {
                throw new StateConflictException(
                    'Tạm thời chưa đủ sản lượng khả dụng do đang giữ chỗ cho thỏa thuận khác.'
                );
            }

            $now = now();

            // 1. Soft-reserve quantity atomically (DB CHECK enforces committed + reserved <= expected)
            $lockedListing->reserved_quantity_kg = $this->fromCenti($reservedCenti + $proposedCenti);
            $lockedListing->save();

            // 2. Mark proposal ACCEPTED
            $lockedProposal->status = PurchaseProposal::STATUS_ACCEPTED;
            $lockedProposal->responded_at = $now;
            $lockedProposal->save();

            // 3. Create frozen ProcurementAgreement in PENDING_CONFIRMATION (NO auto-confirm per BR-044)
            $varietySnapshot = $season->variety !== null && trim($season->variety) !== ''
                ? mb_substr(trim($season->variety), 0, 100)
                : 'Tiêu chuẩn';

            $agreement = new ProcurementAgreement();
            $agreement->code = $this->generateUniqueAgreementCode();
            $agreement->proposal_id = $lockedProposal->id;
            $agreement->listing_id = $lockedListing->id;
            $agreement->farmer_id = $lockedListing->farmer_id;
            $agreement->buyer_id = $lockedProposal->buyer_id;
            $agreement->agreed_crop_name = mb_substr(trim((string) $season->crop_name), 0, 100);
            $agreement->agreed_variety = $varietySnapshot;
            $agreement->agreed_quantity_kg = $this->fromCenti($proposedCenti);
            $agreement->agreed_price = $lockedProposal->proposed_price;
            $agreement->agreed_pickup_date = $lockedProposal->pickup_date->format('Y-m-d');
            $agreement->agreed_pickup_method = $lockedProposal->pickup_method;
            $agreement->agreed_packaging = $lockedListing->packaging_spec;
            $agreement->agreed_notes = $lockedProposal->note;
            $agreement->farmer_confirmed_at = null;
            $agreement->buyer_confirmed_at = null;
            $agreement->confirmed_at = null;
            $agreement->completed_at = null;
            $agreement->completed_by_user_id = null;
            $agreement->status = ProcurementAgreement::STATUS_PENDING_CONFIRMATION;
            $agreement->save();

            return [
                'proposal' => $lockedProposal->fresh(self::DETAIL_RELATIONS),
                'agreement' => $agreement->fresh(ProcurementAgreementService::DETAIL_RELATIONS),
            ];
        }, 3);
    }

    /**
     * @param  \Illuminate\Database\Eloquent\Builder  $query
     * @param  array{status?: string|null, listing_id?: int|null}  $filters
     */
    private function applyCommonFilters($query, array $filters): void
    {
        if (! empty($filters['status']) && $filters['status'] !== 'ALL') {
            $query->where('status', (string) $filters['status']);
        }

        if (! empty($filters['listing_id'])) {
            $query->where('listing_id', (int) $filters['listing_id']);
        }
    }

    private function assertListingEligibleForNewProposal(HarvestListing $listing, User $buyer): void
    {
        if ((int) $listing->farmer_id === (int) $buyer->id) {
            throw new InvalidArgumentException('Không thể tự gửi đề nghị thu mua cho nguồn cung của chính mình.');
        }

        if (
            $listing->moderation_status !== HarvestListing::MODERATION_APPROVED
            || $listing->published_at === null
        ) {
            throw new InvalidArgumentException('Chỉ được gửi đề nghị cho tin nguồn cung đã được duyệt công bố.');
        }

        if (! in_array($listing->status, [
            HarvestListing::STATUS_AVAILABLE,
            HarvestListing::STATUS_PARTIALLY_COMMITTED,
        ], true)) {
            throw new InvalidArgumentException('Tin nguồn cung này hiện không mở tiếp nhận đề nghị thu mua.');
        }

        $farmer = $listing->farmer;
        if (! $farmer || ! $farmer->isFarmer() || ! $farmer->isActive()) {
            throw new InvalidArgumentException('Nhà vườn đăng tin nguồn cung này hiện không ở trạng thái hoạt động.');
        }

        $season = $listing->cropSeason;
        $area = $season?->productionArea;
        if (
            ! $season
            || $season->status === CropSeason::STATUS_CANCELLED
            || ! $area
            || $area->status !== 'ACTIVE'
        ) {
            throw new InvalidArgumentException('Mùa vụ hoặc vùng trồng của tin nguồn cung hiện không còn hiệu lực.');
        }
    }

    private function computeAvailableCenti(HarvestListing $listing): int
    {
        return $this->toCenti($listing->expected_quantity_kg)
            - $this->toCenti($listing->committed_quantity_kg)
            - $this->toCenti($listing->reserved_quantity_kg);
    }

    private function toCenti(string|int|float $value): int
    {
        return (int) round(((float) $value) * 100);
    }

    private function fromCenti(int $centi): string
    {
        return number_format($centi / 100, 2, '.', '');
    }

    private function generateUniqueAgreementCode(): string
    {
        do {
            $code = 'PA-' . now()->format('Y') . '-' . strtoupper(Str::random(6));
        } while (ProcurementAgreement::where('code', $code)->exists());

        return $code;
    }
}
