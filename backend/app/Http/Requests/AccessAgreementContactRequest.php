<?php

namespace App\Http\Requests;

use App\Models\ContactAccessLog;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class AccessAgreementContactRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null
            && ($this->user()->isFarmer() || $this->user()->isBuyer())
            && $this->user()->isActive();
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'contact_type' => ['nullable', 'string', Rule::in(ContactAccessLog::TYPES)],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'contact_type.in' => 'Kênh liên hệ yêu cầu không hợp lệ (chỉ hỗ trợ PHONE, ZALO, FACEBOOK).',
        ];
    }
}
