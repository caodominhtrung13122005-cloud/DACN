<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class RejectPurchaseProposalRequest extends FormRequest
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
            'reason' => ['required', 'string', 'min:3', 'max:255'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'reason.required' => 'Vui lòng nhập lý do từ chối đề nghị thu mua.',
            'reason.min' => 'Lý do từ chối cần tối thiểu 3 ký tự.',
            'reason.max' => 'Lý do từ chối không được vượt quá 255 ký tự.',
        ];
    }
}
