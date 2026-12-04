<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BuyerSavedListing extends Model
{
    use HasFactory;

    protected $table = 'buyer_saved_listings';

    /** @var array<int, string> */
    protected $fillable = [
        'buyer_id',
        'harvest_listing_id',
        'note',
    ];

    protected $casts = [
        'buyer_id' => 'integer',
        'harvest_listing_id' => 'integer',
    ];

    public function buyer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'buyer_id');
    }

    public function harvestListing(): BelongsTo
    {
        return $this->belongsTo(HarvestListing::class, 'harvest_listing_id');
    }

    public function scopeForBuyer(Builder $query, int $buyerId): Builder
    {
        return $query->where('buyer_id', $buyerId);
    }

    public function belongsToBuyer(User $user): bool
    {
        return (int) $this->buyer_id === (int) $user->id;
    }
}
