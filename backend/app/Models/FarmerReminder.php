<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class FarmerReminder extends Model
{
    use HasFactory;

    public const TYPE_WATERING = 'WATERING';
    public const TYPE_FERTILIZING = 'FERTILIZING';
    public const TYPE_PEST_CONTROL = 'PEST_CONTROL';
    public const TYPE_HARVEST = 'HARVEST';
    public const TYPE_AGREEMENT = 'AGREEMENT';
    public const TYPE_OTHER = 'OTHER';

    /** @var array<int, string> */
    public const TYPES = [
        self::TYPE_WATERING,
        self::TYPE_FERTILIZING,
        self::TYPE_PEST_CONTROL,
        self::TYPE_HARVEST,
        self::TYPE_AGREEMENT,
        self::TYPE_OTHER,
    ];

    public const STATUS_PENDING = 'PENDING';
    public const STATUS_DONE = 'DONE';
    public const STATUS_DISMISSED = 'DISMISSED';

    /** @var array<int, string> */
    public const STATUSES = [
        self::STATUS_PENDING,
        self::STATUS_DONE,
        self::STATUS_DISMISSED,
    ];

    protected $table = 'farmer_reminders';

    protected $fillable = [
        'farmer_id',
        'production_area_id',
        'crop_season_id',
        'title',
        'reminder_type',
        'due_date',
        'due_time',
        'note',
        'status',
        'completed_at',
        'notified_at',
    ];

    protected $casts = [
        'farmer_id' => 'integer',
        'production_area_id' => 'integer',
        'crop_season_id' => 'integer',
        'due_date' => 'date:Y-m-d',
        'completed_at' => 'datetime',
        'notified_at' => 'datetime',
    ];

    public function farmer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'farmer_id');
    }

    public function productionArea(): BelongsTo
    {
        return $this->belongsTo(ProductionArea::class, 'production_area_id');
    }

    public function cropSeason(): BelongsTo
    {
        return $this->belongsTo(CropSeason::class, 'crop_season_id');
    }

    public function scopeForFarmer(Builder $query, int $farmerId): Builder
    {
        return $query->where('farmer_id', $farmerId);
    }

    public function belongsToFarmer(User $user): bool
    {
        return (int) $this->farmer_id === (int) $user->id;
    }
}
