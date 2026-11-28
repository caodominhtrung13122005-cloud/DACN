<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class LoginRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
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
            'phone' => [
                'required',
                'string',
                function ($attribute, $value, $fail) {
                    $val = trim($value);
                    $isPhone = (bool) preg_match('/^0[35789][0-9]{8}$/', $val);
                    $isEmail = (bool) filter_var($val, FILTER_VALIDATE_EMAIL);

                    if (! $isPhone && ! $isEmail) {
                        $fail('Vui lòng nhập số điện thoại hợp lệ (10 chữ số) hoặc địa chỉ email đúng định dạng.');
                    }
                },
            ],
            'password' => ['required', 'string'],
            'remember' => ['sometimes', 'boolean'],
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
            'phone.required' => 'Số điện thoại hoặc Email đăng nhập là bắt buộc.',
            'password.required' => 'Mật khẩu là bắt buộc.',
        ];
    }
}
