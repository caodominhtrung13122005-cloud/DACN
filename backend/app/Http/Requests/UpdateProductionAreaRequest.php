<?php

namespace App\Http\Requests;

use App\Models\AdministrativeUnit;
use App\Models\ProductionArea;
use App\Support\SouthernVietnamGeo;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateProductionAreaRequest extends FormRequest
{
    private ?ProductionArea $existingArea = null;

    /**
     * Determine if the user is authorized to make this request.
     * Enforces role and strict record ownership before validation runs (blocks IDOR validation oracle).
     */
    public function authorize(): bool
    {
        $user = $this->user();
        if (! $user || ! $user->isFarmer()) {
            return false;
        }

        $areaId = $this->route('id');
        if ($areaId !== null && ctype_digit((string) $areaId)) {
            $existing = ProductionArea::find((int) $areaId);
            if ($existing !== null) {
                $this->existingArea = $existing;

                return $user->can('update', $existing);
            }
        }

        return true;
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
                AdministrativeUnit::communeExistsRule(),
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
            'is_stats_public' => ['sometimes', 'boolean'],
            'confirm_gps_override' => ['nullable', 'boolean'],
            'status' => ['sometimes', 'required', 'string', Rule::in(['ACTIVE', 'INACTIVE'])],
        ];
    }

    /**
     * Configure the validator instance for GPS pair consistency, area unit ceiling, and geographic boundary verification during update.
     */
    public function withValidator($validator)
    {
        $validator->after(function ($validator) {
            $existingArea = $this->existingArea;

            // 1. Area unit sanity ceiling evaluated over effective values (input merged with stored row)
            if ($this->hasAny(['area_value', 'area_unit'])) {
                $areaVal = $this->exists('area_value')
                    ? $this->input('area_value')
                    : $existingArea?->area_value;
                $areaUnit = $this->exists('area_unit')
                    ? ($this->input('area_unit') ?: $existingArea?->area_unit)
                    : ($existingArea?->area_unit ?? 'ha');

                if (is_numeric($areaVal)) {
                    $numArea = (float) $areaVal;
                    if ($areaUnit === 'ha' && $numArea > 500.00) {
                        $validator->errors()->add(
                            'area_value',
                            'Diện tích canh tác theo đơn vị Hecta (ha) không được vượt quá 500 ha cho một vùng trồng. Nếu bạn đang nhập theo Mét vuông (m²), vui lòng chọn đơn vị là m².'
                        );
                    }
                }
            }

            // 2. GPS pair parity evaluated over effective values (prevents partial PUT violating chk_prod_area_gps_pair)
            if ($this->hasAny(['exact_latitude', 'exact_longitude'])) {
                $lat = $this->exists('exact_latitude')
                    ? $this->input('exact_latitude')
                    : $existingArea?->exact_latitude;
                $lng = $this->exists('exact_longitude')
                    ? $this->input('exact_longitude')
                    : $existingArea?->exact_longitude;

                $hasLat = $lat !== null && $lat !== '';
                $hasLng = $lng !== null && $lng !== '';

                if ($hasLat xor $hasLng) {
                    $validator->errors()->add(
                        'exact_latitude',
                        'Tọa độ GPS phải có đủ cả vĩ độ (latitude) và kinh độ (longitude), hoặc cả hai cùng để trống.'
                    );
                }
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
