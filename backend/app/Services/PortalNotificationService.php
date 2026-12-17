<?php

namespace App\Services;

use App\Models\BuyerDemand;
use App\Models\FarmerReminder;
use App\Models\HarvestListing;
use App\Models\PortalNotification;
use App\Models\ProcurementAgreement;
use App\Models\PurchaseProposal;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

class PortalNotificationService
{
    /**
     * Create a persisted notification for a specific user.
     * Uses dedup_key (unique per user) when provided to avoid duplicates.
     *
     * @param array<string, mixed>|null $meta
     */
    public function createForUser(
        int $userId,
        string $role,
        string $type,
        string $title,
        string $body,
        ?string $actionUrl = null,
        string $severity = PortalNotification::SEVERITY_INFO,
        ?string $entityType = null,
        ?int $entityId = null,
        ?string $dedupKey = null,
        ?array $meta = null
    ): ?PortalNotification {
        if ($userId <= 0 || ! Schema::hasTable('portal_notifications')) {
            return null;
        }

        $payload = [
            'user_id' => $userId,
            'role' => $role,
            'type' => $type,
            'severity' => $severity,
            'title' => Str::limit(trim($title), 175, '...'),
            'body' => Str::limit(trim($body), 490, '...'),
            'action_url' => $actionUrl,
            'entity_type' => $entityType,
            'entity_id' => $entityId,
            'dedup_key' => $dedupKey !== null ? Str::limit($dedupKey, 120, '') : null,
            'meta' => $meta,
        ];

        try {
            if ($payload['dedup_key'] !== null) {
                $existing = PortalNotification::query()
                    ->where('user_id', $userId)
                    ->where('dedup_key', $payload['dedup_key'])
                    ->first();

                if ($existing) {
                    return $existing;
                }
            }

            return PortalNotification::create($payload);
        } catch (QueryException $e) {
            // Gracefully handle concurrent duplicate dedup_key race without breaking caller flow
            if ($payload['dedup_key'] !== null) {
                return PortalNotification::query()
                    ->where('user_id', $userId)
                    ->where('dedup_key', $payload['dedup_key'])
                    ->first();
            }

            Log::warning('Failed to create portal notification', [
                'user_id' => $userId,
                'type' => $type,
                'error_code' => $e->getCode(),
            ]);

            return null;
        }
    }

    /**
     * Broadcast a notification to all currently active Admin accounts.
     *
     * @param array<string, mixed>|null $meta
     */
    public function createForActiveAdmins(
        string $type,
        string $title,
        string $body,
        ?string $actionUrl = null,
        string $severity = PortalNotification::SEVERITY_ACTION,
        ?string $entityType = null,
        ?int $entityId = null,
        ?string $dedupKey = null,
        ?array $meta = null
    ): void {
        if (! Schema::hasTable('portal_notifications')) {
            return;
        }

        $adminIds = User::query()
            ->where('role', 'ADMIN')
            ->where('status', 'ACTIVE')
            ->pluck('id');

        foreach ($adminIds as $adminId) {
            $this->createForUser(
                (int) $adminId,
                'ADMIN',
                $type,
                $title,
                $body,
                $actionUrl,
                $severity,
                $entityType,
                $entityId,
                $dedupKey,
                $meta
            );
        }
    }

    // -------------------------------------------------------------------------
    // FARMER & BUYER PROPOSAL EVENTS
    // -------------------------------------------------------------------------

    public function notifyProposalSubmitted(PurchaseProposal $proposal): void
    {
        $proposal->loadMissing(['buyer.buyerProfile', 'listing.cropSeason']);

        $buyerName = $proposal->buyer?->buyerProfile?->company_name
            ?: $proposal->buyer?->full_name
            ?: 'Thương nhân';
        $cropLabel = $this->resolveListingCropLabel($proposal->listing);
        $qty = $this->formatKg($proposal->proposed_quantity_kg);

        $this->createForUser(
            (int) $proposal->farmer_id,
            'FARMER',
            'PROPOSAL_RECEIVED',
            'Có đề nghị thu mua mới',
            "{$buyerName} vừa gửi đề nghị thu mua {$qty} {$cropLabel}.",
            '/farmer/proposals',
            PortalNotification::SEVERITY_ACTION,
            'PURCHASE_PROPOSAL',
            $proposal->id
        );
    }

