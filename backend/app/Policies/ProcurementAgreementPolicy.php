<?php

namespace App\Policies;

use App\Models\ProcurementAgreement;
use App\Models\User;

class ProcurementAgreementPolicy
{
    public function viewAnyAsFarmer(User $user): bool
    {
        return $user->isFarmer() && $user->isActive();
    }

    public function viewAnyAsBuyer(User $user): bool
    {
        return $user->isBuyer() && $user->isActive();
    }

    public function view(User $user, ProcurementAgreement $agreement): bool
    {
        return $user->isActive() && $agreement->isParty($user);
    }

    public function confirm(User $user, ProcurementAgreement $agreement): bool
    {
        return $user->isActive() && $agreement->isParty($user);
    }

    public function cancel(User $user, ProcurementAgreement $agreement): bool
    {
        return $user->isActive() && $agreement->isParty($user);
    }

    public function complete(User $user, ProcurementAgreement $agreement): bool
    {
        return $user->isActive() && $agreement->isParty($user);
    }

    public function accessContact(User $user, ProcurementAgreement $agreement): bool
    {
        return $user->isActive() && $agreement->isParty($user);
    }
}
