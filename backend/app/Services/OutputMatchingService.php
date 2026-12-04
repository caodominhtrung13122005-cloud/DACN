<?php

namespace App\Services;

use App\Http\Resources\ApprovedHarvestSupplyResource;
use App\Http\Resources\BuyerDemandResource;
use App\Models\BuyerDemand;
use App\Models\BuyerSavedListing;
use App\Models\CropSeason;
use App\Models\HarvestListing;
use App\Models\User;
use Carbon\CarbonInterface;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;

class OutputMatchingService
{
    /**
     * Match Admin-approved OPEN BuyerDemands strictly against the authenticated Farmer's own seasons.
     * Never leaks Farmer private seasons, GPS, or expected yields to Buyers, and never claims a transaction.
     *
     * @return array<string, mixed>
     */
    public function matchForFarmer(User $farmer, Request $request, ?int $cropSeasonId = null): array
    {
        if ($cropSeasonId !== null) {
            $season = CropSeason::with(['productionArea.commune.parent', 'crop.category'])->findOrFail($cropSeasonId);
            if (! $season->belongsToFarmer($farmer)) {
                throw new AuthorizationException('Bạn chỉ có quyền xem gợi ý đối chiếu cho mùa vụ thuộc quyền sở hữu của mình.');
            }
            $seasons = $season->status === CropSeason::STATUS_CANCELLED
                ? collect()
                : collect([$season]);
        } else {
            $seasons = CropSeason::query()
                ->forFarmer($farmer->id)
                ->whereIn('status', [
                    CropSeason::STATUS_PLANNING,
                    CropSeason::STATUS_ACTIVE,
                    CropSeason::STATUS_HARVESTING,
                ])
                ->with(['productionArea.commune.parent', 'crop.category'])
                ->orderBy('expected_harvest_start', 'asc')
                ->get();
        }

        if ($seasons->isEmpty()) {
            return [
                'matches' => [],
                'evaluated_seasons_count' => 0,
                'evaluated_demands_count' => 0,
                'advisory_disclaimer' => $this->disclaimerText(),
            ];
        }

        $demands = BuyerDemand::query()
            ->publishedActive()
            ->with(['crop.category', 'province', 'commune.parent', 'buyer.buyerProfile'])
            ->orderBy('needed_from_date', 'asc')
            ->get();

        $matches = [];
        foreach ($seasons as $season) {
            foreach ($demands as $demand) {
                $evaluation = $this->scoreSeasonAgainstDemand($season, $demand);
                if ($evaluation === null) {
                    continue;
                }

                $matches[] = [
                    'match_score' => $evaluation['score'],
                    'match_level' => $evaluation['level'],
                    'score_breakdown' => $evaluation['breakdown'],
                    'match_reasons' => $evaluation['reasons'],
                    'is_transaction' => false,
                    'advisory_disclaimer' => $this->disclaimerText(),
                    'crop_season' => [
                        'id' => $season->id,
                        'season_name' => $season->season_name,
                        'crop_id' => $season->crop_id,
                        'crop_name' => $season->crop_name,
                        'variety' => $season->variety,
                        'category' => $season->category,
                        'expected_yield_kg' => $season->expected_yield_kg !== null
                            ? number_format((float) $season->expected_yield_kg, 2, '.', '')
                            : null,
                        'expected_harvest_start' => $season->expected_harvest_start?->format('Y-m-d'),
                        'expected_harvest_end' => $season->expected_harvest_end?->format('Y-m-d'),
                        'status' => $season->status,
                        'production_area' => $season->productionArea ? [
                            'id' => $season->productionArea->id,
                            'name' => $season->productionArea->name,
                            'commune_name' => $season->productionArea->commune?->name,
                            'province_name' => $season->productionArea->commune?->parent?->name,
                        ] : null,
                    ],
                    'buyer_demand' => (new BuyerDemandResource($demand))->toArray($request),
                ];
            }
        }

        usort($matches, function (array $a, array $b) {
            if ($a['match_score'] !== $b['match_score']) {
                return $b['match_score'] <=> $a['match_score'];
            }

            return strcmp(
                (string) ($a['buyer_demand']['needed_from_date'] ?? ''),
                (string) ($b['buyer_demand']['needed_from_date'] ?? '')
            );
        });

        return [
            'matches' => $matches,
            'evaluated_seasons_count' => $seasons->count(),
            'evaluated_demands_count' => $demands->count(),
            'advisory_disclaimer' => $this->disclaimerText(),
        ];
    }

