<?php

namespace App\Support;

use App\Models\AdministrativeUnit;
use InvalidArgumentException;

/**
 * Canonical Administrative Catalog & Geographic Verification for Southern Vietnam (8 Provinces/Cities
 * and 854 Commune-level units: Communes, Wards, Special Zones) after the 2025 administrative merger
 * per Decision No. 19/2025/QĐ-TTg (effective 01/07/2025) and UBTVQH15/UBTVQH16 Resolutions.
 *
 * Principles (Task MEKA-GEO-FIX-004):
 * 1. Official 2-digit province codes (75, 79, 80, 82, 86, 91, 92, 96) and all 854 official 5-digit commune/ward/special-zone codes.
 * 2. Strictly zero fabricated or unverified commune centroid coordinates (centroid_latitude and centroid_longitude are null unless officially verified).
 * 3. Non-blocking advisory GPS mismatch warning (never hard-blocks valid coordinates with 422 based on approximate 40km or rectangular bounding boxes).
 */
class SouthernVietnamGeo
{
    /**
     * Official 2-digit province/city codes for Southern Vietnam post-2025 merger (QĐ 19/2025/QĐ-TTg).
     *
     * @var array<int, string>
     */
    public const PROVINCE_CODES = ['75', '79', '80', '82', '86', '91', '92', '96'];

    public const SOUTHERN_VN_MIN_LAT = 8.30;
    public const SOUTHERN_VN_MAX_LAT = 12.50;
    public const SOUTHERN_VN_MIN_LNG = 103.50;
    public const SOUTHERN_VN_MAX_LNG = 108.00;

    /**
     * Advisory distance threshold (km) when a verified commune centroid is present.
     */
    public const COMMUNE_WARNING_DISTANCE_KM = 25.0;

    /**
     * Approximate post-2025 merger reference bounding boxes for the 8 Southern Vietnam provinces/cities.
     * Used ONLY for non-blocking advisory warnings (never for hard 422 rejection).
     *
     * @var array<string, array{min_lat: float, max_lat: float, min_lng: float, max_lng: float}>
     */
    public const PROVINCE_BOUNDS = [
        // 75: Tỉnh Đồng Nai (Đồng Nai + Bình Phước) — 95 đơn vị cấp xã
        '75' => ['min_lat' => 10.50, 'max_lat' => 12.35, 'min_lng' => 106.40, 'max_lng' => 107.65],
        // 79: Thành phố Hồ Chí Minh (TP.HCM + Bình Dương + Bà Rịa - Vũng Tàu) — 168 đơn vị cấp xã
        '79' => ['min_lat' => 8.55, 'max_lat' => 11.55, 'min_lng' => 106.30, 'max_lng' => 107.60],
        // 80: Tỉnh Tây Ninh (Tây Ninh + Long An) — 96 đơn vị cấp xã
        '80' => ['min_lat' => 10.35, 'max_lat' => 11.80, 'min_lng' => 105.45, 'max_lng' => 106.80],
        // 82: Tỉnh Đồng Tháp (Đồng Tháp + Tiền Giang) — 102 đơn vị cấp xã
        '82' => ['min_lat' => 10.15, 'max_lat' => 11.00, 'min_lng' => 105.15, 'max_lng' => 106.82],
        // 86: Tỉnh Vĩnh Long (Vĩnh Long + Bến Tre + Trà Vinh) — 124 đơn vị cấp xã
        '86' => ['min_lat' => 9.50, 'max_lat' => 10.42, 'min_lng' => 105.65, 'max_lng' => 106.85],
        // 91: Tỉnh An Giang (An Giang + Kiên Giang) — 102 đơn vị cấp xã
        '91' => ['min_lat' => 9.35, 'max_lat' => 11.00, 'min_lng' => 103.80, 'max_lng' => 105.60],
        // 92: Thành phố Cần Thơ (TP. Cần Thơ + Sóc Trăng + Hậu Giang) — 103 đơn vị cấp xã
        '92' => ['min_lat' => 9.20, 'max_lat' => 10.35, 'min_lng' => 105.20, 'max_lng' => 106.30],
        // 96: Tỉnh Cà Mau (Cà Mau + Bạc Liêu) — 64 đơn vị cấp xã
        '96' => ['min_lat' => 8.55, 'max_lat' => 9.65, 'min_lng' => 104.70, 'max_lng' => 105.95],
    ];

