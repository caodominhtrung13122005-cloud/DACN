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
    private const MAX_IMAGE_BASE64_CHARS = 5_600_000;
    private const MAX_IMAGE_DIMENSION_PX = 8192;
    private const MAX_IMAGE_TOTAL_PIXELS = 25_000_000;
    private const MAX_DRIVE_BYTES = 4 * 1024 * 1024;
    private const MAX_HISTORY_TURN_CHARS = 400;

    /** @var array<string, int> */
    private const ALLOWED_IMAGE_MIME_TYPES = [
        'image/jpeg' => IMAGETYPE_JPEG,
        'image/png' => IMAGETYPE_PNG,
        'image/webp' => IMAGETYPE_WEBP,
    ];

    /**
     * Validate an optional base64 image data URL (JPEG, PNG, WebP up to 4 MB)
     * with binary MIME sniffing, dimension/pixel limits before full decode, and GD decode verification.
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

        $declaredSubType = strtolower($matches[1]);
        $declaredMime = $declaredSubType === 'jpg' ? 'image/jpeg' : 'image/' . $declaredSubType;
        $base64Payload = $matches[2];

        if (strlen($base64Payload) > self::MAX_IMAGE_BASE64_CHARS) {
            throw new RuntimeException('Ảnh quá lớn (tối đa 4 MB). Vui lòng chọn ảnh nhỏ hơn.', 422);
        }

        $decoded = base64_decode($base64Payload, true);
        if ($decoded === false || $decoded === '') {
            throw new RuntimeException('Dữ liệu ảnh base64 không hợp lệ hoặc bị rỗng.', 422);
        }

        self::validateImageBinary($decoded, $declaredMime);

        return $trimmed;
    }

    /**
     * Validate decoded image bytes: byte size, binary MIME match, header dimensions/pixel cap, and real GD decode.
     */
    private static function validateImageBinary(string $decoded, string $declaredMime): void
    {
        $byteLength = strlen($decoded);
        if ($byteLength === 0) {
            throw new RuntimeException('Dữ liệu ảnh bị rỗng hoặc không hợp lệ.', 422);
        }
        if ($byteLength > self::MAX_IMAGE_BYTES) {
            throw new RuntimeException('Ảnh quá lớn (tối đa 4 MB). Vui lòng chọn ảnh nhỏ hơn.', 422);
        }

        $expectedImageType = self::ALLOWED_IMAGE_MIME_TYPES[$declaredMime] ?? null;
        if ($expectedImageType === null) {
            throw new RuntimeException('Định dạng ảnh không hợp lệ. Vui lòng chọn ảnh JPEG, PNG hoặc WebP.', 422);
        }

        // 1. Sniff real binary MIME via fileinfo (magic bytes) and verify it matches the declared MIME.
        if (class_exists(\finfo::class)) {
            $finfo = new \finfo(FILEINFO_MIME_TYPE);
            $detectedMime = strtolower(trim((string) $finfo->buffer($decoded)));
            if ($detectedMime === 'image/jpg') {
                $detectedMime = 'image/jpeg';
            }
            if (! isset(self::ALLOWED_IMAGE_MIME_TYPES[$detectedMime]) || $detectedMime !== $declaredMime) {
                throw new RuntimeException(
                    'Nội dung tệp không khớp định dạng ảnh khai báo hoặc không phải ảnh JPEG, PNG, WebP hợp lệ.',
                    422
                );
            }
        }

        // 2. Inspect header structure & enforce dimension/pixel cap BEFORE full raster decode (anti pixel-bomb).
        $imageInfo = @getimagesizefromstring($decoded);
        if (! is_array($imageInfo) || count($imageInfo) < 3) {
            throw new RuntimeException(
                'Tệp không phải hình ảnh hợp lệ hoặc cấu trúc ảnh bị lỗi. Vui lòng chọn ảnh JPEG, PNG hoặc WebP.',
                422
            );
        }

        $width = (int) ($imageInfo[0] ?? 0);
        $height = (int) ($imageInfo[1] ?? 0);
        $detectedImageType = (int) ($imageInfo[2] ?? 0);

        if ($detectedImageType !== $expectedImageType || $width < 1 || $height < 1) {
            throw new RuntimeException(
                'Nội dung ảnh không khớp định dạng khai báo hoặc bị hỏng cấu trúc.',
                422
            );
        }

        if (
            $width > self::MAX_IMAGE_DIMENSION_PX
            || $height > self::MAX_IMAGE_DIMENSION_PX
            || ($width * $height) > self::MAX_IMAGE_TOTAL_PIXELS
        ) {
            throw new RuntimeException(
                'Độ phân giải ảnh vượt quá giới hạn cho phép (tối đa 8192px mỗi cạnh và 25 triệu điểm ảnh). Vui lòng giảm kích thước ảnh.',
                422
            );
        }

        // 3. Perform actual binary decode via GD to catch truncated/corrupted image streams.
        if (function_exists('imagecreatefromstring')) {
            $gdImage = @imagecreatefromstring($decoded);
            if ($gdImage === false) {
                throw new RuntimeException(
                    'Ảnh bị lỗi hoặc không thể giải mã. Vui lòng chọn ảnh JPEG, PNG hoặc WebP nguyên vẹn.',
                    422
                );
            }
            $decodedWidth = imagesx($gdImage);
            $decodedHeight = imagesy($gdImage);
            imagedestroy($gdImage);

            if ($decodedWidth < 1 || $decodedHeight < 1) {
                throw new RuntimeException(
                    'Ảnh bị lỗi hoặc không thể giải mã. Vui lòng chọn ảnh JPEG, PNG hoặc WebP nguyên vẹn.',
                    422
                );
            }
        }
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
            self::validateImageBinary($body, $normMime);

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
            $recentTurns = array_values(array_slice($current, -6));
            $totalTurns = count($recentTurns);
            $lines[] = 'Lịch sử hội thoại hiện tại (theo thứ tự thời gian; các câu ngắn như "chắc ko", "sai rồi", "đúng không" luôn bám vào lượt GẦN NHẤT):';
            foreach ($recentTurns as $idx => $turn) {
                if (! is_array($turn)) {
                    continue;
                }
                $q = self::truncateText((string) ($turn['question'] ?? ''), self::MAX_HISTORY_TURN_CHARS);
                $s = self::truncateText((string) ($turn['summary'] ?? ''), self::MAX_HISTORY_TURN_CHARS);
                if ($q === '' && $s === '') {
                    continue;
                }
                $turnNo = $idx + 1;
                $label = ($idx === $totalTurns - 1)
                    ? "[Lượt {$turnNo} — GẦN NHẤT]"
                    : "[Lượt {$turnNo}]";
                $lines[] = $label;
                if ($q !== '') {
                    $lines[] = "- Người dùng: {$q}";
                }
                if ($s !== '') {
                    $lines[] = "- Meka AI: {$s}";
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
     * Canonical Southern Vietnam provinces (post-merger 8 provinces/cities) + common aliases
     * used to match Buyer procurement queries against live HarvestListing locations.
     *
     * @var array<string, array<int, string>>
     */
    private const BUYER_PROVINCE_ALIASES = [
        'Hồ Chí Minh' => ['tp hcm', 'tphcm', 'tp.hcm', 'ho chi minh', 'sai gon', 'binh duong', 'ba ria', 'vung tau'],
        'Đồng Nai' => ['dong nai', 'binh phuoc'],
        'Tây Ninh' => ['tay ninh', 'long an'],
        'Đồng Tháp' => ['dong thap', 'tien giang'],
        'Vĩnh Long' => ['vinh long', 'ben tre', 'tra vinh'],
        'Cần Thơ' => ['can tho', 'hau giang', 'soc trang'],
        'An Giang' => ['an giang', 'kien giang'],
        'Cà Mau' => ['ca mau', 'bac lieu'],
    ];

    /**
     * Detect whether an authenticated Buyer is asking a procurement / sourcing / supply-lookup question
     * (e.g. "Tôi cần mua thanh long", "Đồng Nai hiện tại có bao nhiêu nguồn tin") that should be
     * answered strictly from live MEKAGREEN Business Context instead of Farmer Agronomy RAG.
     */
    /**
     * @param array<int, array{question?: string, summary?: string}> $history
     */
    public static function isBuyerProcurementQuery(?User $user, string $question, array $history = []): bool
    {
        if (! $user || ! $user->isBuyer()) {
            return false;
        }
        if (isset($user->status) && $user->status !== '' && $user->status !== 'ACTIVE') {
            return false;
        }

        $trimmed = trim($question);
        if ($trimmed === '') {
            return false;
        }

        $ascii = self::normalizeAscii($trimmed);

        // If Buyer explicitly asks technical cultivation / disease / soil / salinity questions, let Agronomy RAG handle it.
        $technicalCultivationCues = [
            'ky thuat trong', 'cach trong', 'ky thuat cham soc', 'cham soc cay',
            'sau benh', 'benh hai', 'sau hai', 'phan bon', 'bon phan',
            'do man', 'han man', 'xam nhap man', 'nuoc tuoi', 'tuoi nuoc',
            'dat phen', 'dat chua', 'ph dat', 'ngap ung', 'thoat nuoc',
            'cat tia', 'tia canh', 'xu ly ra hoa', 'chong den', 'xiet nuoc', 'siet nuoc',
            'xi mu', 'vang la', 'chay la', 'than thu', 'dom nau', 'thoi re', 'rung trai',
            'thuoc bvtv', 'hoat chat', 'quy trinh canh tac', 'mat do trong', 'awd',
        ];
        if (self::containsAnyPhrase($ascii, $technicalCultivationCues)) {
            return false;
        }

        // Direct procurement, sourcing, supply-count, or Buyer portal workflow cues
        $procurementCues = [
            'can mua', 'muon mua', 'tim mua', 'thu mua', 'nhap hang', 'lay hang',
            'mua si', 'mua tai vuon', 'mua o dau', 'mua so luong', 'dat mua', 'gom hang',
            'cach mua', 'mua nhu the nao', 'mua nhu nao', 'mua kieu gi',
            'nguon cung', 'nguon tin', 'tin nguon cung', 'tin ban', 'tin nao',
            'bao nhieu tin', 'may tin', 'so tin', 'co tin nao', 'co nguon nao',
            'nhu cau thu mua', 'de nghi thu mua', 'gui de nghi', 'bao gia', 'thoa thuan',
            'dang mo ket noi', 'san luong kha dung', 'tim nha vuon', 'tim vuon',
            'ket noi nha vuon', 'huong dan ket noi', 'huong dan toi ket noi', 'cach ket noi',
            'ket noi mua', 'lien he nha vuon', 'mo lien he', 'sdt nha vuon', 'so dien thoai nha vuon',
            'kham pha nguon cung', 'nguon cung phu hop', 'nguon cung da luu',
            'dang nhu cau', 'tao nhu cau', 'doi tac nha vuon', 'lich nhan hang',
            'quy trinh thu mua', 'quy trinh ket noi',
        ];
        if (self::containsAnyPhrase($ascii, $procurementCues)) {
            return true;
        }

        // Province mentioned alongside availability / count cues (e.g. "đồng nai có bao nhiêu ...", "vĩnh long có nguồn nào không")
        $matchedProvince = self::detectProvinceInAscii($ascii);
        if ($matchedProvince !== null) {
            $availabilityCues = [
                'bao nhieu', 'may ', 'co gi', 'co nong san', 'co vuon', 'co hang',
                'hien tai co', 'dang mo', 'danh sach', 'thong ke', 'nguon', 'tin', 'mua',
            ];
            if (self::containsAnyPhrase($ascii, $availabilityCues)) {
                return true;
            }
        }

        // Contextual follow-up inside an active Buyer sourcing conversation (e.g. "xem như nào", "hướng dẫn tôi kết nối", "lọc theo tỉnh được không")
        if (count($history) > 0) {
            $lastTurn = end($history);
            if (is_array($lastTurn)) {
                $lastCombined = self::normalizeAscii(
                    trim((string) ($lastTurn['question'] ?? '') . ' ' . (string) ($lastTurn['summary'] ?? ''))
                );
                $priorWasProcurement = self::containsAnyPhrase($lastCombined, [
                    'nguon cung', 'thu mua', 'kham pha nguon cung', 'nhu cau thu mua',
                    'de nghi thu mua', 'thoa thuan', 'kha dung', 'tin nguon cung',
                    'nha vuon', 'ket noi', 'lich nhan hang',
                ]);
                $followUpCues = [
                    'xem nhu nao', 'xem the nao', 'xem o dau', 'xem chi tiet', 'xem tin',
                    'ket noi', 'lien he', 'cach mua', 'huong dan', 'buoc tiep', 'lam sao',
                    'lam the nao', 'nhu nao', 'o dau', 'gui de nghi', 'loc theo', 'chon tin',
                    'mo khoa', 'xac nhan',
                ];
                if ($priorWasProcurement && self::containsAnyPhrase($ascii, $followUpCues)) {
                    return true;
                }
            }
        }

        return false;
    }

    /**
     * Build non-sensitive procurement context for an ACTIVE authenticated Buyer (read-only).
     * Strictly verifies ownership on selectedDemandId, surfaces only publicly approved
     * HarvestListings with available_quantity_kg > 0, and NEVER exposes Farmer phone, Zalo,
     * email, private seasons, or exact GPS coordinates.
     */
    public static function buildBuyerProcurementContext(
        ?User $user,
        mixed $selectedDemandId = null,
        string $question = ''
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

            // Load publicly approved, currently available HarvestListings (strictly publicVisible, zero private GPS/contact)
            $allOpenSupplies = HarvestListing::query()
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

            $totalOpenCount = $allOpenSupplies->count();
            $totalOpenKg = (float) $allOpenSupplies->sum(fn (HarvestListing $l) => (float) $l->available_quantity_kg);

            // Live province-level aggregation so Buyer questions like "Đồng Nai có bao nhiêu nguồn tin" are 100% exact
            $provinceStats = [];
            foreach ($allOpenSupplies as $listing) {
                $provName = trim((string) ($listing->cropSeason?->productionArea?->commune?->parent?->name ?? 'Khác'));
                if ($provName === '') {
                    $provName = 'Khác';
                }
                if (! isset($provinceStats[$provName])) {
                    $provinceStats[$provName] = ['count' => 0, 'kg' => 0.0, 'crops' => []];
                }
                $provinceStats[$provName]['count']++;
                $provinceStats[$provName]['kg'] += (float) $listing->available_quantity_kg;
                $cName = trim((string) ($listing->cropSeason?->crop_name ?? ''));
                if ($cName !== '') {
                    $provinceStats[$provName]['crops'][$cName] = true;
                }
            }
            uasort($provinceStats, static fn (array $a, array $b): int => $b['count'] <=> $a['count']);

            $lines[] = sprintf(
                '- Tổng quan nguồn cung đã kiểm duyệt đang mở trên MEKAGREEN: %d tin (tổng khả dụng %s kg).',
                $totalOpenCount,
                number_format($totalOpenKg, 0, ',', '.')
            );

            if (count($provinceStats) > 0) {
                $provSummaries = [];
                foreach ($provinceStats as $provName => $stat) {
                    $cropList = implode(', ', array_slice(array_keys($stat['crops']), 0, 5));
                    $provSummaries[] = sprintf(
                        '%s: %d tin (%s kg%s)',
                        $provName,
                        $stat['count'],
                        number_format($stat['kg'], 0, ',', '.'),
                        $cropList !== '' ? '; gồm ' . $cropList : ''
                    );
                }
                $lines[] = '- Phân bố tin nguồn cung đang mở theo tỉnh/thành: ' . implode(' | ', $provSummaries);
            }

            // Detect province & crop directly from the Buyer's current question for exact DB filtering
            $questionAscii = self::normalizeAscii($question);
            $questionProvince = $questionAscii !== '' ? self::detectProvinceInAscii($questionAscii) : null;
            $questionCrop = $questionAscii !== '' ? self::detectCropInBuyerQuestion($questionAscii, $allOpenSupplies) : null;

            if ($questionProvince !== null || $questionCrop !== null) {
                $filteredSupplies = $allOpenSupplies->filter(function (HarvestListing $listing) use ($questionProvince, $questionCrop): bool {
                    $provName = (string) ($listing->cropSeason?->productionArea?->commune?->parent?->name ?? '');
                    $cropName = (string) ($listing->cropSeason?->crop_name ?? '');
                    $variety = (string) ($listing->cropSeason?->variety ?? '');

                    if ($questionProvince !== null) {
                        $provAscii = self::normalizeAscii($provName);
                        $targetProvAscii = self::normalizeAscii($questionProvince);
                        if (! str_contains($provAscii, $targetProvAscii)) {
                            return false;
                        }
                    }

                    if ($questionCrop !== null) {
                        $haystack = self::normalizeAscii($cropName . ' ' . $variety);
                        $targetCropAscii = self::normalizeAscii($questionCrop);
                        if (! str_contains($haystack, $targetCropAscii)) {
                            return false;
                        }
                    }

                    return true;
                })->values();

                $filterLabelParts = array_filter([
                    $questionCrop !== null ? "nông sản \"{$questionCrop}\"" : null,
                    $questionProvince !== null ? "khu vực \"{$questionProvince}\"" : null,
                ]);
                $filterLabel = implode(' tại ', $filterLabelParts);
                $filteredKg = (float) $filteredSupplies->sum(fn (HarvestListing $l) => (float) $l->available_quantity_kg);

                if ($filteredSupplies->isNotEmpty()) {
                    $lines[] = sprintf(
                        '- Kết quả lọc trực tiếp từ dữ liệu MEKAGREEN cho %s: %d tin nguồn cung đang mở (tổng khả dụng %s kg, hiển thị tối đa 8 tin sớm nhất):',
                        $filterLabel,
                        $filteredSupplies->count(),
                        number_format($filteredKg, 0, ',', '.')
                    );
                    foreach ($filteredSupplies->take(8) as $listing) {
                        $lines[] = '  * ' . self::formatPublicSupplyLine($listing);
                    }
                } else {
                    $lines[] = sprintf(
                        '- Kết quả lọc trực tiếp từ dữ liệu MEKAGREEN cho %s: Hiện có 0 tin nguồn cung đang mở phù hợp.',
                        $filterLabel
                    );
                }
            } else {
                // Default overview suggestions based on Buyer's open demands (or top 5 soonest open supplies)
                $cropHints = [];
                if ($selectedDemand !== null && ! empty($selectedDemand->crop_name)) {
                    $cropHints[] = self::normalizeAscii((string) $selectedDemand->crop_name);
                }
                foreach ($openDemands as $d) {
                    if (! empty($d->crop_name)) {
                        $cropHints[] = self::normalizeAscii((string) $d->crop_name);
                    }
                }
                $cropHints = array_values(array_unique(array_filter($cropHints)));

                $matchedSupplies = collect();
                if (count($cropHints) > 0) {
                    $matchedSupplies = $allOpenSupplies->filter(function (HarvestListing $listing) use ($cropHints): bool {
                        $cAscii = self::normalizeAscii((string) ($listing->cropSeason?->crop_name ?? ''));
                        foreach ($cropHints as $hint) {
                            if ($hint !== '' && str_contains($cAscii, $hint)) {
                                return true;
                            }
                        }

                        return false;
                    })->take(5)->values();
                }

                if ($matchedSupplies->isEmpty()) {
                    $matchedSupplies = $allOpenSupplies->take(5)->values();
                }

                if ($matchedSupplies->isNotEmpty()) {
                    $lines[] = '- Một số tin nguồn cung đã kiểm duyệt đang mở kết nối trên MEKAGREEN (tham khảo, chỉ đọc, không chứa SĐT/Zalo/GPS):';
                    foreach ($matchedSupplies as $listing) {
                        $lines[] = '  * ' . self::formatPublicSupplyLine($listing);
                    }
                }
            }

            $lines[] = '- Lưu ý nguyên tắc: Chỉ tư vấn tham khảo dựa trên dữ liệu công khai đã duyệt; không bịa giá thị trường, không hiển thị mã tin kỹ thuật (HL-/BD-/PA-), không tiết lộ SĐT/Zalo/GPS riêng tư của nhà vườn và không tự gửi đề nghị hay xác nhận thỏa thuận.';

            return "\n\nHồ sơ & Ngữ cảnh thu mua thực tế của thương nhân đang đăng nhập (chỉ đọc, đã ẩn toàn bộ thông tin liên hệ và tọa độ GPS riêng tư của nhà vườn):\n" . implode("\n", $lines);
        } catch (Throwable) {
            return '';
        }
    }

    private static function formatPublicSupplyLine(HarvestListing $listing): string
    {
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

        return sprintf(
            '%s%s — Còn khả dụng: %s kg | Thu hoạch dự kiến: %s | Địa bàn: %s%s%s',
            $season?->crop_name ?: 'Nông sản',
            $variety,
            $avail,
            $harvestDate,
            $loc !== '' ? $loc : 'Nam Bộ',
            $std,
            $refPrice
        );
    }

    private static function detectProvinceInAscii(string $ascii): ?string
    {
        foreach (self::BUYER_PROVINCE_ALIASES as $canonical => $aliases) {
            foreach ($aliases as $alias) {
                if (str_contains($ascii, $alias)) {
                    return $canonical;
                }
            }
        }

        return null;
    }

    /**
     * @param \Illuminate\Support\Collection<int, HarvestListing> $openSupplies
     */
    private static function detectCropInBuyerQuestion(string $questionAscii, $openSupplies): ?string
    {
        $candidateNames = [];
        foreach ($openSupplies as $listing) {
            $name = trim((string) ($listing->cropSeason?->crop_name ?? ''));
            if ($name !== '') {
                $candidateNames[$name] = self::normalizeAscii($name);
            }
        }

        // Also check common Southern Vietnam crops so 0-match queries (e.g. "tôi cần mua măng cụt") report exact 0 count
        $fallbackCrops = [
            'Thanh long', 'Sầu riêng', 'Xoài', 'Bưởi da xanh', 'Bưởi', 'Cam sành', 'Cam',
            'Chôm chôm', 'Mít Thái', 'Mít', 'Nhãn', 'Dừa xiêm', 'Dừa', 'Lúa nước', 'Lúa',
            'Măng cụt', 'Mận', 'Ổi', 'Vú sữa', 'Sapoche', 'Chuối', 'Chanh', 'Quýt', 'Khóm', 'Dứa',
        ];
        foreach ($fallbackCrops as $name) {
            if (! isset($candidateNames[$name])) {
                $candidateNames[$name] = self::normalizeAscii($name);
            }
        }

        // Match longest crop name first ("bưởi da xanh" before "bưởi", "lúa nước" before "lúa")
        uasort($candidateNames, static fn (string $a, string $b): int => strlen($b) <=> strlen($a));

        foreach ($candidateNames as $originalName => $normalizedName) {
            if ($normalizedName === '') {
                continue;
            }
            if (preg_match('/(?<![a-z0-9])' . preg_quote($normalizedName, '/') . '(?![a-z0-9])/', $questionAscii) === 1) {
                return $originalName;
            }
        }

        return null;
    }

    /**
     * @param array<int, string> $phrases
     */
    private static function containsAnyPhrase(string $haystackAscii, array $phrases): bool
    {
        foreach ($phrases as $phrase) {
            if ($phrase !== '' && str_contains($haystackAscii, $phrase)) {
                return true;
            }
        }

        return false;
    }

    private static function normalizeAscii(string $value): string
    {
        $lower = mb_strtolower(trim($value));
        $ascii = Str::ascii($lower);

        return preg_replace('/\s+/', ' ', $ascii) ?: '';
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
            '%s — %s%s | Cần: %s kg | Thời gian: %s | Khu vực: %s%s',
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
     * Delegates to MekaRagRetriever (question-first entity resolution, chunk scoring on MySQL + Static KB).
     */
    public static function buildVerifiedCropGrounding(string $cropName, string $question): string
    {
        return MekaRagRetriever::retrieve($cropName, $question)['groundingText'];
    }

    /**
     * Resolve official verified sources directly from MySQL for a matched published crop
     * (prioritizing the crop mentioned in the user's question before falling back to cropName filter).
     *
     * @return array<int, array<string, string>>
     */
    public static function resolvePublishedCropSources(string $cropName, string $question = ''): array
    {
        return MekaRagRetriever::resolvePublishedCropSources($cropName, $question);
    }
}
