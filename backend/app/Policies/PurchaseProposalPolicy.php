<?php

namespace App\Policies;

use App\Models\PurchaseProposal;
use App\Models\User;

class PurchaseProposalPolicy
{
    public function viewAnyAsBuyer(User $user): bool
    {
        return $user->isBuyer() && $user->isActive();
    }

    public function viewAnyAsFarmer(User $user): bool
    {
        return $user->isFarmer() && $user->isActive();
    }

    public function create(User $user): bool
    {
        return $user->isBuyer() && $user->isActive();
    }

    public function createAsFarmer(User $user): bool
    {
        return $user->isFarmer() && $user->isActive();
    }

    public function viewAsBuyer(User $user, PurchaseProposal $proposal): bool
    {
        return $user->isActive() && $proposal->belongsToBuyer($user);
    }

    public function viewAsFarmer(User $user, PurchaseProposal $proposal): bool
    {
        return $user->isActive() && $proposal->belongsToFarmer($user);
    }

    public function withdraw(User $user, PurchaseProposal $proposal): bool
    {
        return $user->isActive()
            && $proposal->belongsToBuyer($user)
            && $proposal->isInitiatedByBuyer();
    }

    public function withdrawAsFarmer(User $user, PurchaseProposal $proposal): bool
    {
        return $user->isActive()
            && $proposal->belongsToFarmer($user)
            && $proposal->isInitiatedByFarmer();
    }

    public function respond(User $user, PurchaseProposal $proposal): bool
    {
        return $user->isActive()
            && $proposal->belongsToFarmer($user)
            && $proposal->isInitiatedByBuyer();
    }

    public function respondAsBuyer(User $user, PurchaseProposal $proposal): bool
    {
        return $user->isActive()
            && $proposal->belongsToBuyer($user)
            && $proposal->isInitiatedByFarmer();
    }
}
