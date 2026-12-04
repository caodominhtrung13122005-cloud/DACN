<?php

namespace App\Http\Requests;

use App\Models\Crop;
use App\Support\SouthernVietnamGeo;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class PublicMapStatsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'province_code' => ['nullable', 'string', Rule::in(SouthernVietnamGeo::PROVINCE_CODES)],
            'commune_code' => ['prohibited'],
            'farmer_id' => ['prohibited'],
            'production_area_id' => ['prohibited'],
            'category' => ['nullable', 'string', 'max:50'],
            'crop_id' => ['nullable', 'integer', Crop::publishedExistsRule()],
            'crop_name' => ['nullable', 'string', 'max:100'],
            'crop' => ['prohibited'],
            'harvest_month' => ['nullable', 'date_format:Y-m'],
            'harvest_from' => ['prohibited'],
            'harvest_to' => ['prohibited'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'province_code.in' => 'Mã tỉnh/thành không thuộc phạm vi 8 tỉnh/thành Nam Bộ sau sáp nhập 2025 (75, 79, 80, 82, 86, 91, 92, 96).',
            'commune_code.prohibited' => 'Bản đồ công khai hiện chỉ hỗ trợ thống kê tổng hợp cấp tỉnh/thành, không hỗ trợ lọc chi tiết cấp xã/phường.',
            'farmer_id.prohibited' => 'Không được phép lọc thống kê công khai theo từng nông dân.',
            'production_area_id.prohibited' => 'Không được phép lọc thống kê công khai theo từng vùng trồng riêng lẻ.',
            'crop_id.exists' => 'Cây trồng thư viện được chọn không tồn tại hoặc chưa được phê duyệt công bố.',
            'crop.prohibited' => 'Tạm ngừng bộ lọc từ khóa tự do crop để bảo đảm chống suy luận chéo truy vấn; vui lòng lọc theo category hoặc crop_id.',
            'harvest_month.date_format' => 'Tháng thu hoạch phải đúng định dạng YYYY-MM.',
            'harvest_from.prohibited' => 'Bản đồ công khai chỉ hỗ trợ lọc theo tháng thu hoạch cố định harvest_month (YYYY-MM) nhằm ngăn suy luận chéo truy vấn.',
            'harvest_to.prohibited' => 'Bản đồ công khai chỉ hỗ trợ lọc theo tháng thu hoạch cố định harvest_month (YYYY-MM) nhằm ngăn suy luận chéo truy vấn.',
        ];
    }

    /**
     * Resolve fixed canonical filters for public map aggregation.
     *
     * @return array{
     *   province_code: ?string,
     *   category: ?string,
     *   crop_id: ?int,
     *   crop_name: ?string,
     *   harvest_month: ?string,
     *   harvest_window: ?array{from: string, to: string, granularity: string}
     * }
     */
    public function resolvedFilters(): array
    {
        $validated = $this->validated();

        $category = isset($validated['category']) ? trim((string) $validated['category']) : null;
        if ($category === '') {
            $category = null;
        }

        $cropName = isset($validated['crop_name']) ? trim((string) $validated['crop_name']) : null;
        if ($cropName === '') {
            $cropName = null;
        }

        $harvestWindow = null;
        $harvestMonth = $validated['harvest_month'] ?? null;

        if ($harvestMonth) {
            $monthStart = CarbonImmutable::createFromFormat('Y-m', $harvestMonth)->startOfMonth();
            $harvestWindow = [
                'from' => $monthStart->format('Y-m-d'),
                'to' => $monthStart->endOfMonth()->format('Y-m-d'),
                'granularity' => 'MONTH',
            ];
        }

        return [
            'province_code' => $validated['province_code'] ?? null,
            'category' => $category,
            'crop_id' => isset($validated['crop_id']) ? (int) $validated['crop_id'] : null,
            'crop_name' => $cropName,
            'harvest_month' => $harvestMonth,
            'harvest_window' => $harvestWindow,
        ];
    }
}
