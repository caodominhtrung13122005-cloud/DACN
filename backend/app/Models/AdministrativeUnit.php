<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Exists;

class AdministrativeUnit extends Model
{
    public $timestamps = false;
    protected $table = 'administrative_units';
    protected $primaryKey = 'code';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'code',
        'name',
        'level',
        'parent_code',
        'historical_names',
        'centroid_latitude',
        'centroid_longitude',
    ];

    protected $casts = [
        'centroid_latitude' => 'float',
        'centroid_longitude' => 'float',
    ];

    /**
     * Parent Province if this unit is a Commune.
     */
    public function parent(): BelongsTo
    {
        return $this->belongsTo(AdministrativeUnit::class, 'parent_code', 'code');
    }

    /**
     * Sub-communes if this unit is a Province.
     */
    public function communes(): HasMany
    {
        return $this->hasMany(AdministrativeUnit::class, 'parent_code', 'code');
    }

    /**
     * Production areas in this administrative unit.
     */
    public function productionAreas(): HasMany
    {
        return $this->hasMany(ProductionArea::class, 'commune_code', 'code');
    }

    /**
     * Canonical validation rule ensuring an administrative code exists at COMMUNE level.
     */
    public static function communeExistsRule(): Exists
    {
        return Rule::exists('administrative_units', 'code')
            ->where(fn ($query) => $query->where('level', 'COMMUNE'));
    }

    /**
     * Shared validation rule ensuring codes referencing administrative_units are PROVINCE-level.
     */
    public static function provinceExistsRule(): Exists
    {
        return Rule::exists('administrative_units', 'code')
            ->where(fn ($query) => $query->where('level', 'PROVINCE'));
    }
}

