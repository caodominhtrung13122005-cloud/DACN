<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ProductionAreaResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        /** @var \App\Models\ProductionArea $this */
        $user = $request->user();
        $isOwner = $user && $user->id === $this->farmer_id;

        // Server-side privacy gate per ADR-009 & BR-033b:
        // Owner always sees their own GPS coordinates.
        // Third parties can ONLY see exact GPS if the farmer explicitly opted in (is_gps_public == true).
        $canViewExactGps = $isOwner || (bool) $this->is_gps_public;

        return [
            'id' => $this->id,
            'farmer_id' => $this->farmer_id,
            'name' => $this->name,
            'commune_code' => $this->commune_code,
            'commune' => $this->whenLoaded('commune', function () {
                return [
                    'code' => $this->commune->code,
                    'name' => $this->commune->name,
                    'level' => $this->commune->level,
                    'parent_code' => $this->commune->parent_code,
                    'historical_names' => $this->commune->historical_names,
                    'centroid_latitude' => $this->commune->centroid_latitude,
                    'centroid_longitude' => $this->commune->centroid_longitude,
                    'parent' => $this->commune->relationLoaded('parent') && $this->commune->parent ? [
                        'code' => $this->commune->parent->code,
                        'name' => $this->commune->parent->name,
                        'level' => $this->commune->parent->level,
                    ] : null,
                ];
            }),
            'internal_code' => $this->internal_code,
            'certified_area_code' => $this->certified_area_code,
            'area_value' => $this->area_value,
            'area_unit' => $this->area_unit,
            'exact_latitude' => $canViewExactGps ? $this->exact_latitude : null,
            'exact_longitude' => $canViewExactGps ? $this->exact_longitude : null,
            'is_gps_public' => (bool) $this->is_gps_public,
            'farming_standard' => $this->farming_standard,
            'status' => $this->status,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
