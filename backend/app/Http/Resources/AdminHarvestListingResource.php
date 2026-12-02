<?php

namespace App\Http\Resources;

use App\Models\ModerationLog;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Admin moderation queue resource for harvest_listings.
 * Exposes review metadata (crop, season, farm name, province/commune, moderation history)
 * while strictly omitting sensitive credentials and private exact farm GPS coordinates.
 *
 * @mixin \App\Models\HarvestListing
 */
class AdminHarvestListingResource extends JsonResource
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
        $farmer = $this->relationLoaded('farmer') ? $this->farmer : null;
        $farmerProfile = $farmer && $farmer->relationLoaded('farmerProfile') ? $farmer->farmerProfile : null;
        $moderator = $this->relationLoaded('moderator') ? $this->moderator : null;

        $moderationHistory = $this->relationLoaded('moderationLogs')
            ? $this->moderationLogs
                ->take(10)
                ->map(fn (ModerationLog $log) => [
                    'id' => $log->id,
                    'action' => $log->action,
                    'reason' => $log->reason,
                    'admin_name' => $log->relationLoaded('admin') ? $log->admin?->full_name : null,
                    'created_at' => $log->created_at?->toIso8601String(),
                ])
                ->values()
                ->all()
            : [];

        return [
            'id' => $this->id,
            'code' => $this->code,
            'trace_code' => $this->trace_code,
            'crop_season_id' => $this->crop_season_id,
            'farmer_id' => $this->farmer_id,
            'expected_quantity_kg' => number_format((float) $this->expected_quantity_kg, 2, '.', ''),
            'committed_quantity_kg' => number_format((float) $this->committed_quantity_kg, 2, '.', ''),
            'reserved_quantity_kg' => number_format((float) $this->reserved_quantity_kg, 2, '.', ''),
            'available_quantity_kg' => number_format((float) $this->available_quantity_kg, 2, '.', ''),
            'expected_harvest_date' => $this->expected_harvest_date?->format('Y-m-d'),
            'harvest_window_days' => (int) $this->harvest_window_days,
            'packaging_spec' => $this->packaging_spec,
            'reference_price' => $this->reference_price,
            'status' => $this->status,
            'public_stats_consent' => (bool) $this->is_public_map_consented,
            'is_public_map_consented' => (bool) $this->is_public_map_consented,
            'moderation_status' => $this->moderation_status,
            'moderated_by' => $this->moderated_by,
            'moderator_name' => $moderator?->full_name,
            'moderated_at' => $this->moderated_at?->toIso8601String(),
            'moderation_note' => $this->moderation_note,
            'published_at' => $this->published_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
            'farmer_summary' => $farmer ? [
                'id' => $farmer->id,
                'full_name' => $farmer->full_name,
                'account_type' => $farmer->account_type,
                'farm_name' => $farmerProfile?->farm_name,
                'status' => $farmer->status,
            ] : null,
            'crop_season' => $season ? [
                'id' => $season->id,
                'season_name' => $season->season_name,
                'crop_name' => $season->crop_name,
                'variety' => $season->variety,
                'category' => $season->category,
                'status' => $season->status,
                'expected_yield_kg' => $season->expected_yield_kg !== null
                    ? number_format((float) $season->expected_yield_kg, 2, '.', '')
                    : null,
            ] : null,
            'location' => [
                'production_area_id' => $area?->id,
                'production_area_name' => $area?->name,
                'farming_standard' => $area?->farming_standard,
                'commune_code' => $commune?->code,
                'commune_name' => $commune?->name,
                'province_code' => $province?->code,
                'province_name' => $province?->name,
            ],
            'moderation_history' => $moderationHistory,
        ];
    }
}
