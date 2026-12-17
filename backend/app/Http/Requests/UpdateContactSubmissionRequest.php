<?php

namespace App\Http\Requests;

use App\Models\ContactSubmission;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateContactSubmissionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->role === 'ADMIN';
    }

    protected function prepareForValidation(): void
    {
        if (is_string($this->admin_note)) {
            $trimmed = trim($this->admin_note);
            $this->merge([
                'admin_note' => $trimmed === '' ? null : $trimmed,
            ]);
        }
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'status' => ['required', 'string', Rule::in(ContactSubmission::STATUSES)],
            'admin_note' => ['nullable', 'string', 'max:1000'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'status.required' => 'Vui lòng chọn trạng thái xử lý.',
            'status.in' => 'Trạng thái xử lý không hợp lệ.',
            'admin_note.max' => 'Ghi chú quản trị không được vượt quá 1000 ký tự.',
        ];
    }
}
