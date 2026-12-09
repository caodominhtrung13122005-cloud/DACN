<?php

namespace App\Services;

use App\Exceptions\StateConflictException;
use App\Models\BuyerDemand;
use App\Models\HarvestListing;
use App\Models\ModerationLog;
use App\Models\ProcurementAgreement;
use App\Models\ProductionArea;
use App\Models\PurchaseProposal;
use App\Models\User;
use App\Support\SqlLikeEscape;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class AdminUserService
{
    /**
     * Paginated list of Farmer and Buyer accounts for Admin user management.
     *
     * @param  array{role?: string|null, status?: string|null, q?: string|null}  $filters
     */
    public function listAccounts(array $filters = [], int $perPage = 20): LengthAwarePaginator
    {
        $query = User::query()
            ->whereIn('role', ['FARMER', 'BUYER'])
            ->with([
                'farmerProfile.commune.parent',
                'buyerProfile.commune.parent',
            ])
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        if (! empty($filters['role']) && in_array($filters['role'], ['FARMER', 'BUYER'], true)) {
            $query->where('role', (string) $filters['role']);
        }

        if (! empty($filters['status']) && in_array($filters['status'], ['ACTIVE', 'SUSPENDED', 'PENDING_REVIEW'], true)) {
            $query->where('status', (string) $filters['status']);
        }

        if (! empty($filters['q'])) {
            $keyword = SqlLikeEscape::contains((string) $filters['q']);
            if ($keyword !== null) {
                $query->where(function (Builder $q) use ($keyword) {
                    $q->where('full_name', 'like', $keyword)
                        ->orWhere('phone', 'like', $keyword)
                        ->orWhere('email', 'like', $keyword)
                        ->orWhereHas('farmerProfile', fn (Builder $fp) => $fp->where('farm_name', 'like', $keyword))
                        ->orWhereHas('buyerProfile', fn (Builder $bp) => $bp->where('company_name', 'like', $keyword));
                });
            }
        }

        return $query->paginate($perPage);
    }

    /**
     * Load safe Admin detail view + summary counts + account moderation history (ZERO private GPS / contact leaks).
     *
     * @return array{user: User, stats: array<string, int>, moderation_history: \Illuminate\Support\Collection<int, ModerationLog>}
     */
    public function getAccountDetail(User $target): array
    {
        if ($target->isAdmin()) {
            throw new AuthorizationException('Không thể thao tác quản lý tài khoản quản trị viên khác qua màn hình này.');
        }

        $target->load(['farmerProfile.commune.parent', 'buyerProfile.commune.parent']);

        $stats = $target->isFarmer()
            ? [
                'production_areas_count' => ProductionArea::where('farmer_id', $target->id)->count(),
                'harvest_listings_count' => HarvestListing::where('farmer_id', $target->id)->count(),
                'proposals_count' => PurchaseProposal::where('farmer_id', $target->id)->count(),
                'agreements_count' => ProcurementAgreement::where('farmer_id', $target->id)->count(),
            ]
            : [
                'buyer_demands_count' => BuyerDemand::where('buyer_id', $target->id)->count(),
                'proposals_count' => PurchaseProposal::where('buyer_id', $target->id)->count(),
                'agreements_count' => ProcurementAgreement::where('buyer_id', $target->id)->count(),
            ];

        $history = ModerationLog::query()
            ->with('admin:id,full_name')
            ->where('target_type', ModerationLog::TARGET_USER)
            ->where('target_id', $target->id)
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(20)
            ->get();

        return [
            'user' => $target,
            'stats' => $stats,
            'moderation_history' => $history,
        ];
    }

    /**
     * Suspend a FARMER or BUYER account with mandatory reason, revoke all Sanctum tokens, and write audit log.
     * Public listings/demands/map visibility automatically exclude SUSPENDED users via model scopes.
     */
    public function suspendUser(int $targetUserId, User $admin, string $reason): User
    {
        if (! $admin->isAdmin() || ! $admin->isActive()) {
            throw new AuthorizationException('Chỉ Quản trị viên đang hoạt động mới có quyền khóa tài khoản.');
        }

        if ($targetUserId === (int) $admin->id) {
            throw new InvalidArgumentException('Quản trị viên không thể tự khóa tài khoản của chính mình.');
        }

        $cleanReason = trim($reason);
        if ($cleanReason === '') {
            throw new InvalidArgumentException('Lý do khóa tài khoản là bắt buộc.');
        }

        return DB::transaction(function () use ($targetUserId, $admin, $cleanReason) {
            /** @var User $locked */
            $locked = User::where('id', $targetUserId)->lockForUpdate()->firstOrFail();

            if ($locked->isAdmin()) {
                throw new AuthorizationException('Không được phép khóa tài khoản Quản trị viên.');
            }

            if ($locked->isSuspended()) {
                throw new StateConflictException('Tài khoản này hiện đã bị khóa trước đó.');
            }

            $now = now();
            $locked->status = 'SUSPENDED';
            $locked->save();

            // Revoke all Sanctum API tokens immediately
            $locked->tokens()->delete();

            ModerationLog::recordForAdmin(
                $admin,
                ModerationLog::TARGET_USER,
                $locked->id,
                ModerationLog::ACTION_SUSPEND_USER,
                $cleanReason,
                $now
            );

            return $locked->fresh(['farmerProfile.commune.parent', 'buyerProfile.commune.parent']);
        }, 3);
    }

    /**
     * Reactivate a SUSPENDED FARMER or BUYER account with mandatory reason and write audit log.
     */
    public function activateUser(int $targetUserId, User $admin, string $reason): User
    {
        if (! $admin->isAdmin() || ! $admin->isActive()) {
            throw new AuthorizationException('Chỉ Quản trị viên đang hoạt động mới có quyền mở khóa tài khoản.');
        }

        if ($targetUserId === (int) $admin->id) {
            throw new InvalidArgumentException('Không thể thực hiện thao tác mở khóa trên tài khoản của chính mình.');
        }

        $cleanReason = trim($reason);
        if ($cleanReason === '') {
            throw new InvalidArgumentException('Lý do mở khóa tài khoản là bắt buộc.');
        }

        return DB::transaction(function () use ($targetUserId, $admin, $cleanReason) {
            /** @var User $locked */
            $locked = User::where('id', $targetUserId)->lockForUpdate()->firstOrFail();

            if ($locked->isAdmin()) {
                throw new AuthorizationException('Không được phép thay đổi trạng thái tài khoản Quản trị viên.');
            }

            if ($locked->isActive()) {
                throw new StateConflictException('Tài khoản này hiện đang hoạt động.');
            }

            $now = now();
            $locked->status = 'ACTIVE';
            $locked->save();

            ModerationLog::recordForAdmin(
                $admin,
                ModerationLog::TARGET_USER,
                $locked->id,
                ModerationLog::ACTION_RESTORE,
                $cleanReason,
                $now
            );

            return $locked->fresh(['farmerProfile.commune.parent', 'buyerProfile.commune.parent']);
        }, 3);
    }
}
