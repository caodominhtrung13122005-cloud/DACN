<?php

namespace App\Http\Requests\Concerns;

use App\Models\Crop;
use App\Models\ProductionArea;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Validation\Rules\Exists;
use Illuminate\Validation\Validator;

trait InteractsWithCropSeasonValidation
{
    /**
     * Check whether client supplied a production_area_id belonging to another user (IDOR guard).
     */
    protected function ensureRequestedAreaBelongsToFarmer(): bool
    {
        $user = $this->user();
        if (! $user || ! $user->isFarmer()) {
            return false;
        }

        $areaId = $this->input('production_area_id');
        if ($areaId !== null && $areaId !== '' && is_numeric($areaId)) {
            $area = ProductionArea::find((int) $areaId);
            if ($area !== null && $area->farmer_id !== $user->id) {
                return false;
            }
        }

        return true;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('Bạn chỉ có quyền quản lý mùa vụ trên vùng trồng thuộc sở hữu của mình.');
    }

    /**
     * Rule requiring crop_id to match a verified & published record in the Crop Library.
     */
    protected function publishedCropExistsRule(): Exists
    {
        return Crop::publishedExistsRule();
    }

    /**
     * Validate chk_season_dates invariant using resolved start/harvest window strings.
     */
    protected function validateSeasonDateOrder(
        Validator $validator,
        ?string $startDate,
        ?string $harvestStart,
        ?string $harvestEnd
    ): void {
        if ($startDate && $harvestStart && $harvestStart < $startDate) {
            $validator->errors()->add(
                'expected_harvest_start',
                'Ngày bắt đầu thu hoạch dự kiến phải lớn hơn hoặc bằng ngày bắt đầu vụ mùa.'
            );
        }

        if ($harvestStart && $harvestEnd && $harvestEnd < $harvestStart) {
            $validator->errors()->add(
                'expected_harvest_end',
                'Ngày kết thúc thu hoạch dự kiến phải lớn hơn hoặc bằng ngày bắt đầu thu hoạch dự kiến.'
            );
        }
    }

    /**
     * Shared Vietnamese validation error messages.
     *
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'production_area_id.required' => 'Vui lòng chọn vùng trồng gắn với mùa vụ.',
            'production_area_id.integer' => 'Mã vùng trồng không hợp lệ.',
            'production_area_id.exists' => 'Vùng trồng được chọn không tồn tại.',
            'crop_id.integer' => 'Mã cây trồng thư viện không hợp lệ.',
            'crop_id.exists' => 'Cây trồng được chọn không tồn tại hoặc chưa được phê duyệt công bố trong thư viện.',
            'season_name.required' => 'Vui lòng nhập tên mùa vụ.',
            'season_name.max' => 'Tên mùa vụ không được vượt quá 100 ký tự.',
            'crop_name.required' => 'Vui lòng nhập tên cây trồng hoặc chọn từ thư viện cây trồng.',
            'crop_name.required_without' => 'Vui lòng nhập tên cây trồng khi chưa chọn cây từ thư viện.',
            'crop_name.max' => 'Tên cây trồng không được vượt quá 100 ký tự.',
            'variety.required' => 'Vui lòng nhập giống cây trồng canh tác.',
            'variety.max' => 'Tên giống cây trồng không được vượt quá 100 ký tự.',
            'category.required' => 'Vui lòng chọn nhóm cây trồng.',
            'category.required_without' => 'Vui lòng chọn nhóm cây trồng khi chưa chọn cây từ thư viện.',
            'category.max' => 'Nhóm cây trồng không được vượt quá 50 ký tự.',
            'expected_yield_kg.numeric' => 'Sản lượng dự kiến phải là số hợp lệ.',
            'expected_yield_kg.gt' => 'Sản lượng dự kiến của mùa vụ phải lớn hơn 0 kg.',
            'expected_yield_kg.lte' => 'Sản lượng dự kiến vượt quá giới hạn lưu trữ (9.999.999.999,99 kg).',
            'expected_yield_kg.regex' => 'Sản lượng dự kiến chỉ chấp nhận tối đa 2 chữ số thập phân.',
            'start_date.required' => 'Vui lòng chọn ngày bắt đầu mùa vụ.',
            'start_date.date_format' => 'Ngày bắt đầu mùa vụ phải đúng định dạng YYYY-MM-DD.',
            'expected_harvest_start.required' => 'Vui lòng chọn ngày bắt đầu thu hoạch dự kiến.',
            'expected_harvest_start.date_format' => 'Ngày bắt đầu thu hoạch dự kiến phải đúng định dạng YYYY-MM-DD.',
            'expected_harvest_end.required' => 'Vui lòng chọn ngày kết thúc thu hoạch dự kiến.',
            'expected_harvest_end.date_format' => 'Ngày kết thúc thu hoạch dự kiến phải đúng định dạng YYYY-MM-DD.',
            'status.in' => 'Trạng thái mùa vụ chỉ chấp nhận PLANNING, ACTIVE, HARVESTING, COMPLETED hoặc CANCELLED.',
            'is_stats_public.boolean' => 'Quyền cho phép tổng hợp thống kê công khai phải là giá trị đúng hoặc sai.',
        ];
    }
}
