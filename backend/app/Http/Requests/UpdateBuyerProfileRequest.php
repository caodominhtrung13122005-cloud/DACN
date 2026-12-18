<?php

namespace App\Http\Requests;

use App\Models\AdministrativeUnit;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateBuyerProfileRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return $this->user() && $this->user()->isBuyer();
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, \Illuminate\Contracts\Validation\ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'company_name' => ['required', 'string', 'max:150'],
            'buyer_type' => [
                'required',
                Rule::in([
                    'TRADER',
                    'PURCHASING_COMPANY',
                    'WHOLESALER',
                    'PROCESSOR',
                    'EXPORTER',
                    'COOPERATIVE_BUYER',
                    'OTHER',
                ]),
            ],
            'commune_code' => ['required', 'string', 'max:20', AdministrativeUnit::communeExistsRule()],
            'address_detail' => ['required', 'string', 'max:255'],
            'tax_code' => ['nullable', 'string', 'max:30'],
            'warehouse_info' => ['nullable', 'string', 'max:1000'],
            'target_crops' => ['nullable', 'string', 'max:500'],
        ];
    }

    /**
     * Get custom error messages for validator errors.
     *
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'company_name.required' => 'Tên doanh nghiệp / đơn vị thu mua là bắt buộc.',
            'buyer_type.required' => 'Loại hình thu mua là bắt buộc.',
            'buyer_type.in' => 'Loại hình thu mua không nằm trong danh mục cho phép.',
            'commune_code.required' => 'Vui lòng chọn xã/phường trực thuộc.',
            'commune_code.exists' => 'Đơn vị hành chính cấp xã/phường không tồn tại trong danh mục hợp lệ.',
            'address_detail.required' => 'Địa chỉ chi tiết là bắt buộc đối với thương nhân.',
        ];
    }
}