    public function notifyProposalWithdrawn(PurchaseProposal $proposal): void
    {
        $proposal->loadMissing(['buyer.buyerProfile', 'listing.cropSeason']);

        $buyerName = $proposal->buyer?->buyerProfile?->company_name
            ?: $proposal->buyer?->full_name
            ?: 'Thương nhân';
        $cropLabel = $this->resolveListingCropLabel($proposal->listing);

        $this->createForUser(
            (int) $proposal->farmer_id,
            'FARMER',
            'PROPOSAL_WITHDRAWN',
            'Thương nhân đã rút đề nghị thu mua',
            "{$buyerName} đã rút đề nghị thu mua đối với {$cropLabel}.",
            '/farmer/proposals',
            PortalNotification::SEVERITY_INFO,
            'PURCHASE_PROPOSAL',
            $proposal->id
        );
    }

    public function notifyProposalAccepted(PurchaseProposal $proposal, ProcurementAgreement $agreement): void
    {
        $proposal->loadMissing(['farmer.farmerProfile', 'listing.cropSeason']);

        $farmName = $proposal->farmer?->farmerProfile?->farm_name
            ?: $proposal->farmer?->full_name
            ?: 'Nhà vườn';
        $cropLabel = $this->resolveListingCropLabel($proposal->listing);
        $qty = $this->formatKg($agreement->agreed_quantity_kg);

        $this->createForUser(
            (int) $proposal->buyer_id,
            'BUYER',
            'PROPOSAL_ACCEPTED',
            'Nhà vườn đã chấp nhận đề nghị thu mua',
            "{$farmName} đã chấp nhận đề nghị {$qty} {$cropLabel}. Vui lòng kiểm tra và xác nhận thỏa thuận.",
            "/buyer/agreements?agreement_id={$agreement->id}",
            PortalNotification::SEVERITY_SUCCESS,
            'PROCUREMENT_AGREEMENT',
            $agreement->id
        );
    }

    public function notifyProposalRejected(PurchaseProposal $proposal): void
    {
        $proposal->loadMissing(['farmer.farmerProfile', 'listing.cropSeason']);

        $farmName = $proposal->farmer?->farmerProfile?->farm_name
            ?: $proposal->farmer?->full_name
            ?: 'Nhà vườn';
        $cropLabel = $this->resolveListingCropLabel($proposal->listing);
        $reasonSuffix = $proposal->response_note
            ? ' Lý do: ' . Str::limit((string) $proposal->response_note, 140, '...')
            : '';

        $this->createForUser(
            (int) $proposal->buyer_id,
            'BUYER',
            'PROPOSAL_REJECTED',
            'Đề nghị thu mua bị từ chối',
            "{$farmName} đã từ chối đề nghị thu mua {$cropLabel}.{$reasonSuffix}",
            '/buyer/proposals',
            PortalNotification::SEVERITY_WARNING,
            'PURCHASE_PROPOSAL',
            $proposal->id
        );
    }

    public function notifyFarmerQuoteSubmitted(PurchaseProposal $proposal): void
    {
        $proposal->loadMissing(['farmer.farmerProfile', 'listing.cropSeason', 'buyerDemand']);

        $farmName = $proposal->farmer?->farmerProfile?->farm_name
            ?: $proposal->farmer?->full_name
            ?: 'Nhà vườn';
        $cropLabel = $this->resolveListingCropLabel($proposal->listing);
        $qty = $this->formatKg($proposal->proposed_quantity_kg);
        $demandSuffix = $proposal->buyerDemand?->title
            ? ' cho nhu cầu "' . Str::limit((string) $proposal->buyerDemand->title, 60, '...') . '"'
            : '';

        $this->createForUser(
            (int) $proposal->buyer_id,
            'BUYER',
            'FARMER_QUOTE_RECEIVED',
            'Có báo giá mới từ nhà vườn',
            "{$farmName} vừa gửi báo giá {$qty} {$cropLabel} ({$proposal->proposed_price}){$demandSuffix}.",
            '/buyer/proposals',
            PortalNotification::SEVERITY_ACTION,
            'PURCHASE_PROPOSAL',
            $proposal->id
        );
    }

