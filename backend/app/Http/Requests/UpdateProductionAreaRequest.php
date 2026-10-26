<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateProductionAreaRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     * Route middleware and controller policy verify strict ownership.
     */
    public function authorize(): bool
    {
        $user = $this->user();

        return $user && $user->isFarmer();
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, \Illuminate\Contracts\Validation\ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'required', 'string', 'max:150'],
            'commune_code' => [
                'sometimes',
                'required',
                'string',
                'max:20',
                Rule::exists('administrative_units', 'code')->where(fn ($query) => $query->where('level', 'COMMUNE')),
            ],
            'area_value' => [
                'sometimes',
                'required',
                'numeric',
                'gt:0',
                'lte:999999.99',
                'regex:/^\d+(\.\d{1,2})?$/',
            ],
            'area_unit' => ['sometimes', 'required', 'string', Rule::in(['ha', 'm2'])],
            'internal_code' => ['nullable', 'string', 'max:50'],
            'certified_area_code' => ['nullable', 'string', 'max:50'],
            'farming_standard' => ['nullable', 'string', 'max:150'],
            'exact_latitude' => [
                'nullable',
                'numeric',
                'between:-90,90',
                'regex:/^-?\d+(\.\d{1,7})?$/',
            ],
            'exact_longitude' => [
                'nullable',
                'numeric',
                'between:-180,180',
                'regex:/^-?\d+(\.\d{1,7})?$/',
            ],
            'is_gps_public' => ['sometimes', 'boolean'],
            'status' => ['sometimes', 'required', 'string', Rule::in(['ACTIVE', 'INACTIVE'])],
        ];
    }

    /**
     * Configure the validator instance for GPS pair consistency during update.
     */
    public function withValidator($validator)
    {
        $validator->after(function ($validator) {
            $hasLatKey = $this->has('exact_latitude');
            $hasLngKey = $this->has('exact_longitude');

            // If neither key is sent in the PUT request, existing GPS coordinates remain untouched
            if (! $hasLatKey && ! $hasLngKey) {
                return;
            }

            $lat = $this->input('exact_latitude');
            $lng = $this->input('exact_longitude');

            $hasLat = $lat !== null && $lat !== '';
            $hasLng = $lng !== null && $lng !== '';

            // If coordinate fields are sent, either both must have numeric values or both must be null
            if ($hasLat xor $hasLng) {
                $validator->errors()->add(
                    'exact_latitude',
                    'Tọa độ GPS phải có đủ cả vĩ độ (latitude) và kinh độ (longitude), hoặc cả hai cùng để trống.'
                );
            }
        });
    }

    /**
     * Get custom error messages for validator errors.
     *
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'name.required' => 'Tên vùng sản xuất là bắt buộc.',
            'name.max' => 'Tên vùng sản xuất không được vượt quá 150 ký tự.',
            'commune_code.required' => 'Vui lòng chọn xã/phường cho vùng sản xuất.',
            'commune_code.exists' => 'Mã xã không tồn tại trong danh mục hợp lệ hoặc không phải đơn vị hành chính cấp xã.',
            'area_value.required' => 'Diện tích canh tác là bắt buộc.',
            'area_value.numeric' => 'Diện tích canh tác phải là số hợp lệ.',
            'area_value.gt' => 'Diện tích canh tác phải lớn hơn 0.',
            'area_value.lte' => 'Diện tích canh tác không được vượt quá 999,999.99.',
            'area_value.regex' => 'Diện tích canh tác không được vượt quá 2 chữ số thập phân.',
            'area_unit.required' => 'Đơn vị diện tích là bắt buộc khi cập nhật diện tích.',
            'area_unit.in' => 'Đơn vị diện tích chỉ chấp nhận ha hoặc m2.',
            'internal_code.max' => 'Mã nội bộ không được vượt quá 50 ký tự.',
            'certified_area_code.max' => 'Mã số vùng trồng không được vượt quá 50 ký tự.',
            'farming_standard.max' => 'Tiêu chuẩn canh tác không được vượt quá 150 ký tự.',
            'exact_latitude.numeric' => 'Vĩ độ phải là số hợp lệ.',
            'exact_latitude.between' => 'Vĩ độ phải nằm trong khoảng từ -90 đến 90 độ.',
            'exact_latitude.regex' => 'Vĩ độ không được vượt quá 7 chữ số thập phân.',
            'exact_longitude.numeric' => 'Kinh độ phải là số hợp lệ.',
            'exact_longitude.between' => 'Kinh độ phải nằm trong khoảng từ -180 đến 180 độ.',
            'exact_longitude.regex' => 'Kinh độ không được vượt quá 7 chữ số thập phân.',
            'is_gps_public.boolean' => 'Trạng thái công khai GPS phải là giá trị đúng/sai (boolean).',
            'status.required' => 'Trạng thái hoạt động là bắt buộc khi cập nhật trạng thái.',
            'status.in' => 'Trạng thái hoạt động chỉ chấp nhận ACTIVE hoặc INACTIVE.',
        ];
    }
}
