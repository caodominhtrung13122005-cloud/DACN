<?php

declare(strict_types=1);

namespace App\Services\MekaAi;

use Carbon\Carbon;
use Carbon\CarbonInterface;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Concurrency-safe server-side daily request counter per model reset at 00:00 Pacific Time (America/Los_Angeles).
 *
 * Concurrency mechanism (zero DB migrations required):
 * - Because Laravel's `FileLock` delegates to non-atomic `FileStore::add()` on `file` cache,
 *   local `file`/`array` cache stores synchronize read-modify-write via OS kernel-level `flock(LOCK_EX)`
 *   on a dedicated per-(model, pacific_date) lockfile under `storage/framework/cache/locks/`.
 * - Distributed stores (`redis`, `database`, `memcached`) additionally synchronize via `Cache::lock()->block()`.
 *
 * IMPORTANT: This is an internal server-side operational estimate only — it is NOT Google's official quota telemetry.
 */
class MekaAiUsageTracker
{
    public const PACIFIC_TIMEZONE = 'America/Los_Angeles';
    private const CACHE_PREFIX = 'meka_ai:usage_pt:v1:';
    private const WARN_FLAG_PREFIX = 'meka_ai:usage_pt_warned:v1:';
    private const DEFAULT_REFERENCE_LIMIT = 20;
    private const WARNING_RATIO = 0.80;
    private const COUNTER_TTL_SECONDS = 172800; // 48 hours

    public static function recordSuccess(string $model, ?CarbonInterface $now = null): void
    {
        self::increment($model, 'success', true, null, $now);
    }

    public static function recordFailure(
        string $model,
        string $category,
        ?string $observedQuotaModel = null,
        ?int $retryDelaySeconds = null,
        ?CarbonInterface $now = null
    ): void {
        $bucket = match ($category) {
            MekaAiErrorClassifier::CATEGORY_429_RPD => 'failed_429_rpd',
            MekaAiErrorClassifier::CATEGORY_429_RPM => 'failed_429_rpm',
            MekaAiErrorClassifier::CATEGORY_504 => 'failed_504',
            MekaAiErrorClassifier::CATEGORY_500_503 => 'failed_500_503',
            default => 'failed_other',
        };

        self::increment($model, $bucket, true, [
            'last_observed_quota_model' => $observedQuotaModel,
            'last_retry_delay_seconds' => $retryDelaySeconds,
        ], $now);
    }

    public static function recordCacheHit(string $model, ?CarbonInterface $now = null): void
    {
        self::increment($model, 'cache_hit', false, null, $now);
    }

    public static function recordGreetingFastPath(string $model, ?CarbonInterface $now = null): void
    {
        self::increment($model, 'greeting_fast_path', false, null, $now);
    }

    /**
     * Read current Pacific Time day's operational usage summary for a model.
     *
     * @return array{
     *   model: string,
     *   pacific_date: string,
     *   timezone: string,
     *   outbound_attempts: int,
     *   success: int,
     *   failed_429_rpd: int,
     *   failed_429_rpm: int,
     *   failed_504: int,
     *   failed_500_503: int,
     *   failed_other: int,
     *   cache_hit: int,
     *   greeting_fast_path: int,
     *   near_reference_limit: bool,
     *   reference_limit: int,
     *   last_observed_quota_model: ?string,
     *   last_retry_delay_seconds: ?int,
     *   disclaimer: string
     * }
     */
    public static function getDailySummary(string $model, ?CarbonInterface $now = null): array
    {
        $ptDate = self::resolvePacificDate($now);
        $key = self::cacheKey($model, $ptDate);
        $referenceLimit = self::resolveReferenceLimit();
        $warnThreshold = max(1, (int) ceil($referenceLimit * self::WARNING_RATIO));

        $stored = [];
        try {
            $raw = Cache::get($key);
            if (is_array($raw)) {
                $stored = $raw;
            }
        } catch (Throwable) {
            $stored = [];
        }

        $outbound = (int) ($stored['outbound_attempts'] ?? 0);

        return [
            'model' => strtolower(trim($model)),
            'pacific_date' => $ptDate,
            'timezone' => self::PACIFIC_TIMEZONE,
            'outbound_attempts' => $outbound,
            'success' => (int) ($stored['success'] ?? 0),
            'failed_429_rpd' => (int) ($stored['failed_429_rpd'] ?? 0),
            'failed_429_rpm' => (int) ($stored['failed_429_rpm'] ?? 0),
            'failed_504' => (int) ($stored['failed_504'] ?? 0),
            'failed_500_503' => (int) ($stored['failed_500_503'] ?? 0),
            'failed_other' => (int) ($stored['failed_other'] ?? 0),
            'cache_hit' => (int) ($stored['cache_hit'] ?? 0),
            'greeting_fast_path' => (int) ($stored['greeting_fast_path'] ?? 0),
            'near_reference_limit' => $outbound >= $warnThreshold,
            'reference_limit' => $referenceLimit,
            'last_observed_quota_model' => isset($stored['last_observed_quota_model']) ? (string) $stored['last_observed_quota_model'] : null,
            'last_retry_delay_seconds' => isset($stored['last_retry_delay_seconds']) ? (int) $stored['last_retry_delay_seconds'] : null,
            'disclaimer' => 'Bộ đếm ước lượng nội bộ phía server (reset 00:00 Pacific Time), không phải số liệu quota chính thức từ Google.',
        ];
    }

