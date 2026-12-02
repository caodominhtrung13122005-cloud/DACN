<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin \App\Models\KnowledgeSource
 */
class AdminKnowledgeSourceResource extends JsonResource
{
    /**
     * Transform the knowledge source for Admin management views.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'code' => $this->code,
            'title' => $this->title,
            'author_organization' => $this->author_organization,
            'publisher' => $this->publisher,
            'legal_decision_no' => $this->legal_decision_no,
            'url' => $this->url,
            'accessed_at' => $this->accessed_at?->toDateString(),
            'scope' => $this->scope,
            'supported_topics' => $this->supported_topics ?? [],
            'unsupported_topics' => $this->unsupported_topics ?? [],
            'crops_count' => $this->whenCounted('crops'),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
