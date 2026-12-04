<?php

declare(strict_types=1);

namespace App\Services\MekaAi;

use App\Models\BuyerDemand;
use App\Models\Crop;
use App\Models\CropSeason;
use App\Models\FarmingLog;
use App\Models\HarvestListing;
use App\Models\ProductionArea;
use App\Models\User;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;

class AgronomyContextHelper
{
    private const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
    private const MAX_DRIVE_BYTES = 4 * 1024 * 1024;
    private const MAX_HISTORY_TURN_CHARS = 400;

    /**
     * Validate an optional base64 image data URL (JPEG, PNG, WebP up to 4 MB).
     */
    public static function validateImageDataUrl(mixed $raw): ?string
    {
        if (! is_string($raw) || trim($raw) === '') {
            return null;
        }
        $trimmed = trim($raw);
        if (! preg_match('/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+\/=]+)$/i', $trimmed, $matches)) {
            throw new RuntimeException('Định dạng ảnh không hợp lệ. Vui lòng chọn ảnh JPEG, PNG hoặc WebP.', 422);
        }
        $decoded = base64_decode($matches[2], true);
        if ($decoded === false || strlen($decoded) > self::MAX_IMAGE_BYTES) {
            throw new RuntimeException('Ảnh quá lớn (tối đa 4 MB) hoặc dữ liệu ảnh bị lỗi.', 422);
        }

        return $trimmed;
    }

