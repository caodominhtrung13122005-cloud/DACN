<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class CancelProcurementAgreementRequest extends FormRequest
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
            'cancellation_reason' => ['required', 'string', 'min:3', 'max:150'],
            'cancellation_note' => ['nullable', 'string', 'max:1000'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'cancellation_reason.required' => 'Vui lòng nhập lý do hủy thỏa thuận.',
            'cancellation_reason.min' => 'Lý do hủy thỏa thuận cần tối thiểu 3 ký tự.',
            'cancellation_reason.max' => 'Lý do hủy thỏa thuận không được vượt quá 150 ký tự.',
            'cancellation_note.max' => 'Ghi chú hủy không được vượt quá 1000 ký tự.',
        ];
    }
}
