<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin \App\Models\CropSeason
 */
class CropSeasonResource extends JsonResource
{
    /**
     * Transform the crop season resource into an array.
     * Separates season expected_yield_kg from harvest_listings totals to prevent double-counting.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $seasonExpectedYield = $this->expected_yield_kg !== null
            ? (float) $this->expected_yield_kg
            : null;
        $listedExpectedQty = (float) ($this->listed_harvest_quantity_kg ?? 0);
        $committedQty = (float) ($this->committed_harvest_quantity_kg ?? 0);
        $reservedQty = (float) ($this->reserved_harvest_quantity_kg ?? 0);

        $unlistedRemaining = $seasonExpectedYield !== null
            ? number_format(max(0.0, $seasonExpectedYield - $listedExpectedQty), 2, '.', '')
            : null;

        return [
            'id' => $this->id,
            'production_area_id' => $this->production_area_id,
            'crop_id' => $this->crop_id,
            'crop_source_mode' => $this->crop_id !== null ? 'LIBRARY' : 'CUSTOM',
            'season_name' => $this->season_name,
            'crop_name' => $this->crop_name,
            'variety' => $this->variety,
            'category' => $this->category,
            'expected_yield_kg' => $seasonExpectedYield !== null
                ? number_format($seasonExpectedYield, 2, '.', '')
                : null,
            'start_date' => $this->start_date?->format('Y-m-d'),
            'expected_harvest_start' => $this->expected_harvest_start?->format('Y-m-d'),
            'expected_harvest_end' => $this->expected_harvest_end?->format('Y-m-d'),
            'status' => $this->status,
            'is_stats_public' => (bool) $this->is_stats_public,
            'crop' => $this->whenLoaded('crop', function () {
                if (! $this->crop) {
                    return null;
                }

                return [
                    'id' => $this->crop->id,
                    'slug' => $this->crop->slug,
                    'common_name' => $this->crop->common_name,
                    'scientific_name' => $this->crop->scientific_name,
                    'category' => $this->crop->relationLoaded('category') && $this->crop->category ? [
                        'id' => $this->crop->category->id,
                        'key' => $this->crop->category->key,
                        'name' => $this->crop->category->name,
                    ] : null,
                ];
            }),
            'production_area' => $this->whenLoaded('productionArea', function () {
                return [
                    'id' => $this->productionArea->id,
                    'name' => $this->productionArea->name,
                    'area_value' => $this->productionArea->area_value,
                    'area_unit' => $this->productionArea->area_unit,
                    'status' => $this->productionArea->status,
                    'commune' => $this->productionArea->relationLoaded('commune') && $this->productionArea->commune ? [
                        'code' => $this->productionArea->commune->code,
                        'name' => $this->productionArea->commune->name,
                        'parent' => $this->productionArea->commune->relationLoaded('parent') && $this->productionArea->commune->parent ? [
                            'code' => $this->productionArea->commune->parent->code,
                            'name' => $this->productionArea->commune->parent->name,
                        ] : null,
                    ] : null,
                ];
            }),
            'harvest_output_summary' => [
                'active_listings_count' => (int) ($this->active_harvest_listings_count ?? 0),
                'total_listings_count' => (int) ($this->total_harvest_listings_count ?? $this->active_harvest_listings_count ?? 0),
                'listings_expected_quantity_kg' => number_format($listedExpectedQty, 2, '.', ''),
                'committed_quantity_kg' => number_format($committedQty, 2, '.', ''),
                'reserved_quantity_kg' => number_format($reservedQty, 2, '.', ''),
                'unlisted_expected_yield_kg' => $unlistedRemaining,
            ],
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
