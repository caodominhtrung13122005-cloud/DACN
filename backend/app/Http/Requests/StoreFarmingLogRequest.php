<?php

namespace App\Http\Requests;

use App\Models\FarmingLog;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreFarmingLogRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null && $this->user()->isFarmer();
    }

    protected function prepareForValidation(): void
    {
        $updates = [];

        if (is_string($this->input('title'))) {
            $updates['title'] = trim($this->input('title'));
        }

        if (is_string($this->input('description'))) {
            $updates['description'] = trim($this->input('description'));
        }

        if (is_string($this->input('activity_type'))) {
            $updates['activity_type'] = strtoupper(trim($this->input('activity_type')));
        }

        if ($updates !== []) {
            $this->merge($updates);
        }
    }

    /**
     * @return array<string, \Illuminate\Contracts\Validation\ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'crop_season_id' => ['required', 'integer', 'min:1'],
            'log_date' => ['required', 'date_format:Y-m-d'],
            'activity_type' => ['required', 'string', Rule::in(FarmingLog::ACTIVITY_TYPES)],
            'title' => ['required', 'string', 'max:150'],
            'description' => ['required', 'string', 'max:5000'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'crop_season_id.required' => 'Vui lòng chọn mùa vụ canh tác cho nhật ký.',
            'crop_season_id.integer' => 'Mã mùa vụ canh tác không hợp lệ.',
            'log_date.required' => 'Vui lòng chọn ngày thực hiện công việc.',
            'log_date.date_format' => 'Ngày thực hiện phải đúng định dạng YYYY-MM-DD.',
            'activity_type.required' => 'Vui lòng chọn loại công việc canh tác.',
            'activity_type.in' => 'Loại công việc canh tác không thuộc danh mục hợp lệ.',
            'title.required' => 'Vui lòng nhập tiêu đề công việc.',
            'title.max' => 'Tiêu đề công việc không được vượt quá 150 ký tự.',
            'description.required' => 'Vui lòng nhập nội dung ghi chú công việc.',
            'description.max' => 'Nội dung ghi chú không được vượt quá 5.000 ký tự.',
        ];
    }
}
