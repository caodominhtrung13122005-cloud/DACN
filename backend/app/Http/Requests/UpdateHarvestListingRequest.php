<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateHarvestListingRequest extends FormRequest
{
    public function authorize(): bool
    {
        $user = $this->user();

        return $user !== null && $user->isFarmer() && ! $user->isSuspended();
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'crop_season_id' => ['sometimes', 'required', 'integer', 'min:1'],
            'expected_quantity_kg' => ['sometimes', 'required', 'numeric', 'gt:0', 'max:9999999999.99'],
            'expected_harvest_date' => ['sometimes', 'required', 'date_format:Y-m-d'],
            'harvest_window_days' => ['sometimes', 'nullable', 'integer', 'min:1', 'max:60'],
            'packaging_spec' => ['sometimes', 'required', 'string', 'min:2', 'max:255'],
            'reference_price' => ['sometimes', 'nullable', 'string', 'max:100'],
            'public_stats_consent' => ['sometimes', 'nullable', 'boolean'],

            // Explicitly block client-side privilege/accounting manipulation
            'farmer_id' => ['prohibited'],
            'code' => ['prohibited'],
            'trace_code' => ['prohibited'],
            'status' => ['prohibited'],
            'moderation_status' => ['prohibited'],
            'moderated_by' => ['prohibited'],
            'moderated_at' => ['prohibited'],
            'moderation_note' => ['prohibited'],
            'published_at' => ['prohibited'],
            'committed_quantity_kg' => ['prohibited'],
            'reserved_quantity_kg' => ['prohibited'],
            'available_quantity_kg' => ['prohibited'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'crop_season_id.required' => 'Vui lòng chọn mùa vụ canh tác hợp lệ.',
            'expected_quantity_kg.required' => 'Khối lượng dự kiến cung ứng không được để trống.',
            'expected_quantity_kg.numeric' => 'Khối lượng dự kiến cung ứng phải là số.',
            'expected_quantity_kg.gt' => 'Khối lượng dự kiến cung ứng phải lớn hơn 0 kg.',
            'expected_harvest_date.required' => 'Ngày thu hoạch dự kiến không được để trống.',
            'expected_harvest_date.date_format' => 'Ngày thu hoạch dự kiến phải đúng định dạng YYYY-MM-DD.',
            'harvest_window_days.integer' => 'Khoảng ngày thu hoạch phải là số nguyên.',
            'harvest_window_days.min' => 'Khoảng ngày thu hoạch tối thiểu là 1 ngày.',
            'harvest_window_days.max' => 'Khoảng ngày thu hoạch tối đa là 60 ngày.',
            'packaging_spec.required' => 'Quy cách đóng gói không được để trống.',
            'packaging_spec.min' => 'Quy cách đóng gói cần tối thiểu 2 ký tự.',
            'packaging_spec.max' => 'Quy cách đóng gói không được vượt quá 255 ký tự.',
            'reference_price.max' => 'Giá tham khảo không được vượt quá 100 ký tự.',
        ];
    }
}
