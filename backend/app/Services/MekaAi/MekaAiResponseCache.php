<?php

declare(strict_types=1);

namespace App\Services\MekaAi;

use App\Models\AgronomyKnowledgeChunk;
use App\Models\Crop;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;
use Throwable;

/**
 * Safe Response Cache for Meka AI using Laravel's existing Cache store.
 *
 * Key design:
 * `normalized_question + crop_scope (crop_id/slug/name) + category + growth_stage + style + coverage_tier + model + system_prompt_hash + chunk_version`
 *
 * Strict safety & privacy invariants:
 * - NEVER caches personalized requests (Farmer production_area/crop_season/profile, Buyer demand/profile, Farming Tools workspace_context).
 * - NEVER caches image/file attachment turns or multi-turn conversation follow-ups.
 * - NEVER caches errors (429/504/500/503) or malformed fallback failure messages.
 * - Auto-invalidates deterministically on add, same-second edit (content/verification_status/is_active/version), or delete of chunks.
 */
class MekaAiResponseCache
{
    private const CACHE_PREFIX = 'meka_ai:response_cache:v2:';
    private const EPOCH_KEY = 'meka_ai:response_cache:epoch';
    private const DEFAULT_TTL_SECONDS = 21600; // 6 hours

    /**
     * Determine whether a chat request is strictly eligible for shared public response caching.
     *
     * @param array<string, mixed> $requestData
     * @param array<int, mixed> $rawHistory
     */
    public static function isEligible(
        array $requestData,
        ?string $imageDataUrl,
        string $attachmentContext,
        ?array $workspaceContext,
        string $farmerContext,
        string $buyerContext,
        array $rawHistory
    ): bool {
        if (! self::isEnabled()) {
            return false;
        }
        if (! empty($requestData['bypass_cache'])) {
            return false;
        }
        // Never cache turns with images, file attachments, or multi-turn history
        if ($imageDataUrl !== null || trim($attachmentContext) !== '' || count($rawHistory) > 0) {
            return false;
        }
        // Strict privacy isolation: never cache requests containing private Farmer/Buyer/Workspace context
        if ($workspaceContext !== null || trim($farmerContext) !== '' || trim($buyerContext) !== '') {
            return false;
        }
        if (
            ! empty($requestData['production_area_id'] ?? $requestData['productionAreaId'] ?? null)
            || ! empty($requestData['crop_season_id'] ?? $requestData['cropSeasonId'] ?? null)
            || ! empty($requestData['buyer_demand_id'] ?? $requestData['buyerDemandId'] ?? null)
        ) {
            return false;
        }

        return true;
    }

    /**
     * Build a deterministic, collision-safe cache key binding normalized question, crop identity,
     * growth stage, model, active system prompt hash, and live RAG chunk fingerprint.
     */
    public static function buildKey(
        string $question,
        ?Crop $matchedMySqlCrop,
        string $effectiveCropName,
        string $categoryKey,
        string $preferredStyle,
        string $coverageTier,
        string $model,
        string $growthStage = '',
        string $systemPrompt = ''
    ): string {
        $normalizedQuestion = self::normalizeQuestion($question);
        $cropIdentity = $matchedMySqlCrop instanceof Crop
            ? 'crop_id:' . $matchedMySqlCrop->id . ':' . $matchedMySqlCrop->slug
            : 'crop_name:' . self::normalizeToken($effectiveCropName);

        $chunkVersion = self::resolveChunkVersion($matchedMySqlCrop);
        $promptHash = hash('sha256', trim($systemPrompt));

        $rawComposite = implode('|', [
            'q=' . $normalizedQuestion,
            'crop=' . $cropIdentity,
            'cat=' . self::normalizeToken($categoryKey),
            'stage=' . self::normalizeToken($growthStage),
            'style=' . self::normalizeToken($preferredStyle),
            'tier=' . self::normalizeToken($coverageTier),
            'model=' . self::normalizeToken($model),
            'sp=' . $promptHash,
            'ver=' . $chunkVersion,
        ]);

        return self::CACHE_PREFIX . hash('sha256', $rawComposite);
    }

    /**
     * Retrieve a cached response payload if present, refreshing requestId & answeredAt for clean persistence.
     *
     * @return array<string, mixed>|null
     */
    public static function get(string $cacheKey): ?array
    {
        try {
            $cached = Cache::get($cacheKey);
            if (! is_array($cached) || empty($cached['summary'])) {
                return null;
            }

            $cached['requestId'] = 'meka_ai_' . bin2hex(random_bytes(6));
            $cached['answeredAt'] = gmdate('c');

            return $cached;
        } catch (Throwable) {
            return null;
        }
    }

