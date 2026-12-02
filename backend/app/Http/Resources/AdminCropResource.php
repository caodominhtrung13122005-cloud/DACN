<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin \App\Models\Crop
 */
class AdminCropResource extends JsonResource
{
    /**
     * Transform the crop record with complete authoring & publication gate metadata for Admin.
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
            'category_id' => $this->category_id,
            'category' => new CropCategoryResource($this->whenLoaded('category')),
            'short_description' => $this->short_description,
            'soil_requirements' => $this->soil_requirements,
            'climate_requirements' => $this->climate_requirements,
            'regional_suitability' => $this->regional_suitability,
            'authoring_status' => $this->authoring_status,
            'reviewed_by' => $this->reviewed_by,
            'reviewed_at' => $this->reviewed_at?->toIso8601String(),
            'reviewer_organization' => $this->reviewer_organization,
            'is_public' => (bool) $this->is_public,
            'is_public_eligible' => $this->isPublicEligible(),
            'publication_approved_by' => $this->publication_approved_by,
            'approved_by_name' => $this->whenLoaded('approvedBy', fn () => $this->approvedBy?->full_name),
            'publication_approved_at' => $this->publication_approved_at?->toIso8601String(),
            'publication_notes' => $this->publication_notes,
            'growth_stages_count' => $this->whenCounted('growthStages'),
            'sources_count' => $this->whenCounted('sources'),
            'crop_seasons_count' => $this->whenCounted('cropSeasons'),
            'growth_stages' => CropGrowthStageResource::collection($this->whenLoaded('growthStages')),
            'sources' => AdminKnowledgeSourceResource::collection($this->whenLoaded('sources')),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
