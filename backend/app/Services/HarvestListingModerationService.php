<?php

namespace App\Services;

use App\Models\HarvestListing;
use App\Models\ModerationLog;
use App\Models\ProcurementAgreement;
use App\Models\User;
use DomainException;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class HarvestListingModerationService
{
    /**
     * Admin approves a harvest listing for publication and writes an audit entry.
     */
    public function approve(int $listingId, User $admin, ?string $note = null): HarvestListing
    {
        if (! $admin->isAdmin() || $admin->isSuspended()) {
            throw new AuthorizationException('Chỉ Quản trị viên đang hoạt động mới có quyền duyệt tin thu hoạch.');
        }

        $cleanNote = $note !== null && trim($note) !== '' ? trim($note) : 'Admin đã kiểm duyệt và công bố tin thu hoạch.';

        return DB::transaction(function () use ($listingId, $admin, $cleanNote) {
            /** @var HarvestListing $locked */
            $locked = HarvestListing::where('id', $listingId)->lockForUpdate()->firstOrFail();

            if ($locked->status === HarvestListing::STATUS_CANCELLED) {
                throw new InvalidArgumentException('Không thể duyệt công bố bài đăng đã bị hủy.');
            }

            $now = now();
            $locked->moderation_status = HarvestListing::MODERATION_APPROVED;
            $locked->moderated_by = $admin->id;
            $locked->moderated_at = $now;
            $locked->moderation_note = $cleanNote;
            $locked->published_at = $locked->published_at ?? $now;
            $locked->save();

            ModerationLog::recordForAdmin(
                $admin,
                ModerationLog::TARGET_HARVEST_LISTING,
                $locked->id,
                ModerationLog::ACTION_APPROVE_LISTING,
                $cleanNote,
                $now
            );

            return $locked->fresh();
        }, 3);
    }

    /**
     * Admin rejects a harvest listing, keeps published_at NULL, requires a reason, and writes an audit entry.
     */
    public function reject(int $listingId, User $admin, string $reason): HarvestListing
    {
        if (! $admin->isAdmin() || $admin->isSuspended()) {
            throw new AuthorizationException('Chỉ Quản trị viên đang hoạt động mới có quyền từ chối tin thu hoạch.');
        }

        $cleanReason = trim($reason);
        if ($cleanReason === '') {
            throw new InvalidArgumentException('Lý do từ chối tin thu hoạch là bắt buộc.');
        }

        return DB::transaction(function () use ($listingId, $admin, $cleanReason) {
            /** @var HarvestListing $locked */
            $locked = HarvestListing::where('id', $listingId)->lockForUpdate()->firstOrFail();

            $hasProtectedAgreements = ProcurementAgreement::query()
                ->where('listing_id', $locked->id)
                ->whereIn('status', [
                    ProcurementAgreement::STATUS_PENDING_CONFIRMATION,
                    ProcurementAgreement::STATUS_CONFIRMED,
                    ProcurementAgreement::STATUS_COMPLETED,
                ])
                ->exists();

            $hasHeldQuantities = ((float) $locked->reserved_quantity_kg) > 0
                || ((float) $locked->committed_quantity_kg) > 0;

            if ($hasProtectedAgreements || $hasHeldQuantities) {
                throw new DomainException(
                    'Không thể từ chối tin nguồn cung đang có thỏa thuận hoặc khối lượng giữ chỗ/cam kết hoạt động. Vui lòng sử dụng thao tác Tạm ẩn để bảo toàn thỏa thuận hiện có.'
                );
            }

            $now = now();
            $locked->moderation_status = HarvestListing::MODERATION_REJECTED;
            $locked->moderated_by = $admin->id;
            $locked->moderated_at = $now;
            $locked->moderation_note = mb_substr($cleanReason, 0, 255);
            $locked->published_at = null;
            $locked->save();

            ModerationLog::recordForAdmin(
                $admin,
                ModerationLog::TARGET_HARVEST_LISTING,
                $locked->id,
                ModerationLog::ACTION_REJECT_LISTING,
                $cleanReason,
                $now
            );

            return $locked->fresh();
        }, 3);
    }

    /**
     * Admin hides an approved/flagged harvest listing without altering business status (BR-002).
     */
    public function hide(int $listingId, User $admin, string $reason): HarvestListing
    {
        if (! $admin->isAdmin() || $admin->isSuspended()) {
            throw new AuthorizationException('Chỉ Quản trị viên đang hoạt động mới có quyền tạm ẩn tin nguồn cung.');
        }

        $cleanReason = trim($reason);
        if ($cleanReason === '') {
            throw new InvalidArgumentException('Lý do tạm ẩn tin nguồn cung là bắt buộc.');
        }

        return DB::transaction(function () use ($listingId, $admin, $cleanReason) {
            /** @var HarvestListing $locked */
            $locked = HarvestListing::where('id', $listingId)->lockForUpdate()->firstOrFail();

            if (! in_array($locked->moderation_status, [
                HarvestListing::MODERATION_APPROVED,
                HarvestListing::MODERATION_FLAGGED,
            ], true)) {
                throw new InvalidArgumentException('Chỉ có thể tạm ẩn tin nguồn cung đang ở trạng thái đã duyệt hoặc gắn cờ.');
            }

            $now = now();
            $locked->moderation_status = HarvestListing::MODERATION_HIDDEN;
            $locked->moderated_by = $admin->id;
            $locked->moderated_at = $now;
            $locked->moderation_note = mb_substr($cleanReason, 0, 255);
            $locked->save();

            ModerationLog::recordForAdmin(
                $admin,
                ModerationLog::TARGET_HARVEST_LISTING,
                $locked->id,
                ModerationLog::ACTION_HIDE,
                $cleanReason,
                $now
            );

            return $locked->fresh();
        }, 3);
    }

    /**
     * Admin restores a HIDDEN harvest listing back to APPROVED without altering business status.
     */
    public function restore(int $listingId, User $admin, ?string $reason = null): HarvestListing
    {
        if (! $admin->isAdmin() || $admin->isSuspended()) {
            throw new AuthorizationException('Chỉ Quản trị viên đang hoạt động mới có quyền khôi phục tin nguồn cung.');
        }

        $cleanReason = $reason !== null && trim($reason) !== ''
            ? trim($reason)
            : 'Quản trị viên đã khôi phục công bố tin nguồn cung.';

        return DB::transaction(function () use ($listingId, $admin, $cleanReason) {
            /** @var HarvestListing $locked */
            $locked = HarvestListing::where('id', $listingId)->lockForUpdate()->firstOrFail();

            if ($locked->moderation_status !== HarvestListing::MODERATION_HIDDEN) {
                throw new InvalidArgumentException('Chỉ có thể khôi phục tin nguồn cung đang bị tạm ẩn.');
            }

            if ($locked->status === HarvestListing::STATUS_CANCELLED) {
                throw new InvalidArgumentException('Không thể khôi phục công bố tin nguồn cung đã bị hủy.');
            }

            $now = now();
            $locked->moderation_status = HarvestListing::MODERATION_APPROVED;
            $locked->moderated_by = $admin->id;
            $locked->moderated_at = $now;
            $locked->moderation_note = mb_substr($cleanReason, 0, 255);
            $locked->published_at = $locked->published_at ?? $now;
            $locked->save();

            ModerationLog::recordForAdmin(
                $admin,
                ModerationLog::TARGET_HARVEST_LISTING,
                $locked->id,
                ModerationLog::ACTION_RESTORE,
                $cleanReason,
                $now
            );

            return $locked->fresh();
        }, 3);
    }
}
