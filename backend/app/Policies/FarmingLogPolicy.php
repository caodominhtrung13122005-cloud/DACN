<?php

namespace App\Policies;

use App\Models\FarmingLog;
use App\Models\User;
use Illuminate\Auth\Access\HandlesAuthorization;

class FarmingLogPolicy
{
    use HandlesAuthorization;

    /**
     * Only authenticated Farmers can list their own farming logs.
     */
    public function viewAny(?User $user): bool
    {
        return $user !== null && $user->isFarmer();
    }

    /**
     * Only the owning Farmer can view a specific farming log.
     */
    public function view(?User $user, FarmingLog $farmingLog): bool
    {
        return $user !== null && $user->isFarmer() && $farmingLog->belongsToFarmer($user);
    }

    /**
     * Only authenticated Farmers can create farming logs
     * (season ownership and status rules are enforced by FarmingLogService).
     */
    public function create(?User $user): bool
    {
        return $user !== null && $user->isFarmer();
    }

    /**
     * Only the owning Farmer can update a specific farming log.
     */
    public function update(?User $user, FarmingLog $farmingLog): bool
    {
        return $user !== null && $user->isFarmer() && $farmingLog->belongsToFarmer($user);
    }

    /**
     * Only the owning Farmer can delete a specific farming log.
     */
    public function delete(?User $user, FarmingLog $farmingLog): bool
    {
        return $user !== null && $user->isFarmer() && $farmingLog->belongsToFarmer($user);
    }
}
