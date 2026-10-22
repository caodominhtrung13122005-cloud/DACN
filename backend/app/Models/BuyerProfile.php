<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BuyerProfile extends Model
{
    use HasFactory;

    protected $table = 'buyer_profiles';

    protected $fillable = [
        'user_id',
        'company_name',
        'buyer_type',
        'commune_code',
        'address_detail',
        'tax_code',
        'warehouse_info',
        'target_crops',
    ];

    /**
     * User owning this buyer profile.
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
