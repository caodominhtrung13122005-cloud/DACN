<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ProcurementAgreement extends Model
{
    use HasFactory;

    public const STATUS_PENDING_CONFIRMATION = 'PENDING_CONFIRMATION';
    public const STATUS_CONFIRMED = 'CONFIRMED';
    public const STATUS_COMPLETED = 'COMPLETED';
    public const STATUS_CANCELLED = 'CANCELLED';

    /** @var array<int, string> */
    public const STATUSES = [
        self::STATUS_PENDING_CONFIRMATION,
        self::STATUS_CONFIRMED,
        self::STATUS_COMPLETED,
        self::STATUS_CANCELLED,
    ];

    public const CANCELLED_BY_FARMER = 'FARMER';
    public const CANCELLED_BY_BUYER = 'BUYER';
    public const CANCELLED_BY_SYSTEM = 'SYSTEM';

    public const DISCLAIMER_VI = 'Thỏa thuận thu mua được hai bên xác nhận trên hệ thống MEKAGREEN. Đây không phải chữ ký số hay hợp đồng điện tử có giá trị pháp lý.';

    protected $table = 'procurement_agreements';

    /**
     * All agreement fields are frozen snapshots or server-managed state transitions.
     *
     * @var array<int, string>
     */
    protected $fillable = [];

    protected $guarded = ['*'];

    protected $attributes = [
        'status' => self::STATUS_PENDING_CONFIRMATION,
    ];

    protected $casts = [
        'proposal_id' => 'integer',
        'listing_id' => 'integer',
        'farmer_id' => 'integer',
        'buyer_id' => 'integer',
        'agreed_quantity_kg' => 'decimal:2',
        'agreed_pickup_date' => 'date:Y-m-d',
        'farmer_confirmed_at' => 'datetime',
        'buyer_confirmed_at' => 'datetime',
        'confirmed_at' => 'datetime',
        'farmer_completed_at' => 'datetime',
        'buyer_completed_at' => 'datetime',
        'completed_at' => 'datetime',
        'completed_by_user_id' => 'integer',
        'cancelled_by_user_id' => 'integer',
        'cancelled_at' => 'datetime',
    ];

    public function proposal(): BelongsTo
    {
        return $this->belongsTo(PurchaseProposal::class, 'proposal_id');
    }

    public function listing(): BelongsTo
    {
        return $this->belongsTo(HarvestListing::class, 'listing_id');
    }

    public function farmer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'farmer_id');
    }

    public function buyer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'buyer_id');
    }

    public function completedByUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'completed_by_user_id');
    }

    public function cancelledByUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'cancelled_by_user_id');
    }

    public function scopeForFarmer(Builder $query, int $farmerId): Builder
    {
        return $query->where('farmer_id', $farmerId);
    }

    public function scopeForBuyer(Builder $query, int $buyerId): Builder
    {
        return $query->where('buyer_id', $buyerId);
    }

    public function isParty(User $user): bool
    {
        return $this->isFarmerParty($user) || $this->isBuyerParty($user);
    }

    public function isFarmerParty(User $user): bool
    {
        return $user->isFarmer() && (int) $this->farmer_id === (int) $user->id;
    }

    public function isBuyerParty(User $user): bool
    {
        return $user->isBuyer() && (int) $this->buyer_id === (int) $user->id;
    }

    public function isDualConfirmed(): bool
    {
        return in_array($this->status, [self::STATUS_CONFIRMED, self::STATUS_COMPLETED], true)
            && $this->farmer_confirmed_at !== null
            && $this->buyer_confirmed_at !== null
            && $this->confirmed_at !== null;
    }

    public function isDualCompleted(): bool
    {
        return $this->status === self::STATUS_COMPLETED
            && $this->farmer_completed_at !== null
            && $this->buyer_completed_at !== null
            && $this->completed_at !== null;
    }
}
