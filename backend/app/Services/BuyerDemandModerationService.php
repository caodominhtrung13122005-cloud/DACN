<?php

namespace App\Services;

use App\Models\BuyerDemand;
use App\Models\ModerationLog;
use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class BuyerDemandModerationService
{
    public function approve(int $demandId, User $admin, ?string $note = null): BuyerDemand
    {
        $this->ensureActiveAdmin($admin, 'Chỉ Quản trị viên đang hoạt động mới có quyền duyệt nhu cầu thu mua.');

        $cleanNote = $note !== null && trim($note) !== ''
            ? trim($note)
            : 'Admin đã kiểm duyệt và công bố nhu cầu thu mua.';

        return DB::transaction(function () use ($demandId, $admin, $cleanNote) {
            /** @var BuyerDemand $locked */
            $locked = BuyerDemand::where('id', $demandId)->lockForUpdate()->firstOrFail();

            if ($locked->status === BuyerDemand::STATUS_CANCELLED) {
                throw new InvalidArgumentException('Không thể duyệt công bố nhu cầu đã bị hủy.');
            }

            $now = now();
            $locked->moderation_status = BuyerDemand::MODERATION_APPROVED;
            $locked->moderated_by = $admin->id;
            $locked->moderated_at = $now;
            $locked->moderation_note = mb_substr($cleanNote, 0, 255);
            $locked->published_at = $locked->published_at ?? $now;
            $locked->save();

            ModerationLog::recordForAdmin(
                $admin,
                ModerationLog::TARGET_BUYER_DEMAND,
                $locked->id,
                ModerationLog::ACTION_APPROVE_DEMAND,
                $cleanNote,
                $now
            );

            return $locked->fresh(['crop.category', 'province', 'commune.parent', 'buyer.buyerProfile']);
        }, 3);
    }

    public function reject(int $demandId, User $admin, string $reason): BuyerDemand
    {
        $this->ensureActiveAdmin($admin, 'Chỉ Quản trị viên đang hoạt động mới có quyền từ chối nhu cầu thu mua.');

        $cleanReason = trim($reason);
        if ($cleanReason === '') {
            throw new InvalidArgumentException('Lý do từ chối nhu cầu thu mua là bắt buộc.');
        }

        return DB::transaction(function () use ($demandId, $admin, $cleanReason) {
            /** @var BuyerDemand $locked */
            $locked = BuyerDemand::where('id', $demandId)->lockForUpdate()->firstOrFail();

            $now = now();
            $locked->moderation_status = BuyerDemand::MODERATION_REJECTED;
            $locked->moderated_by = $admin->id;
            $locked->moderated_at = $now;
            $locked->moderation_note = mb_substr($cleanReason, 0, 255);
            $locked->published_at = null;
            $locked->save();

            ModerationLog::recordForAdmin(
                $admin,
                ModerationLog::TARGET_BUYER_DEMAND,
                $locked->id,
                ModerationLog::ACTION_REJECT_DEMAND,
                $cleanReason,
                $now
            );

            return $locked->fresh(['crop.category', 'province', 'commune.parent', 'buyer.buyerProfile', 'moderationLogs.admin:id,full_name']);
        }, 3);
    }

    public function hide(int $demandId, User $admin, string $reason): BuyerDemand
    {
        $this->ensureActiveAdmin($admin, 'Chỉ Quản trị viên đang hoạt động mới có quyền tạm ẩn nhu cầu thu mua.');

        $cleanReason = trim($reason);
        if ($cleanReason === '') {
            throw new InvalidArgumentException('Lý do tạm ẩn nhu cầu thu mua là bắt buộc.');
        }

        return DB::transaction(function () use ($demandId, $admin, $cleanReason) {
            /** @var BuyerDemand $locked */
            $locked = BuyerDemand::where('id', $demandId)->lockForUpdate()->firstOrFail();

            if ($locked->moderation_status !== BuyerDemand::MODERATION_APPROVED) {
                throw new InvalidArgumentException('Chỉ có thể tạm ẩn nhu cầu thu mua đang ở trạng thái đã duyệt.');
            }

            $now = now();
            $locked->moderation_status = BuyerDemand::MODERATION_HIDDEN;
            $locked->moderated_by = $admin->id;
            $locked->moderated_at = $now;
            $locked->moderation_note = mb_substr($cleanReason, 0, 255);
            $locked->save();

            ModerationLog::recordForAdmin(
                $admin,
                ModerationLog::TARGET_BUYER_DEMAND,
                $locked->id,
                ModerationLog::ACTION_HIDE,
                $cleanReason,
                $now
            );

            return $locked->fresh(['crop.category', 'province', 'commune.parent', 'buyer.buyerProfile', 'moderationLogs.admin:id,full_name']);
        }, 3);
    }

    public function restore(int $demandId, User $admin, ?string $reason = null): BuyerDemand
    {
        $this->ensureActiveAdmin($admin, 'Chỉ Quản trị viên đang hoạt động mới có quyền khôi phục nhu cầu thu mua.');

        $cleanReason = $reason !== null && trim($reason) !== ''
            ? trim($reason)
            : 'Quản trị viên đã khôi phục công bố nhu cầu thu mua.';

        return DB::transaction(function () use ($demandId, $admin, $cleanReason) {
            /** @var BuyerDemand $locked */
            $locked = BuyerDemand::where('id', $demandId)->lockForUpdate()->firstOrFail();

            if ($locked->moderation_status !== BuyerDemand::MODERATION_HIDDEN) {
                throw new InvalidArgumentException('Chỉ có thể khôi phục nhu cầu thu mua đang bị tạm ẩn.');
            }

            if ($locked->status === BuyerDemand::STATUS_CANCELLED) {
                throw new InvalidArgumentException('Không thể khôi phục công bố nhu cầu thu mua đã bị hủy.');
            }

            $now = now();
            $locked->moderation_status = BuyerDemand::MODERATION_APPROVED;
            $locked->moderated_by = $admin->id;
            $locked->moderated_at = $now;
            $locked->moderation_note = mb_substr($cleanReason, 0, 255);
            $locked->published_at = $locked->published_at ?? $now;
            $locked->save();

            ModerationLog::recordForAdmin(
                $admin,
                ModerationLog::TARGET_BUYER_DEMAND,
                $locked->id,
                ModerationLog::ACTION_RESTORE,
                $cleanReason,
                $now
            );

            return $locked->fresh(['crop.category', 'province', 'commune.parent', 'buyer.buyerProfile', 'moderationLogs.admin:id,full_name']);
        }, 3);
    }

    private function ensureActiveAdmin(User $admin, string $message): void
    {
        if (! $admin->isAdmin() || $admin->isSuspended()) {
            throw new AuthorizationException($message);
        }
    }
}
