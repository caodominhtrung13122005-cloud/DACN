<?php

namespace App\Policies;

use App\Models\CropSeason;
use App\Models\User;
use Illuminate\Auth\Access\HandlesAuthorization;

class CropSeasonPolicy
{
    use HandlesAuthorization;

    /**
     * Only authenticated Farmers can view their own crop seasons.
     */
    public function viewAny(?User $user): bool
    {
        return $user !== null && $user->isFarmer();
    }

    /**
     * Only the owning Farmer can view a specific crop season.
     */
    public function view(?User $user, CropSeason $cropSeason): bool
    {
        return $user !== null && $user->isFarmer() && $cropSeason->belongsToFarmer($user);
    }

    /**
     * Only authenticated Farmers can create crop seasons (ownership of production_area_id
     * is enforced separately by Request/Service).
     */
    public function create(?User $user): bool
    {
        return $user !== null && $user->isFarmer();
    }

    /**
     * Only the owning Farmer can update a specific crop season.
     */
    public function update(?User $user, CropSeason $cropSeason): bool
    {
        return $user !== null && $user->isFarmer() && $cropSeason->belongsToFarmer($user);
    }

    /**
     * Only the owning Farmer can delete a specific crop season.
     */
    public function delete(?User $user, CropSeason $cropSeason): bool
    {
        return $user !== null && $user->isFarmer() && $cropSeason->belongsToFarmer($user);
    }
}
