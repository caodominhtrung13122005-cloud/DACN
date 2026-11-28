<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin \App\Models\Crop
 */
class PublicCropResource extends JsonResource
{
    /**
     * Transform the resource into an array for public listing.
     * Strictly omits internal draft, review notes, and authoring workflow fields.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'code' => $this->code,
            'slug' => $this->slug,
            'common_name' => $this->common_name,
            'scientific_name' => $this->scientific_name,
            'category' => new CropCategoryResource($this->whenLoaded('category')),
            'short_description' => $this->short_description,
            'regional_suitability' => $this->regional_suitability,
            'status' => 'verified',
            'growth_stages_count' => $this->whenCounted('growthStages'),
        ];
    }
}

