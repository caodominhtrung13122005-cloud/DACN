<?php

namespace App\Http\Requests;

use App\Models\AdministrativeUnit;
use Illuminate\Foundation\Http\FormRequest;

class UpdateFarmerProfileRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return $this->user() && $this->user()->isFarmer();
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, \Illuminate\Contracts\Validation\ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'farm_name' => ['required', 'string', 'max:150'],
            'contact_person' => ['required', 'string', 'max:100'],
            'phone_contact' => ['required', 'string', 'regex:/^0[35789][0-9]{8}$/'],
            'zalo_phone' => ['nullable', 'string', 'regex:/^0[35789][0-9]{8}$/'],
            'facebook_url' => ['nullable', 'url:http,https', 'max:255'],
            'commune_code' => ['required', 'string', 'max:20', AdministrativeUnit::communeExistsRule()],
            'address_detail' => ['nullable', 'string', 'max:255'],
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
            'farm_name.required' => 'Tên nông trại / vườn trồng là bắt buộc.',
            'contact_person.required' => 'Họ tên người liên hệ là bắt buộc.',
            'phone_contact.required' => 'Số điện thoại liên hệ là bắt buộc.',
            'phone_contact.regex' => 'Số điện thoại liên hệ không đúng định dạng 10 chữ số của Việt Nam.',
            'zalo_phone.regex' => 'Số điện thoại Zalo không đúng định dạng 10 chữ số của Việt Nam.',
            'facebook_url.url' => 'Địa chỉ Facebook không hợp lệ.',
            'commune_code.required' => 'Vui lòng chọn xã/phường trực thuộc.',
            'commune_code.exists' => 'Đơn vị hành chính cấp xã/phường không tồn tại trong danh mục hợp lệ.',
        ];
    }
}