    /**
     * Cached dataset loaded from database/data/southern_vietnam_admin_units_19_2025.json.
     *
     * @var array<string, mixed>|null
     */
    private static ?array $cachedCatalog = null;

    /**
     * Load the official 8-province, 854-commune catalog JSON.
     *
     * @return array<string, mixed>
     */
    public static function loadCatalog(): array
    {
        if (self::$cachedCatalog !== null) {
            return self::$cachedCatalog;
        }

        $path = database_path('data/southern_vietnam_admin_units_19_2025.json');
        if (! is_file($path)) {
            throw new InvalidArgumentException("Không tìm thấy tệp dữ liệu danh mục hành chính Nam Bộ tại: {$path}");
        }

        $decoded = json_decode((string) file_get_contents($path), true);
        if (! is_array($decoded) || ! isset($decoded['provinces'], $decoded['communes'])) {
            throw new InvalidArgumentException('Tệp dữ liệu danh mục hành chính Nam Bộ không đúng cấu trúc JSON.');
        }

        self::$cachedCatalog = $decoded;

        return self::$cachedCatalog;
    }

    /**
     * Validate and normalize a centroid coordinate pair.
     * - If both are null/empty, returns [null, null] (honest unknown state, never fabricates fake coordinates).
     * - If only one is provided or out of Southern Vietnam's real geographic bounds, throws InvalidArgumentException.
     *
     * @return array{0: ?float, 1: ?float}
     */
    public static function normalizeCentroidPair(float|string|null $lat, float|string|null $lng): array
    {
        $hasLat = $lat !== null && $lat !== '';
        $hasLng = $lng !== null && $lng !== '';

        if (! $hasLat && ! $hasLng) {
            return [null, null];
        }

        if ($hasLat xor $hasLng) {
            throw new InvalidArgumentException('Tọa độ tâm đơn vị hành chính phải có đủ cả vĩ độ và kinh độ, hoặc để trống cả hai.');
        }

        $numLat = round((float) $lat, 7);
        $numLng = round((float) $lng, 7);

        if (
            $numLat < self::SOUTHERN_VN_MIN_LAT ||
            $numLat > self::SOUTHERN_VN_MAX_LAT ||
            $numLng < self::SOUTHERN_VN_MIN_LNG ||
            $numLng > self::SOUTHERN_VN_MAX_LNG
        ) {
            throw new InvalidArgumentException(
                "Tọa độ tâm hành chính ({$numLat}, {$numLng}) nằm ngoài phạm vi địa lý thực tế của khu vực Nam Bộ."
            );
        }

        return [$numLat, $numLng];
    }

    /**
     * Canonical list of the 8 Southern Vietnam provinces/cities after the 2025 merger (QĐ 19/2025/QĐ-TTg).
     * Centroids are strictly null unless verified from an official government GIS dataset.
     *
     * @return array<int, array<string, mixed>>
     */
    public static function getProvinces(): array
    {
        $catalog = self::loadCatalog();

        return $catalog['provinces'];
    }

    /**
     * Canonical list of all 854 official communes/wards/special zones across the 8 Southern Vietnam provinces/cities
     * per Appendix II of Decision No. 19/2025/QĐ-TTg.
     * Centroids are strictly null unless verified from an official government GIS dataset.
     *
     * @return array<int, array<string, mixed>>
     */
    public static function getCommunes(): array
    {
        $catalog = self::loadCatalog();

        return $catalog['communes'];
    }

    /**
     * Calculate Haversine distance in kilometers between two GPS points.
     */
    public static function haversineDistanceKm(float $lat1, float $lng1, float $lat2, float $lng2): float
    {
        $earthRadiusKm = 6371.0;

        $dLat = deg2rad($lat2 - $lat1);
        $dLng = deg2rad($lng2 - $lng1);

        $a = sin($dLat / 2) * sin($dLat / 2)
            + cos(deg2rad($lat1)) * cos(deg2rad($lat2))
            * sin($dLng / 2) * sin($dLng / 2);

        $c = 2 * atan2(sqrt($a), sqrt(max(0.0, 1.0 - $a)));

        return $earthRadiusKm * $c;
    }

