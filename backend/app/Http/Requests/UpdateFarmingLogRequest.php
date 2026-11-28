<?php

namespace App\Http\Requests;

use App\Models\FarmingLog;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateFarmingLogRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null && $this->user()->isFarmer();
    }

    protected function prepareForValidation(): void
    {
        $updates = [];

        if ($this->has('title') && is_string($this->input('title'))) {
            $updates['title'] = trim($this->input('title'));
        }

        if ($this->has('description') && is_string($this->input('description'))) {
            $updates['description'] = trim($this->input('description'));
        }

        if ($this->has('activity_type') && is_string($this->input('activity_type'))) {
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
            'crop_season_id' => ['sometimes', 'required', 'integer', 'min:1'],
            'log_date' => ['sometimes', 'required', 'date_format:Y-m-d'],
            'activity_type' => ['sometimes', 'required', 'string', Rule::in(FarmingLog::ACTIVITY_TYPES)],
            'title' => ['sometimes', 'required', 'string', 'max:150'],
            'description' => ['sometimes', 'required', 'string', 'max:5000'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'crop_season_id.required' => 'Mùa vụ canh tác không được để trống.',
            'crop_season_id.integer' => 'Mã mùa vụ canh tác không hợp lệ.',
            'log_date.required' => 'Ngày thực hiện không được để trống.',
            'log_date.date_format' => 'Ngày thực hiện phải đúng định dạng YYYY-MM-DD.',
            'activity_type.required' => 'Loại công việc canh tác không được để trống.',
            'activity_type.in' => 'Loại công việc canh tác không thuộc danh mục hợp lệ.',
            'title.required' => 'Tiêu đề công việc không được để trống.',
            'title.max' => 'Tiêu đề công việc không được vượt quá 150 ký tự.',
            'description.required' => 'Nội dung ghi chú không được để trống.',
            'description.max' => 'Nội dung ghi chú không được vượt quá 5.000 ký tự.',
        ];
    }
}
