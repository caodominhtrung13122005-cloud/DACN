<?php

declare(strict_types=1);

namespace App\Services\MekaAi;

use Carbon\Carbon;

/**
 * Classifies Gemini / upstream HTTP & transport failures and extracts retry delay from both
 * Google JSON `error.details[].retryDelay` (`RetryInfo`) and HTTP `Retry-After` response headers.
 *
 * Retry-delay precedence rule:
 * 1. Parse JSON `RetryInfo.retryDelay` (`error.details`) and HTTP `Retry-After` header (delta-seconds or HTTP-date).
 * 2. When both are valid, take the safer larger wait `max($jsonDelay, $headerDelay)` so neither gateway nor RPC limit is violated.
 * 3. When only one is valid, use that value.
 * 4. When neither is present, fall back to parsing `"retry in ..."` from `error.message`.
 *
 * Categories:
 * - 429_RPD: Daily quota exhausted (NEVER auto-retry; report retry time from resolved retryDelay)
 * - 429_RPM: Per-minute rate limit (bounded max 1 retry ONLY when resolved retryDelay <= 5s and budget allows)
 * - 504: Gateway / transport timeout
 * - 500_503: Upstream service unavailable / internal error
 * - OTHER: Safe generic fallback
 */
class MekaAiErrorClassifier
{
    public const CATEGORY_429_RPD = '429_RPD';
    public const CATEGORY_429_RPM = '429_RPM';
    public const CATEGORY_504 = '504';
    public const CATEGORY_500_503 = '500_503';
    public const CATEGORY_OTHER = 'OTHER';

    public const MAX_RPM_AUTO_RETRY_DELAY_SECONDS = 5;

    /**
     * Extract structured retryDelay & quota metadata from a decoded Gemini/Google RPC error payload
     * combined with the optional HTTP `Retry-After` response header.
     *
     * @param array<string, mixed> $decoded
     * @return array{
     *   apiMessage: string,
     *   retryDelaySeconds: ?int,
     *   retryDelaySource: ?string,
     *   quotaId: ?string,
     *   quotaMetric: ?string,
     *   quotaModel: ?string,
     *   quotaValue: ?string
     * }
     */
    public static function extractGoogleErrorMetadata(
        array $decoded,
        int $httpCode,
        ?string $retryAfterHeader = null
    ): array {
        $errorNode = is_array($decoded['error'] ?? null)
            ? $decoded['error']
            : (is_array($decoded[0]['error'] ?? null) ? $decoded[0]['error'] : []);

        $apiMessage = trim((string) ($errorNode['message'] ?? ('HTTP ' . $httpCode)));
        $details = is_array($errorNode['details'] ?? null) ? $errorNode['details'] : [];

        $jsonRetryDelay = null;
        $quotaId = null;
        $quotaMetric = null;
        $quotaModel = null;
        $quotaValue = null;

        foreach ($details as $detail) {
            if (! is_array($detail)) {
                continue;
            }

            $type = (string) ($detail['@type'] ?? '');

            // Extract RetryInfo.retryDelay (e.g. "11872s", "45.2s")
            if (isset($detail['retryDelay']) && is_string($detail['retryDelay'])) {
                $parsed = self::parseDurationToSeconds($detail['retryDelay']);
                if ($parsed !== null) {
                    $jsonRetryDelay = $parsed;
                }
            }

            // Extract QuotaFailure.violations[0]
            if (str_contains($type, 'QuotaFailure') || is_array($detail['violations'] ?? null)) {
                $violations = is_array($detail['violations'] ?? null) ? $detail['violations'] : [];
                foreach ($violations as $violation) {
                    if (! is_array($violation)) {
                        continue;
                    }
                    $quotaId = $quotaId ?? (isset($violation['quotaId']) ? (string) $violation['quotaId'] : null);
                    $quotaMetric = $quotaMetric ?? (isset($violation['quotaMetric']) ? (string) $violation['quotaMetric'] : null);
                    $quotaValue = $quotaValue ?? (isset($violation['quotaValue']) ? (string) $violation['quotaValue'] : null);
                    if (is_array($violation['quotaDimensions'] ?? null) && isset($violation['quotaDimensions']['model'])) {
                        $quotaModel = $quotaModel ?? (string) $violation['quotaDimensions']['model'];
                    }
                }
            }
        }

        $headerRetryDelay = self::parseRetryAfterHeader($retryAfterHeader);

        // Precedence rule:
        // - Both valid -> max($jsonRetryDelay, $headerRetryDelay) (safer wait honoring both RPC & HTTP gateway)
        // - Only JSON RetryInfo -> use JSON RetryInfo
        // - Only HTTP Retry-After -> use HTTP Retry-After
        // - Neither -> fallback to parsing "retry in ..." inside error.message
        $retryDelaySeconds = null;
        $retryDelaySource = null;

        if ($jsonRetryDelay !== null && $headerRetryDelay !== null) {
            $retryDelaySeconds = max($jsonRetryDelay, $headerRetryDelay);
            $retryDelaySource = $headerRetryDelay > $jsonRetryDelay ? 'http_retry_after' : 'json_retry_info';
        } elseif ($jsonRetryDelay !== null) {
            $retryDelaySeconds = $jsonRetryDelay;
            $retryDelaySource = 'json_retry_info';
        } elseif ($headerRetryDelay !== null) {
            $retryDelaySeconds = $headerRetryDelay;
            $retryDelaySource = 'http_retry_after';
        } elseif (preg_match('/retry\s+in\s+([0-9hms.,]+)/i', $apiMessage, $m)) {
            $retryDelaySeconds = self::parseDurationToSeconds($m[1]);
            if ($retryDelaySeconds !== null) {
                $retryDelaySource = 'message_fallback';
            }
        }

        return [
            'apiMessage' => $apiMessage,
            'retryDelaySeconds' => $retryDelaySeconds,
            'retryDelaySource' => $retryDelaySource,
            'quotaId' => $quotaId,
            'quotaMetric' => $quotaMetric,
            'quotaModel' => $quotaModel,
            'quotaValue' => $quotaValue,
        ];
    }

