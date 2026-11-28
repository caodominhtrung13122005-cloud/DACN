<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class FarmingLog extends Model
{
    use HasFactory;

    /**
     * Schema `farming_logs` only defines `created_at` (no `updated_at` column).
     */
    public const UPDATED_AT = null;

    public const ACTIVITY_WATERING = 'WATERING';
    public const ACTIVITY_FERTILIZING = 'FERTILIZING';
    public const ACTIVITY_PEST_CONTROL = 'PEST_CONTROL';
    public const ACTIVITY_WEEDING = 'WEEDING';
    public const ACTIVITY_HARVESTING = 'HARVESTING';
    public const ACTIVITY_OTHER = 'OTHER';

    /** @var array<int, string> */
    public const ACTIVITY_TYPES = [
        self::ACTIVITY_WATERING,
        self::ACTIVITY_FERTILIZING,
        self::ACTIVITY_PEST_CONTROL,
        self::ACTIVITY_WEEDING,
        self::ACTIVITY_HARVESTING,
        self::ACTIVITY_OTHER,
    ];

    protected $table = 'farming_logs';

    protected $fillable = [
        'crop_season_id',
        'log_date',
        'activity_type',
        'title',
        'description',
    ];

    protected $casts = [
        'crop_season_id' => 'integer',
        'log_date' => 'date:Y-m-d',
        'created_at' => 'datetime',
    ];

    public function cropSeason(): BelongsTo
    {
        return $this->belongsTo(CropSeason::class, 'crop_season_id');
    }

    public function scopeForFarmer(Builder $query, int $farmerId): Builder
    {
        return $query->whereHas('cropSeason.productionArea', function (Builder $q) use ($farmerId) {
            $q->where('farmer_id', $farmerId);
        });
    }

    public function belongsToFarmer(User $user): bool
    {
        $season = $this->relationLoaded('cropSeason')
            ? $this->cropSeason
            : $this->cropSeason()->with('productionArea')->first();

        return $season !== null && $season->belongsToFarmer($user);
    }
}
