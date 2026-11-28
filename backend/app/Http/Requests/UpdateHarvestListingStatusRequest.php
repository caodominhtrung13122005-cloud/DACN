<?php

namespace App\Http\Requests;

use App\Models\HarvestListing;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateHarvestListingStatusRequest extends FormRequest
{
    public function authorize(): bool
    {
        $user = $this->user();

        return $user !== null && $user->isFarmer() && ! $user->isSuspended();
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'status' => [
                'required',
                'string',
                Rule::in([
                    HarvestListing::STATUS_CLOSED,
                    HarvestListing::STATUS_CANCELLED,
                ]),
            ],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'status.required' => 'Vui lòng chọn trạng thái cần cập nhật.',
            'status.in' => 'Nông dân chỉ có thể chuyển trạng thái tin sang CLOSED (đóng tin) hoặc CANCELLED (hủy tin).',
        ];
    }
}
