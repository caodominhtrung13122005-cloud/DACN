<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Approved harvest listing resource exposed to authenticated Buyers.
 * Strictly respects BR-033b (no private GPS) and BR-037 (no private Farmer phone/Zalo/email)
 * and never exposes private crop_seasons.expected_yield_kg.
 *
 * @mixin \App\Models\HarvestListing
 */
class ApprovedHarvestSupplyResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $season = $this->relationLoaded('cropSeason') ? $this->cropSeason : null;
        $area = $season && $season->relationLoaded('productionArea') ? $season->productionArea : null;
        $commune = $area && $area->relationLoaded('commune') ? $area->commune : null;
        $province = $commune && $commune->relationLoaded('parent') ? $commune->parent : null;
        $farmerProfile = $this->relationLoaded('farmer') && $this->farmer?->relationLoaded('farmerProfile')
            ? $this->farmer->farmerProfile
            : null;

        $gpsPublic = $area ? (bool) $area->is_gps_public : false;

        return [
            'id' => $this->id,
            'code' => $this->code,
            'trace_code' => $this->trace_code,
            'crop_name' => $season?->crop_name,
            'variety' => $season?->variety,
            'category' => $season?->category,
            'expected_quantity_kg' => number_format((float) $this->expected_quantity_kg, 2, '.', ''),
            'reserved_quantity_kg' => number_format((float) $this->reserved_quantity_kg, 2, '.', ''),
            'committed_quantity_kg' => number_format((float) $this->committed_quantity_kg, 2, '.', ''),
            'available_quantity_kg' => number_format((float) $this->available_quantity_kg, 2, '.', ''),
            'can_submit_proposal' => in_array($this->status, ['AVAILABLE', 'PARTIALLY_COMMITTED'], true)
                && ((float) $this->available_quantity_kg > 0.0),
            'expected_harvest_date' => $this->expected_harvest_date?->format('Y-m-d'),
            'harvest_window_days' => $this->harvest_window_days,
            'packaging_spec' => $this->packaging_spec,
            'reference_price' => $this->reference_price,
            'status' => $this->status,
            'published_at' => $this->published_at?->toIso8601String(),
            'producer_summary' => [
                'farm_name' => $farmerProfile?->farm_name ?: 'Nhà vườn đã công bố nguồn cung',
                'farming_standard' => $area?->farming_standard,
            ],
            'location' => [
                'province_code' => $province?->code,
                'province_name' => $province?->name,
                'commune_code' => $commune?->code,
                'commune_name' => $commune?->name,
                'is_gps_public' => $gpsPublic,
                'display_latitude' => $gpsPublic ? $area?->exact_latitude : $commune?->centroid_latitude,
                'display_longitude' => $gpsPublic ? $area?->exact_longitude : $commune?->centroid_longitude,
            ],
        ];
    }
}