    public function notifyFarmerQuoteWithdrawn(PurchaseProposal $proposal): void
    {
        $proposal->loadMissing(['farmer.farmerProfile', 'listing.cropSeason']);

        $farmName = $proposal->farmer?->farmerProfile?->farm_name
            ?: $proposal->farmer?->full_name
            ?: 'Nhà vườn';
        $cropLabel = $this->resolveListingCropLabel($proposal->listing);

        $this->createForUser(
            (int) $proposal->buyer_id,
            'BUYER',
            'FARMER_QUOTE_WITHDRAWN',
            'Nhà vườn đã rút báo giá',
            "{$farmName} đã rút báo giá chào bán {$cropLabel}.",
            '/buyer/proposals',
            PortalNotification::SEVERITY_INFO,
            'PURCHASE_PROPOSAL',
            $proposal->id
        );
    }

    public function notifyFarmerQuoteAccepted(PurchaseProposal $proposal, ProcurementAgreement $agreement): void
    {
        $proposal->loadMissing(['buyer.buyerProfile', 'listing.cropSeason']);

        $buyerName = $proposal->buyer?->buyerProfile?->company_name
            ?: $proposal->buyer?->full_name
            ?: 'Thương nhân';
        $cropLabel = $this->resolveListingCropLabel($proposal->listing);
        $qty = $this->formatKg($agreement->agreed_quantity_kg);

        $this->createForUser(
            (int) $proposal->farmer_id,
            'FARMER',
            'FARMER_QUOTE_ACCEPTED',
            'Thương nhân đã chấp nhận báo giá của bạn',
            "{$buyerName} đã chấp nhận báo giá {$qty} {$cropLabel}. Vui lòng kiểm tra và xác nhận thỏa thuận.",
            '/farmer/proposals?tab=agreements',
            PortalNotification::SEVERITY_SUCCESS,
            'PROCUREMENT_AGREEMENT',
            $agreement->id
        );
    }

    public function notifyFarmerQuoteRejected(PurchaseProposal $proposal): void
    {
        $proposal->loadMissing(['buyer.buyerProfile', 'listing.cropSeason']);

        $buyerName = $proposal->buyer?->buyerProfile?->company_name
            ?: $proposal->buyer?->full_name
            ?: 'Thương nhân';
        $cropLabel = $this->resolveListingCropLabel($proposal->listing);
        $reasonText = $proposal->expired_reason ?: $proposal->response_note;
        $reasonSuffix = $reasonText
            ? ' Lý do: ' . Str::limit((string) $reasonText, 140, '...')
            : '';

        $this->createForUser(
            (int) $proposal->farmer_id,
            'FARMER',
            'FARMER_QUOTE_REJECTED',
            'Báo giá của bạn bị từ chối',
            "{$buyerName} đã từ chối báo giá {$cropLabel}.{$reasonSuffix}",
            '/farmer/proposals',
            PortalNotification::SEVERITY_WARNING,
            'PURCHASE_PROPOSAL',
            $proposal->id
        );
    }

    // -------------------------------------------------------------------------
    // PROCUREMENT AGREEMENT EVENTS
    // -------------------------------------------------------------------------

    public function notifyAgreementConfirmed(
        ProcurementAgreement $agreement,
        User $actor,
        bool $fullyConfirmed
    ): void {
        $agreement->loadMissing(['listing.cropSeason', 'farmer.farmerProfile', 'buyer.buyerProfile']);
        $cropLabel = $this->resolveListingCropLabel($agreement->listing);
        $qty = $this->formatKg($agreement->agreed_quantity_kg);

        $isFarmerActor = $actor->isFarmer();
        $recipientId = $isFarmerActor ? (int) $agreement->buyer_id : (int) $agreement->farmer_id;
        $recipientRole = $isFarmerActor ? 'BUYER' : 'FARMER';
        $actorLabel = $isFarmerActor
            ? ($agreement->farmer?->farmerProfile?->farm_name ?: $actor->full_name ?: 'Nhà vườn')
            : ($agreement->buyer?->buyerProfile?->company_name ?: $actor->full_name ?: 'Thương nhân');
        $actionUrl = $recipientRole === 'BUYER'
            ? "/buyer/agreements?agreement_id={$agreement->id}"
            : '/farmer/proposals?tab=agreements';

        if ($fullyConfirmed) {
            $title = 'Thỏa thuận đã được hai bên xác nhận';
            $body = "{$actorLabel} vừa xác nhận thỏa thuận {$agreement->code} ({$qty} {$cropLabel}). Hai bên đã có thể xem thông tin liên hệ.";
            $severity = PortalNotification::SEVERITY_SUCCESS;
        } else {
            $title = 'Thỏa thuận đang chờ bạn xác nhận';
            $body = "{$actorLabel} đã xác nhận thỏa thuận {$agreement->code} ({$qty} {$cropLabel}). Vui lòng xác nhận để hoàn tất cam kết.";
            $severity = PortalNotification::SEVERITY_ACTION;
        }

        $this->createForUser(
            $recipientId,
            $recipientRole,
            'AGREEMENT_CONFIRMED',
            $title,
            $body,
            $actionUrl,
            $severity,
            'PROCUREMENT_AGREEMENT',
            $agreement->id
        );
    }

