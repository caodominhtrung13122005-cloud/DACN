<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class BuyerDemand extends Model
{
    use HasFactory;

    public const STATUS_OPEN = 'OPEN';
    public const STATUS_CLOSED = 'CLOSED';
    public const STATUS_FULFILLED = 'FULFILLED';
    public const STATUS_CANCELLED = 'CANCELLED';

    /** @var array<int, string> */
    public const STATUSES = [
        self::STATUS_OPEN,
        self::STATUS_CLOSED,
        self::STATUS_FULFILLED,
        self::STATUS_CANCELLED,
    ];

    public const MODERATION_PENDING = 'PENDING';
    public const MODERATION_APPROVED = 'APPROVED';
    public const MODERATION_REJECTED = 'REJECTED';
    public const MODERATION_HIDDEN = 'HIDDEN';

    /** @var array<int, string> */
    public const MODERATION_STATUSES = [
        self::MODERATION_PENDING,
        self::MODERATION_APPROVED,
        self::MODERATION_REJECTED,
        self::MODERATION_HIDDEN,
    ];

    public const PICKUP_AT_FARM = 'AT_FARM';
    public const PICKUP_AT_COLLECTION_POINT = 'AT_COLLECTION_POINT';
    public const PICKUP_NEGOTIABLE = 'NEGOTIABLE';

    /** @var array<int, string> */
    public const PICKUP_METHODS = [
        self::PICKUP_AT_FARM,
        self::PICKUP_AT_COLLECTION_POINT,
        self::PICKUP_NEGOTIABLE,
    ];

    protected $table = 'buyer_demands';

    /**
     * Moderation, owner identity, and publication fields are strictly excluded from mass assignment
     * so Buyers cannot self-approve or spoof ownership.
     *
     * @var array<int, string>
     */
    protected $fillable = [
        'crop_id',
        'title',
        'crop_name',
        'variety',
        'category',
        'required_quantity_kg',
        'province_code',
        'commune_code',
        'needed_from_date',
        'needed_to_date',
        'quality_requirements',
        'pickup_method',
        'reference_price',
        'notes',
        'status',
    ];

    protected $attributes = [
        'status' => self::STATUS_OPEN,
        'moderation_status' => self::MODERATION_PENDING,
        'pickup_method' => self::PICKUP_NEGOTIABLE,
    ];

    protected $casts = [
        'buyer_id' => 'integer',
        'crop_id' => 'integer',
        'required_quantity_kg' => 'decimal:2',
        'needed_from_date' => 'date:Y-m-d',
        'needed_to_date' => 'date:Y-m-d',
        'moderated_at' => 'datetime',
        'published_at' => 'datetime',
    ];

    public function buyer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'buyer_id');
    }

    public function moderator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'moderated_by');
    }

    public function crop(): BelongsTo
    {
        return $this->belongsTo(Crop::class, 'crop_id');
    }

    public function province(): BelongsTo
    {
        return $this->belongsTo(AdministrativeUnit::class, 'province_code', 'code');
    }

    public function commune(): BelongsTo
    {
        return $this->belongsTo(AdministrativeUnit::class, 'commune_code', 'code');
    }

    public function moderationLogs(): HasMany
    {
        return $this->hasMany(ModerationLog::class, 'target_id')
            ->where('target_type', ModerationLog::TARGET_BUYER_DEMAND)
            ->orderByDesc('created_at')
            ->orderByDesc('id');
    }

    public function scopeForBuyer(Builder $query, int $buyerId): Builder
    {
        return $query->where('buyer_id', $buyerId);
    }

    /**
     * Scope to demands approved by Admin, published, OPEN, not expired, and owned by an ACTIVE Buyer.
     */
    public function scopePublishedActive(Builder $query): Builder
    {
        return $query->where('moderation_status', self::MODERATION_APPROVED)
            ->whereNotNull('published_at')
            ->where('status', self::STATUS_OPEN)
            ->whereDate('needed_to_date', '>=', now()->toDateString())
            ->whereHas('buyer', function (Builder $q) {
                $q->where('role', 'BUYER')
                    ->where('status', 'ACTIVE');
            });
    }
}
