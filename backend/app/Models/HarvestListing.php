<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class HarvestListing extends Model
{
    use HasFactory;

    public const STATUS_AVAILABLE = 'AVAILABLE';
    public const STATUS_PARTIALLY_COMMITTED = 'PARTIALLY_COMMITTED';
    public const STATUS_FULLY_COMMITTED = 'FULLY_COMMITTED';
    public const STATUS_CLOSED = 'CLOSED';
    public const STATUS_CANCELLED = 'CANCELLED';

    /** @var array<int, string> */
    public const STATUSES = [
        self::STATUS_AVAILABLE,
        self::STATUS_PARTIALLY_COMMITTED,
        self::STATUS_FULLY_COMMITTED,
        self::STATUS_CLOSED,
        self::STATUS_CANCELLED,
    ];

    public const MODERATION_PENDING = 'PENDING';
    public const MODERATION_APPROVED = 'APPROVED';
    public const MODERATION_REJECTED = 'REJECTED';
    public const MODERATION_FLAGGED = 'FLAGGED';
    public const MODERATION_HIDDEN = 'HIDDEN';

    /** @var array<int, string> */
    public const MODERATION_STATUSES = [
        self::MODERATION_PENDING,
        self::MODERATION_APPROVED,
        self::MODERATION_REJECTED,
        self::MODERATION_FLAGGED,
        self::MODERATION_HIDDEN,
    ];

    protected $table = 'harvest_listings';

    /**
     * Exclude moderation, publication, farmer_id, and accounting totals from mass assignment
     * so Farmers cannot self-approve or manipulate committed/reserved quantities.
     *
     * @var array<int, string>
     */
    protected $fillable = [
        'code',
        'crop_season_id',
        'expected_quantity_kg',
        'expected_harvest_date',
        'harvest_window_days',
        'packaging_spec',
        'reference_price',
        'trace_code',
    ];

    protected $attributes = [
        'status' => self::STATUS_AVAILABLE,
        'moderation_status' => self::MODERATION_PENDING,
        'committed_quantity_kg' => '0.00',
        'reserved_quantity_kg' => '0.00',
        'harvest_window_days' => 5,
        'is_public_map_consented' => false,
    ];

    protected $casts = [
        'expected_quantity_kg' => 'decimal:2',
        'committed_quantity_kg' => 'decimal:2',
        'reserved_quantity_kg' => 'decimal:2',
        'available_quantity_kg' => 'decimal:2',
        'expected_harvest_date' => 'date',
        'harvest_window_days' => 'integer',
        'moderated_at' => 'datetime',
        'published_at' => 'datetime',
        'is_public_map_consented' => 'boolean',
    ];

    public function farmer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'farmer_id');
    }

    public function cropSeason(): BelongsTo
    {
        return $this->belongsTo(CropSeason::class, 'crop_season_id');
    }

    public function moderator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'moderated_by');
    }

    public function moderationLogs(): HasMany
    {
        return $this->hasMany(ModerationLog::class, 'target_id')
            ->where('target_type', ModerationLog::TARGET_HARVEST_LISTING)
            ->orderByDesc('created_at')
            ->orderByDesc('id');
    }

    public function proposals(): HasMany
    {
        return $this->hasMany(PurchaseProposal::class, 'listing_id');
    }

    public function agreements(): HasMany
    {
        return $this->hasMany(ProcurementAgreement::class, 'listing_id');
    }

    public function contactAccessLogs(): HasMany
    {
        return $this->hasMany(ContactAccessLog::class, 'harvest_listing_id');
    }

    public function scopeForFarmer(Builder $query, int $farmerId): Builder
    {
        return $query->where('farmer_id', $farmerId);
    }

    public function belongsToFarmer(User $user): bool
    {
        return (int) $this->farmer_id === (int) $user->id;
    }

    /**
     * Scope to listings approved by Admin, open for discovery, from non-cancelled seasons,
     * active production areas, and active Farmers.
     */
    public function scopePublicVisible(Builder $query): Builder
    {
        return $query->where('moderation_status', self::MODERATION_APPROVED)
            ->whereNotNull('published_at')
            ->whereIn('status', [
                self::STATUS_AVAILABLE,
                self::STATUS_PARTIALLY_COMMITTED,
                self::STATUS_FULLY_COMMITTED,
            ])
            ->whereHas('farmer', function (Builder $q) {
                $q->where('role', 'FARMER')
                    ->where('status', 'ACTIVE');
            })
            ->whereHas('cropSeason', function (Builder $q) {
                $q->where('status', '!=', CropSeason::STATUS_CANCELLED)
                    ->whereHas('productionArea', function (Builder $pa) {
                        $pa->where('status', 'ACTIVE')
                            ->whereColumn('production_areas.farmer_id', 'harvest_listings.farmer_id');
                    });
            });
    }
}