    public function notifyAgreementCompleted(
        ProcurementAgreement $agreement,
        User $actor,
        bool $fullyCompleted
    ): void {
        $agreement->loadMissing(['listing.cropSeason', 'farmer.farmerProfile', 'buyer.buyerProfile']);
        $cropLabel = $this->resolveListingCropLabel($agreement->listing);

        $isFarmerActor = $actor->isFarmer();
        $recipientId = $isFarmerActor ? (int) $agreement->buyer_id : (int) $agreement->farmer_id;
        $recipientRole = $isFarmerActor ? 'BUYER' : 'FARMER';
        $actorLabel = $isFarmerActor
            ? ($agreement->farmer?->farmerProfile?->farm_name ?: $actor->full_name ?: 'Nhà vườn')
            : ($agreement->buyer?->buyerProfile?->company_name ?: $actor->full_name ?: 'Thương nhân');
        $actionUrl = $recipientRole === 'BUYER'
            ? "/buyer/agreements?agreement_id={$agreement->id}"
            : '/farmer/proposals?tab=agreements';

        $title = $fullyCompleted
            ? 'Thỏa thuận đã hoàn tất giao nhận'
            : 'Đối tác đã xác nhận hoàn tất giao nhận';
        $body = $fullyCompleted
            ? "Cả hai bên đã xác nhận hoàn tất thỏa thuận {$agreement->code} ({$cropLabel})."
            : "{$actorLabel} đã xác nhận hoàn tất thỏa thuận {$agreement->code} ({$cropLabel}). Vui lòng xác nhận khi bạn đã xong giao nhận.";

        $this->createForUser(
            $recipientId,
            $recipientRole,
            'AGREEMENT_COMPLETED',
            $title,
            $body,
            $actionUrl,
            $fullyCompleted ? PortalNotification::SEVERITY_SUCCESS : PortalNotification::SEVERITY_ACTION,
            'PROCUREMENT_AGREEMENT',
            $agreement->id
        );
    }

    public function notifyAgreementCancelled(ProcurementAgreement $agreement, User $actor): void
    {
        $agreement->loadMissing(['listing.cropSeason', 'farmer.farmerProfile', 'buyer.buyerProfile']);
        $cropLabel = $this->resolveListingCropLabel($agreement->listing);

        $isFarmerActor = $actor->isFarmer();
        $recipientId = $isFarmerActor ? (int) $agreement->buyer_id : (int) $agreement->farmer_id;
        $recipientRole = $isFarmerActor ? 'BUYER' : 'FARMER';
        $actorLabel = $isFarmerActor
            ? ($agreement->farmer?->farmerProfile?->farm_name ?: $actor->full_name ?: 'Nhà vườn')
            : ($agreement->buyer?->buyerProfile?->company_name ?: $actor->full_name ?: 'Thương nhân');
        $actionUrl = $recipientRole === 'BUYER'
            ? "/buyer/agreements?agreement_id={$agreement->id}"
            : '/farmer/proposals?tab=agreements';

        $reasonSuffix = $agreement->cancellation_reason
            ? ' Lý do: ' . Str::limit((string) $agreement->cancellation_reason, 120, '...')
            : '';

        $this->createForUser(
            $recipientId,
            $recipientRole,
            'AGREEMENT_CANCELLED',
            'Thỏa thuận chờ xác nhận đã bị hủy',
            "{$actorLabel} đã hủy thỏa thuận {$agreement->code} ({$cropLabel}).{$reasonSuffix}",
            $actionUrl,
            PortalNotification::SEVERITY_WARNING,
            'PROCUREMENT_AGREEMENT',
            $agreement->id
        );
    }

