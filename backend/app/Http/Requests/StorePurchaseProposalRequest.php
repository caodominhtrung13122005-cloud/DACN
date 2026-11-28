<?php

namespace App\Http\Requests;

use App\Models\PurchaseProposal;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StorePurchaseProposalRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null
            && $this->user()->isBuyer()
            && $this->user()->isActive();
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'listing_id' => ['required', 'integer', 'min:1', 'exists:harvest_listings,id'],
            'proposed_quantity_kg' => [
                'required',
                'numeric',
                'gt:0',
                'max:9999999999.99',
                'regex:/^\d+(\.\d{1,2})?$/',
            ],
            'proposed_price' => ['required', 'string', 'min:2', 'max:100'],
            'pickup_date' => ['required', 'date_format:Y-m-d'],
            'pickup_method' => ['required', 'string', Rule::in(PurchaseProposal::PICKUP_METHODS)],
            'note' => ['nullable', 'string', 'max:1000'],

            // Strictly prohibit client-supplied privileged/ownership fields
            'buyer_id' => ['prohibited'],
            'farmer_id' => ['prohibited'],
            'status' => ['prohibited'],
            'responded_at' => ['prohibited'],
            'expired_reason' => ['prohibited'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'listing_id.required' => 'Vui lòng chọn tin nguồn cung muốn gửi đề nghị.',
            'listing_id.exists' => 'Tin nguồn cung yêu cầu không tồn tại.',
            'proposed_quantity_kg.required' => 'Vui lòng nhập khối lượng đề nghị thu mua (kg).',
            'proposed_quantity_kg.gt' => 'Khối lượng đề nghị thu mua phải lớn hơn 0 kg.',
            'proposed_quantity_kg.regex' => 'Khối lượng chỉ chấp nhận tối đa 2 chữ số thập phân.',
            'proposed_price.required' => 'Vui lòng nhập mức giá đề xuất.',
            'proposed_price.max' => 'Mức giá đề xuất không được vượt quá 100 ký tự.',
            'pickup_date.required' => 'Vui lòng chọn ngày nhận hàng dự kiến.',
            'pickup_date.date_format' => 'Ngày nhận hàng phải theo định dạng YYYY-MM-DD.',
            'pickup_method.required' => 'Vui lòng chọn phương thức nhận hàng.',
            'pickup_method.in' => 'Phương thức nhận hàng không hợp lệ.',
            'note.max' => 'Ghi chú không được vượt quá 1000 ký tự.',
            'buyer_id.prohibited' => 'Không được phép truyền buyer_id từ phía client.',
            'farmer_id.prohibited' => 'Không được phép truyền farmer_id từ phía client.',
            'status.prohibited' => 'Không được phép tự thiết lập trạng thái đề nghị.',
            'responded_at.prohibited' => 'Không được phép truyền thời điểm phản hồi.',
            'expired_reason.prohibited' => 'Không được phép truyền lý do hết hạn.',
        ];
    }
}