    /**
     * Match authenticated Buyer's own OPEN demands strictly against Admin-approved,
     * publicly visible HarvestListings with available_quantity_kg > 0.
     * Transparent 100-point rubric: crop/variety (40), location (20), timeline (20), quantity (20).
     * Never exposes private seasons, private GPS, or farmer contact info, and never calls the score
     * a transaction probability.
     *
     * @return array<string, mixed>
     */
    public function matchForBuyer(User $buyer, Request $request, ?int $demandId = null): array
    {
        if ($demandId !== null) {
            $demand = BuyerDemand::with(['crop.category', 'province', 'commune.parent', 'buyer.buyerProfile'])
                ->findOrFail($demandId);

            if ((int) $demand->buyer_id !== (int) $buyer->id) {
                throw new AuthorizationException('Bạn chỉ có quyền xem gợi ý đối chiếu cho nhu cầu thu mua thuộc quyền sở hữu của mình.');
            }

            $demands = in_array($demand->status, [
                BuyerDemand::STATUS_CANCELLED,
                BuyerDemand::STATUS_CLOSED,
                BuyerDemand::STATUS_FULFILLED,
            ], true)
                ? collect()
                : collect([$demand]);
        } else {
            $demands = BuyerDemand::query()
                ->forBuyer($buyer->id)
                ->where('status', BuyerDemand::STATUS_OPEN)
                ->with(['crop.category', 'province', 'commune.parent', 'buyer.buyerProfile'])
                ->orderBy('needed_from_date', 'asc')
                ->orderByDesc('id')
                ->get();
        }

        if ($demands->isEmpty()) {
            return [
                'matches' => [],
                'evaluated_demands_count' => 0,
                'evaluated_supplies_count' => 0,
                'advisory_disclaimer' => $this->buyerDisclaimerText(),
            ];
        }

        $listings = HarvestListing::query()
            ->publicVisible()
            ->where('available_quantity_kg', '>', 0)
            ->whereIn('status', [
                HarvestListing::STATUS_AVAILABLE,
                HarvestListing::STATUS_PARTIALLY_COMMITTED,
            ])
            ->with([
                'farmer.farmerProfile',
                'cropSeason.productionArea.commune.parent',
            ])
            ->orderBy('expected_harvest_date', 'asc')
            ->orderByDesc('id')
            ->get();

        $savedIds = Schema::hasTable('buyer_saved_listings')
            ? BuyerSavedListing::query()
                ->forBuyer($buyer->id)
                ->pluck('harvest_listing_id')
                ->map(fn ($id) => (int) $id)
                ->flip()
                ->all()
            : [];

        $matches = [];
        foreach ($demands as $demand) {
            foreach ($listings as $listing) {
                $evaluation = $this->scoreListingAgainstDemand($listing, $demand);
                if ($evaluation === null) {
                    continue;
                }

                $supplyData = (new ApprovedHarvestSupplyResource($listing))->toArray($request);
                $supplyData['is_saved'] = isset($savedIds[(int) $listing->id]);

                $matches[] = [
                    'match_score' => $evaluation['score'],
                    'match_level' => $evaluation['level'],
                    'fulfillment_tier' => $evaluation['fulfillment_tier'],
                    'fulfillment_label' => $evaluation['fulfillment_label'],
                    'score_breakdown' => $evaluation['breakdown'],
                    'match_reasons' => $evaluation['reasons'],
                    'is_transaction' => false,
                    'advisory_disclaimer' => $this->buyerDisclaimerText(),
                    'buyer_demand' => [
                        'id' => $demand->id,
                        'code' => $demand->code,
                        'title' => $demand->title,
                        'crop_id' => $demand->crop_id,
                        'crop_name' => $demand->crop_name,
                        'variety' => $demand->variety,
                        'category' => $demand->category,
                        'required_quantity_kg' => number_format((float) $demand->required_quantity_kg, 2, '.', ''),
                        'needed_from_date' => $demand->needed_from_date?->format('Y-m-d'),
                        'needed_to_date' => $demand->needed_to_date?->format('Y-m-d'),
                        'province_name' => $demand->province?->name,
                        'commune_name' => $demand->commune?->name,
                        'status' => $demand->status,
                        'moderation_status' => $demand->moderation_status,
                    ],
                    'harvest_supply' => $supplyData,
                ];
            }
        }

        usort($matches, function (array $a, array $b) {
            if ($a['match_score'] !== $b['match_score']) {
                return $b['match_score'] <=> $a['match_score'];
            }

            return strcmp(
                (string) ($a['harvest_supply']['expected_harvest_date'] ?? ''),
                (string) ($b['harvest_supply']['expected_harvest_date'] ?? '')
            );
        });

        return [
            'matches' => $matches,
            'evaluated_demands_count' => $demands->count(),
            'evaluated_supplies_count' => $listings->count(),
            'advisory_disclaimer' => $this->buyerDisclaimerText(),
        ];
    }