    // -------------------------------------------------------------------------
    // MODERATION EVENTS (ADMIN <-> FARMER / BUYER)
    // -------------------------------------------------------------------------

    public function notifyListingModerated(HarvestListing $listing, string $action, ?string $reason = null): void
    {
        $listing->loadMissing('cropSeason');
        $cropLabel = $this->resolveListingCropLabel($listing);
        $code = $listing->code ?: "#{$listing->id}";
        $reasonText = $reason ? ' Lý do: ' . Str::limit($reason, 140, '...') : '';

        [$type, $severity, $title, $body] = match ($action) {
            'APPROVED' => [
                'LISTING_APPROVED',
                PortalNotification::SEVERITY_SUCCESS,
                'Tin nguồn cung đã được duyệt',
                "Tin nguồn cung {$code} ({$cropLabel}) đã được Quản trị viên duyệt công bố và sẵn sàng nhận đề nghị thu mua.",
            ],
            'REJECTED' => [
                'LISTING_REJECTED',
                PortalNotification::SEVERITY_WARNING,
                'Tin nguồn cung bị từ chối',
                "Tin nguồn cung {$code} ({$cropLabel}) chưa đạt kiểm duyệt.{$reasonText}",
            ],
            'HIDDEN' => [
                'LISTING_HIDDEN',
                PortalNotification::SEVERITY_WARNING,
                'Tin nguồn cung đang tạm ẩn',
                "Tin nguồn cung {$code} ({$cropLabel}) đã được Quản trị viên tạm ẩn khỏi danh sách công bố.{$reasonText}",
            ],
            default => [
                'LISTING_RESTORED',
                PortalNotification::SEVERITY_SUCCESS,
                'Tin nguồn cung đã được khôi phục',
                "Tin nguồn cung {$code} ({$cropLabel}) đã được khôi phục hiển thị công khai.",
            ],
        };

        $this->createForUser(
            (int) $listing->farmer_id,
            'FARMER',
            $type,
            $title,
            $body,
            '/farmer/output-support?tab=listings',
            $severity,
            'HARVEST_LISTING',
            $listing->id
        );
    }

    public function notifyDemandModerated(BuyerDemand $demand, string $action, ?string $reason = null): void
    {
        $code = $demand->code ?: "#{$demand->id}";
        $cropLabel = trim((string) ($demand->crop_name ?: $demand->title ?: 'nhu cầu thu mua'));
        $reasonText = $reason ? ' Lý do: ' . Str::limit($reason, 140, '...') : '';

        [$type, $severity, $title, $body] = match ($action) {
            'APPROVED' => [
                'DEMAND_APPROVED',
                PortalNotification::SEVERITY_SUCCESS,
                'Nhu cầu thu mua đã được duyệt',
                "Nhu cầu {$code} ({$cropLabel}) đã được Quản trị viên duyệt và hiển thị để đối chiếu nguồn cung.",
            ],
            'REJECTED' => [
                'DEMAND_REJECTED',
                PortalNotification::SEVERITY_WARNING,
                'Nhu cầu thu mua bị từ chối',
                "Nhu cầu {$code} ({$cropLabel}) chưa được duyệt công bố.{$reasonText}",
            ],
            'HIDDEN' => [
                'DEMAND_HIDDEN',
                PortalNotification::SEVERITY_WARNING,
                'Nhu cầu thu mua đang tạm ẩn',
                "Nhu cầu {$code} ({$cropLabel}) đã được Quản trị viên tạm ẩn.{$reasonText}",
            ],
            default => [
                'DEMAND_RESTORED',
                PortalNotification::SEVERITY_SUCCESS,
                'Nhu cầu thu mua đã được khôi phục',
                "Nhu cầu {$code} ({$cropLabel}) đã được khôi phục hiển thị công khai.",
            ],
        };

        $this->createForUser(
            (int) $demand->buyer_id,
            'BUYER',
            $type,
            $title,
            $body,
            '/buyer/demands',
            $severity,
            'BUYER_DEMAND',
            $demand->id
        );
    }