    public static function resolvePacificDate(?CarbonInterface $now = null): string
    {
        $instant = $now !== null
            ? Carbon::instance($now)->setTimezone(self::PACIFIC_TIMEZONE)
            : Carbon::now(self::PACIFIC_TIMEZONE);

        return $instant->format('Y-m-d');
    }

    /**
     * @param array<string, mixed>|null $meta
     */
    private static function increment(
        string $model,
        string $bucket,
        bool $countsAsOutboundAttempt,
        ?array $meta = null,
        ?CarbonInterface $now = null
    ): void {
        $normModel = strtolower(trim($model)) ?: 'unknown';
        $ptDate = self::resolvePacificDate($now);
        $key = self::cacheKey($normModel, $ptDate);

        $criticalSection = static function () use ($key, $normModel, $ptDate, $bucket, $countsAsOutboundAttempt, $meta): void {
            $state = Cache::get($key);
            if (! is_array($state)) {
                $state = [
                    'outbound_attempts' => 0,
                    'success' => 0,
                    'failed_429_rpd' => 0,
                    'failed_429_rpm' => 0,
                    'failed_504' => 0,
                    'failed_500_503' => 0,
                    'failed_other' => 0,
                    'cache_hit' => 0,
                    'greeting_fast_path' => 0,
                    'last_observed_quota_model' => null,
                    'last_retry_delay_seconds' => null,
                ];
            }

            $state[$bucket] = ((int) ($state[$bucket] ?? 0)) + 1;
            if ($countsAsOutboundAttempt) {
                $state['outbound_attempts'] = ((int) ($state['outbound_attempts'] ?? 0)) + 1;
            }
            if (is_array($meta)) {
                if (! empty($meta['last_observed_quota_model'])) {
                    $state['last_observed_quota_model'] = (string) $meta['last_observed_quota_model'];
                }
                if (isset($meta['last_retry_delay_seconds']) && is_int($meta['last_retry_delay_seconds'])) {
                    $state['last_retry_delay_seconds'] = $meta['last_retry_delay_seconds'];
                }
            }

            Cache::put($key, $state, self::COUNTER_TTL_SECONDS);

            // Emit warning once per Pacific day when internal estimate approaches Free Tier reference limit
            $referenceLimit = self::resolveReferenceLimit();
            $warnThreshold = max(1, (int) ceil($referenceLimit * self::WARNING_RATIO));
            if ($countsAsOutboundAttempt && (int) $state['outbound_attempts'] >= $warnThreshold) {
                $warnKey = self::WARN_FLAG_PREFIX . $normModel . ':' . $ptDate;
                if (! Cache::get($warnKey)) {
                    Cache::put($warnKey, true, self::COUNTER_TTL_SECONDS);
                    Log::warning('Meka AI internal daily request estimate nearing reference Free Tier threshold', [
                        'model' => $normModel,
                        'pacific_date' => $ptDate,
                        'estimated_outbound_attempts' => (int) $state['outbound_attempts'],
                        'reference_limit' => $referenceLimit,
                        'cache_hits' => (int) $state['cache_hit'],
                        'note' => 'Internal server estimate only; not official Google quota.',
                    ]);
                }
            }
        };

        try {
            self::withAtomicLock($normModel, $ptDate, $criticalSection);
        } catch (Throwable) {
            // Usage tracking must never break chat responses
        }
    }

    /**
     * Execute critical section under kernel-level `flock(LOCK_EX)` for local file/array cache stores,
     * or Laravel's distributed `Cache::lock()` for redis/database/memcached stores.
     */
    private static function withAtomicLock(string $normModel, string $ptDate, callable $callback): void
    {
        $driver = function_exists('config') ? (string) config('cache.default', 'file') : 'file';

        if (in_array($driver, ['redis', 'database', 'memcached'], true)) {
            $lockKey = 'meka_ai:usage_lock:' . $normModel . ':' . $ptDate;
            Cache::lock($lockKey, 10)->block(5, $callback);

            return;
        }

        // Kernel-level flock(LOCK_EX) guarantees strict multi-process serialization on Windows & Linux file cache
        $lockDir = function_exists('storage_path')
            ? storage_path('framework/cache/locks')
            : sys_get_temp_dir();

        if (! is_dir($lockDir)) {
            @mkdir($lockDir, 0775, true);
        }

        $lockFile = rtrim($lockDir, DIRECTORY_SEPARATOR)
            . DIRECTORY_SEPARATOR
            . 'meka_ai_usage_' . md5($normModel . ':' . $ptDate) . '.lock';

        $fp = @fopen($lockFile, 'c+');
        if ($fp === false) {
            $callback();

            return;
        }

        try {
            if (flock($fp, LOCK_EX)) {
                try {
                    $callback();
                } finally {
                    flock($fp, LOCK_UN);
                }
            } else {
                $callback();
            }
        } finally {
            fclose($fp);
        }
    }

    private static function cacheKey(string $model, string $ptDate): string
    {
        return self::CACHE_PREFIX . strtolower(trim($model)) . ':' . $ptDate;
    }

    private static function resolveReferenceLimit(): int
    {
        if (function_exists('config')) {
            $val = config('services.meka_ai.rpd_reference_limit');
            if (is_numeric($val) && (int) $val > 0) {
                return (int) $val;
            }
        }

        return self::DEFAULT_REFERENCE_LIMIT;
    }
}
