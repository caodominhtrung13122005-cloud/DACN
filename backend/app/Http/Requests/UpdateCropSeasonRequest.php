<?php

namespace App\Http\Requests;

use App\Http\Requests\Concerns\InteractsWithCropSeasonValidation;
use App\Models\CropSeason;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateCropSeasonRequest extends FormRequest
{
    use InteractsWithCropSeasonValidation;

    private ?CropSeason $existingSeason = null;

    public function authorize(): bool
    {
        $user = $this->user();
        if (! $user || ! $user->isFarmer()) {
            return false;
        }

        $seasonId = $this->route('id');
        if ($seasonId !== null && ctype_digit((string) $seasonId)) {
            $existing = CropSeason::with('productionArea')->find((int) $seasonId);
            if ($existing !== null) {
                $this->existingSeason = $existing;
                if (! $user->can('update', $existing)) {
                    return false;
                }
            }
        }

        return $this->ensureRequestedAreaBelongsToFarmer();
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'production_area_id' => ['sometimes', 'required', 'integer', 'exists:production_areas,id'],
            'crop_id' => ['sometimes', 'nullable', 'integer', $this->publishedCropExistsRule()],
            'season_name' => ['sometimes', 'required', 'string', 'max:100'],
            'crop_name' => ['sometimes', 'required', 'string', 'max:100'],
            'variety' => ['sometimes', 'required', 'string', 'max:100'],
            'category' => ['sometimes', 'required', 'string', 'max:50'],
            'expected_yield_kg' => [
                'sometimes',
                'nullable',
                'numeric',
                'gt:0',
                'lte:9999999999.99',
                'regex:/^\d+(\.\d{1,2})?$/',
            ],
            'start_date' => ['sometimes', 'required', 'date_format:Y-m-d'],
            'expected_harvest_start' => ['sometimes', 'required', 'date_format:Y-m-d'],
            'expected_harvest_end' => ['sometimes', 'required', 'date_format:Y-m-d'],
            'status' => ['sometimes', 'required', 'string', Rule::in(CropSeason::STATUSES)],
            'is_stats_public' => ['sometimes', 'boolean'],
        ];
    }

    public function withValidator($validator): void
    {
        $validator->after(function ($validator) {
            if (! $this->hasAny(['start_date', 'expected_harvest_start', 'expected_harvest_end'])) {
                return;
            }

            $existing = $this->existingSeason;

            $start = $this->filled('start_date')
                ? (string) $this->input('start_date')
                : $existing?->start_date?->format('Y-m-d');
            $harvestStart = $this->filled('expected_harvest_start')
                ? (string) $this->input('expected_harvest_start')
                : $existing?->expected_harvest_start?->format('Y-m-d');
            $harvestEnd = $this->filled('expected_harvest_end')
                ? (string) $this->input('expected_harvest_end')
                : $existing?->expected_harvest_end?->format('Y-m-d');

            $this->validateSeasonDateOrder($validator, $start, $harvestStart, $harvestEnd);
        });
    }
}
