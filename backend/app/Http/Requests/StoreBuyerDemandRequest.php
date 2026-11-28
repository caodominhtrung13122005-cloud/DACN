<?php

namespace App\Http\Requests;

use App\Http\Requests\Concerns\InteractsWithBuyerDemandValidation;
use App\Models\AdministrativeUnit;
use Illuminate\Foundation\Http\FormRequest;

class StoreBuyerDemandRequest extends FormRequest
{
    use InteractsWithBuyerDemandValidation;

    public function authorize(): bool
    {
        return $this->user() !== null && $this->user()->isBuyer();
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'crop_id' => ['nullable', 'integer', $this->publishedCropRule()],
            'title' => ['required', 'string', 'max:150'],
            'crop_name' => ['required_without:crop_id', 'nullable', 'string', 'max:100'],
            'variety' => ['nullable', 'string', 'max:100'],
            'category' => ['required_without:crop_id', 'nullable', 'string', 'max:50'],
            'required_quantity_kg' => [
                'required',
                'numeric',
                'gt:0',
                'lte:9999999999.99',
                'regex:/^\d+(\.\d{1,2})?$/',
            ],
            'province_code' => ['nullable', 'string', 'max:20', AdministrativeUnit::provinceExistsRule()],
            'commune_code' => ['nullable', 'string', 'max:20', AdministrativeUnit::communeExistsRule()],
            'needed_from_date' => ['required', 'date_format:Y-m-d'],
            'needed_to_date' => ['required', 'date_format:Y-m-d'],
            'quality_requirements' => ['nullable', 'string', 'max:2000'],
            'pickup_method' => ['nullable', 'string', $this->pickupMethodRule()],
            'reference_price' => ['nullable', 'string', 'max:100'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ];
    }

    public function withValidator($validator): void
    {
        $validator->after(function ($validator) {
            $provinceCode = $this->input('province_code');
            $communeCode = $this->input('commune_code');

            if ($this->exists('province_code') && ($provinceCode === null || $provinceCode === '') && ! empty($communeCode)) {
                $validator->errors()->add(
                    'commune_code',
                    'Không thể chọn Xã/Phường khi Tỉnh/Thành phố được đặt về trống.'
                );
            }

            $this->validateLocationHierarchy($validator, $provinceCode, $communeCode);
            $this->validateDemandDates(
                $validator,
                $this->input('needed_from_date'),
                $this->input('needed_to_date'),
                true
            );
        });
    }
}