    /**
     * Fetch a publicly shared Google Drive / Google Docs file safely.
     * Enforces Google host allowlist on every redirect hop and caps streamed size at 4 MB.
     *
     * @return array{imageDataUrl: ?string, attachmentText: ?array{name: string, content: string}}
     */
    public static function fetchGoogleDriveAttachment(mixed $rawUrl): array
    {
        if (! is_string($rawUrl) || trim($rawUrl) === '') {
            return ['imageDataUrl' => null, 'attachmentText' => null];
        }

        $url = trim($rawUrl);
        $currentUrl = self::resolveGoogleDriveDownloadUrl($url);
        if ($currentUrl === null) {
            throw new RuntimeException(
                'Liên kết Google Drive không hợp lệ. Vui lòng dán link dạng drive.google.com hoặc docs.google.com.',
                422
            );
        }

        if (! function_exists('curl_init')) {
            throw new RuntimeException('PHP chưa bật extension cURL.', 500);
        }

        $body = '';
        $httpCode = 0;
        $contentType = '';
        $maxRedirects = 4;

        for ($hop = 0; $hop <= $maxRedirects; $hop++) {
            if (! self::isAllowedGoogleHost($currentUrl)) {
                throw new RuntimeException('Liên kết chuyển hướng không thuộc máy chủ Google hợp lệ.', 422);
            }

            $buffer = '';
            $exceededLimit = false;
            $redirectLocation = null;

            $ch = curl_init($currentUrl);
            curl_setopt_array($ch, [
                CURLOPT_RETURNTRANSFER => false,
                CURLOPT_FOLLOWLOCATION => false,
                CURLOPT_CONNECTTIMEOUT => 6,
                CURLOPT_TIMEOUT => 12,
                CURLOPT_USERAGENT => 'MekaAI/1.0',
                CURLOPT_HEADERFUNCTION => static function ($curl, string $headerLine) use (&$redirectLocation): int {
                    if (stripos($headerLine, 'Location:') === 0) {
                        $redirectLocation = trim(substr($headerLine, 9));
                    }

                    return strlen($headerLine);
                },
                CURLOPT_WRITEFUNCTION => static function ($curl, string $chunk) use (&$buffer, &$exceededLimit): int {
                    $len = strlen($chunk);
                    if (strlen($buffer) + $len > self::MAX_DRIVE_BYTES) {
                        $exceededLimit = true;

                        return 0;
                    }
                    $buffer .= $chunk;

                    return $len;
                },
            ]);

            $execOk = curl_exec($ch);
            $httpCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
            $contentType = strtolower((string) curl_getinfo($ch, CURLINFO_CONTENT_TYPE));
            curl_close($ch);

            if ($exceededLimit) {
                throw new RuntimeException('Tệp từ Google Drive vượt quá giới hạn 4 MB.', 422);
            }

            if ($httpCode >= 300 && $httpCode < 400 && is_string($redirectLocation) && $redirectLocation !== '') {
                $currentUrl = $redirectLocation;
                continue;
            }

            if ($execOk === false || $httpCode >= 400 || $buffer === '') {
                throw new RuntimeException(
                    'Không tải được tệp từ Google Drive. Kiểm tra quyền chia sẻ "Bất kỳ ai có liên kết đều xem được".',
                    422
                );
            }

            $body = $buffer;
            break;
        }

        if ($body === '') {
            throw new RuntimeException(
                'Không tải được tệp từ Google Drive. Kiểm tra quyền chia sẻ "Bất kỳ ai có liên kết đều xem được".',
                422
            );
        }

        $mime = trim(explode(';', $contentType)[0]);
        if (in_array($mime, ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'], true)) {
            $normMime = $mime === 'image/jpg' ? 'image/jpeg' : $mime;

            return [
                'imageDataUrl' => 'data:' . $normMime . ';base64,' . base64_encode($body),
                'attachmentText' => null,
            ];
        }

        if (str_contains($mime, 'text/html')) {
            throw new RuntimeException(
                'Tệp Google Drive đang ở chế độ riêng tư hoặc chưa hỗ trợ tải trực tiếp. Hãy bật chia sẻ công khai (Ai có liên kết đều xem được).',
                422
            );
        }

        $textContent = trim(mb_substr($body, 0, 3000));
        if ($textContent === '') {
            throw new RuntimeException('Tệp Google Drive không có nội dung văn bản đọc được.', 422);
        }

        return [
            'imageDataUrl' => null,
            'attachmentText' => ['name' => 'Google_Drive_File', 'content' => $textContent],
        ];
    }

    private static function isAllowedGoogleHost(string $url): bool
    {
        $parsed = parse_url($url);
        if (! is_array($parsed) || ($parsed['scheme'] ?? '') !== 'https') {
            return false;
        }
        $host = strtolower($parsed['host'] ?? '');
        if ($host === '') {
            return false;
        }

        return $host === 'drive.google.com'
            || $host === 'docs.google.com'
            || str_ends_with($host, '.googleusercontent.com')
            || str_ends_with($host, '.google.com');
    }

    private static function resolveGoogleDriveDownloadUrl(string $url): ?string
    {
        $parsed = parse_url($url);
        if (! is_array($parsed) || ($parsed['scheme'] ?? '') !== 'https') {
            return null;
        }
        $host = strtolower($parsed['host'] ?? '');
        $path = $parsed['path'] ?? '';

        if ($host === 'docs.google.com') {
            if (preg_match('#^/document/d/([a-zA-Z0-9_-]+)#', $path, $m)) {
                return "https://docs.google.com/document/d/{$m[1]}/export?format=txt";
            }
            if (preg_match('#^/spreadsheets/d/([a-zA-Z0-9_-]+)#', $path, $m)) {
                return "https://docs.google.com/spreadsheets/d/{$m[1]}/export?format=csv";
            }

            return null;
        }

        if ($host === 'drive.google.com') {
            if (preg_match('#/file/d/([a-zA-Z0-9_-]+)#', $path, $m)) {
                return "https://drive.google.com/uc?export=download&id={$m[1]}";
            }
            parse_str($parsed['query'] ?? '', $query);
            if (! empty($query['id']) && preg_match('/^[a-zA-Z0-9_-]+$/', (string) $query['id'])) {
                return "https://drive.google.com/uc?export=download&id={$query['id']}";
            }
        }

        return null;
    }

    /**
     * Build bounded history context from both the current active conversation and past conversations.
     *
     * @param array<string, mixed> $data
     */
    public static function buildHistoryContext(array $data): string
    {
        $lines = [];
        $rawCurrent = $data['conversation_history'] ?? $data['conversationHistory'] ?? null;
        $current = is_array($rawCurrent) ? $rawCurrent : [];
        if (count($current) > 0) {
            $lines[] = 'Lịch sử hội thoại hiện tại:';
            foreach (array_slice($current, -6) as $turn) {
                if (! is_array($turn)) {
                    continue;
                }
                $q = self::truncateText((string) ($turn['question'] ?? ''), self::MAX_HISTORY_TURN_CHARS);
                $s = self::truncateText((string) ($turn['summary'] ?? ''), self::MAX_HISTORY_TURN_CHARS);
                if ($q !== '') {
                    $lines[] = "- Người dùng đã hỏi: {$q}";
                }
                if ($s !== '') {
                    $lines[] = "  Meka AI đã gợi ý: {$s}";
                }
            }
        }

        $rawPast = $data['past_conversations'] ?? $data['pastConversations'] ?? null;
        $past = is_array($rawPast) ? $rawPast : [];
        if (count($past) > 0) {
            $lines[] = "\nLịch sử các lần trò chuyện trước đây của người dùng (mới nhất đứng đầu — dùng để hỏi thăm hoặc nhắc lại đúng vấn đề người dùng đã hỏi):";
            foreach (array_slice($past, 0, 8) as $conv) {
                if (! is_array($conv)) {
                    continue;
                }
                $crop = self::truncateText((string) ($conv['cropName'] ?? ''), 100);
                $title = self::truncateText((string) ($conv['title'] ?? ''), 160);
                $parts = array_filter([$crop, $title !== '' ? "Chủ đề người dùng đã hỏi: {$title}" : '']);
                if (count($parts) > 0) {
                    $lines[] = '* [' . implode(' | ', $parts) . ']';
                }
                $convTurns = is_array($conv['turns'] ?? null) ? $conv['turns'] : [];
                foreach (array_slice($convTurns, -2) as $turn) {
                    if (! is_array($turn)) {
                        continue;
                    }
                    $q = self::truncateText((string) ($turn['question'] ?? ''), self::MAX_HISTORY_TURN_CHARS);
                    $s = self::truncateText((string) ($turn['summary'] ?? ''), self::MAX_HISTORY_TURN_CHARS);
                    if ($q !== '') {
                        $lines[] = "  - Câu hỏi trước của người dùng: {$q}";
                    }
                    if ($s !== '') {
                        $lines[] = "  - Hướng dẫn trước của Meka AI: {$s}";
                    }
                }
            }
        }

        return count($lines) > 0
            ? "\n\n" . implode("\n", $lines)
            : "\n\n(Chưa có lịch sử trò chuyện trước đây của người dùng.)";
    }

    private static function truncateText(string $value, int $maxLength): string
    {
        $trimmed = trim($value);
        if ($trimmed === '' || mb_strlen($trimmed) <= $maxLength) {
            return $trimmed;
        }

        return rtrim(mb_substr($trimmed, 0, $maxLength)) . '...';
    }

    /**
     * Build non-sensitive personal orchard, production-area, and optional crop-season context for an ACTIVE authenticated Farmer.
     * Strictly verifies ownership on selectedAreaId / selectedSeasonId and excludes exact GPS coordinates (BR-033b),
     * passwords, phone numbers, and Zalo links.
     */
    public static function buildFarmerPersonalContext(
        ?User $user,
        mixed $selectedAreaId = null,
        mixed $selectedSeasonId = null
    ): string {
        if (! $user || ! $user->isFarmer()) {
            return '';
        }
        if (isset($user->status) && $user->status !== '' && $user->status !== 'ACTIVE') {
            return '';
        }

        try {
            $profile = $user->relationLoaded('farmerProfile')
                ? $user->farmerProfile
                : $user->farmerProfile()->with('commune.parent')->first();

            $areas = $user->relationLoaded('productionAreas')
                ? $user->productionAreas
                : $user->productionAreas()->active()->with('commune.parent')->orderBy('id', 'asc')->limit(15)->get();

            $lines = [];
            $accountLabel = $user->account_type === 'COOPERATIVE' ? 'Hợp tác xã' : 'Nông hộ cá thể';
            $farmHeader = "- Loại hình nhà vườn: {$accountLabel}";

            if ($profile && ! empty($profile->farm_name)) {
                $farmHeader .= " | Tên nhà vườn: {$profile->farm_name}";
            }
            if ($profile && $profile->commune) {
                $communeName = $profile->commune->name;
                $provinceName = $profile->commune->parent?->name;
                $locationText = $provinceName ? "{$communeName}, {$provinceName}" : $communeName;
                $farmHeader .= " | Địa bàn hồ sơ: {$locationText}";
            }
            $lines[] = $farmHeader;

            $targetId = is_numeric($selectedAreaId) ? (int) $selectedAreaId : null;
            $selectedAreaLine = null;
            $areaLines = [];

            foreach ($areas as $area) {
                if (! $area instanceof ProductionArea) {
                    continue;
                }
                $areaCommune = $area->commune?->name;
                $areaProvince = $area->commune?->parent?->name;
                $loc = implode(', ', array_filter([$areaCommune, $areaProvince]));
                $locPart = $loc !== '' ? " | Địa bàn: {$loc}" : '';
                $stdPart = ! empty($area->farming_standard)
                    ? " | Tiêu chuẩn canh tác: {$area->farming_standard}"
                    : '';
                $summaryLine = sprintf(
                    '%s (Diện tích: %s %s%s%s)',
                    $area->name,
                    $area->area_value,
                    $area->area_unit,
                    $locPart,
                    $stdPart
                );

                if ($targetId !== null && (int) $area->id === $targetId) {
                    $selectedAreaLine = $summaryLine;
                }
                $areaLines[] = "  * {$summaryLine}";
            }

            if ($selectedAreaLine !== null) {
                $lines[] = "- Vùng trồng nhà vườn đang chọn để hỏi trực tiếp: {$selectedAreaLine}";
            }

            // Optional owned CropSeason context (strictly ownership-checked, read-only, zero PII/GPS)
            $targetSeasonId = is_numeric($selectedSeasonId) ? (int) $selectedSeasonId : null;
            if ($targetSeasonId !== null && $targetSeasonId > 0) {
                $season = CropSeason::query()
                    ->forFarmer($user->id)
                    ->with(['productionArea.commune.parent', 'crop'])
                    ->find($targetSeasonId);

                if ($season instanceof CropSeason) {
                    $seasonCrop = $season->crop?->common_name ?: ($season->crop_name ?: 'Chưa rõ');
                    $varietyPart = ! empty($season->variety) ? " ({$season->variety})" : '';
                    $areaName = $season->productionArea?->name ?: 'Chưa rõ vùng trồng';
                    $startStr = $season->start_date?->format('d/m/Y') ?: 'Chưa rõ';
                    $harvestStart = $season->expected_harvest_start?->format('d/m/Y');
                    $harvestEnd = $season->expected_harvest_end?->format('d/m/Y');
                    $harvestWindow = implode(' - ', array_filter([$harvestStart, $harvestEnd]));
                    $harvestPart = $harvestWindow !== '' ? " | Dự kiến thu hoạch: {$harvestWindow}" : '';
                    $yieldPart = $season->expected_yield_kg !== null
                        ? " | Sản lượng ước tính: {$season->expected_yield_kg} kg"
                        : '';

                    $lines[] = sprintf(
                        '- Mùa vụ nhà vườn đang chọn để hỏi trực tiếp: %s — %s%s | Vùng trồng: %s | Trạng thái: %s | Bắt đầu: %s%s%s',
                        $season->season_name,
                        $seasonCrop,
                        $varietyPart,
                        $areaName,
                        $season->status,
                        $startStr,
                        $harvestPart,
                        $yieldPart
                    );

                    $recentLogs = FarmingLog::query()
                        ->where('crop_season_id', $season->id)
                        ->orderByDesc('log_date')
                        ->orderByDesc('id')
                        ->limit(3)
                        ->get();

                    if ($recentLogs->isNotEmpty()) {
                        $lines[] = '- Nhật ký chăm sóc gần nhất của mùa vụ này (tham khảo, chỉ đọc):';
                        foreach ($recentLogs as $log) {
                            $logDate = $log->log_date?->format('d/m/Y') ?: '';
                            $logTitle = self::truncateText((string) $log->title, 120);
                            $lines[] = "  * [{$logDate} · {$log->activity_type}] {$logTitle}";
                        }
                    }
                }
            }

            if (count($areaLines) > 0) {
                $lines[] = '- Danh sách vùng trồng đang hoạt động của nhà vườn (' . count($areaLines) . ' vùng):';
                foreach ($areaLines as $al) {
                    $lines[] = $al;
                }
            } else {
                $lines[] = '- Vùng trồng đã khai báo: Chưa khai báo vùng trồng trên hệ thống.';
            }

            return "\n\nHồ sơ & Vùng trồng thực tế của nhà vườn đang đăng nhập (đã ẩn tọa độ GPS riêng tư theo quy tắc BR-033b):\n" . implode("\n", $lines);
        } catch (Throwable) {
            return '';
        }
    }

    /**
     * Build non-sensitive procurement context for an ACTIVE authenticated Buyer (read-only).
     * Strictly verifies ownership on selectedDemandId, surfaces only publicly approved
     * HarvestListings with available_quantity_kg > 0, and NEVER exposes Farmer phone, Zalo,
     * email, private seasons, or exact GPS coordinates.
     */
    public static function buildBuyerProcurementContext(
        ?User $user,
        mixed $selectedDemandId = null
    ): string {
        if (! $user || ! $user->isBuyer()) {
            return '';
        }
        if (isset($user->status) && $user->status !== '' && $user->status !== 'ACTIVE') {
            return '';
        }

        try {
            $profile = $user->relationLoaded('buyerProfile')
                ? $user->buyerProfile
                : $user->buyerProfile()->with('commune.parent')->first();

            $lines = [];
            $headerParts = ['- Vai trò tài khoản: Đơn vị thu mua / Thương nhân'];
            if ($profile && ! empty($profile->company_name)) {
                $headerParts[] = 'Đơn vị: ' . self::truncateText((string) $profile->company_name, 100);
            }
            if ($profile && ! empty($profile->buyer_type)) {
                $headerParts[] = 'Loại hình: ' . self::truncateText((string) $profile->buyer_type, 60);
            }
            $locName = implode(', ', array_filter([
                $profile?->commune?->name,
                $profile?->commune?->parent?->name,
            ]));
            if ($locName !== '') {
                $headerParts[] = "Địa bàn: {$locName}";
            }
            $lines[] = implode(' | ', $headerParts);

            if ($profile && ! empty($profile->target_crops)) {
                $targetCropsText = is_array($profile->target_crops)
                    ? implode(', ', array_slice(array_filter(array_map('strval', $profile->target_crops)), 0, 10))
                    : self::truncateText((string) $profile->target_crops, 160);
                if ($targetCropsText !== '') {
                    $lines[] = '- Nông sản quan tâm theo hồ sơ: ' . $targetCropsText;
                }
            }

            $selectedDemand = null;
            $targetDemandId = is_numeric($selectedDemandId) ? (int) $selectedDemandId : null;
            if ($targetDemandId !== null && $targetDemandId > 0) {
                $found = BuyerDemand::query()
                    ->forBuyer($user->id)
                    ->with(['province', 'commune.parent', 'crop'])
                    ->find($targetDemandId);
                if ($found instanceof BuyerDemand) {
                    $selectedDemand = $found;
                }
            }

            $openDemands = BuyerDemand::query()
                ->forBuyer($user->id)
                ->where('status', BuyerDemand::STATUS_OPEN)
                ->with(['province', 'commune.parent', 'crop'])
                ->orderBy('needed_from_date', 'asc')
                ->orderByDesc('id')
                ->limit(5)
                ->get();

            if ($selectedDemand !== null) {
                $lines[] = '- Nhu cầu thu mua thương nhân đang chọn để hỏi trực tiếp: ' . self::formatDemandSummaryLine($selectedDemand);
            }

            if ($openDemands->isNotEmpty()) {
                $lines[] = '- Các nhu cầu thu mua đang mở của thương nhân (' . $openDemands->count() . ' nhu cầu):';
                foreach ($openDemands as $demand) {
                    $lines[] = '  * ' . self::formatDemandSummaryLine($demand);
                }
            } else {
                $lines[] = '- Nhu cầu thu mua đang mở: Chưa có nhu cầu đang mở trên hệ thống.';
            }

            // Suggest up to 5 publicly approved, available HarvestListings (strictly publicVisible, zero private GPS/contact)
            $cropHints = [];
            if ($selectedDemand !== null && ! empty($selectedDemand->crop_name)) {
                $cropHints[] = mb_strtolower(trim((string) $selectedDemand->crop_name));
            }
            foreach ($openDemands as $d) {
                if (! empty($d->crop_name)) {
                    $cropHints[] = mb_strtolower(trim((string) $d->crop_name));
                }
            }
            $cropHints = array_values(array_unique(array_filter($cropHints)));

            $suppliesQuery = HarvestListing::query()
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
                ->orderByDesc('id');

            $matchedSupplies = collect();
            if (count($cropHints) > 0) {
                $matchedSupplies = (clone $suppliesQuery)
                    ->whereHas('cropSeason', function ($q) use ($cropHints) {
                        $q->where(function ($sub) use ($cropHints) {
                            foreach ($cropHints as $hint) {
                                $like = '%' . addcslashes($hint, '\\%_') . '%';
                                $sub->orWhereRaw('LOWER(crop_name) LIKE ?', [$like]);
                            }
                        });
                    })
                    ->limit(5)
                    ->get();
            }

            if ($matchedSupplies->isEmpty()) {
                $matchedSupplies = $suppliesQuery->limit(5)->get();
            }

            if ($matchedSupplies->isNotEmpty()) {
                $lines[] = '- Một số tin nguồn cung đã kiểm duyệt đang mở kết nối trên MEKAGREEN (tham khảo, chỉ đọc, không chứa SĐT/Zalo/GPS):';
                foreach ($matchedSupplies as $listing) {
                    $season = $listing->cropSeason;
                    $area = $season?->productionArea;
                    $loc = implode(', ', array_filter([
                        $area?->commune?->name,
                        $area?->commune?->parent?->name,
                    ]));
                    $std = ! empty($area?->farming_standard) ? " | Tiêu chuẩn: {$area->farming_standard}" : '';
                    $harvestDate = $listing->expected_harvest_date?->format('d/m/Y') ?: 'Chưa rõ';
                    $avail = number_format((float) $listing->available_quantity_kg, 0, ',', '.');
                    $variety = ! empty($season?->variety) ? " ({$season->variety})" : '';
                    $refPrice = ! empty($listing->reference_price)
                        ? ' | Giá tham khảo nhà vườn ghi: ' . self::truncateText((string) $listing->reference_price, 60)
                        : '';
                    $lines[] = sprintf(
                        '  * [%s] %s%s — Còn khả dụng: %s kg | Thu hoạch dự kiến: %s | Địa bàn: %s%s%s',
                        $listing->code,
                        $season?->crop_name ?: 'Nông sản',
                        $variety,
                        $avail,
                        $harvestDate,
                        $loc !== '' ? $loc : 'Nam Bộ',
                        $std,
                        $refPrice
                    );
                }
            }

            $lines[] = '- Lưu ý nguyên tắc: Chỉ tư vấn tham khảo dựa trên dữ liệu công khai đã duyệt; không bịa giá thị trường, không tiết lộ SĐT/Zalo/GPS riêng tư của nhà vườn và không tự gửi đề nghị hay xác nhận thỏa thuận.';

            return "\n\nHồ sơ & Ngữ cảnh thu mua thực tế của thương nhân đang đăng nhập (chỉ đọc, đã ẩn toàn bộ thông tin liên hệ và tọa độ GPS riêng tư của nhà vườn):\n" . implode("\n", $lines);
        } catch (Throwable) {
            return '';
        }
    }

    private static function formatDemandSummaryLine(BuyerDemand $demand): string
    {
        $variety = ! empty($demand->variety) ? " ({$demand->variety})" : '';
        $qty = number_format((float) $demand->required_quantity_kg, 0, ',', '.');
        $from = $demand->needed_from_date?->format('d/m/Y') ?: '';
        $to = $demand->needed_to_date?->format('d/m/Y') ?: '';
        $window = implode(' - ', array_filter([$from, $to]));
        $loc = implode(', ', array_filter([
            $demand->commune?->name,
            $demand->province?->name ?? $demand->commune?->parent?->name,
        ]));
        $quality = ! empty($demand->quality_requirements)
            ? ' | Yêu cầu chất lượng: ' . self::truncateText((string) $demand->quality_requirements, 120)
            : '';

        return sprintf(
            '[%s] %s — %s%s | Cần: %s kg | Thời gian: %s | Khu vực: %s%s',
            $demand->code,
            self::truncateText((string) $demand->title, 90),
            $demand->crop_name,
            $variety,
            $qty,
            $window !== '' ? $window : 'Linh hoạt',
            $loc !== '' ? $loc : 'Toàn Nam Bộ',
            $quality
        );
    }

    /**
     * Inject verified MEKAGREEN institutional reference context for Southern Vietnam crops & hazards.
     * Priority 1: Live published MySQL Crop Library (`crops` + `crop_growth_stages` + `knowledge_sources`).
     * Priority 2: Fallback to `SouthernAgronomyKnowledgeBase` for non-seeded or reference Southern crops.
     */
    public static function buildVerifiedCropGrounding(string $cropName, string $question): string
    {
        $dbGrounding = self::buildMySqlPublishedCropGrounding($cropName, $question);
        $staticGrounding = SouthernAgronomyKnowledgeBase::buildGrounding($cropName, $question);

        if ($dbGrounding !== '' && $staticGrounding !== '') {
            return $dbGrounding . "\n" . $staticGrounding;
        }

        return $dbGrounding !== '' ? $dbGrounding : $staticGrounding;
    }

    /**
     * Resolve official verified sources directly from MySQL for a matched published crop.
     *
     * @return array<int, array<string, string>>
     */
    public static function resolvePublishedCropSources(string $cropName, string $question = ''): array
    {
        try {
            $matchedCrop = self::matchPublishedMySqlCrop($cropName, $question);
            if (! $matchedCrop instanceof Crop || $matchedCrop->sources->isEmpty()) {
                return [];
            }

            return $matchedCrop->sources
                ->map(static function ($src): array {
                    $item = [
                        'id' => (string) ($src->code ?: "src-{$src->id}"),
                        'title' => (string) $src->title,
                        'organization' => (string) ($src->author_organization ?: $src->publisher ?: 'Cơ quan chuyên môn nông nghiệp'),
                    ];
                    if (! empty($src->legal_decision_no)) {
                        $item['legalDecisionNo'] = (string) $src->legal_decision_no;
                    }
                    if (! empty($src->url)) {
                        $item['url'] = (string) $src->url;
                    }

                    return $item;
                })
                ->values()
                ->all();
        } catch (Throwable) {
            return [];
        }
    }

    /**
     * Match a published MySQL crop record by explicitly selected crop name first,
     * falling back to word-boundary match in the user's question.
     */
    private static function matchPublishedMySqlCrop(string $cropName, string $question = ''): ?Crop
    {
        $cropNameAscii = Str::ascii(mb_strtolower(trim($cropName)));
        $questionAscii = Str::ascii(mb_strtolower(trim($question)));
        if ($cropNameAscii === '' && $questionAscii === '') {
            return null;
        }

        $publishedCrops = Crop::published()
            ->with(['growthStages', 'sources'])
            ->get();

        if ($publishedCrops->isEmpty()) {
            return null;
        }

        $matchesWord = static function (string $text, string $needle): bool {
            if ($text === '' || $needle === '') {
                return false;
            }

            return (bool) preg_match('/(?:^|[^a-z0-9])' . preg_quote($needle, '/') . '(?:$|[^a-z0-9])/', $text);
        };

        // Priority 1: Match explicitly selected crop name first.
        if ($cropNameAscii !== '') {
            foreach ($publishedCrops as $crop) {
                $nameAscii = Str::ascii(mb_strtolower(trim((string) $crop->common_name)));
                $slugPlain = str_replace('-', ' ', strtolower((string) $crop->slug));
                if (
                    $matchesWord($cropNameAscii, $nameAscii) ||
                    $matchesWord($cropNameAscii, $slugPlain)
                ) {
                    return $crop;
                }
            }
        }

        // Priority 2: Fallback to matching crop mentioned in user question.
        if ($questionAscii !== '') {
            foreach ($publishedCrops as $crop) {
                $nameAscii = Str::ascii(mb_strtolower(trim((string) $crop->common_name)));
                $slugPlain = str_replace('-', ' ', strtolower((string) $crop->slug));
                if (
                    $matchesWord($questionAscii, $nameAscii) ||
                    $matchesWord($questionAscii, $slugPlain)
                ) {
                    return $crop;
                }
            }
        }

        return null;
    }

    /**
     * Query published MySQL crop records matching the selected crop or question so Admin-managed
     * verified crop knowledge immediately grounds Meka AI responses.
     */
    private static function buildMySqlPublishedCropGrounding(string $cropName, string $question): string
    {
        try {
            $matchedCrop = self::matchPublishedMySqlCrop($cropName, $question);

            if (! $matchedCrop instanceof Crop) {
                return '';
            }

            $lines = [
                sprintf(
                    'Hồ sơ cây trồng đã thẩm định trong Thư viện MEKAGREEN (%s%s):',
                    $matchedCrop->common_name,
                    $matchedCrop->scientific_name ? " — {$matchedCrop->scientific_name}" : ''
                ),
            ];

            if ($matchedCrop->short_description) {
                $lines[] = '- Tổng quan: ' . self::truncateText((string) $matchedCrop->short_description, 320);
            }
            if ($matchedCrop->soil_requirements) {
                $lines[] = '- Thổ nhưỡng & làm đất: ' . self::truncateText((string) $matchedCrop->soil_requirements, 420);
            }
            if ($matchedCrop->climate_requirements) {
                $lines[] = '- Khí hậu & nước tưới: ' . self::truncateText((string) $matchedCrop->climate_requirements, 360);
            }

            if ($matchedCrop->growthStages->isNotEmpty()) {
                $lines[] = '- Các giai đoạn sinh trưởng & lưu ý chính:';
                foreach ($matchedCrop->growthStages->take(6) as $stage) {
                    $tasks = is_array($stage->key_care_tasks) ? array_slice($stage->key_care_tasks, 0, 2) : [];
                    $issues = is_array($stage->sensitive_issues) ? $stage->sensitive_issues : [];
                    $stageLine = "  * {$stage->stage_name}";
                    if (! empty($issues)) {
                        $stageLine .= ' (Sâu bệnh nhạy cảm: ' . implode(', ', $issues) . ')';
                    }
                    if (! empty($tasks)) {
                        $stageLine .= ' — ' . self::truncateText(implode('; ', $tasks), 260);
                    }
                    $lines[] = $stageLine;
                }
            }

            if ($matchedCrop->sources->isNotEmpty()) {
                $sourceLabels = $matchedCrop->sources
                    ->map(fn ($s) => trim($s->title . ($s->legal_decision_no ? " ({$s->legal_decision_no})" : '')))
                    ->filter()
                    ->values()
                    ->all();
                if (! empty($sourceLabels)) {
                    $lines[] = '- Nguồn tài liệu chính thống đã đối chiếu: ' . implode(' | ', $sourceLabels);
                }
            }

            return "\n\n" . implode("\n", $lines);
        } catch (Throwable) {
            return '';
        }
    }
}
