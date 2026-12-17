<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreContactSubmissionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'full_name' => is_string($this->full_name) ? trim($this->full_name) : $this->full_name,
            'email' => is_string($this->email) ? trim(mb_strtolower($this->email)) : $this->email,
            'phone' => is_string($this->phone) ? trim($this->phone) : $this->phone,
            'message' => is_string($this->message) ? trim($this->message) : $this->message,
        ]);
    }

    /**
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [
            'full_name' => ['required', 'string', 'min:2', 'max:120'],
            'email' => ['required', 'string', 'email', 'max:160'],
            'phone' => ['required', 'string', 'min:8', 'max:25', 'regex:/^[0-9+\-\s().]{8,25}$/'],
            'message' => ['required', 'string', 'min:10', 'max:2000'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'full_name.required' => 'Vui lòng nhập họ và tên.',
            'full_name.min' => 'Họ và tên cần có ít nhất 2 ký tự.',
            'full_name.max' => 'Họ và tên không được vượt quá 120 ký tự.',
            'email.required' => 'Vui lòng nhập địa chỉ email liên hệ.',
            'email.email' => 'Địa chỉ email chưa đúng định dạng.',
            'email.max' => 'Địa chỉ email không được vượt quá 160 ký tự.',
            'phone.required' => 'Vui lòng nhập số điện thoại liên hệ.',
            'phone.min' => 'Số điện thoại cần có ít nhất 8 ký tự.',
            'phone.max' => 'Số điện thoại không được vượt quá 25 ký tự.',
            'phone.regex' => 'Số điện thoại chỉ nên chứa chữ số và các ký tự +, -, khoảng trắng.',
            'message.required' => 'Vui lòng nhập nội dung hoặc nhu cầu cần trao đổi.',
            'message.min' => 'Nội dung trao đổi cần có ít nhất 10 ký tự.',
            'message.max' => 'Nội dung trao đổi không được vượt quá 2000 ký tự.',
        ];
    }
}