    public function notifyAdminsListingPending(HarvestListing $listing, bool $isResubmission = false): void
    {
        $listing->loadMissing(['cropSeason', 'farmer.farmerProfile']);
        $farmName = $listing->farmer?->farmerProfile?->farm_name
            ?: $listing->farmer?->full_name
            ?: 'Nhà vườn';
        $cropLabel = $this->resolveListingCropLabel($listing);
        $code = $listing->code ?: "#{$listing->id}";

        $this->createForActiveAdmins(
            $isResubmission ? 'ADMIN_LISTING_RESUBMITTED' : 'ADMIN_LISTING_PENDING',
            $isResubmission ? 'Tin nguồn cung cần duyệt lại' : 'Tin nguồn cung mới chờ duyệt',
            $isResubmission
                ? "{$farmName} vừa cập nhật tin {$code} ({$cropLabel}) và gửi kiểm duyệt lại."
                : "{$farmName} vừa đăng tin nguồn cung {$code} ({$cropLabel}) chờ kiểm duyệt.",
            '/admin/moderation?tab=listings&status=PENDING',
            PortalNotification::SEVERITY_ACTION,
            'HARVEST_LISTING',
            $listing->id
        );
    }

    public function notifyAdminsDemandPending(BuyerDemand $demand, bool $isResubmission = false): void
    {
        $demand->loadMissing('buyer.buyerProfile');
        $buyerName = $demand->buyer?->buyerProfile?->company_name
            ?: $demand->buyer?->full_name
            ?: 'Thương nhân';
        $cropLabel = trim((string) ($demand->crop_name ?: $demand->title ?: 'nông sản'));
        $code = $demand->code ?: "#{$demand->id}";

        $this->createForActiveAdmins(
            $isResubmission ? 'ADMIN_DEMAND_RESUBMITTED' : 'ADMIN_DEMAND_PENDING',
            $isResubmission ? 'Nhu cầu thu mua cần duyệt lại' : 'Nhu cầu thu mua mới chờ duyệt',
            $isResubmission
                ? "{$buyerName} vừa cập nhật nhu cầu {$code} ({$cropLabel}) chờ kiểm duyệt lại."
                : "{$buyerName} vừa đăng nhu cầu thu mua {$code} ({$cropLabel}) chờ kiểm duyệt.",
            '/admin/moderation?tab=demands&status=PENDING',
            PortalNotification::SEVERITY_ACTION,
            'BUYER_DEMAND',
            $demand->id
        );
    }

    // -------------------------------------------------------------------------
    // SCHEDULED REMINDER SYNC (DEDUPED & PERSISTED IN MYSQL)
    // -------------------------------------------------------------------------

    public function syncScheduledNotificationsForUser(User $user): void
    {
        if (! Schema::hasTable('portal_notifications')) {
            return;
        }

        if ($user->isFarmer()) {
            $this->syncFarmerCareReminders($user);
        } elseif ($user->isBuyer()) {
            $this->syncBuyerPickupReminders($user);
        } elseif ($user->isAdmin()) {
            $this->syncAdminFlaggedItems($user);
        }
    }

    private function syncFarmerCareReminders(User $farmer): void
    {
        if (! Schema::hasTable('farmer_reminders')) {
            return;
        }

        $today = Carbon::today();
        $dueReminders = FarmerReminder::query()
            ->forFarmer($farmer->id)
            ->where('status', FarmerReminder::STATUS_PENDING)
            ->whereDate('due_date', '<=', $today->toDateString())
            ->orderBy('due_date')
            ->limit(15)
            ->get();

        foreach ($dueReminders as $reminder) {
            $dueDateStr = $reminder->due_date?->format('Y-m-d') ?? $today->toDateString();
            $dueDisplay = $reminder->due_date?->format('d/m/Y') ?? $today->format('d/m/Y');
            $isOverdue = $reminder->due_date !== null && $reminder->due_date->lt($today);

            $created = $this->createForUser(
                $farmer->id,
                'FARMER',
                'FARMER_CARE_REMINDER',
                $isOverdue ? 'Nhắc việc canh tác quá hạn' : 'Nhắc lịch chăm sóc hôm nay',
                "{$reminder->title} (hạn {$dueDisplay}).",
                '/farmer/calendar',
                $isOverdue ? PortalNotification::SEVERITY_WARNING : PortalNotification::SEVERITY_ACTION,
                'FARMER_REMINDER',
                $reminder->id,
                "farmer_reminder:{$reminder->id}:{$dueDateStr}"
            );

            if ($created && $reminder->notified_at === null) {
                $reminder->notified_at = now();
                $reminder->save();
            }
        }
    }

