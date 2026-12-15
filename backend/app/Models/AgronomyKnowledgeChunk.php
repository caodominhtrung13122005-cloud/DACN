<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

class AgronomyKnowledgeChunk extends Model
{
    use HasFactory;

    public const REGIONAL_CROP_SLUG = '__regional__';

    /**
     * 12 standardized agronomy knowledge topic keys (Master Plan V2).
     *
     * @var array<int, string>
     */
    public const TOPIC_KEYS = [
        'overview_varieties',
        'soil_land_prep',
        'salinity_water_climate',
        'planting_density',
        'growth_stages',
        'pruning_canopy_flowering',
        'nutrition_fertilizer',
        'pests_insects',
        'diseases_pathology',
        'physiological_disorders',
        'harvest_postharvest',
        'standards_output_safety',
    ];

    public const VERIFICATION_STATUSES = [
        'draft',
        'source_checked',
        'verified',
        'archived',
    ];

    protected $table = 'agronomy_knowledge_chunks';

    protected $fillable = [
        'chunk_code',
        'crop_id',
        'crop_slug',
        'category_key',
        'topic_key',
        'stage_code',
        'region_scope',
        'variety_scope',
        'intent_tags',
        'title',
        'content',
        'search_text_ascii',
        'structured_metrics',
        'knowledge_source_id',
        'source_section_ref',
        'content_hash',
        'version',
        'parent_chunk_id',
        'verification_status',
        'is_active',
        'priority_weight',
        'created_by',
        'reviewed_by',
        'reviewed_at',
        'content_verified_at',
        'content_verified_by',
        'content_verified_by_name',
        'content_verified_excerpt',
        'archived_at',
    ];

    protected $casts = [
        'intent_tags' => 'array',
        'structured_metrics' => 'array',
        'is_active' => 'boolean',
        'version' => 'integer',
        'priority_weight' => 'integer',
        'reviewed_at' => 'datetime',
        'content_verified_at' => 'datetime',
        'archived_at' => 'datetime',
    ];

    public function crop(): BelongsTo
    {
        return $this->belongsTo(Crop::class, 'crop_id');
    }

    public function knowledgeSource(): BelongsTo
    {
        return $this->belongsTo(KnowledgeSource::class, 'knowledge_source_id');
    }

    public function parentChunk(): BelongsTo
    {
        return $this->belongsTo(self::class, 'parent_chunk_id');
    }

    public function childVersions(): HasMany
    {
        return $this->hasMany(self::class, 'parent_chunk_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }

    public function contentVerifier(): BelongsTo
    {
        return $this->belongsTo(User::class, 'content_verified_by');
    }

    /**
     * Whether a human reviewer has explicitly cross-checked this chunk's content & numbers
     * against the original source document (separate from `verification_status` / `reviewed_by`).
     */
    public function isContentVerified(): bool
    {
        return $this->content_verified_at !== null;
    }

    /**
     * Double-locked retrieval gate: chunk MUST be verified & active AND linked to a verified knowledge source.
     */
    public function scopeVerifiedActive(Builder $query): Builder
    {
        return $query->where('verification_status', 'verified')
            ->where('is_active', true)
            ->whereNull('archived_at')
            ->whereNotNull('knowledge_source_id')
            ->whereHas('knowledgeSource', static function (Builder $sourceQuery): void {
                $sourceQuery->where('verification_status', 'verified');
            });
    }

    public static function computeContentHash(string $cropSlug, string $topicKey, string $content): string
    {
        $normalizedContent = self::normalizeAscii($content);

        return hash('sha256', strtolower(trim($cropSlug)) . '|' . strtolower(trim($topicKey)) . '|' . $normalizedContent);
    }

    /**
     * @param array<int, string> $intentTags
     */
    public static function buildSearchTextAscii(
        string $title,
        string $content,
        string $cropSlug = '',
        string $topicKey = '',
        ?string $varietyScope = null,
        array $intentTags = []
    ): string {
        $parts = array_filter([
            $title,
            $content,
            str_replace('-', ' ', $cropSlug),
            str_replace('_', ' ', $topicKey),
            $varietyScope ?? '',
            implode(' ', $intentTags),
        ]);

        return self::normalizeAscii(implode(' ', $parts));
    }

    public static function normalizeAscii(string $value): string
    {
        $lower = mb_strtolower(trim($value));
        $ascii = Str::ascii($lower);

        return preg_replace('/\s+/', ' ', $ascii) ?: '';
    }
}
