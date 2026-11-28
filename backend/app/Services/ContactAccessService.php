<?php

namespace App\Services;

use App\Models\ContactAccessLog;
use App\Models\ProcurementAgreement;
use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class ContactAccessService
{
    /**
     * Unlock counterparty contact details STRICTLY after dual confirmation (CONFIRMED or COMPLETED)
     * while both parties remain ACTIVE, and write an immutable audit entry in contact_access_logs.
     * Strictly NEVER exposes private GPS coordinates or unpublished farm/season data.
     *
     * @return array{
     *   agreement_id: int,
     *   agreement_code: string,
     *   listing_id: int,
     *   counterparty_role: string,
     *   display_name: string,
     *   contact_person: string,
     *   contact: array{phone: ?string, zalo_phone: ?string, facebook_url: ?string, email: ?string},
     *   logged_channels: array<int, string>,
     *   accessed_at: string
     * }
     */
    public function accessCounterpartyContact(
        ProcurementAgreement $agreement,
        User $actor,
        ?string $requestedChannel = null,
        ?string $ipAddress = null
    ): array {
        $fresh = ProcurementAgreement::with([
            'farmer.farmerProfile',
            'buyer.buyerProfile',
        ])->findOrFail($agreement->id);

        if (! $actor->isActive() || ! $fresh->isParty($actor)) {
            throw new AuthorizationException('Bạn không có quyền truy cập thông tin liên hệ của thỏa thuận này.');
        }

        if (! $fresh->isDualConfirmed()) {
            throw new AuthorizationException(
                'Thông tin liên hệ chỉ được mở sau khi cả Nông dân và Thương nhân đều đã xác nhận thỏa thuận hợp lệ.'
            );
        }

        $isFarmerViewingBuyer = $fresh->isFarmerParty($actor);
        $counterparty = $isFarmerViewingBuyer ? $fresh->buyer : $fresh->farmer;

        if (! $counterparty || ! $counterparty->isActive()) {
            throw new AuthorizationException(
                'Tài khoản đối tác hiện không ở trạng thái hoạt động, không thể mở thông tin liên hệ.'
            );
        }

        if ($isFarmerViewingBuyer) {
            $buyerProfile = $counterparty->buyerProfile;
            $displayName = $buyerProfile?->company_name ?: $counterparty->full_name;
            $contactPerson = $counterparty->full_name;
            $availableChannels = [
                ContactAccessLog::TYPE_PHONE => $this->cleanNullable($counterparty->phone),
                ContactAccessLog::TYPE_ZALO => null,
                ContactAccessLog::TYPE_FACEBOOK => null,
            ];
            $extraEmail = $this->cleanNullable($counterparty->email);
            $counterpartyRole = 'BUYER';
        } else {
            $farmerProfile = $counterparty->farmerProfile;
            $displayName = $farmerProfile?->farm_name ?: $counterparty->full_name;
            $contactPerson = $farmerProfile?->contact_person ?: $counterparty->full_name;
            $availableChannels = [
                ContactAccessLog::TYPE_PHONE => $this->cleanNullable($farmerProfile?->phone_contact)
                    ?? $this->cleanNullable($counterparty->phone),
                ContactAccessLog::TYPE_ZALO => $this->cleanNullable($farmerProfile?->zalo_phone),
                ContactAccessLog::TYPE_FACEBOOK => $this->cleanNullable($farmerProfile?->facebook_url),
            ];
            $extraEmail = null;
            $counterpartyRole = 'FARMER';
        }

        $channelsToLog = [];
        $returnedContact = [
            'phone' => null,
            'zalo_phone' => null,
            'facebook_url' => null,
            'email' => null,
        ];

        if ($requestedChannel !== null) {
            if (! in_array($requestedChannel, ContactAccessLog::TYPES, true)) {
                throw new InvalidArgumentException('Kênh liên hệ yêu cầu không hợp lệ.');
            }

            if ($availableChannels[$requestedChannel] === null) {
                throw new InvalidArgumentException('Đối tác chưa cung cấp thông tin cho kênh liên hệ này.');
            }

            $channelsToLog = [$requestedChannel];
            if ($requestedChannel === ContactAccessLog::TYPE_PHONE) {
                $returnedContact['phone'] = $availableChannels[ContactAccessLog::TYPE_PHONE];
            } elseif ($requestedChannel === ContactAccessLog::TYPE_ZALO) {
                $returnedContact['zalo_phone'] = $availableChannels[ContactAccessLog::TYPE_ZALO];
            } elseif ($requestedChannel === ContactAccessLog::TYPE_FACEBOOK) {
                $returnedContact['facebook_url'] = $availableChannels[ContactAccessLog::TYPE_FACEBOOK];
            }
        } else {
            foreach (ContactAccessLog::TYPES as $type) {
                if ($availableChannels[$type] !== null) {
                    $channelsToLog[] = $type;
                }
            }

            if ($channelsToLog === []) {
                throw new InvalidArgumentException('Đối tác hiện chưa có thông tin liên hệ khả dụng.');
            }

            $returnedContact = [
                'phone' => $availableChannels[ContactAccessLog::TYPE_PHONE],
                'zalo_phone' => $availableChannels[ContactAccessLog::TYPE_ZALO],
                'facebook_url' => $availableChannels[ContactAccessLog::TYPE_FACEBOOK],
                'email' => $extraEmail,
            ];
        }

        $now = now();
        $cleanIp = $ipAddress !== null ? mb_substr(trim($ipAddress), 0, 45) : null;

        DB::transaction(function () use ($actor, $fresh, $channelsToLog, $cleanIp, $now) {
            foreach ($channelsToLog as $channel) {
                ContactAccessLog::create([
                    'user_id' => $actor->id,
                    'harvest_listing_id' => $fresh->listing_id,
                    'contact_type' => $channel,
                    'ip_address' => $cleanIp,
                    'accessed_at' => $now,
                ]);
            }
        }, 3);

        return [
            'agreement_id' => $fresh->id,
            'agreement_code' => $fresh->code,
            'listing_id' => $fresh->listing_id,
            'counterparty_role' => $counterpartyRole,
            'display_name' => $displayName,
            'contact_person' => $contactPerson,
            'contact' => $returnedContact,
            'logged_channels' => $channelsToLog,
            'accessed_at' => $now->toIso8601String(),
        ];
    }

    /**
     * List contact access audit entries scoped strictly to the two parties of this agreement.
     */
    public function listLogsForAgreement(
        ProcurementAgreement $agreement,
        User $actor,
        int $perPage = 20
    ): LengthAwarePaginator {
        if (! $actor->isActive() || ! $agreement->isParty($actor)) {
            throw new AuthorizationException('Bạn không có quyền xem lịch sử truy cập liên hệ của thỏa thuận này.');
        }

        return ContactAccessLog::query()
            ->with('user:id,full_name,role')
            ->where('harvest_listing_id', $agreement->listing_id)
            ->whereIn('user_id', [$agreement->farmer_id, $agreement->buyer_id])
            ->orderByDesc('accessed_at')
            ->orderByDesc('id')
            ->paginate($perPage);
    }

    private function cleanNullable(?string $value): ?string
    {
        if ($value === null) {
            return null;
        }
        $trimmed = trim($value);

        return $trimmed !== '' ? $trimmed : null;
    }
}