    /**
     * Evaluate a publicly visible HarvestListing against a BuyerDemand (100-point rubric).
     *
     * @return array{
     *     score: int,
     *     level: string,
     *     fulfillment_tier: string,
     *     fulfillment_label: string,
     *     breakdown: array<string, int>,
     *     reasons: array<int, string>
     * }|null
     */
    private function scoreListingAgainstDemand(HarvestListing $listing, BuyerDemand $demand): ?array
    {
        $season = $listing->cropSeason;
        if (! $season) {
            return null;
        }

        [$cropScore, $cropReason] = $this->scoreCrop($season, $demand);
        if ($cropScore === 0) {
            return null;
        }

        [$locationScore, $locationReason] = $this->scoreLocation($season, $demand);
        [$timelineScore, $timelineReason] = $this->scoreListingTimeline($listing, $demand);
        [$quantityScore, $quantityReason, $fulfillmentTier, $fulfillmentLabel] = $this->scoreListingQuantity($listing, $demand);

        $total = $cropScore + $locationScore + $timelineScore + $quantityScore;
        $level = $total >= 75 ? 'HIGH' : ($total >= 50 ? 'MEDIUM' : 'LOW');

        $reasons = [$cropReason, $locationReason, $timelineReason, $quantityReason];

        $standard = trim((string) ($season->productionArea?->farming_standard ?? ''));
        $qualityReq = trim((string) ($demand->quality_requirements ?? ''));
        if ($standard !== '' && $qualityReq !== '' && str_contains($this->normalizeText($qualityReq), $this->normalizeText($standard))) {
            $reasons[] = "Vùng trồng ghi nhận tiêu chuẩn {$standard}, phù hợp với yêu cầu chất lượng của nhu cầu";
        }

        return [
            'score' => $total,
            'level' => $level,
            'fulfillment_tier' => $fulfillmentTier,
            'fulfillment_label' => $fulfillmentLabel,
            'breakdown' => [
                'crop' => $cropScore,
                'location' => $locationScore,
                'timeline' => $timelineScore,
                'quantity' => $quantityScore,
            ],
            'reasons' => $reasons,
        ];
    }

    /**
     * @return array{0: int, 1: string}
     */
    private function scoreListingTimeline(HarvestListing $listing, BuyerDemand $demand): array
    {
        $start = $listing->expected_harvest_date;
        $windowDays = max(0, (int) ($listing->harvest_window_days ?? 0));
        $end = $start?->copy()->addDays($windowDays);

        /** @var CarbonInterface|null $dFrom */
        $dFrom = $demand->needed_from_date;
        /** @var CarbonInterface|null $dTo */
        $dTo = $demand->needed_to_date;

        if (! $start || ! $end || ! $dFrom || ! $dTo) {
            return [0, 'Thiếu mốc thời gian thu hoạch hoặc thời gian cần mua để đối chiếu'];
        }

        if ($end->greaterThanOrEqualTo($dFrom) && $dTo->greaterThanOrEqualTo($start)) {
            return [20, 'Khung thu hoạch tin nguồn cung trùng với thời gian cần thu mua'];
        }

        $gapDays = $end->lessThan($dFrom)
            ? $end->diffInDays($dFrom)
            : $dTo->diffInDays($start);

        if ($gapDays <= 14) {
            return [10, "Khung thu hoạch lệch gần ({$gapDays} ngày) so với thời gian thu mua"];
        }

        return [0, "Khung thu hoạch lệch {$gapDays} ngày so với thời gian thu mua"];
    }

