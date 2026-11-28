<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class CropSeason extends Model
{
    use HasFactory;

    public const STATUS_PLANNING = 'PLANNING';
    public const STATUS_ACTIVE = 'ACTIVE';
    public const STATUS_HARVESTING = 'HARVESTING';
    public const STATUS_COMPLETED = 'COMPLETED';
    public const STATUS_CANCELLED = 'CANCELLED';

    /** @var array<int, string> */
    public const STATUSES = [
        self::STATUS_PLANNING,
        self::STATUS_ACTIVE,
        self::STATUS_HARVESTING,
        self::STATUS_COMPLETED,
        self::STATUS_CANCELLED,
    ];

    protected $table = 'crop_seasons';

    protected $fillable = [
        'production_area_id',
        'crop_id',
        'season_name',
        'crop_name',
        'variety',
        'category',
        'expected_yield_kg',
        'start_date',
        'expected_harvest_start',
        'expected_harvest_end',
        'status',
        'is_stats_public',
    ];

    protected $attributes = [
        'status' => self::STATUS_ACTIVE,
        'is_stats_public' => false,
    ];

    protected $casts = [
        'production_area_id' => 'integer',
        'crop_id' => 'integer',
        'expected_yield_kg' => 'decimal:2',
        'start_date' => 'date:Y-m-d',
        'expected_harvest_start' => 'date:Y-m-d',
        'expected_harvest_end' => 'date:Y-m-d',
        'is_stats_public' => 'boolean',
    ];

    public function productionArea(): BelongsTo
    {
        return $this->belongsTo(ProductionArea::class, 'production_area_id');
    }

    public function crop(): BelongsTo
    {
        return $this->belongsTo(Crop::class, 'crop_id');
    }

    public function harvestListings(): HasMany
    {
        return $this->hasMany(HarvestListing::class, 'crop_season_id');
    }

    public function activeHarvestListings(): HasMany
    {
        return $this->harvestListings()->where('status', '!=', HarvestListing::STATUS_CANCELLED);
    }

    public function farmingLogs(): HasMany
    {
        return $this->hasMany(FarmingLog::class, 'crop_season_id');
    }

    public function scopeForFarmer(Builder $query, int $farmerId): Builder
    {
        return $query->whereHas('productionArea', function (Builder $q) use ($farmerId) {
            $q->where('farmer_id', $farmerId);
        });
    }

    public function belongsToFarmer(User $user): bool
    {
        $area = $this->relationLoaded('productionArea')
            ? $this->productionArea
            : $this->productionArea()->first();

        return $area !== null && $area->farmer_id === $user->id;
    }
}
