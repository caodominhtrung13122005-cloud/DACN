<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

class KnowledgeSource extends Model
{
    use HasFactory;

    public const SOURCE_TIERS = [
        'legal_decision',
        'research_institute',
        'extension_center',
        'university_reference',
    ];

    public const VERIFICATION_STATUSES = [
        'draft',
        'verified',
        'archived',
    ];

    protected $table = 'knowledge_sources';

    protected $fillable = [
        'code',
        'title',
        'author_organization',
        'publisher',
        'legal_decision_no',
        'url',
        'accessed_at',
        'scope',
        'supported_topics',
        'unsupported_topics',
        'source_tier',
        'version_label',
        'document_hash',
        'content_hash',
        'effective_date',
        'superseded_by_id',
        'verification_status',
        'verified_by',
        'verified_at',
        'verification_notes',
    ];

    protected $casts = [
        'accessed_at' => 'date',
        'effective_date' => 'date',
        'verified_at' => 'datetime',
        'supported_topics' => 'array',
        'unsupported_topics' => 'array',
    ];

    /**
     * Crops that reference this knowledge source.
     */
    public function crops(): BelongsToMany
    {
        return $this->belongsToMany(
            Crop::class,
            'crop_knowledge_sources',
            'knowledge_source_id',
            'crop_id'
        )->withTimestamps();
    }

    public function knowledgeChunks(): HasMany
    {
        return $this->hasMany(AgronomyKnowledgeChunk::class, 'knowledge_source_id');
    }

    public function supersededBy(): BelongsTo
    {
        return $this->belongsTo(self::class, 'superseded_by_id');
    }

    public function verifiedByUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'verified_by');
    }

    public function scopeVerified(Builder $query): Builder
    {
        return $query->where('verification_status', 'verified');
    }

    /**
     * Identity hash distinguishing a unique source document across imports/versions.
     */
    public static function computeDocumentHash(
        string $title,
        ?string $legalDecisionNo = null,
        ?string $url = null,
        ?string $code = null
    ): string {
        $normTitle = self::normalizeHashPart($title);
        $normDecision = self::normalizeHashPart((string) $legalDecisionNo);
        $normUrl = strtolower(trim((string) $url));
        $normCode = strtolower(trim((string) $code));

        $identity = $normDecision !== ''
            ? "decision:{$normDecision}|title:{$normTitle}"
            : ($normUrl !== '' ? "url:{$normUrl}|title:{$normTitle}" : "code:{$normCode}|title:{$normTitle}");

        return hash('sha256', $identity);
    }

    /**
     * Content hash detecting changes in the substantive metadata/scope of a source document.
     *
     * @param array<int, string>|null $supportedTopics
     * @param array<int, string>|null $unsupportedTopics
     */
    public static function computeContentHash(
        string $title,
        ?string $authorOrganization = null,
        ?string $publisher = null,
        ?string $legalDecisionNo = null,
        ?array $supportedTopics = null,
        ?array $unsupportedTopics = null
    ): string {
        $payload = implode('|', [
            self::normalizeHashPart($title),
            self::normalizeHashPart((string) $authorOrganization),
            self::normalizeHashPart((string) $publisher),
            self::normalizeHashPart((string) $legalDecisionNo),
            self::normalizeHashPart(implode(';', $supportedTopics ?? [])),
            self::normalizeHashPart(implode(';', $unsupportedTopics ?? [])),
        ]);

        return hash('sha256', $payload);
    }

    /**
     * Minimum provenance audit required before a KnowledgeSource can ever be marked verified.
     */
    public function passesProvenanceAudit(): bool
    {
        $hasTitle = trim((string) $this->title) !== '';
        $hasOrg = trim((string) ($this->author_organization ?: $this->publisher)) !== '';
        $hasRef = trim((string) $this->legal_decision_no) !== ''
            || (bool) filter_var(trim((string) $this->url), FILTER_VALIDATE_URL);

        return $hasTitle && $hasOrg && $hasRef;
    }

    public function toCitationArray(?string $sectionRef = null): array
    {
        $item = [
            'id' => (string) ($this->code ?: "src-{$this->id}"),
            'title' => (string) $this->title,
            'organization' => (string) ($this->author_organization ?: $this->publisher ?: 'Cơ quan chuyên môn nông nghiệp'),
        ];
        if (! empty($this->legal_decision_no)) {
            $item['legalDecisionNo'] = (string) $this->legal_decision_no;
        }
        if (! empty($this->url)) {
            $item['url'] = (string) $this->url;
        }
        if ($sectionRef !== null && trim($sectionRef) !== '') {
            $item['sectionRef'] = trim($sectionRef);
        }

        return $item;
    }

    private static function normalizeHashPart(string $value): string
    {
        $lower = mb_strtolower(trim($value));
        $ascii = Str::ascii($lower);

        return preg_replace('/\s+/', ' ', $ascii) ?: '';
    }
}
