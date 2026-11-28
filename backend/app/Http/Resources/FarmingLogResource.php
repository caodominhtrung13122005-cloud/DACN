<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Safe API representation of a Farmer-owned FarmingLog.
 * Deliberately excludes private farm GPS coordinates (`exact_latitude`, `exact_longitude`).
 *
 * @mixin \App\Models\FarmingLog
 */
class FarmingLogResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $season = $this->relationLoaded('cropSeason') ? $this->cropSeason : null;
        $area = ($season && $season->relationLoaded('productionArea')) ? $season->productionArea : null;
        $commune = ($area && $area->relationLoaded('commune')) ? $area->commune : null;
        $province = ($commune && $commune->relationLoaded('parent')) ? $commune->parent : null;

        return [
            'id' => $this->id,
            'crop_season_id' => $this->crop_season_id,
            'log_date' => $this->log_date?->format('Y-m-d'),
            'activity_type' => $this->activity_type,
            'title' => $this->title,
            'description' => $this->description,
            'created_at' => $this->created_at?->toIso8601String(),
            'crop_season' => $season ? [
                'id' => $season->id,
                'production_area_id' => $season->production_area_id,
                'season_name' => $season->season_name,
                'crop_name' => $season->crop_name,
                'variety' => $season->variety,
                'category' => $season->category,
                'status' => $season->status,
                'start_date' => $season->start_date?->format('Y-m-d'),
                'expected_harvest_start' => $season->expected_harvest_start?->format('Y-m-d'),
                'expected_harvest_end' => $season->expected_harvest_end?->format('Y-m-d'),
            ] : null,
            'production_area' => $area ? [
                'id' => $area->id,
                'name' => $area->name,
                'area_value' => $area->area_value !== null ? (string) $area->area_value : null,
                'area_unit' => $area->area_unit,
                'status' => $area->status,
                'commune_name' => $commune?->name,
                'province_name' => $province?->name,
            ] : null,
        ];
    }
}
