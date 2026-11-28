<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Exists;

class Crop extends Model
{
    use HasFactory;

    protected $table = 'crops';

    protected $fillable = [
        'code',
        'slug',
        'common_name',
        'scientific_name',
        'category_id',
        'short_description',
        'soil_requirements',
        'climate_requirements',
        'regional_suitability',
        'authoring_status',
        'reviewed_by',
        'reviewed_at',
        'reviewer_organization',
        'is_public',
        'publication_approved_by',
        'publication_approved_at',
        'publication_notes',
    ];

    protected $casts = [
        'is_public' => 'boolean',
        'reviewed_at' => 'datetime',
        'publication_approved_at' => 'datetime',
    ];

    /**
     * Category of the crop.
     */
    public function category(): BelongsTo
    {
        return $this->belongsTo(CropCategory::class, 'category_id');
    }

    /**
     * Growth stages of the crop.
     */
    public function growthStages(): HasMany
    {
        return $this->hasMany(CropGrowthStage::class, 'crop_id')->orderBy('order_index');
    }

    /**
     * Verified knowledge sources referenced by this crop.
     */
    public function sources(): BelongsToMany
    {
        return $this->belongsToMany(
            KnowledgeSource::class,
            'crop_knowledge_sources',
            'crop_id',
            'knowledge_source_id'
        )->withTimestamps();
    }

    /**
     * User (Admin/Owner) who authorized publication.
     */
    public function approvedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'publication_approved_by');
    }

    /**
     * Crop seasons linked to this standardized library crop.
     */
    public function cropSeasons(): HasMany
    {
        return $this->hasMany(CropSeason::class, 'crop_id');
    }

    /**
     * Scope query to strictly eligible published crops.
     * Enforces the Publication Safety Gate:
     * 1. authoring_status must be 'verified'
     * 2. is_public must be true
     * 3. reviewed_by must be present and non-empty
     * 4. reviewed_at must be present
     */
    public function scopePublished(Builder $query): Builder
    {
        return $query->where('authoring_status', 'verified')
            ->where('is_public', true)
            ->whereNotNull('reviewed_by')
            ->where('reviewed_by', '!=', '')
            ->whereNotNull('reviewed_at');
    }

    /**
     * Verify whether this individual model instance satisfies publication criteria.
     */
    public function isPublicEligible(): bool
    {
        return $this->authoring_status === 'verified'
            && $this->is_public === true
            && ! empty(trim((string) $this->reviewed_by))
            && ! is_null($this->reviewed_at);
    }

    /**
     * Shared validation rule ensuring optional crop_id references a verified & published crop.
     */
    public static function publishedExistsRule(): Exists
    {
        return Rule::exists('crops', 'id')->where(function ($query) {
            $query->where('authoring_status', 'verified')
                ->where('is_public', true)
                ->whereNotNull('reviewed_by')
                ->where('reviewed_by', '!=', '')
                ->whereNotNull('reviewed_at');
        });
    }
}

