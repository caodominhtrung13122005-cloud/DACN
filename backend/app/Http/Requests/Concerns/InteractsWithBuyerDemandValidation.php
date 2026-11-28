<?php

namespace App\Http\Requests\Concerns;

use App\Models\AdministrativeUnit;
use App\Models\Crop;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

trait InteractsWithBuyerDemandValidation
{
    /**
     * Validate province/commune administrative hierarchy consistency and date ordering.
     */
    protected function validateLocationHierarchy(
        Validator $validator,
        ?string $provinceCode,
        ?string $communeCode
    ): void {
        if ($provinceCode && $communeCode) {
            $matchesProvince = AdministrativeUnit::where('code', $communeCode)
                ->where('level', 'COMMUNE')
                ->where('parent_code', $provinceCode)
                ->exists();

            if (! $matchesProvince) {
                $validator->errors()->add(
                    'commune_code',
                    'Xã/phường được chọn không trực thuộc Tỉnh/Thành phố tương ứng.'
                );
            }
        }
    }

    protected function validateDemandDates(
        Validator $validator,
        ?string $fromDate,
        ?string $toDate,
        bool $requireActiveDeadline = true
    ): void {
        if ($fromDate && $toDate && $toDate < $fromDate) {
            $validator->errors()->add(
                'needed_to_date',
                'Ngày kết thúc nhu cầu thu mua phải lớn hơn hoặc bằng ngày bắt đầu.'
            );
        }

        if ($requireActiveDeadline && $toDate && $toDate < now()->toDateString()) {
            $validator->errors()->add(
                'needed_to_date',
                'Hạn kết thúc nhu cầu thu mua không thể nhỏ hơn ngày hiện tại.'
            );
        }
    }

    protected function publishedCropRule(): \Illuminate\Validation\Rules\Exists
    {
        return Crop::publishedExistsRule();
    }

    protected function pickupMethodRule(): \Illuminate\Validation\Rules\In
    {
        return Rule::in(['AT_FARM', 'AT_COLLECTION_POINT', 'NEGOTIABLE']);
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'title.required' => 'Vui lòng nhập tiêu đề nhu cầu thu mua.',
            'title.max' => 'Tiêu đề nhu cầu không được vượt quá 150 ký tự.',
            'crop_id.integer' => 'Mã cây trồng thư viện không hợp lệ.',
            'crop_id.exists' => 'Cây trồng thư viện được chọn không tồn tại hoặc chưa được duyệt công bố.',
            'crop_name.required' => 'Vui lòng nhập tên nông sản cần thu mua.',
            'crop_name.required_without' => 'Vui lòng nhập tên nông sản khi chưa chọn từ thư viện.',
            'crop_name.max' => 'Tên nông sản không được vượt quá 100 ký tự.',
            'variety.max' => 'Tên giống không được vượt quá 100 ký tự.',
            'category.required' => 'Vui lòng chọn nhóm cây trồng.',
            'category.required_without' => 'Vui lòng chọn nhóm cây trồng khi chưa chọn từ thư viện.',
            'category.max' => 'Nhóm cây trồng không được vượt quá 50 ký tự.',
            'required_quantity_kg.required' => 'Vui lòng nhập sản lượng cần thu mua (kg).',
            'required_quantity_kg.numeric' => 'Sản lượng cần thu mua phải là số hợp lệ.',
            'required_quantity_kg.gt' => 'Sản lượng cần thu mua phải lớn hơn 0 kg.',
            'required_quantity_kg.lte' => 'Sản lượng cần thu mua vượt quá giới hạn cho phép.',
            'required_quantity_kg.regex' => 'Sản lượng cần thu mua chỉ chấp nhận tối đa 2 chữ số thập phân.',
            'province_code.exists' => 'Mã Tỉnh/Thành phố không tồn tại trong danh mục hành chính hợp lệ.',
            'commune_code.exists' => 'Mã Xã/Phường không tồn tại trong danh mục hành chính hợp lệ.',
            'needed_from_date.required' => 'Vui lòng chọn ngày bắt đầu cần thu mua.',
            'needed_from_date.date_format' => 'Ngày bắt đầu cần thu mua phải đúng định dạng YYYY-MM-DD.',
            'needed_to_date.required' => 'Vui lòng chọn hạn kết thúc cần thu mua.',
            'needed_to_date.date_format' => 'Hạn kết thúc cần thu mua phải đúng định dạng YYYY-MM-DD.',
            'pickup_method.in' => 'Phương thức nhận hàng chỉ chấp nhận AT_FARM, AT_COLLECTION_POINT hoặc NEGOTIABLE.',
            'reference_price.max' => 'Giá tham khảo không được vượt quá 100 ký tự.',
            'status.in' => 'Trạng thái nhu cầu chỉ chấp nhận OPEN, CLOSED, FULFILLED hoặc CANCELLED.',
        ];
    }
}