    /**
     * Parse RFC 7231 HTTP `Retry-After` header value (delta-seconds integer or HTTP-date).
     */
    public static function parseRetryAfterHeader(?string $rawHeader): ?int
    {
        if ($rawHeader === null) {
            return null;
        }
        $trimmed = trim($rawHeader);
        if ($trimmed === '') {
            return null;
        }

        // Delta-seconds format: e.g. "45" or "3"
        if (preg_match('/^\d+$/', $trimmed) === 1) {
            $val = (int) $trimmed;

            return $val > 0 ? min(86400, $val) : null;
        }

        // HTTP-date format: e.g. "Mon, 14 Dec 2026 08:00:00 GMT"
        $ts = strtotime($trimmed);
        if ($ts !== false) {
            $delta = $ts - Carbon::now()->getTimestamp();

            return $delta > 0 ? min(86400, $delta) : null;
        }

        return null;
    }

    /**
     * Classify an upstream HTTP error and produce safe Vietnamese UI message + cooldown/retry policy.
     *
     * @param array{
     *   apiMessage: string,
     *   retryDelaySeconds: ?int,
     *   retryDelaySource?: ?string,
     *   quotaId: ?string,
     *   quotaMetric: ?string,
     *   quotaModel: ?string,
     *   quotaValue: ?string
     * } $meta
     * @return array{
     *   category: string,
     *   httpCode: int,
     *   errorCode: string,
     *   errorMessage: string,
     *   retryAllowed: bool,
     *   retryAfterSeconds: ?int,
     *   shouldAutoRetry: bool,
     *   autoRetryDelaySeconds: int,
     *   cooldownReason: ?string,
     *   cooldownSeconds: int
     * }
     */
    public static function classifyHttpError(int $upstreamCode, array $meta): array
    {
        $apiMessage = (string) ($meta['apiMessage'] ?? '');
        $retryDelay = $meta['retryDelaySeconds'] ?? null;
        $quotaId = strtolower((string) ($meta['quotaId'] ?? ''));
        $quotaMetric = strtolower((string) ($meta['quotaMetric'] ?? ''));
        $lowerMsg = strtolower($apiMessage);

        if ($upstreamCode === 429) {
            $isDaily = str_contains($quotaId, 'perday')
                || str_contains($quotaId, 'daily')
                || str_contains($quotaMetric, 'per_day')
                || str_contains($lowerMsg, 'per day')
                || str_contains($lowerMsg, 'limit: 0')
                || str_contains($lowerMsg, 'daily');

            if ($isDaily) {
                $cooldownSec = $retryDelay !== null
                    ? max(60, min(86400, $retryDelay))
                    : 1800;

                return [
                    'category' => self::CATEGORY_429_RPD,
                    'httpCode' => 429,
                    'errorCode' => 'DAILY_LIMIT_REACHED',
                    'errorMessage' => self::formatDailyLimitMessage($retryDelay),
                    'retryAllowed' => false,
                    'retryAfterSeconds' => null,
                    'shouldAutoRetry' => false,
                    'autoRetryDelaySeconds' => 0,
                    'cooldownReason' => 'quota',
                    'cooldownSeconds' => $cooldownSec,
                ];
            }

            // 429 RPM (Per-Minute Rate Limit)
            $effectiveDelay = $retryDelay !== null ? max(1, min(120, $retryDelay)) : 30;
            $canAutoRetry = $retryDelay !== null && $retryDelay >= 1 && $retryDelay <= self::MAX_RPM_AUTO_RETRY_DELAY_SECONDS;

            $rpmMsg = $retryDelay !== null
                ? sprintf('Meka AI đang có nhiều lượt hỏi cùng lúc. Vui lòng chờ khoảng %s rồi thử lại.', self::formatHumanDuration($effectiveDelay))
                : 'Meka AI đang có nhiều lượt hỏi cùng lúc. Vui lòng chờ một lát rồi thử lại.';

            return [
                'category' => self::CATEGORY_429_RPM,
                'httpCode' => 429,
                'errorCode' => 'RATE_LIMITED',
                'errorMessage' => $rpmMsg,
                'retryAllowed' => true,
                'retryAfterSeconds' => $effectiveDelay,
                'shouldAutoRetry' => $canAutoRetry,
                'autoRetryDelaySeconds' => $canAutoRetry ? $retryDelay : 0,
                'cooldownReason' => 'rate_limit',
                'cooldownSeconds' => $effectiveDelay,
            ];
        }

        if ($upstreamCode === 504) {
            return [
                'category' => self::CATEGORY_504,
                'httpCode' => 504,
                'errorCode' => 'TIMEOUT',
                'errorMessage' => 'Meka AI phản hồi lâu hơn bình thường. Vui lòng thử lại sau ít phút.',
                'retryAllowed' => true,
                'retryAfterSeconds' => 20,
                'shouldAutoRetry' => false,
                'autoRetryDelaySeconds' => 0,
                'cooldownReason' => 'timeout',
                'cooldownSeconds' => 30,
            ];
        }

        if ($upstreamCode === 503 || $upstreamCode === 500) {
            $retrySec = $retryDelay !== null ? max(5, min(60, $retryDelay)) : ($upstreamCode === 503 ? 10 : 15);
            $canAutoRetry503 = $upstreamCode === 503
                && ($retryDelay === null || ($retryDelay >= 1 && $retryDelay <= self::MAX_RPM_AUTO_RETRY_DELAY_SECONDS));

            return [
                'category' => self::CATEGORY_500_503,
                'httpCode' => 503,
                'errorCode' => $upstreamCode === 503 ? 'OVERLOADED' : 'SERVICE_ERROR',
                'errorMessage' => $upstreamCode === 503
                    ? 'Meka AI hiện đang tạm bận do lượng truy cập tăng cao. Vui lòng thử lại sau ít phút.'
                    : 'Dịch vụ Meka AI đang gặp sự cố tạm thời. Vui lòng thử lại sau ít phút.',
                'retryAllowed' => true,
                'retryAfterSeconds' => $retrySec,
                'shouldAutoRetry' => $canAutoRetry503,
                'autoRetryDelaySeconds' => $canAutoRetry503 ? ($retryDelay ?? 2) : 0,
                'cooldownReason' => $upstreamCode === 503 ? 'overloaded' : null,
                'cooldownSeconds' => $upstreamCode === 503 ? $retrySec : 0,
            ];
        }

        if (in_array($upstreamCode, [401, 403], true)) {
            return [
                'category' => self::CATEGORY_OTHER,
                'httpCode' => 503,
                'errorCode' => 'UNAVAILABLE',
                'errorMessage' => 'Meka AI hiện đang tạm gián đoạn. Vui lòng thử lại sau ít phút.',
                'retryAllowed' => true,
                'retryAfterSeconds' => 30,
                'shouldAutoRetry' => false,
                'autoRetryDelaySeconds' => 0,
                'cooldownReason' => null,
                'cooldownSeconds' => 0,
            ];
        }

        return [
            'category' => self::CATEGORY_OTHER,
            'httpCode' => 502,
            'errorCode' => 'UNAVAILABLE',
            'errorMessage' => 'Meka AI hiện đang tạm gián đoạn. Vui lòng thử lại sau ít phút.',
            'retryAllowed' => true,
            'retryAfterSeconds' => 15,
            'shouldAutoRetry' => false,
            'autoRetryDelaySeconds' => 0,
            'cooldownReason' => $upstreamCode === 404 ? 'unavailable' : null,
            'cooldownSeconds' => $upstreamCode === 404 ? 3600 : 0,
        ];
    }

