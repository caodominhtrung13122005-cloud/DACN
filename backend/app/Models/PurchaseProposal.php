<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

class PurchaseProposal extends Model
{
    use HasFactory;

    public const STATUS_PENDING = 'PENDING';
    public const STATUS_ACCEPTED = 'ACCEPTED';
    public const STATUS_REJECTED = 'REJECTED';
    public const STATUS_WITHDRAWN = 'WITHDRAWN';
    public const STATUS_EXPIRED = 'EXPIRED';

    /** @var array<int, string> */
    public const STATUSES = [
        self::STATUS_PENDING,
        self::STATUS_ACCEPTED,
        self::STATUS_REJECTED,
        self::STATUS_WITHDRAWN,
        self::STATUS_EXPIRED,
    ];

    public const PICKUP_AT_FARM = 'AT_FARM';
    public const PICKUP_AT_COLLECTION_POINT = 'AT_COLLECTION_POINT';

    /** @var array<int, string> */
    public const PICKUP_METHODS = [
        self::PICKUP_AT_FARM,
        self::PICKUP_AT_COLLECTION_POINT,
    ];

    public const INITIATED_BY_BUYER = 'BUYER';
    public const INITIATED_BY_FARMER = 'FARMER';

    /** @var array<int, string> */
    public const INITIATORS = [
        self::INITIATED_BY_BUYER,
        self::INITIATED_BY_FARMER,
    ];

    protected $table = 'purchase_proposals';

    /**
     * Exclude ownership, status, and server-managed timestamps from mass assignment.
     *
     * @var array<int, string>
     */
    protected $fillable = [
        'listing_id',
        'proposed_quantity_kg',
        'proposed_price',
        'pickup_date',
        'pickup_method',
        'note',
    ];

    protected $attributes = [
        'status' => self::STATUS_PENDING,
        'pickup_method' => self::PICKUP_AT_FARM,
        'initiated_by' => self::INITIATED_BY_BUYER,
    ];

    protected $casts = [
        'listing_id' => 'integer',
        'buyer_demand_id' => 'integer',
        'buyer_id' => 'integer',
        'farmer_id' => 'integer',
        'proposed_quantity_kg' => 'decimal:2',
        'pickup_date' => 'date:Y-m-d',
        'responded_at' => 'datetime',
    ];

    public function listing(): BelongsTo
    {
        return $this->belongsTo(HarvestListing::class, 'listing_id');
    }

    public function buyerDemand(): BelongsTo
    {
        return $this->belongsTo(BuyerDemand::class, 'buyer_demand_id');
    }

    public function buyer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'buyer_id');
    }

    public function farmer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'farmer_id');
    }

    public function agreement(): HasOne
    {
        return $this->hasOne(ProcurementAgreement::class, 'proposal_id');
    }

    public function scopeForBuyer(Builder $query, int $buyerId): Builder
    {
        return $query->where('buyer_id', $buyerId);
    }

    public function scopeForFarmer(Builder $query, int $farmerId): Builder
    {
        return $query->where('farmer_id', $farmerId);
    }

    public function belongsToBuyer(User $user): bool
    {
        return $user->isBuyer() && (int) $this->buyer_id === (int) $user->id;
    }

    public function belongsToFarmer(User $user): bool
    {
        return $user->isFarmer() && (int) $this->farmer_id === (int) $user->id;
    }

    public function isPending(): bool
    {
        return $this->status === self::STATUS_PENDING;
    }

    public function isInitiatedByFarmer(): bool
    {
        return $this->initiated_by === self::INITIATED_BY_FARMER;
    }

    public function isInitiatedByBuyer(): bool
    {
        return ! $this->isInitiatedByFarmer();
    }
}