    /**
     * Uses ONLY HarvestListing.available_quantity_kg (publicly available remaining capacity).
     *
     * @return array{0: int, 1: string, 2: string, 3: string}
     */
    private function scoreListingQuantity(HarvestListing $listing, BuyerDemand $demand): array
    {
        $available = (float) $listing->available_quantity_kg;
        $required = (float) $demand->required_quantity_kg;

        if ($required <= 0 || $available <= 0) {
            return [0, 'Không đủ dữ liệu khối lượng còn lại để đối chiếu', 'PARTIAL', 'Đáp ứng một phần'];
        }

        $ratio = $available / $required;
        $percent = (int) round(min($ratio, 9.99) * 100);

        if ($ratio >= 1.0) {
            return [
                20,
                "Khối lượng còn khả dụng đáp ứng đầy đủ nhu cầu ({$percent}%)",
                'FULL',
                'Đáp ứng đầy đủ nhu cầu',
            ];
        }

        if ($ratio >= 0.5) {
            return [
                14,
                "Khối lượng còn khả dụng đáp ứng phần lớn nhu cầu ({$percent}%), có thể ghép thêm nguồn",
                'PARTIAL_MAJOR',
                'Đáp ứng một phần (trên 50%)',
            ];
        }

        return [
            8,
            "Khối lượng còn khả dụng chỉ đáp ứng một phần nhu cầu ({$percent}%), phù hợp ghép nhiều nhà vườn",
            'PARTIAL',
            'Đáp ứng một phần nhu cầu',
        ];
    }

    /**
     * Evaluate crop, location, timeline, and season expected_yield_kg alignment.
     * Returns null when crops do not match at all.
     *
     * @return array{score: int, level: string, breakdown: array<string, int>, reasons: array<int, string>}|null
     */
    private function scoreSeasonAgainstDemand(CropSeason $season, BuyerDemand $demand): ?array
    {
        [$cropScore, $cropReason] = $this->scoreCrop($season, $demand);
        if ($cropScore === 0) {
            return null;
        }

        [$locationScore, $locationReason] = $this->scoreLocation($season, $demand);
        [$timelineScore, $timelineReason] = $this->scoreTimeline($season, $demand);
        [$quantityScore, $quantityReason] = $this->scoreQuantity($season, $demand);

        $total = $cropScore + $locationScore + $timelineScore + $quantityScore;
        $level = $total >= 75 ? 'HIGH' : ($total >= 50 ? 'MEDIUM' : 'LOW');

        return [
            'score' => $total,
            'level' => $level,
            'breakdown' => [
                'crop' => $cropScore,
                'location' => $locationScore,
                'timeline' => $timelineScore,
                'quantity' => $quantityScore,
            ],
            'reasons' => [$cropReason, $locationReason, $timelineReason, $quantityReason],
        ];
    }

    /**
     * @return array{0: int, 1: string}
     */
    private function scoreCrop(CropSeason $season, BuyerDemand $demand): array
    {
        $seasonCrop = $this->normalizeText($season->crop_name);
        $demandCrop = $this->normalizeText($demand->crop_name);
        $seasonVariety = $this->normalizeText($season->variety);
        $demandVariety = $demand->variety ? $this->normalizeText($demand->variety) : '';

        $baseCropScore = 0;
        $reasonPrefix = '';

        if ($season->crop_id !== null && $demand->crop_id !== null && $season->crop_id === $demand->crop_id) {
            $baseCropScore = 35;
            $reasonPrefix = 'Trùng mã cây trồng chuẩn từ Thư viện MEKAGREEN';
        } elseif ($seasonCrop !== '' && $seasonCrop === $demandCrop) {
            $baseCropScore = 35;
            $reasonPrefix = 'Trùng khớp loại nông sản (' . $demand->crop_name . ')';
        } elseif (
            $seasonCrop !== ''
            && $demandCrop !== ''
            && (str_contains($seasonCrop, $demandCrop) || str_contains($demandCrop, $seasonCrop))
        ) {
            $baseCropScore = 28;
            $reasonPrefix = 'Cùng nhóm tên nông sản (' . $season->crop_name . ' / ' . $demand->crop_name . ')';
        } else {
            return [0, ''];
        }

        if ($demandVariety === '') {
            return [$baseCropScore + 5, $reasonPrefix . '; đơn vị thu mua không giới hạn giống cụ thể'];
        }

        if (
            $seasonVariety !== ''
            && ($seasonVariety === $demandVariety || str_contains($seasonVariety, $demandVariety) || str_contains($demandVariety, $seasonVariety))
        ) {
            return [$baseCropScore + 5, $reasonPrefix . ' và đúng giống ' . $demand->variety];
        }

        return [$baseCropScore, $reasonPrefix . ' (nhu cầu ưu tiên giống ' . $demand->variety . ')'];
    }