    /**
     * Format a friendly Vietnamese RPD message incorporating actual `retryDelay` when provided by Google.
     */
    public static function formatDailyLimitMessage(?int $retryDelaySeconds): string
    {
        if ($retryDelaySeconds !== null && $retryDelaySeconds >= 60) {
            $humanWait = self::formatHumanDuration($retryDelaySeconds);
            $resumeAt = Carbon::now('Asia/Ho_Chi_Minh')->addSeconds($retryDelaySeconds)->format('H:i');

            return sprintf(
                'Meka AI đã dùng hết lượt hỗ trợ miễn phí trong ngày hôm nay. Bạn có thể thử lại sau khoảng %s (dự kiến lúc %s giờ Việt Nam); trong lúc chờ bạn vẫn có thể sử dụng Giải pháp canh tác và Công cụ nông vụ bình thường.',
                $humanWait,
                $resumeAt
            );
        }

        return 'Meka AI đã dùng hết lượt hỗ trợ miễn phí trong ngày hôm nay. Bạn vẫn có thể sử dụng Giải pháp canh tác và Công cụ nông vụ bình thường; vui lòng quay lại khi lượt hỗ trợ trong ngày được cấp mới.';
    }

    /**
     * Parse duration strings like "11872s", "45.5s", "3h17m52.9s", "2m30s" into whole seconds (ceil).
     */
    public static function parseDurationToSeconds(string $raw): ?int
    {
        $clean = strtolower(trim($raw));
        if ($clean === '') {
            return null;
        }

        if (preg_match('/^(\d+(?:\.\d+)?)s$/', $clean, $m)) {
            return max(1, (int) ceil((float) $m[1]));
        }

        $total = 0.0;
        $matched = false;
        if (preg_match('/(\d+(?:\.\d+)?)h/', $clean, $mh)) {
            $total += ((float) $mh[1]) * 3600.0;
            $matched = true;
        }
        if (preg_match('/(\d+(?:\.\d+)?)m(?!s)/', $clean, $mm)) {
            $total += ((float) $mm[1]) * 60.0;
            $matched = true;
        }
        if (preg_match('/(\d+(?:\.\d+)?)s/', $clean, $ms)) {
            $total += (float) $ms[1];
            $matched = true;
        }

        return $matched && $total > 0 ? max(1, (int) ceil($total)) : null;
    }

    public static function formatHumanDuration(int $seconds): string
    {
        $sec = max(1, $seconds);
        if ($sec < 60) {
            return "{$sec} giây";
        }
        $hours = intdiv($sec, 3600);
        $minutes = (int) ceil(($sec % 3600) / 60);
        if ($minutes === 60) {
            $hours++;
            $minutes = 0;
        }

        if ($hours > 0 && $minutes > 0) {
            return "{$hours} giờ {$minutes} phút";
        }
        if ($hours > 0) {
            return "{$hours} giờ";
        }

        return "{$minutes} phút";
    }
}
