<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasApiTokens, HasFactory, Notifiable;

    /**
     * The attributes that are mass assignable.
     *
     * @var array<int, string>
     */
    protected $fillable = [
        'phone',
        'email',
        'password',
        'role',
        'account_type',
        'full_name',
        'status',
    ];

    /**
     * The attributes that should be hidden for serialization.
     *
     * @var array<int, string>
     */
    protected $hidden = [
        'password',
        'remember_token',
    ];

    /**
     * The attributes that should be cast.
     *
     * @var array<string, string>
     */
    protected $casts = [
        'password' => 'hashed',
    ];

    /**
     * The accessors to append to the model's array form.
     *
     * @var array<int, string>
     */
    protected $appends = [
        'is_profile_completed',
        'profile_status',
    ];

    /**
     * Relationship with FarmerProfile.
     */
    public function farmerProfile()
    {
        return $this->hasOne(FarmerProfile::class, 'user_id');
    }

    /**
     * Relationship with BuyerProfile.
     */
    public function buyerProfile()
    {
        return $this->hasOne(BuyerProfile::class, 'user_id');
    }

    /**
     * Relationship with ProductionArea.
     */
    public function productionAreas()
    {
        return $this->hasMany(ProductionArea::class, 'farmer_id', 'id');
    }

    /**
     * Check if profile is complete.
     */
    public function isProfileComplete(): bool
    {
        if ($this->role === 'FARMER') {
            $profile = $this->relationLoaded('farmerProfile')
                ? $this->farmerProfile
                : $this->farmerProfile()->first();

            if (! $profile) {
                return false;
            }

            return ! empty($profile->farm_name)
                && ! empty($profile->contact_person)
                && ! empty($profile->phone_contact)
                && ! empty($profile->commune_code);
        }

        if ($this->role === 'BUYER') {
            $profile = $this->relationLoaded('buyerProfile')
                ? $this->buyerProfile
                : $this->buyerProfile()->first();

            if (! $profile) {
                return false;
            }

            return ! empty($profile->company_name)
                && ! empty($profile->buyer_type)
                && ! empty($profile->commune_code)
                && ! empty($profile->address_detail);
        }

        if ($this->role === 'ADMIN') {
            return true;
        }

        return false;
    }

    /**
     * Accessor for is_profile_completed attribute.
     */
    public function getIsProfileCompletedAttribute(): bool
    {
        return $this->isProfileComplete();
    }

    /**
     * Accessor for profile_status attribute.
     */
    public function getProfileStatusAttribute(): string
    {
        return $this->isProfileComplete() ? 'COMPLETED' : 'INCOMPLETE';
    }

    /**
     * Check if user is a Farmer.
     */
    public function isFarmer(): bool
    {
        return $this->role === 'FARMER';
    }

    /**
     * Check if user is a Buyer.
     */
    public function isBuyer(): bool
    {
        return $this->role === 'BUYER';
    }

    /**
     * Check if user is an Admin.
     */
    public function isAdmin(): bool
    {
        return $this->role === 'ADMIN';
    }

    /**
     * Check if user account is Active.
     */
    public function isActive(): bool
    {
        return $this->status === 'ACTIVE';
    }

    /**
     * Check if user account is Suspended.
     */
    public function isSuspended(): bool
    {
        return $this->status === 'SUSPENDED';
    }
}
