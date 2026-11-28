<?php

namespace App\Http\Requests;

use App\Http\Requests\Concerns\InteractsWithCropSeasonValidation;
use App\Models\CropSeason;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreCropSeasonRequest extends FormRequest
{
    use InteractsWithCropSeasonValidation;

    public function authorize(): bool
    {
        return $this->ensureRequestedAreaBelongsToFarmer();
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'production_area_id' => ['required', 'integer', 'exists:production_areas,id'],
            'crop_id' => ['nullable', 'integer', $this->publishedCropExistsRule()],
            'season_name' => ['required', 'string', 'max:100'],
            'crop_name' => ['required_without:crop_id', 'nullable', 'string', 'max:100'],
            'variety' => ['required', 'string', 'max:100'],
            'category' => ['required_without:crop_id', 'nullable', 'string', 'max:50'],
            'expected_yield_kg' => [
                'nullable',
                'numeric',
                'gt:0',
                'lte:9999999999.99',
                'regex:/^\d+(\.\d{1,2})?$/',
            ],
            'start_date' => ['required', 'date_format:Y-m-d'],
            'expected_harvest_start' => ['required', 'date_format:Y-m-d'],
            'expected_harvest_end' => ['required', 'date_format:Y-m-d'],
            'status' => ['nullable', 'string', Rule::in(CropSeason::STATUSES)],
            'is_stats_public' => ['nullable', 'boolean'],
        ];
    }

    public function withValidator($validator): void
    {
        $validator->after(function ($validator) {
            $this->validateSeasonDateOrder(
                $validator,
                $this->input('start_date'),
                $this->input('expected_harvest_start'),
                $this->input('expected_harvest_end')
            );
        });
    }
}
