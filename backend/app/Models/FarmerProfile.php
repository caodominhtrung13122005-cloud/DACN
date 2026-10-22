<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class FarmerProfile extends Model
{
    use HasFactory;

    protected $table = 'farmer_profiles';

    protected $fillable = [
        'user_id',
        'farm_name',
        'contact_person',
        'phone_contact',
        'zalo_phone',
        'facebook_url',
        'commune_code',
        'address_detail',
    ];

    /**
     * User owning this farmer profile.
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    /**
     * Commune administrative unit.
     */
    public function commune(): BelongsTo
    {
        return $this->belongsTo(AdministrativeUnit::class, 'commune_code', 'code');
    }
}
