<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin \App\Models\KnowledgeSource
 */
class KnowledgeSourceResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'code' => $this->code,
            'title' => $this->title,
            'author_organization' => $this->author_organization,
            'publisher' => $this->publisher,
            'legal_decision_no' => $this->legal_decision_no,
            'url' => $this->url,
            'accessed_at' => $this->accessed_at?->toDateString(),
            'scope' => $this->scope,
            'supported_topics' => $this->supported_topics ?? [],
        ];
    }
}

