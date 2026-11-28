<?php

namespace App\Policies;

use App\Models\ProductionArea;
use App\Models\User;
use Illuminate\Auth\Access\HandlesAuthorization;

class ProductionAreaPolicy
{
    use HandlesAuthorization;

    /**
     * Determine whether the user can view any production areas.
     * Only authenticated Farmer can view their own production area list.
     * Guests, Buyers and unrequested roles are denied.
     */
    public function viewAny(?User $user): bool
    {
        if (! $user) {
            return false;
        }

        // Strict role check: only FARMER role allowed
        return $user->isFarmer();
    }

    /**
     * Determine whether the user can view the specific production area.
     * Only the owning Farmer can view their production area (prevents IDOR).
     */
    public function view(?User $user, ProductionArea $productionArea): bool
    {
        if (! $user) {
            return false;
        }

        // Strict ownership check: Farmer must own this production area
        return $user->isFarmer() && $user->id === $productionArea->farmer_id;
    }

    /**
     * Determine whether the user can create production areas.
     * Only authenticated FARMER with completed profile can create.
     * Guests, Buyers and incomplete profiles are denied.
     */
    public function create(?User $user): bool
    {
        if (! $user) {
            return false;
        }

        return $user->isFarmer() && $user->isProfileComplete();
    }

    /**
     * Determine whether the user can update the specific production area.
     * Only the owning Farmer can update their production area (prevents IDOR).
     * Admin is NOT allowed in S2.2.
     */
    public function update(?User $user, ProductionArea $productionArea): bool
    {
        if (! $user) {
            return false;
        }

        // Strict ownership check: Only owning FARMER can update
        return $user->isFarmer() && $user->id === $productionArea->farmer_id;
    }

    /**
     * Determine whether the user can delete the specific production area.
     * Only the owning Farmer can delete their production area (prevents IDOR).
     */
    public function delete(?User $user, ProductionArea $productionArea): bool
    {
        if (! $user) {
            return false;
        }

        return $user->isFarmer() && $user->id === $productionArea->farmer_id;
    }
}