    /**
     * Store a verified successful response payload in cache (never stores errors or fallback failure text).
     *
     * @param array<string, mixed> $responsePayload
     */
    public static function put(string $cacheKey, array $responsePayload, ?int $ttlSeconds = null): void
    {
        $summary = trim((string) ($responsePayload['summary'] ?? ''));
        if ($summary === '' || str_contains($summary, 'phản hồi chưa hoàn chỉnh định dạng hiển thị')) {
            return;
        }

        $ttl = $ttlSeconds ?? self::resolveTtlSeconds();
        if ($ttl <= 0) {
            return;
        }

        try {
            Cache::put($cacheKey, $responsePayload, $ttl);
        } catch (Throwable) {
            // Cache failure must never disrupt live chat
        }
    }

    /**
     * Immediately invalidate all cached Meka AI responses by bumping the global cache epoch.
     */
    public static function invalidateAll(): int
    {
        try {
            $current = (int) Cache::get(self::EPOCH_KEY, 1);
            $next = $current + 1;
            Cache::forever(self::EPOCH_KEY, $next);

            return $next;
        } catch (Throwable) {
            return 1;
        }
    }

    /**
     * Compute a deterministic chunk fingerprint covering row presence, version, verification_status,
     * active flag, content_hash, actual content digest, and archived_at — catching add, delete, and
     * same-second in-place edits immediately.
     */
    public static function resolveChunkVersion(?Crop $matchedMySqlCrop = null): string
    {
        $epoch = 1;
        try {
            $epoch = (int) Cache::get(self::EPOCH_KEY, 1);
        } catch (Throwable) {
            $epoch = 1;
        }

        try {
            $slugs = [AgronomyKnowledgeChunk::REGIONAL_CROP_SLUG];
            if ($matchedMySqlCrop instanceof Crop) {
                $slugs[] = (string) $matchedMySqlCrop->slug;
            }

            $rows = AgronomyKnowledgeChunk::query()
                ->whereIn('crop_slug', $slugs)
                ->orderBy('id', 'asc')
                ->get([
                    'id',
                    'version',
                    'verification_status',
                    'is_active',
                    'content_hash',
                    'content',
                    'content_verified_at',
                    'archived_at',
                    'updated_at',
                ]);

            $tuples = [];
            foreach ($rows as $row) {
                $tuples[] = implode(':', [
                    (string) $row->id,
                    (string) $row->version,
                    (string) $row->verification_status,
                    $row->is_active ? '1' : '0',
                    (string) $row->content_hash,
                    md5((string) $row->content),
                    (string) ($row->content_verified_at?->toIso8601String() ?? ''),
                    (string) ($row->archived_at?->toIso8601String() ?? ''),
                    (string) ($row->updated_at?->toIso8601String() ?? ''),
                ]);
            }

            return sprintf('e%d:n%d:h%s', $epoch, count($tuples), hash('sha256', implode('|', $tuples)));
        } catch (Throwable) {
            return "e{$epoch}:fallback";
        }
    }

    public static function normalizeQuestion(string $question): string
    {
        $lower = mb_strtolower(trim($question));
        // Strip trailing punctuation (? ! . , ;) while preserving Vietnamese diacritics & internal numbers/units
        $stripped = trim((string) preg_replace('/[?!.,;:]+$/u', '', $lower));
        $collapsed = preg_replace('/\s+/u', ' ', $stripped);

        return trim(is_string($collapsed) ? $collapsed : $stripped);
    }

    private static function normalizeToken(string $value): string
    {
        $ascii = Str::ascii(mb_strtolower(trim($value)));

        return trim((string) preg_replace('/[^a-z0-9_-]+/', '_', $ascii), '_') ?: 'default';
    }

    private static function isEnabled(): bool
    {
        if (function_exists('config')) {
            return (bool) config('services.meka_ai.cache_enabled', true);
        }

        return true;
    }

    private static function resolveTtlSeconds(): int
    {
        if (function_exists('config')) {
            $configured = config('services.meka_ai.cache_ttl_seconds');
            if (is_numeric($configured)) {
                return (int) $configured;
            }
        }

        return self::DEFAULT_TTL_SECONDS;
    }
}