    private function syncBuyerPickupReminders(User $buyer): void
    {
        if (! Schema::hasTable('procurement_agreements')) {
            return;
        }

        $today = Carbon::today();
        $nextWeek = Carbon::today()->addDays(7);

        $upcomingAgreements = ProcurementAgreement::query()
            ->forBuyer($buyer->id)
            ->with(['listing.cropSeason'])
            ->whereIn('status', [
                ProcurementAgreement::STATUS_PENDING_CONFIRMATION,
                ProcurementAgreement::STATUS_CONFIRMED,
            ])
            ->whereNotNull('agreed_pickup_date')
            ->whereDate('agreed_pickup_date', '>=', $today->toDateString())
            ->whereDate('agreed_pickup_date', '<=', $nextWeek->toDateString())
            ->orderBy('agreed_pickup_date')
            ->limit(10)
            ->get();

        foreach ($upcomingAgreements as $agreement) {
            $pickupStr = $agreement->agreed_pickup_date?->format('Y-m-d') ?? $today->toDateString();
            $pickupDisplay = $agreement->agreed_pickup_date?->format('d/m/Y') ?? $today->format('d/m/Y');
            $cropLabel = $this->resolveListingCropLabel($agreement->listing);
            $qty = $this->formatKg($agreement->agreed_quantity_kg);

            $this->createForUser(
                $buyer->id,
                'BUYER',
                'BUYER_PICKUP_REMINDER',
                'Nhắc lịch thu mua sắp tới',
                "Thỏa thuận {$agreement->code} ({$qty} {$cropLabel}) dự kiến nhận hàng ngày {$pickupDisplay}.",
                "/buyer/agreements?agreement_id={$agreement->id}",
                PortalNotification::SEVERITY_INFO,
                'PROCUREMENT_AGREEMENT',
                $agreement->id,
                "buyer_pickup:{$agreement->id}:{$pickupStr}"
            );
        }
    }

    private function syncAdminFlaggedItems(User $admin): void
    {
        if (! Schema::hasTable('harvest_listings')) {
            return;
        }

        $flaggedListings = HarvestListing::query()
            ->with('cropSeason')
            ->where('moderation_status', HarvestListing::MODERATION_FLAGGED)
            ->whereNotIn('status', [HarvestListing::STATUS_CLOSED, HarvestListing::STATUS_CANCELLED])
            ->orderByDesc('updated_at')
            ->limit(10)
            ->get();

        foreach ($flaggedListings as $listing) {
            $code = $listing->code ?: "#{$listing->id}";
            $cropLabel = $this->resolveListingCropLabel($listing);

            $this->createForUser(
                $admin->id,
                'ADMIN',
                'ADMIN_CONTENT_FLAGGED',
                'Tin nguồn cung bị gắn cờ cần xem lại',
                "Tin nguồn cung {$code} ({$cropLabel}) đang ở trạng thái cần xem lại.",
                '/admin/moderation?tab=listings&status=FLAGGED',
                PortalNotification::SEVERITY_WARNING,
                'HARVEST_LISTING',
                $listing->id,
                "admin_flagged_listing:{$listing->id}"
            );
        }
    }

    private function resolveListingCropLabel(?HarvestListing $listing): string
    {
        if (! $listing) {
            return 'nông sản';
        }

        $season = $listing->cropSeason;
        if (! $season) {
            return $listing->code ?: 'nông sản';
        }

        $crop = trim((string) ($season->crop_name ?: $season->season_name ?: 'nông sản'));
        $variety = trim((string) ($season->variety ?? ''));

        return $variety !== '' ? "{$crop} ({$variety})" : $crop;
    }

    private function formatKg(mixed $value): string
    {
        $num = is_numeric($value) ? (float) $value : 0.0;
        if (abs($num - round($num)) < 0.01) {
            return number_format($num, 0, ',', '.') . ' kg';
        }

        return number_format($num, 1, ',', '.') . ' kg';
    }
}
