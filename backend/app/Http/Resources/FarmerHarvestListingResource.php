<?php

namespace App\Http\Resources;

use App\Models\ModerationLog;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Farmer-owned harvest listing resource.
 * Preserves clear separation between listing expected supply quantity and season expected yield,
 * and exposes moderation_history from moderation_logs for audit/reconciliation.
 *
 * @mixin \App\Models\HarvestListing
 */
class FarmerHarvestListingResource extends JsonResource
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

        $moderationHistory = $this->relationLoaded('moderationLogs')
            ? $this->moderationLogs
                ->take(10)
                ->map(fn (ModerationLog $log) => [
                    'id' => $log->id,
                    'action' => $log->action,
                    'reason' => $log->reason,
                    'created_at' => $log->created_at?->toIso8601String(),
                ])
                ->values()
                ->all()
            : [];

        $latestRejectionLog = $this->relationLoaded('moderationLogs')
            ? $this->moderationLogs->firstWhere('action', ModerationLog::ACTION_REJECT_LISTING)
            : null;

        return [
            'id' => $this->id,
            'code' => $this->code,
            'trace_code' => $this->trace_code,
            'crop_season_id' => $this->crop_season_id,
            'expected_quantity_kg' => number_format((float) $this->expected_quantity_kg, 2, '.', ''),
            'committed_quantity_kg' => number_format((float) $this->committed_quantity_kg, 2, '.', ''),
            'reserved_quantity_kg' => number_format((float) $this->reserved_quantity_kg, 2, '.', ''),
            'available_quantity_kg' => number_format((float) $this->available_quantity_kg, 2, '.', ''),
            'expected_harvest_date' => $this->expected_harvest_date?->format('Y-m-d'),
            'harvest_window_days' => (int) $this->harvest_window_days,
            'packaging_spec' => $this->packaging_spec,
            'reference_price' => $this->reference_price,
            'status' => $this->status,
            'moderation_status' => $this->moderation_status,
            'moderation_note' => $this->moderation_note,
            'last_rejection_reason' => $this->moderation_status === 'REJECTED'
                ? $this->moderation_note
                : $latestRejectionLog?->reason,
            'moderated_at' => $this->moderated_at?->toIso8601String(),
            'published_at' => $this->published_at?->toIso8601String(),
            'public_stats_consent' => (bool) $this->is_public_map_consented,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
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
                'expected_harvest_start' => $season->expected_harvest_start?->format('Y-m-d'),
                'expected_harvest_end' => $season->expected_harvest_end?->format('Y-m-d'),
            ] : null,
            'production_area' => $area ? [
                'id' => $area->id,
                'name' => $area->name,
                'status' => $area->status,
                'area_value' => number_format((float) $area->area_value, 2, '.', ''),
                'area_unit' => $area->area_unit,
                'commune_code' => $commune?->code,
                'commune_name' => $commune?->name,
                'province_code' => $province?->code,
                'province_name' => $province?->name,
            ] : null,
            'moderation_history' => $moderationHistory,
        ];
    }
}
