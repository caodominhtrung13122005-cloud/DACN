<?php

namespace App\Policies;

use App\Models\BuyerDemand;
use App\Models\User;
use Illuminate\Auth\Access\HandlesAuthorization;

class BuyerDemandPolicy
{
    use HandlesAuthorization;

    public function viewAny(?User $user): bool
    {
        return $user !== null && $user->isBuyer();
    }

    public function view(?User $user, BuyerDemand $buyerDemand): bool
    {
        return $user !== null && $user->isBuyer() && $user->id === $buyerDemand->buyer_id;
    }

    public function create(?User $user): bool
    {
        return $user !== null && $user->isBuyer();
    }

    public function update(?User $user, BuyerDemand $buyerDemand): bool
    {
        return $user !== null && $user->isBuyer() && $user->id === $buyerDemand->buyer_id;
    }

    public function delete(?User $user, BuyerDemand $buyerDemand): bool
    {
        return $user !== null && $user->isBuyer() && $user->id === $buyerDemand->buyer_id;
    }
}
