<?php

namespace App\Services;

use App\Exceptions\StateConflictException;
use App\Models\HarvestListing;
use App\Models\ProcurementAgreement;
use App\Models\PurchaseProposal;
use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class ProcurementAgreementService
{
    /** @var array<int, string> */
    public const DETAIL_RELATIONS = [
        'proposal',
        'listing.cropSeason.productionArea.commune.parent',
        'farmer.farmerProfile',
        'buyer.buyerProfile',
    ];

    /**
     * List agreements belonging to the authenticated Farmer.
     *
     * @param  array{status?: string|null, listing_id?: int|null}  $filters
     */
    public function listForFarmer(User $farmer, array $filters = [], int $perPage = 15): LengthAwarePaginator
    {
        $query = ProcurementAgreement::query()
            ->forFarmer($farmer->id)
            ->with(self::DETAIL_RELATIONS)
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        $this->applyCommonFilters($query, $filters);

        return $query->paginate($perPage);
    }

    /**
     * List agreements belonging to the authenticated Buyer.
     *
     * @param  array{status?: string|null, listing_id?: int|null}  $filters
     */
    public function listForBuyer(User $buyer, array $filters = [], int $perPage = 15): LengthAwarePaginator
    {
        $query = ProcurementAgreement::query()
            ->forBuyer($buyer->id)
            ->with(self::DETAIL_RELATIONS)
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        $this->applyCommonFilters($query, $filters);

        return $query->paginate($perPage);
    }

    public function loadDetails(ProcurementAgreement $agreement): ProcurementAgreement
    {
        return $agreement->load(self::DETAIL_RELATIONS);
    }

    /**
     * Independent party confirmation under strict lock ordering:
     * harvest_listings -> procurement_agreements -> purchase_proposals.
     *
     * - First party confirming: records only that party's timestamp; keeps status PENDING_CONFIRMATION
     *   and keeps quantity in reserved_quantity_kg (Rule #7).
     * - Second party confirming: sets confirmed_at + status = CONFIRMED, atomically moves
     *   agreed_quantity_kg from reserved_quantity_kg -> committed_quantity_kg, updates listing status,
     *   and permanently expires any PENDING proposals whose proposed_quantity_kg exceeds remaining uncommitted qty.
     *
     * @return array{agreement: ProcurementAgreement, fully_confirmed: bool, expired_proposals_count: int}
     */
    public function confirmForParty(ProcurementAgreement $agreement, User $actor): array
    {
        $listingId = (int) $agreement->listing_id;

        return DB::transaction(function () use ($agreement, $actor, $listingId) {
            // Fixed Lock Ordering (BR-052): 1. harvest_listings -> 2. procurement_agreements -> 3. purchase_proposals
            /** @var HarvestListing $lockedListing */
            $lockedListing = HarvestListing::where('id', $listingId)
                ->lockForUpdate()
                ->firstOrFail();

            /** @var ProcurementAgreement $lockedAgreement */
            $lockedAgreement = ProcurementAgreement::where('id', $agreement->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (! $lockedAgreement->isParty($actor)) {
                throw new AuthorizationException('Bạn không thuộc thỏa thuận thu mua này.');
            }

            if ($lockedAgreement->status !== ProcurementAgreement::STATUS_PENDING_CONFIRMATION) {
                throw new StateConflictException(
                    match ($lockedAgreement->status) {
                        ProcurementAgreement::STATUS_CONFIRMED => 'Thỏa thuận này đã được cả hai bên xác nhận trước đó.',
                        ProcurementAgreement::STATUS_COMPLETED => 'Thỏa thuận này đã hoàn tất, không thể xác nhận lại.',
                        ProcurementAgreement::STATUS_CANCELLED => 'Thỏa thuận này đã bị hủy, không thể xác nhận.',
                        default => 'Trạng thái thỏa thuận hiện tại không hợp lệ để xác nhận.',
                    }
                );
            }

            $counterpartyId = $lockedAgreement->isFarmerParty($actor)
                ? (int) $lockedAgreement->buyer_id
                : (int) $lockedAgreement->farmer_id;

            $counterpartyActive = User::where('id', $counterpartyId)
                ->where('status', 'ACTIVE')
                ->exists();

            if (! $counterpartyActive) {
                throw new InvalidArgumentException(
                    'Tài khoản đối tác hiện không ở trạng thái hoạt động, không thể xác nhận thỏa thuận.'
                );
            }

            if ($lockedAgreement->isFarmerParty($actor) && $lockedAgreement->farmer_confirmed_at !== null) {
                throw new StateConflictException('Nông dân đã xác nhận thỏa thuận này trước đó.');
            }

            if ($lockedAgreement->isBuyerParty($actor) && $lockedAgreement->buyer_confirmed_at !== null) {
                throw new StateConflictException('Thương nhân đã xác nhận thỏa thuận này trước đó.');
            }

            $now = now();
            if ($lockedAgreement->isFarmerParty($actor)) {
                $lockedAgreement->farmer_confirmed_at = $now;
            } else {
                $lockedAgreement->buyer_confirmed_at = $now;
            }

            $bothConfirmed = $lockedAgreement->farmer_confirmed_at !== null
                && $lockedAgreement->buyer_confirmed_at !== null;

            $expiredCount = 0;

            if ($bothConfirmed) {
                $agreedCenti = $this->toCenti($lockedAgreement->agreed_quantity_kg);
                $expectedCenti = $this->toCenti($lockedListing->expected_quantity_kg);
                $committedCenti = $this->toCenti($lockedListing->committed_quantity_kg);
                $reservedCenti = $this->toCenti($lockedListing->reserved_quantity_kg);

                if ($reservedCenti < $agreedCenti || ($committedCenti + $agreedCenti) > $expectedCenti) {
                    throw new StateConflictException(
                        'Số liệu khối lượng giữ chỗ của nguồn cung không khớp, không thể chuyển sang cam kết.'
                    );
                }

                $newReservedCenti = $reservedCenti - $agreedCenti;
                $newCommittedCenti = $committedCenti + $agreedCenti;

                $lockedListing->reserved_quantity_kg = $this->fromCenti($newReservedCenti);
                $lockedListing->committed_quantity_kg = $this->fromCenti($newCommittedCenti);

                if (! in_array($lockedListing->status, [
                    HarvestListing::STATUS_CLOSED,
                    HarvestListing::STATUS_CANCELLED,
                ], true)) {
                    $lockedListing->status = $this->deriveActiveListingStatus($expectedCenti, $newCommittedCenti);
                }

                $lockedListing->save();

                $lockedAgreement->confirmed_at = $now;
                $lockedAgreement->status = ProcurementAgreement::STATUS_CONFIRMED;
                $lockedAgreement->save();

                // BR-043a: Permanently expire PENDING proposals whose quantity now exceeds (expected - committed)
                $remainingUncommittedCenti = $expectedCenti - $newCommittedCenti;
                $pendingProposals = PurchaseProposal::where('listing_id', $lockedListing->id)
                    ->where('status', PurchaseProposal::STATUS_PENDING)
                    ->lockForUpdate()
                    ->get();

                foreach ($pendingProposals as $pendingProposal) {
                    if ($this->toCenti($pendingProposal->proposed_quantity_kg) > $remainingUncommittedCenti) {
                        $pendingProposal->status = PurchaseProposal::STATUS_EXPIRED;
                        $pendingProposal->expired_reason = 'Nguồn cung không còn đủ khối lượng sau khi các thỏa thuận khác đã được xác nhận.';
                        $pendingProposal->responded_at = $now;
                        $pendingProposal->save();
                        $expiredCount++;
                    }
                }
            } else {
                // Only one party confirmed so far: stays PENDING_CONFIRMATION and remains reserved
                $lockedAgreement->save();
            }

            return [
                'agreement' => $lockedAgreement->fresh(self::DETAIL_RELATIONS),
                'fully_confirmed' => $bothConfirmed,
                'expired_proposals_count' => $expiredCount,
            ];
        }, 3);
    }

    /**
     * Cancel an unconfirmed (PENDING_CONFIRMATION) agreement under strict lock ordering.
     * - Allowed even if one party already confirmed, as long as not yet CONFIRMED (BR-046a).
     * - Releases reserved_quantity_kg EXACTLY ONCE.
     * - Preserves prior farmer_confirmed_at / buyer_confirmed_at timestamps for audit.
     * - Strictly blocks cancelling CONFIRMED, COMPLETED, or already-CANCELLED agreements (409 Conflict).
     * - Never reopens CLOSED or CANCELLED harvest listings.
     */
    public function cancelForParty(
        ProcurementAgreement $agreement,
        User $actor,
        string $reason,
        ?string $note = null
    ): ProcurementAgreement {
        $cleanReason = trim($reason);
        if ($cleanReason === '') {
            throw new InvalidArgumentException('Lý do hủy thỏa thuận là bắt buộc.');
        }

        $cleanNote = $note !== null && trim($note) !== '' ? trim($note) : null;
        $listingId = (int) $agreement->listing_id;

        return DB::transaction(function () use ($agreement, $actor, $cleanReason, $cleanNote, $listingId) {
            // Fixed Lock Ordering: 1. harvest_listings -> 2. procurement_agreements
            /** @var HarvestListing $lockedListing */
            $lockedListing = HarvestListing::where('id', $listingId)
                ->lockForUpdate()
                ->firstOrFail();

            /** @var ProcurementAgreement $lockedAgreement */
            $lockedAgreement = ProcurementAgreement::where('id', $agreement->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (! $lockedAgreement->isParty($actor)) {
                throw new AuthorizationException('Bạn không thuộc thỏa thuận thu mua này.');
            }

            if ($lockedAgreement->status !== ProcurementAgreement::STATUS_PENDING_CONFIRMATION) {
                throw new StateConflictException(
                    match ($lockedAgreement->status) {
                        ProcurementAgreement::STATUS_CONFIRMED => 'Thỏa thuận đã được hai bên xác nhận, không thể hủy qua thao tác này.',
                        ProcurementAgreement::STATUS_COMPLETED => 'Thỏa thuận đã hoàn tất, không thể hủy và không hoàn khối lượng cam kết.',
                        ProcurementAgreement::STATUS_CANCELLED => 'Thỏa thuận này đã được hủy trước đó.',
                        default => 'Trạng thái thỏa thuận hiện tại không cho phép hủy.',
                    }
                );
            }

            $agreedCenti = $this->toCenti($lockedAgreement->agreed_quantity_kg);
            $reservedCenti = $this->toCenti($lockedListing->reserved_quantity_kg);
            $expectedCenti = $this->toCenti($lockedListing->expected_quantity_kg);
            $committedCenti = $this->toCenti($lockedListing->committed_quantity_kg);

            if ($reservedCenti < $agreedCenti) {
                throw new StateConflictException(
                    'Khối lượng giữ chỗ trên nguồn cung không đủ để hoàn trả an toàn.'
                );
            }

            // Release soft-reserve exactly once
            $lockedListing->reserved_quantity_kg = $this->fromCenti($reservedCenti - $agreedCenti);

            // Never reopen CLOSED or CANCELLED listings (BR-046a / BR-053)
            if (! in_array($lockedListing->status, [
                HarvestListing::STATUS_CLOSED,
                HarvestListing::STATUS_CANCELLED,
            ], true)) {
                $lockedListing->status = $this->deriveActiveListingStatus($expectedCenti, $committedCenti);
            }

            $lockedListing->save();

            // Preserve farmer_confirmed_at and buyer_confirmed_at for audit trail!
            $lockedAgreement->status = ProcurementAgreement::STATUS_CANCELLED;
            $lockedAgreement->cancelled_by = $lockedAgreement->isFarmerParty($actor)
                ? ProcurementAgreement::CANCELLED_BY_FARMER
                : ProcurementAgreement::CANCELLED_BY_BUYER;
            $lockedAgreement->cancelled_by_user_id = $actor->id;
            $lockedAgreement->cancellation_reason = mb_substr($cleanReason, 0, 150);
            $lockedAgreement->cancellation_note = $cleanNote;
            $lockedAgreement->cancelled_at = now();
            $lockedAgreement->save();

            return $lockedAgreement->fresh(self::DETAIL_RELATIONS);
        }, 3);
    }

    /**
     * Independent dual-party completion confirmation on a CONFIRMED agreement.
     * - First party records farmer_completed_at or buyer_completed_at while status remains CONFIRMED.
     * - Second party completes the transition to COMPLETED and sets completed_at + completed_by_user_id.
     * - Permanently keeps committed_quantity_kg intact (Rule #8: never refunds completed commitment).
     * - Preserves dual-confirmed contact access (SĐT/Zalo) in both CONFIRMED and COMPLETED states.
     *
     * @return array{agreement: ProcurementAgreement, fully_completed: bool}
     */
    public function completeForParty(ProcurementAgreement $agreement, User $actor): array
    {
        $listingId = (int) $agreement->listing_id;

        return DB::transaction(function () use ($agreement, $actor, $listingId) {
            // Fixed Lock Ordering: 1. harvest_listings -> 2. procurement_agreements
            HarvestListing::where('id', $listingId)->lockForUpdate()->firstOrFail();

            /** @var ProcurementAgreement $lockedAgreement */
            $lockedAgreement = ProcurementAgreement::where('id', $agreement->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (! $lockedAgreement->isParty($actor)) {
                throw new AuthorizationException('Bạn không thuộc thỏa thuận thu mua này.');
            }

            if ($lockedAgreement->status !== ProcurementAgreement::STATUS_CONFIRMED || ! $lockedAgreement->isDualConfirmed()) {
                throw new StateConflictException(
                    match ($lockedAgreement->status) {
                        ProcurementAgreement::STATUS_PENDING_CONFIRMATION => 'Chỉ có thể xác nhận hoàn tất sau khi cả Nông dân và Thương nhân đều đã xác nhận thỏa thuận.',
                        ProcurementAgreement::STATUS_COMPLETED => 'Thỏa thuận này đã được cả hai bên xác nhận hoàn tất trước đó.',
                        ProcurementAgreement::STATUS_CANCELLED => 'Không thể hoàn tất thỏa thuận đã bị hủy.',
                        default => 'Trạng thái thỏa thuận hiện tại không hợp lệ để xác nhận hoàn tất.',
                    }
                );
            }

            $now = now();
            $isFarmer = $lockedAgreement->isFarmerParty($actor);

            if ($isFarmer) {
                if ($lockedAgreement->farmer_completed_at !== null) {
                    throw new StateConflictException('Bạn đã xác nhận hoàn tất giao nhận trước đó. Thỏa thuận đang chờ Thương nhân xác nhận.');
                }
                $lockedAgreement->farmer_completed_at = $now;
            } else {
                if ($lockedAgreement->buyer_completed_at !== null) {
                    throw new StateConflictException('Bạn đã xác nhận hoàn tất giao nhận trước đó. Thỏa thuận đang chờ Nhà vườn xác nhận.');
                }
                $lockedAgreement->buyer_completed_at = $now;
            }

            $bothCompleted = $lockedAgreement->farmer_completed_at !== null
                && $lockedAgreement->buyer_completed_at !== null;

            if ($bothCompleted) {
                $lockedAgreement->status = ProcurementAgreement::STATUS_COMPLETED;
                $lockedAgreement->completed_at = $now;
                $lockedAgreement->completed_by_user_id = $actor->id;
            }

            $lockedAgreement->save();

            return [
                'agreement' => $lockedAgreement->fresh(self::DETAIL_RELATIONS),
                'fully_completed' => $bothCompleted,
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

    private function deriveActiveListingStatus(int $expectedCenti, int $committedCenti): string
    {
        if ($committedCenti <= 0) {
            return HarvestListing::STATUS_AVAILABLE;
        }

        if ($committedCenti >= $expectedCenti) {
            return HarvestListing::STATUS_FULLY_COMMITTED;
        }

        return HarvestListing::STATUS_PARTIALLY_COMMITTED;
    }

    private function toCenti(string|int|float $value): int
    {
        return (int) round(((float) $value) * 100);
    }

    private function fromCenti(int $centi): string
    {
        return number_format($centi / 100, 2, '.', '');
    }
}
