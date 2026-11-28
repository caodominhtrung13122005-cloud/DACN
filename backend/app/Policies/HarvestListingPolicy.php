<?php

namespace App\Policies;

use App\Models\HarvestListing;
use App\Models\User;
use Illuminate\Auth\Access\HandlesAuthorization;

class HarvestListingPolicy
{
    use HandlesAuthorization;

    /**
     * Only authenticated active Farmers can list their own harvest listings.
     */
    public function viewAny(?User $user): bool
    {
        return $user !== null && $user->isFarmer() && ! $user->isSuspended();
    }

    /**
     * Only the owning active Farmer can view their harvest listing.
     */
    public function view(?User $user, HarvestListing $listing): bool
    {
        return $user !== null
            && $user->isFarmer()
            && ! $user->isSuspended()
            && $listing->belongsToFarmer($user);
    }

    /**
     * Only authenticated active Farmers can create harvest listings
     * (crop_season_id ownership is enforced by Request/Service).
     */
    public function create(?User $user): bool
    {
        return $user !== null && $user->isFarmer() && ! $user->isSuspended();
    }

    /**
     * Only the owning active Farmer can update or close/cancel their harvest listing.
     */
    public function update(?User $user, HarvestListing $listing): bool
    {
        return $user !== null
            && $user->isFarmer()
            && ! $user->isSuspended()
            && $listing->belongsToFarmer($user);
    }
}
