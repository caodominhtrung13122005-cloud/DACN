<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

class KnowledgeSource extends Model
{
    use HasFactory;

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
    ];

    protected $casts = [
        'accessed_at' => 'date',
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
}

