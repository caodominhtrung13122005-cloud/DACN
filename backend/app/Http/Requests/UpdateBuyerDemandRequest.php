<?php

namespace App\Http\Requests;

use App\Http\Requests\Concerns\InteractsWithBuyerDemandValidation;
use App\Models\AdministrativeUnit;
use App\Models\BuyerDemand;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateBuyerDemandRequest extends FormRequest
{
    use InteractsWithBuyerDemandValidation;

    private ?BuyerDemand $existingDemand = null;

    public function authorize(): bool
    {
        $user = $this->user();
        if (! $user || ! $user->isBuyer()) {
            return false;
        }

        $demandId = $this->route('id');
        if ($demandId !== null && ctype_digit((string) $demandId)) {
            $existing = BuyerDemand::find((int) $demandId);
            if ($existing !== null) {
                $this->existingDemand = $existing;

                return $user->can('update', $existing);
            }
        }

        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'crop_id' => ['sometimes', 'nullable', 'integer', $this->publishedCropRule()],
            'title' => ['sometimes', 'required', 'string', 'max:150'],
            'crop_name' => ['sometimes', 'required', 'string', 'max:100'],
            'variety' => ['sometimes', 'nullable', 'string', 'max:100'],
            'category' => ['sometimes', 'required', 'string', 'max:50'],
            'required_quantity_kg' => [
                'sometimes',
                'required',
                'numeric',
                'gt:0',
                'lte:9999999999.99',
                'regex:/^\d+(\.\d{1,2})?$/',
            ],
            'province_code' => ['sometimes', 'nullable', 'string', 'max:20', AdministrativeUnit::provinceExistsRule()],
            'commune_code' => ['sometimes', 'nullable', 'string', 'max:20', AdministrativeUnit::communeExistsRule()],
            'needed_from_date' => ['sometimes', 'required', 'date_format:Y-m-d'],
            'needed_to_date' => ['sometimes', 'required', 'date_format:Y-m-d'],
            'quality_requirements' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'pickup_method' => ['sometimes', 'required', 'string', $this->pickupMethodRule()],
            'reference_price' => ['sometimes', 'nullable', 'string', 'max:100'],
            'notes' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'status' => ['sometimes', 'required', 'string', Rule::in(BuyerDemand::STATUSES)],
        ];
    }

    public function withValidator($validator): void
    {
        $validator->after(function ($validator) {
            $existing = $this->existingDemand;

            $hasProvinceKey = $this->exists('province_code');
            $province = $hasProvinceKey
                ? $this->input('province_code')
                : $existing?->province_code;
            $commune = $this->exists('commune_code')
                ? $this->input('commune_code')
                : $existing?->commune_code;

            if ($hasProvinceKey && ($province === null || $province === '') && ! empty($commune)) {
                $validator->errors()->add(
                    'commune_code',
                    'Không thể xóa Tỉnh/Thành phố khi vẫn còn chọn Xã/Phường. Vui lòng bỏ chọn Xã/Phường đồng thời hoặc giữ Tỉnh/Thành phố tương ứng.'
                );
            }

            $this->validateLocationHierarchy($validator, $province, $commune);

            if ($this->hasAny(['needed_from_date', 'needed_to_date'])) {
                $from = $this->filled('needed_from_date')
                    ? (string) $this->input('needed_from_date')
                    : $existing?->needed_from_date?->format('Y-m-d');
                $to = $this->filled('needed_to_date')
                    ? (string) $this->input('needed_to_date')
                    : $existing?->needed_to_date?->format('Y-m-d');

                $this->validateDemandDates($validator, $from, $to, false);
            }
        });
    }
}
