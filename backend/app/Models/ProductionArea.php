<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ProductionArea extends Model
{
    use HasFactory;

    protected $table = 'production_areas';

    public const STATUS_ACTIVE = 'ACTIVE';
    public const STATUS_INACTIVE = 'INACTIVE';

    /**
     * The attributes that are mass assignable.
     *
     * @var array<int, string>
     */
    protected $fillable = [
        'farmer_id',
        'commune_code',
        'name',
        'internal_code',
        'certified_area_code',
        'area_value',
        'area_unit',
        'exact_latitude',
        'exact_longitude',
        'is_gps_public',
        'is_stats_public',
        'farming_standard',
        'status',
    ];

    /**
     * The model's default values for attributes.
     *
     * @var array<string, mixed>
     */
    protected $attributes = [
        'area_unit' => 'ha',
        'is_gps_public' => false,
        'is_stats_public' => false,
        'status' => 'ACTIVE',
    ];

    /**
     * The attributes that should be cast.
     *
     * @var array<string, string>
     */
    protected $casts = [
        'area_value' => 'decimal:2',
        'is_gps_public' => 'boolean',
        'is_stats_public' => 'boolean',
        'exact_latitude' => 'decimal:7',
        'exact_longitude' => 'decimal:7',
    ];

    /**
     * The farmer owning this production area.
     */
    public function farmer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'farmer_id', 'id');
    }

    /**
     * The administrative commune unit.
     */
    public function commune(): BelongsTo
    {
        return $this->belongsTo(AdministrativeUnit::class, 'commune_code', 'code');
    }

    /**
     * Crop seasons cultivated in this production area.
     */
    public function cropSeasons(): HasMany
    {
        return $this->hasMany(CropSeason::class, 'production_area_id');
    }

    /**
     * Scope query to only include production areas of a specific farmer.
     */
    public function scopeForFarmer(Builder $query, int $farmerId): Builder
    {
        return $query->where('farmer_id', $farmerId);
    }

    /**
     * Scope query to only include active production areas.
     */
    public function scopeActive(Builder $query): Builder
    {
        return $query->where('status', 'ACTIVE');
    }

    /**
     * Check if exact GPS coordinates are set.
     */
    public function hasGpsCoordinates(): bool
    {
        return ! is_null($this->exact_latitude) && ! is_null($this->exact_longitude);
    }
}
