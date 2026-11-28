<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Contact access audit log resource.
 *
 * @mixin \App\Models\ContactAccessLog
 */
class ContactAccessLogResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $actor = $this->relationLoaded('user') ? $this->user : null;

        return [
            'id' => $this->id,
            'user_id' => $this->user_id,
            'actor_name' => $actor?->full_name,
            'actor_role' => $actor?->role,
            'harvest_listing_id' => $this->harvest_listing_id,
            'contact_type' => $this->contact_type,
            'ip_address' => $this->ip_address,
            'accessed_at' => $this->accessed_at?->toIso8601String(),
        ];
    }
}