    /**
     * Evaluate whether a production area's GPS coordinate pair matches the selected commune and province.
     * Task MEKA-GEO-FIX-004 Requirement #2:
     * - Never hard-blocks valid GPS coordinates with HTTP 422 based on 40km or approximate rectangular bounding boxes.
     * - Returns a non-blocking advisory warning when the GPS point appears outside the selected commune/province reference area.
     *
     * @return array{
     *   is_consistent: bool,
     *   distance_km: ?float,
     *   warning_message: ?string
     * }
     */
    public static function evaluateGpsAdministrativeMatch(
        float $lat,
        float $lng,
        ?AdministrativeUnit $commune
    ): array {
        if (! $commune) {
            return [
                'is_consistent' => true,
                'distance_km' => null,
                'warning_message' => null,
            ];
        }

        $provinceCode = (string) ($commune->parent_code ?? '');
        $provinceName = $commune->relationLoaded('parent') && $commune->parent
            ? $commune->parent->name
            : null;

        if (! $provinceName && $provinceCode !== '') {
            foreach (self::getProvinces() as $p) {
                if ($p['code'] === $provinceCode) {
                    $provinceName = $p['name'];
                    break;
                }
            }
        }

        $locationLabel = $provinceName
            ? "{$commune->name} ({$provinceName})"
            : $commune->name;

        // 1. Check if coordinates are outside Southern Vietnam altogether
        if (
            $lat < self::SOUTHERN_VN_MIN_LAT ||
            $lat > self::SOUTHERN_VN_MAX_LAT ||
            $lng < self::SOUTHERN_VN_MIN_LNG ||
            $lng > self::SOUTHERN_VN_MAX_LNG
        ) {
            return [
                'is_consistent' => false,
                'distance_km' => null,
                'warning_message' => "Lưu ý: Tọa độ GPS nằm ngoài khu vực Nam Bộ, không khớp với địa bàn {$locationLabel}.",
            ];
        }

        // 2. If the commune has an officially verified non-null centroid in the database, compute exact distance
        if ($commune->centroid_latitude !== null && $commune->centroid_longitude !== null) {
            $distanceKm = round(
                self::haversineDistanceKm(
                    $lat,
                    $lng,
                    (float) $commune->centroid_latitude,
                    (float) $commune->centroid_longitude
                ),
                1
            );

            if ($distanceKm > self::COMMUNE_WARNING_DISTANCE_KM) {
                return [
                    'is_consistent' => false,
                    'distance_km' => $distanceKm,
                    'warning_message' => "Lưu ý: Tọa độ GPS cách tâm {$locationLabel} khoảng {$distanceKm} km. Vui lòng kiểm tra lại vị trí ghim hoặc địa bàn hành chính đã chọn.",
                ];
            }

            return [
                'is_consistent' => true,
                'distance_km' => $distanceKm,
                'warning_message' => null,
            ];
        }

        // 3. When commune centroid is null (unverified), perform non-blocking province reference region check
        if ($provinceCode !== '' && isset(self::PROVINCE_BOUNDS[$provinceCode])) {
            $bounds = self::PROVINCE_BOUNDS[$provinceCode];
            $outsideProvinceBounds = (
                $lat < $bounds['min_lat'] ||
                $lat > $bounds['max_lat'] ||
                $lng < $bounds['min_lng'] ||
                $lng > $bounds['max_lng']
            );

            // Also detect the common case where Dong Thap (82) is selected but GPS is pinned in TP.HCM urban core (lat >= 10.65 && lng >= 106.55)
            $isDongThapSelectedInHcm = ($provinceCode === '82' && $lat >= 10.65 && $lng >= 106.55);

            if ($outsideProvinceBounds || $isDongThapSelectedInHcm) {
                return [
                    'is_consistent' => false,
                    'distance_km' => null,
                    'warning_message' => "Lưu ý: Tọa độ GPS hiện tại nằm ngoài vùng địa lý tham chiếu của {$locationLabel}. Vui lòng kiểm tra lại vị trí ghim hoặc tỉnh/xã đã chọn.",
                ];
            }
        }

        return [
            'is_consistent' => true,
            'distance_km' => null,
            'warning_message' => null,
        ];
    }
}