    /**
     * @return array{0: int, 1: string}
     */
    private function scoreLocation(CropSeason $season, BuyerDemand $demand): array
    {
        $areaCommune = $season->productionArea?->commune_code;
        $areaProvince = $season->productionArea?->commune?->parent_code;

        if ($demand->commune_code !== null && $areaCommune === $demand->commune_code) {
            $communeName = $demand->commune?->name ?? $demand->commune_code;
            return [20, "Vùng trồng nằm ngay tại {$communeName}"];
        }

        if ($demand->province_code !== null && $areaProvince === $demand->province_code) {
            $provinceName = $demand->province?->name ?? $demand->province_code;
            return [15, "Vùng trồng cùng địa bàn {$provinceName}"];
        }

        if ($demand->province_code === null && $demand->commune_code === null) {
            return [12, 'Nhu cầu thu mua áp dụng toàn khu vực Nam Bộ'];
        }

        $targetProvince = $demand->province?->name ?? $demand->province_code;
        return [0, "Khác tỉnh khu vực thu mua ưu tiên ({$targetProvince})"];
    }

    /**
     * @return array{0: int, 1: string}
     */
    private function scoreTimeline(CropSeason $season, BuyerDemand $demand): array
    {
        /** @var CarbonInterface|null $sStart */
        $sStart = $season->expected_harvest_start;
        /** @var CarbonInterface|null $sEnd */
        $sEnd = $season->expected_harvest_end;
        /** @var CarbonInterface|null $dFrom */
        $dFrom = $demand->needed_from_date;
        /** @var CarbonInterface|null $dTo */
        $dTo = $demand->needed_to_date;

        if (! $sStart || ! $sEnd || ! $dFrom || ! $dTo) {
            return [0, 'Thiếu mốc thời gian để đối chiếu'];
        }

        if ($sEnd->greaterThanOrEqualTo($dFrom) && $dTo->greaterThanOrEqualTo($sStart)) {
            return [20, 'Khung thu hoạch dự kiến trùng với thời gian cần thu mua'];
        }

        $gapDays = $sEnd->lessThan($dFrom)
            ? $sEnd->diffInDays($dFrom)
            : $dTo->diffInDays($sStart);

        if ($gapDays <= 14) {
            return [10, "Khung thu hoạch lệch gần ({$gapDays} ngày) so với thời gian thu mua"];
        }

        return [0, "Khung thu hoạch lệch {$gapDays} ngày so với thời gian thu mua"];
    }

    /**
     * Uses ONLY season expected_yield_kg (distinct from harvest_listings.expected_quantity_kg).
     *
     * @return array{0: int, 1: string}
     */
    private function scoreQuantity(CropSeason $season, BuyerDemand $demand): array
    {
        if ($season->expected_yield_kg === null) {
            return [5, 'Mùa vụ chưa ước tính sản lượng (crop_seasons.expected_yield_kg); cần tự đối chiếu'];
        }

        $seasonYield = (float) $season->expected_yield_kg;
        $required = (float) $demand->required_quantity_kg;
        if ($required <= 0) {
            return [0, 'Sản lượng nhu cầu không xác định'];
        }

        $ratio = $seasonYield / $required;
        $percent = (int) round(min($ratio, 9.99) * 100);

        if ($ratio >= 0.80) {
            return [20, "Sản lượng dự kiến mùa vụ đáp ứng tốt nhu cầu ({$percent}%)"];
        }

        if ($ratio >= 0.30) {
            return [12, "Sản lượng dự kiến đáp ứng một phần nhu cầu ({$percent}%)"];
        }

        return [6, "Sản lượng dự kiến nhỏ hơn mức cần mua ({$percent}%), phù hợp ghép nguồn"];
    }

    private function normalizeText(?string $value): string
    {
        if ($value === null) {
            return '';
        }

        return mb_strtolower((string) preg_replace('/\s+/', ' ', trim($value)));
    }

    private function disclaimerText(): string
    {
        return 'Gợi ý đối chiếu tham khảo giữa mùa vụ của bạn và nhu cầu thu mua đã kiểm duyệt; không phải đơn đặt hàng hoặc giao dịch thương mại tự động.';
    }

    private function buyerDisclaimerText(): string
    {
        return 'Điểm đối chiếu chỉ phản ánh mức độ khớp thông tin giữa nhu cầu thu mua và tin nguồn cung đã được kiểm duyệt; không phải xác suất giao dịch thành công hay đơn đặt hàng tự động.';
    }
}
