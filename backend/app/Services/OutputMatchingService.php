<?php

namespace App\Services;

use App\Http\Resources\BuyerDemandResource;
use App\Models\BuyerDemand;
use App\Models\CropSeason;
use App\Models\User;
use Carbon\CarbonInterface;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\Request;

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
}
