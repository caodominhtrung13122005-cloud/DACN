<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin \App\Models\CropGrowthStage
 */
class CropGrowthStageResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'stage_code' => $this->stage_code,
            'stage_name' => $this->stage_name,
            'order_index' => $this->order_index,
            'approximate_duration_days' => $this->approximate_duration_days,
            'description' => $this->description,
            'key_care_tasks' => $this->key_care_tasks ?? [],
            'sensitive_issues' => $this->sensitive_issues ?? [],
        ];
    }
}

