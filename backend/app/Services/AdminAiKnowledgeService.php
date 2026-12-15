<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\AgronomyKnowledgeChunk;
use App\Models\Crop;
use App\Models\KnowledgeSource;
use App\Models\User;
use App\Services\MekaAi\AgronomyMetricValidator;
use App\Services\MekaAi\MekaAiResponseCache;
use App\Services\MekaAi\MekaRagRetriever;
use App\Services\MekaAi\SouthernAgronomyKnowledgeBase;
use App\Services\MekaAi\VietnamAgronomyLexicon;
use App\Support\SqlLikeEscape;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use InvalidArgumentException;

/**
 * GĐ8.2 Admin AI Knowledge Service.
 *
 * Manages Knowledge Sources, Structured Agronomy Knowledge Chunks, 4-state Review Workflow
 * (`draft` -> `source_checked` -> `verified` -> `archived`), Non-Destructive Versioning & Restore,
 * Exact + Jaccard Near-Duplicate Detection, and 0-quota RAG Dry-Run Inspector calling
 * `MekaRagRetriever::retrieve()` directly without altering GĐ8.1 retrieval algorithms.
 */
class AdminAiKnowledgeService
{
    public const NEAR_DUPLICATE_JACCARD_THRESHOLD = 0.82;

    /**
     * Vietnamese labels for the 12 canonical RAG V2 knowledge topics.
     *
     * @var array<string, string>
     */
    public const TOPIC_LABELS = [
        'overview_varieties' => 'Tổng quan & giống cây',
        'soil_land_prep' => 'Đất trồng, pH & làm đất',
        'salinity_water_climate' => 'Nước tưới, hạn mặn & khí hậu',
        'planting_density' => 'Khoảng cách & mật độ trồng',
        'growth_stages' => 'Giai đoạn sinh trưởng',
        'pruning_canopy_flowering' => 'Tạo tán, tỉa cành & ra hoa',
        'nutrition_fertilizer' => 'Dinh dưỡng & bón phân',
        'pests_insects' => 'Sâu hại & thiên địch',
        'diseases_pathology' => 'Bệnh hại & phòng trừ',
        'physiological_disorders' => 'Rối loạn sinh lý & stress',
        'harvest_postharvest' => 'Thu hoạch & bảo quản',
        'standards_output_safety' => 'Tiêu chuẩn & chuẩn bị đầu ra',
    ];

    /**
     * Real-time dashboard statistics directly from MySQL.
     *
     * @return array<string, mixed>
     */
    public function getDashboardStats(): array
    {
        $sourceCounts = KnowledgeSource::query()
            ->selectRaw('verification_status, COUNT(*) as cnt')
            ->groupBy('verification_status')
            ->pluck('cnt', 'verification_status')
            ->map(static fn ($v): int => (int) $v)
            ->all();

        $sourceByTier = KnowledgeSource::query()
            ->selectRaw('source_tier, COUNT(*) as cnt')
            ->groupBy('source_tier')
            ->pluck('cnt', 'source_tier')
            ->map(static fn ($v): int => (int) $v)
            ->all();

        $chunkCounts = AgronomyKnowledgeChunk::query()
            ->selectRaw('verification_status, COUNT(*) as cnt')
            ->groupBy('verification_status')
            ->pluck('cnt', 'verification_status')
            ->map(static fn ($v): int => (int) $v)
            ->all();

        $verifiedActiveChunks = AgronomyKnowledgeChunk::verifiedActive()->count();
        $totalSources = array_sum($sourceCounts);
        $totalChunks = array_sum($chunkCounts);

        $latestSourceUpdated = KnowledgeSource::max('updated_at');
        $latestChunkUpdated = AgronomyKnowledgeChunk::max('updated_at');
        $latestUpdatedAt = max((string) ($latestSourceUpdated ?? ''), (string) ($latestChunkUpdated ?? '')) ?: null;

        // Crop distribution
        $cropNames = Crop::query()->pluck('common_name', 'slug')->all();
        $rawByCrop = AgronomyKnowledgeChunk::query()
            ->selectRaw("
                crop_slug,
                COUNT(*) as total,
                SUM(CASE WHEN verification_status = 'verified' AND is_active = 1 AND archived_at IS NULL THEN 1 ELSE 0 END) as verified_active,
                SUM(CASE WHEN verification_status IN ('draft', 'source_checked') THEN 1 ELSE 0 END) as pending_review,
                SUM(CASE WHEN verification_status = 'archived' THEN 1 ELSE 0 END) as archived_count
            ")
            ->groupBy('crop_slug')
            ->orderByDesc('verified_active')
            ->orderBy('crop_slug')
            ->get();

        $byCrop = $rawByCrop->map(static function ($row) use ($cropNames): array {
            $slug = (string) $row->crop_slug;

            return [
                'crop_slug' => $slug,
                'crop_name' => $slug === AgronomyKnowledgeChunk::REGIONAL_CROP_SLUG
                    ? 'Vùng Nam Bộ (Chung / Hạn mặn & Đất)'
                    : (string) ($cropNames[$slug] ?? $slug),
                'total' => (int) $row->total,
                'verified_active' => (int) $row->verified_active,
                'pending_review' => (int) $row->pending_review,
                'archived' => (int) $row->archived_count,
            ];
        })->values()->all();

        // 12-Topic distribution
        $rawByTopic = AgronomyKnowledgeChunk::query()
            ->selectRaw("
                topic_key,
                COUNT(*) as total,
                SUM(CASE WHEN verification_status = 'verified' AND is_active = 1 AND archived_at IS NULL THEN 1 ELSE 0 END) as verified_active,
                SUM(CASE WHEN verification_status IN ('draft', 'source_checked') THEN 1 ELSE 0 END) as pending_review
            ")
            ->groupBy('topic_key')
            ->get()
            ->keyBy('topic_key');

        $byTopic = [];
        foreach (AgronomyKnowledgeChunk::TOPIC_KEYS as $topicKey) {
            $row = $rawByTopic->get($topicKey);
            $byTopic[] = [
                'topic_key' => $topicKey,
                'topic_label' => self::TOPIC_LABELS[$topicKey] ?? $topicKey,
                'total' => (int) ($row->total ?? 0),
                'verified_active' => (int) ($row->verified_active ?? 0),
                'pending_review' => (int) ($row->pending_review ?? 0),
            ];
        }

        // Recent updates
        $recentChunks = AgronomyKnowledgeChunk::query()
            ->with(['creator:id,full_name', 'reviewer:id,full_name', 'knowledgeSource:id,code,title'])
            ->orderByDesc('updated_at')
            ->limit(8)
            ->get()
            ->map(fn (AgronomyKnowledgeChunk $c): array => [
                'id' => $c->id,
                'chunk_code' => $c->chunk_code,
                'crop_slug' => $c->crop_slug,
                'topic_key' => $c->topic_key,
                'topic_label' => self::TOPIC_LABELS[$c->topic_key] ?? $c->topic_key,
                'title' => $c->title,
                'version' => (int) $c->version,
                'verification_status' => $c->verification_status,
                'updated_at' => $c->updated_at?->toIso8601String(),
                'reviewer_name' => $c->reviewer?->full_name,
                'creator_name' => $c->creator?->full_name,
            ])
            ->values()
            ->all();

        return [
            'sources' => [
                'total' => $totalSources,
                'verified' => $sourceCounts['verified'] ?? 0,
                'draft' => $sourceCounts['draft'] ?? 0,
                'archived' => $sourceCounts['archived'] ?? 0,
                'by_tier' => [
                    'legal_decision' => $sourceByTier['legal_decision'] ?? 0,
                    'research_institute' => $sourceByTier['research_institute'] ?? 0,
                    'extension_center' => $sourceByTier['extension_center'] ?? 0,
                    'university_reference' => $sourceByTier['university_reference'] ?? 0,
                ],
            ],
            'chunks' => [
                'total' => $totalChunks,
                'verified_active' => $verifiedActiveChunks,
                'verified_all' => $chunkCounts['verified'] ?? 0,
                'source_checked' => $chunkCounts['source_checked'] ?? 0,
                'draft' => $chunkCounts['draft'] ?? 0,
                'archived' => $chunkCounts['archived'] ?? 0,
                'unverified_total' => ($chunkCounts['draft'] ?? 0) + ($chunkCounts['source_checked'] ?? 0),
            ],
            'latest_updated_at' => $latestUpdatedAt,
            'by_crop' => $byCrop,
            'by_topic' => $byTopic,
            'recent_chunks' => $recentChunks,
            'taxonomy' => [
                'topics' => collect(AgronomyKnowledgeChunk::TOPIC_KEYS)->map(static fn (string $k): array => [
                    'key' => $k,
                    'label' => self::TOPIC_LABELS[$k] ?? $k,
                ])->values()->all(),
            ],
        ];
    }

    /**
     * Paginated list of Knowledge Sources with real chunk & crop counts.
     *
     * @param array<string, mixed> $filters
     * @return array<string, mixed>
     */
    public function listSources(array $filters): array
    {
        $perPage = max(1, min(50, (int) ($filters['per_page'] ?? 15)));

        $query = KnowledgeSource::query()
            ->with(['crops:id,slug,common_name', 'verifiedByUser:id,full_name'])
            ->withCount([
                'crops',
                'knowledgeChunks as chunks_count',
                'knowledgeChunks as verified_chunks_count' => static function (Builder $q): void {
                    $q->where('verification_status', 'verified')
                        ->where('is_active', true)
                        ->whereNull('archived_at');
                },
            ])
            ->orderByDesc('updated_at')
            ->orderByDesc('id');

        if (! empty($filters['q'])) {
            $pattern = SqlLikeEscape::contains((string) $filters['q']);
            if ($pattern !== null) {
                $query->where(static function (Builder $q) use ($pattern): void {
                    $q->where('title', 'like', $pattern)
                        ->orWhere('code', 'like', $pattern)
                        ->orWhere('author_organization', 'like', $pattern)
                        ->orWhere('publisher', 'like', $pattern)
                        ->orWhere('legal_decision_no', 'like', $pattern);
                });
            }
        }

        if (! empty($filters['verification_status'])) {
            $query->where('verification_status', (string) $filters['verification_status']);
        }

        if (! empty($filters['source_tier'])) {
            $query->where('source_tier', (string) $filters['source_tier']);
        }

        $paginator = $query->paginate($perPage);

        return [
            'data' => collect($paginator->items())->map(fn (KnowledgeSource $s): array => $this->serializeSource($s))->values()->all(),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ];
    }

    /**
     * Full source detail with provenance check, linked crops, and chunks created from it.
     *
     * @return array<string, mixed>
     */
    public function getSourceDetail(int $id): array
    {
        $source = KnowledgeSource::query()
            ->with([
                'crops:id,slug,common_name',
                'verifiedByUser:id,full_name',
                'supersededBy:id,code,title',
                'knowledgeChunks' => static function ($q): void {
                    $q->select(['id', 'chunk_code', 'crop_slug', 'topic_key', 'title', 'version', 'verification_status', 'is_active', 'knowledge_source_id', 'updated_at'])
                        ->orderByDesc('updated_at')
                        ->limit(50);
                },
            ])
            ->withCount([
                'crops',
                'knowledgeChunks as chunks_count',
                'knowledgeChunks as verified_chunks_count' => static function (Builder $q): void {
                    $q->where('verification_status', 'verified')
                        ->where('is_active', true)
                        ->whereNull('archived_at');
                },
            ])
            ->findOrFail($id);

        $base = $this->serializeSource($source);
        $base['supported_topics'] = is_array($source->supported_topics) ? $source->supported_topics : [];
        $base['unsupported_topics'] = is_array($source->unsupported_topics) ? $source->unsupported_topics : [];
        $base['document_hash'] = $source->document_hash;
        $base['content_hash'] = $source->content_hash;
        $base['superseded_by'] = $source->supersededBy ? [
            'id' => $source->supersededBy->id,
            'code' => $source->supersededBy->code,
            'title' => $source->supersededBy->title,
        ] : null;
        $base['chunks'] = $source->knowledgeChunks->map(static fn (AgronomyKnowledgeChunk $c): array => [
            'id' => $c->id,
            'chunk_code' => $c->chunk_code,
            'crop_slug' => $c->crop_slug,
            'topic_key' => $c->topic_key,
            'topic_label' => self::TOPIC_LABELS[$c->topic_key] ?? $c->topic_key,
            'title' => $c->title,
            'version' => (int) $c->version,
            'verification_status' => $c->verification_status,
            'is_active' => (bool) $c->is_active,
            'updated_at' => $c->updated_at?->toIso8601String(),
        ])->values()->all();

        return $base;
    }

    /**
     * Review a Knowledge Source (`verify` | `archive` | `return_to_draft`).
     * Enforces provenance audit before marking `verified`.
     *
     * @return array<string, mixed>
     */
    public function reviewSource(int $id, string $action, string $reason, User $admin): array
    {
        $source = KnowledgeSource::query()->findOrFail($id);
        $cleanReason = trim($reason);

        if ($action === 'verify') {
            if (! $source->passesProvenanceAudit()) {
                throw new InvalidArgumentException(
                    'Không thể xác minh nguồn tài liệu: cần có đầy đủ tiêu đề, tổ chức phát hành và số Quyết định pháp lý hoặc URL hợp lệ.'
                );
            }
        } elseif ($cleanReason === '') {
            throw new InvalidArgumentException('Vui lòng nhập lý do khi lưu trữ hoặc trả nguồn về bản nháp.');
        }

        $previousStatus = $source->verification_status;

        DB::transaction(static function () use ($source, $action, $cleanReason, $admin): void {
            if ($action === 'verify') {
                $source->verification_status = 'verified';
                $source->verified_by = $admin->id;
                $source->verified_at = now();
                $source->verification_notes = $cleanReason !== ''
                    ? $cleanReason
                    : 'Đã xác minh nguồn chính thống bởi Quản trị viên.';
            } elseif ($action === 'archive') {
                $source->verification_status = 'archived';
                $source->verification_notes = $cleanReason;
            } elseif ($action === 'return_to_draft') {
                $source->verification_status = 'draft';
                $source->verification_notes = $cleanReason;
            } else {
                throw new InvalidArgumentException('Hành động kiểm duyệt nguồn không hợp lệ.');
            }

            $source->save();
        });

        MekaAiResponseCache::invalidateAll();

        Log::info('Admin AI Knowledge source reviewed', [
            'admin_id' => $admin->id,
            'source_id' => $source->id,
            'source_code' => $source->code,
            'action' => $action,
            'from_status' => $previousStatus,
            'to_status' => $source->verification_status,
            'reason' => $cleanReason,
        ]);

        return $this->getSourceDetail($source->id);
    }

    /**
     * Paginated list of Structured Agronomy Knowledge Chunks.
     *
     * @param array<string, mixed> $filters
     * @return array<string, mixed>
     */
    public function listChunks(array $filters): array
    {
        $perPage = max(1, min(50, (int) ($filters['per_page'] ?? 15)));

        $query = AgronomyKnowledgeChunk::query()
            ->with([
                'crop:id,slug,common_name',
                'knowledgeSource:id,code,title,author_organization,legal_decision_no,verification_status,source_tier',
                'creator:id,full_name',
                'reviewer:id,full_name',
                'parentChunk:id,chunk_code,version,verification_status',
            ])
            ->orderByDesc('updated_at')
            ->orderByDesc('id');

        if (! empty($filters['q'])) {
            $pattern = SqlLikeEscape::contains((string) $filters['q']);
            if ($pattern !== null) {
                $asciiPattern = SqlLikeEscape::contains(AgronomyKnowledgeChunk::normalizeAscii((string) $filters['q']));
                $query->where(static function (Builder $q) use ($pattern, $asciiPattern): void {
                    $q->where('title', 'like', $pattern)
                        ->orWhere('content', 'like', $pattern)
                        ->orWhere('chunk_code', 'like', $pattern);
                    if ($asciiPattern !== null) {
                        $q->orWhere('search_text_ascii', 'like', $asciiPattern);
                    }
                });
            }
        }

        if (! empty($filters['crop_slug'])) {
            $query->where('crop_slug', (string) $filters['crop_slug']);
        }
        if (! empty($filters['topic_key'])) {
            $query->where('topic_key', (string) $filters['topic_key']);
        }
        if (! empty($filters['knowledge_source_id'])) {
            $query->where('knowledge_source_id', (int) $filters['knowledge_source_id']);
        }
        if (! empty($filters['verification_status'])) {
            $query->where('verification_status', (string) $filters['verification_status']);
        }

        $paginator = $query->paginate($perPage);

        return [
            'data' => collect($paginator->items())->map(fn (AgronomyKnowledgeChunk $c): array => $this->serializeChunk($c))->values()->all(),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ];
    }

    /**
     * Full chunk detail including provenance, structured metrics, and version lineage count.
     *
     * @return array<string, mixed>
     */
    public function getChunkDetail(int $id): array
    {
        $chunk = AgronomyKnowledgeChunk::query()
            ->with([
                'crop:id,slug,common_name',
                'knowledgeSource:id,code,title,author_organization,publisher,legal_decision_no,url,verification_status,source_tier',
                'creator:id,full_name',
                'reviewer:id,full_name',
                'parentChunk:id,chunk_code,version,verification_status,title,content',
            ])
            ->findOrFail($id);

        $serialized = $this->serializeChunk($chunk, true);
        $serialized['versions_count'] = count($this->collectLineageChunks($chunk));

        return $serialized;
    }

    /**
     * Check exact content_hash duplication and Jaccard near-duplicates (>= 0.82) within the same crop & topic.
     *
     * @return array{exact_duplicate: ?array<string, mixed>, near_duplicates: array<int, array<string, mixed>>}
     */
    public function checkDuplicates(
        string $cropSlug,
        string $topicKey,
        string $content,
        ?int $excludeChunkId = null
    ): array {
        $contentHash = AgronomyKnowledgeChunk::computeContentHash($cropSlug, $topicKey, $content);

        $exactQuery = AgronomyKnowledgeChunk::query()
            ->where('content_hash', $contentHash)
            ->where('verification_status', '!=', 'archived');
        if ($excludeChunkId !== null) {
            $exactQuery->where('id', '!=', $excludeChunkId);
        }
        $exact = $exactQuery->first(['id', 'chunk_code', 'title', 'version', 'verification_status']);

        $candidateAscii = AgronomyKnowledgeChunk::normalizeAscii($content);
        $candidateTokens = $this->tokenizeForJaccard($candidateAscii);

        $near = [];
        if (count($candidateTokens) >= 4) {
            $siblingsQuery = AgronomyKnowledgeChunk::query()
                ->where('crop_slug', $cropSlug)
                ->where('topic_key', $topicKey)
                ->where('verification_status', '!=', 'archived');
            if ($excludeChunkId !== null) {
                $siblingsQuery->where('id', '!=', $excludeChunkId);
            }

            foreach ($siblingsQuery->get(['id', 'chunk_code', 'title', 'content', 'version', 'verification_status']) as $sibling) {
                if ($exact instanceof AgronomyKnowledgeChunk && $sibling->id === $exact->id) {
                    continue;
                }
                $sibTokens = $this->tokenizeForJaccard(AgronomyKnowledgeChunk::normalizeAscii((string) $sibling->content));
                $sim = $this->jaccardSimilarity($candidateTokens, $sibTokens);
                if ($sim >= self::NEAR_DUPLICATE_JACCARD_THRESHOLD) {
                    $near[] = [
                        'id' => $sibling->id,
                        'chunk_code' => $sibling->chunk_code,
                        'title' => $sibling->title,
                        'version' => (int) $sibling->version,
                        'verification_status' => $sibling->verification_status,
                        'similarity' => round($sim, 3),
                    ];
                }
            }

            usort($near, static fn (array $a, array $b): int => $b['similarity'] <=> $a['similarity']);
        }

        return [
            'exact_duplicate' => $exact ? [
                'id' => $exact->id,
                'chunk_code' => $exact->chunk_code,
                'title' => $exact->title,
                'version' => (int) $exact->version,
                'verification_status' => $exact->verification_status,
            ] : null,
            'near_duplicates' => array_slice($near, 0, 5),
        ];
    }

    /**
     * Create a new chunk strictly in `draft` status (NEVER auto-verified).
     * Blocks exact content_hash duplication and surfaces Jaccard near-duplicate warnings.
     *
     * @param array<string, mixed> $data
     * @return array{chunk: array<string, mixed>, near_duplicates: array<int, array<string, mixed>>}
     */
    public function createChunk(array $data, User $admin): array
    {
        $cropSlug = strtolower(trim((string) $data['crop_slug']));
        $topicKey = trim((string) $data['topic_key']);
        $title = trim((string) $data['title']);
        $content = trim((string) $data['content']);

        $dupCheck = $this->checkDuplicates($cropSlug, $topicKey, $content);
        if ($dupCheck['exact_duplicate'] !== null) {
            throw new InvalidArgumentException(sprintf(
                'Nội dung tri thức bị trùng lặp hoàn toàn với chunk hiện có (%s — %s).',
                $dupCheck['exact_duplicate']['chunk_code'],
                $dupCheck['exact_duplicate']['title']
            ));
        }

        $validatedMetrics = null;
        if (is_array($data['structured_metrics'] ?? null) && count($data['structured_metrics']) > 0) {
            $validatedMetrics = AgronomyMetricValidator::validateMany($data['structured_metrics']);
        }

        $crop = $cropSlug !== AgronomyKnowledgeChunk::REGIONAL_CROP_SLUG
            ? Crop::query()->with('category')->where('slug', $cropSlug)->first()
            : null;

        $categoryKey = (string) ($data['category_key'] ?? ($crop?->category?->key ?: ($cropSlug === AgronomyKnowledgeChunk::REGIONAL_CROP_SLUG ? 'regional' : 'other')));
        $intentTags = is_array($data['intent_tags'] ?? null) ? array_values(array_unique(array_map('strval', $data['intent_tags']))) : [];
        $varietyScope = isset($data['variety_scope']) && trim((string) $data['variety_scope']) !== '' ? trim((string) $data['variety_scope']) : null;
        $regionScope = mb_substr(trim((string) ($data['region_scope'] ?? 'Nam Bộ')), 0, 80) ?: 'Nam Bộ';

        $chunkCode = ! empty($data['chunk_code'])
            ? Str::slug((string) $data['chunk_code'], '-')
            : sprintf('%s--%s--%s', $cropSlug, str_replace('_', '-', $topicKey), Str::lower(Str::random(6)));

        if (AgronomyKnowledgeChunk::where('chunk_code', $chunkCode)->exists()) {
            $chunkCode .= '-' . Str::lower(Str::random(4));
        }

        $chunk = DB::transaction(static function () use (
            $chunkCode,
            $crop,
            $cropSlug,
            $categoryKey,
            $topicKey,
            $data,
            $regionScope,
            $varietyScope,
            $intentTags,
            $title,
            $content,
            $validatedMetrics,
            $admin
        ): AgronomyKnowledgeChunk {
            return AgronomyKnowledgeChunk::create([
                'chunk_code' => $chunkCode,
                'crop_id' => $crop?->id,
                'crop_slug' => $cropSlug,
                'category_key' => $categoryKey,
                'topic_key' => $topicKey,
                'stage_code' => ! empty($data['stage_code']) ? trim((string) $data['stage_code']) : null,
                'region_scope' => $regionScope,
                'variety_scope' => $varietyScope,
                'intent_tags' => $intentTags,
                'title' => $title,
                'content' => $content,
                'search_text_ascii' => AgronomyKnowledgeChunk::buildSearchTextAscii($title, $content, $cropSlug, $topicKey, $varietyScope, $intentTags),
                'structured_metrics' => $validatedMetrics,
                'knowledge_source_id' => ! empty($data['knowledge_source_id']) ? (int) $data['knowledge_source_id'] : null,
                'source_section_ref' => ! empty($data['source_section_ref']) ? trim((string) $data['source_section_ref']) : null,
                'content_hash' => AgronomyKnowledgeChunk::computeContentHash($cropSlug, $topicKey, $content),
                'version' => 1,
                'verification_status' => 'draft', // NEVER auto-verified!
                'is_active' => true,
                'priority_weight' => max(1, min(100, (int) ($data['priority_weight'] ?? 60))),
                'created_by' => $admin->id,
            ]);
        });

        Log::info('Admin AI Knowledge chunk created (draft)', [
            'admin_id' => $admin->id,
            'chunk_id' => $chunk->id,
            'chunk_code' => $chunk->chunk_code,
            'near_duplicates_count' => count($dupCheck['near_duplicates']),
        ]);

        return [
            'chunk' => $this->getChunkDetail($chunk->id),
            'near_duplicates' => $dupCheck['near_duplicates'],
        ];
    }

    /**
     * Edit an existing chunk with non-destructive versioning:
     * - Editing a `verified` chunk creates a new `draft` version preserving the live verified chunk untouched.
     * - Editing a `draft` / `source_checked` chunk updates it in place (resets to `draft` for re-check).
     * - Editing an `archived` chunk is blocked (use Restore instead).
     *
     * @param array<string, mixed> $data
     * @return array{chunk: array<string, mixed>, created_new_version: bool, near_duplicates: array<int, array<string, mixed>>}
     */
    public function updateChunk(int $id, array $data, User $admin): array
    {
        $chunk = AgronomyKnowledgeChunk::query()->findOrFail($id);

        if ($chunk->verification_status === 'archived') {
            throw new InvalidArgumentException('Không thể sửa trực tiếp chunk đã lưu trữ. Hãy dùng chức năng Khôi phục phiên bản để tạo bản nháp mới.');
        }

        $cropSlug = (string) $chunk->crop_slug;
        $topicKey = trim((string) ($data['topic_key'] ?? $chunk->topic_key));
        $title = trim((string) ($data['title'] ?? $chunk->title));
        $content = trim((string) ($data['content'] ?? $chunk->content));
        $varietyScope = array_key_exists('variety_scope', $data)
            ? (trim((string) $data['variety_scope']) !== '' ? trim((string) $data['variety_scope']) : null)
            : $chunk->variety_scope;
        $regionScope = array_key_exists('region_scope', $data)
            ? (mb_substr(trim((string) $data['region_scope']), 0, 80) ?: 'Nam Bộ')
            : $chunk->region_scope;
        $intentTags = array_key_exists('intent_tags', $data) && is_array($data['intent_tags'])
            ? array_values(array_unique(array_map('strval', $data['intent_tags'])))
            : (is_array($chunk->intent_tags) ? $chunk->intent_tags : []);

        $validatedMetrics = $chunk->structured_metrics;
        if (array_key_exists('structured_metrics', $data)) {
            $validatedMetrics = is_array($data['structured_metrics']) && count($data['structured_metrics']) > 0
                ? AgronomyMetricValidator::validateMany($data['structured_metrics'])
                : null;
        }

        $sourceId = array_key_exists('knowledge_source_id', $data)
            ? (! empty($data['knowledge_source_id']) ? (int) $data['knowledge_source_id'] : null)
            : $chunk->knowledge_source_id;
        $sectionRef = array_key_exists('source_section_ref', $data)
            ? (trim((string) $data['source_section_ref']) !== '' ? trim((string) $data['source_section_ref']) : null)
            : $chunk->source_section_ref;
        $priorityWeight = array_key_exists('priority_weight', $data)
            ? max(1, min(100, (int) $data['priority_weight']))
            : (int) $chunk->priority_weight;

        $dupCheck = $this->checkDuplicates($cropSlug, $topicKey, $content, $chunk->id);
        if ($dupCheck['exact_duplicate'] !== null) {
            throw new InvalidArgumentException(sprintf(
                'Nội dung sau chỉnh sửa bị trùng lặp hoàn toàn với chunk (%s — %s).',
                $dupCheck['exact_duplicate']['chunk_code'],
                $dupCheck['exact_duplicate']['title']
            ));
        }

        $newHash = AgronomyKnowledgeChunk::computeContentHash($cropSlug, $topicKey, $content);
        $searchAscii = AgronomyKnowledgeChunk::buildSearchTextAscii($title, $content, $cropSlug, $topicKey, $varietyScope, $intentTags);

        // Content verification provenance rule (GĐ8.10-2a):
        // - Changing substantive content/title/metrics/source/section_ref resets `content_verified_*` to NULL.
        // - Changing ONLY taxonomy/routing labels (topic_key, intent_tags, priority_weight, scopes) preserves existing `content_verified_*`.
        $normalizeMetricJson = static fn (mixed $m): string => json_encode(
            is_array($m) && count($m) > 0 ? $m : null,
            JSON_UNESCAPED_UNICODE
        ) ?: 'null';
        $substantiveContentChanged = trim((string) $chunk->title) !== $title
            || trim((string) $chunk->content) !== $content
            || $normalizeMetricJson($chunk->structured_metrics) !== $normalizeMetricJson($validatedMetrics)
            || (int) ($chunk->knowledge_source_id ?? 0) !== (int) ($sourceId ?? 0)
            || trim((string) ($chunk->source_section_ref ?? '')) !== trim((string) ($sectionRef ?? ''));

        $preservedContentVerifiedAt = $substantiveContentChanged ? null : $chunk->content_verified_at;
        $preservedContentVerifiedBy = $substantiveContentChanged ? null : $chunk->content_verified_by;
        $preservedContentVerifiedByName = $substantiveContentChanged ? null : $chunk->content_verified_by_name;
        $preservedContentVerifiedExcerpt = $substantiveContentChanged ? null : $chunk->content_verified_excerpt;

        // Non-destructive versioning when editing a currently `verified` chunk
        if ($chunk->verification_status === 'verified') {
            $lineage = $this->collectLineageChunks($chunk);
            $maxVersion = max(array_map(static fn (AgronomyKnowledgeChunk $c): int => (int) $c->version, $lineage));
            $nextVersion = $maxVersion + 1;
            $baseCode = (string) preg_replace('/--v\d+$/', '', $chunk->chunk_code);
            $nextCode = sprintf('%s--v%d', $baseCode, $nextVersion);
            if (AgronomyKnowledgeChunk::where('chunk_code', $nextCode)->exists()) {
                $nextCode .= '-' . Str::lower(Str::random(4));
            }

            $newVersionChunk = DB::transaction(static function () use (
                $chunk,
                $nextCode,
                $nextVersion,
                $topicKey,
                $regionScope,
                $varietyScope,
                $intentTags,
                $title,
                $content,
                $searchAscii,
                $validatedMetrics,
                $sourceId,
                $sectionRef,
                $newHash,
                $priorityWeight,
                $preservedContentVerifiedAt,
                $preservedContentVerifiedBy,
                $preservedContentVerifiedByName,
                $preservedContentVerifiedExcerpt,
                $admin
            ): AgronomyKnowledgeChunk {
                return AgronomyKnowledgeChunk::create([
                    'chunk_code' => $nextCode,
                    'crop_id' => $chunk->crop_id,
                    'crop_slug' => $chunk->crop_slug,
                    'category_key' => $chunk->category_key,
                    'topic_key' => $topicKey,
                    'stage_code' => $chunk->stage_code,
                    'region_scope' => $regionScope,
                    'variety_scope' => $varietyScope,
                    'intent_tags' => $intentTags,
                    'title' => $title,
                    'content' => $content,
                    'search_text_ascii' => $searchAscii,
                    'structured_metrics' => $validatedMetrics,
                    'knowledge_source_id' => $sourceId,
                    'source_section_ref' => $sectionRef,
                    'content_hash' => $newHash,
                    'version' => $nextVersion,
                    'parent_chunk_id' => $chunk->id,
                    'verification_status' => 'draft', // MUST be explicitly reviewed before replacing verified v1
                    'is_active' => true,
                    'priority_weight' => $priorityWeight,
                    'created_by' => $admin->id,
                    'content_verified_at' => $preservedContentVerifiedAt,
                    'content_verified_by' => $preservedContentVerifiedBy,
                    'content_verified_by_name' => $preservedContentVerifiedByName,
                    'content_verified_excerpt' => $preservedContentVerifiedExcerpt,
                ]);
            });

            Log::info('Admin AI Knowledge verified chunk forked to new draft version', [
                'admin_id' => $admin->id,
                'parent_chunk_id' => $chunk->id,
                'new_chunk_id' => $newVersionChunk->id,
                'new_version' => $nextVersion,
            ]);

            return [
                'chunk' => $this->getChunkDetail($newVersionChunk->id),
                'created_new_version' => true,
                'near_duplicates' => $dupCheck['near_duplicates'],
            ];
        }

        // In-place update for draft / source_checked (resets to draft so it must be re-reviewed)
        DB::transaction(static function () use (
            $chunk,
            $topicKey,
            $regionScope,
            $varietyScope,
            $intentTags,
            $title,
            $content,
            $searchAscii,
            $validatedMetrics,
            $sourceId,
            $sectionRef,
            $newHash,
            $priorityWeight,
            $preservedContentVerifiedAt,
            $preservedContentVerifiedBy,
            $preservedContentVerifiedByName,
            $preservedContentVerifiedExcerpt
        ): void {
            $chunk->fill([
                'topic_key' => $topicKey,
                'region_scope' => $regionScope,
                'variety_scope' => $varietyScope,
                'intent_tags' => $intentTags,
                'title' => $title,
                'content' => $content,
                'search_text_ascii' => $searchAscii,
                'structured_metrics' => $validatedMetrics,
                'knowledge_source_id' => $sourceId,
                'source_section_ref' => $sectionRef,
                'content_hash' => $newHash,
                'priority_weight' => $priorityWeight,
                'verification_status' => 'draft',
                'content_verified_at' => $preservedContentVerifiedAt,
                'content_verified_by' => $preservedContentVerifiedBy,
                'content_verified_by_name' => $preservedContentVerifiedByName,
                'content_verified_excerpt' => $preservedContentVerifiedExcerpt,
            ]);
            $chunk->save();
        });

        Log::info('Admin AI Knowledge draft chunk updated', [
            'admin_id' => $admin->id,
            'chunk_id' => $chunk->id,
            'chunk_code' => $chunk->chunk_code,
        ]);

        return [
            'chunk' => $this->getChunkDetail($chunk->id),
            'created_new_version' => false,
            'near_duplicates' => $dupCheck['near_duplicates'],
        ];
    }

    /**
     * Execute 4-state review transition on a chunk (`mark_source_checked` | `verify` | `request_revision` | `archive`).
     *
     * @return array<string, mixed>
     */
    public function reviewChunk(int $id, string $action, string $reason, User $admin): array
    {
        $chunk = AgronomyKnowledgeChunk::query()->with('knowledgeSource')->findOrFail($id);
        $cleanReason = trim($reason);
        $previousStatus = $chunk->verification_status;

        if ($action === 'mark_source_checked') {
            if (! in_array($chunk->verification_status, ['draft', 'source_checked'], true)) {
                throw new InvalidArgumentException('Chỉ có thể đánh dấu đã rà nguồn cho chunk ở trạng thái Bản nháp.');
            }
            if ($chunk->knowledge_source_id === null || ! $chunk->knowledgeSource instanceof KnowledgeSource) {
                throw new InvalidArgumentException('Chunk phải được gắn một nguồn tài liệu hợp lệ trước khi đánh dấu đã rà nguồn.');
            }
        } elseif ($action === 'verify') {
            if ($chunk->verification_status === 'archived') {
                throw new InvalidArgumentException('Không thể duyệt trực tiếp chunk đã lưu trữ. Hãy khôi phục thành bản nháp trước.');
            }
            if ($chunk->knowledge_source_id === null || ! $chunk->knowledgeSource instanceof KnowledgeSource) {
                throw new InvalidArgumentException('Không thể duyệt chunk: thiếu nguồn tài liệu gốc (knowledge_source_id).');
            }
            if ($chunk->knowledgeSource->verification_status !== 'verified' || ! $chunk->knowledgeSource->passesProvenanceAudit()) {
                throw new InvalidArgumentException(
                    'Không thể duyệt chunk vì nguồn tài liệu đi kèm chưa được xác minh (verified). Vui lòng xác minh nguồn tài liệu trước.'
                );
            }
        } elseif (in_array($action, ['request_revision', 'archive'], true)) {
            if ($cleanReason === '') {
                throw new InvalidArgumentException('Vui lòng nhập lý do khi yêu cầu chỉnh sửa hoặc lưu trữ/từ chối chunk.');
            }
        } else {
            throw new InvalidArgumentException('Hành động kiểm duyệt chunk không hợp lệ.');
        }

        $supersededParentId = null;

        DB::transaction(static function () use ($chunk, $action, $admin, &$supersededParentId): void {
            if ($action === 'mark_source_checked') {
                $chunk->verification_status = 'source_checked';
                $chunk->reviewed_by = $admin->id;
                $chunk->reviewed_at = now();
                $chunk->save();
            } elseif ($action === 'verify') {
                $chunk->verification_status = 'verified';
                $chunk->is_active = true;
                $chunk->archived_at = null;
                $chunk->reviewed_by = $admin->id;
                $chunk->reviewed_at = now();
                $chunk->save();

                // Automatically archive superseded verified parent version so only 1 active verified version serves RAG
                if ($chunk->parent_chunk_id !== null) {
                    $parent = AgronomyKnowledgeChunk::query()->find($chunk->parent_chunk_id);
                    if ($parent instanceof AgronomyKnowledgeChunk && $parent->verification_status === 'verified') {
                        $parent->verification_status = 'archived';
                        $parent->is_active = false;
                        $parent->archived_at = now();
                        $parent->save();
                        $supersededParentId = $parent->id;
                    }
                }
            } elseif ($action === 'request_revision') {
                $chunk->verification_status = 'draft';
                $chunk->reviewed_by = $admin->id;
                $chunk->reviewed_at = now();
                $chunk->save();
            } elseif ($action === 'archive') {
                $chunk->verification_status = 'archived';
                $chunk->is_active = false;
                $chunk->archived_at = now();
                $chunk->reviewed_by = $admin->id;
                $chunk->reviewed_at = now();
                $chunk->save();
            }
        });

        MekaAiResponseCache::invalidateAll();

        Log::info('Admin AI Knowledge chunk reviewed', [
            'admin_id' => $admin->id,
            'chunk_id' => $chunk->id,
            'chunk_code' => $chunk->chunk_code,
            'action' => $action,
            'from_status' => $previousStatus,
            'to_status' => $chunk->verification_status,
            'superseded_parent_id' => $supersededParentId,
            'reason' => $cleanReason,
        ]);

        return $this->getChunkDetail($chunk->id);
    }

    /**
     * Record or revoke human content verification against the original source document (GĐ8.10-2b).
     * Strictly independent from `verification_status` (NEVER auto-publishes a draft chunk into RAG).
     *
     * @param array<string, mixed> $data
     * @return array<string, mixed>
     */
    public function verifyChunkContent(int $id, array $data, User $admin): array
    {
        $chunk = AgronomyKnowledgeChunk::query()->with('knowledgeSource')->findOrFail($id);
        $action = (string) ($data['action'] ?? '');

        if ($chunk->verification_status === 'archived' || $chunk->archived_at !== null) {
            throw new InvalidArgumentException('Không thể thay đổi xác minh nội dung cho chunk đã lưu trữ.');
        }

        if ($action === 'verify') {
            if ($chunk->knowledge_source_id === null || ! $chunk->knowledgeSource instanceof KnowledgeSource) {
                throw new InvalidArgumentException('Chunk phải được gắn nguồn tài liệu gốc hợp lệ trước khi xác minh nội dung.');
            }
            if ($chunk->knowledgeSource->verification_status !== 'verified' || ! $chunk->knowledgeSource->passesProvenanceAudit()) {
                throw new InvalidArgumentException('Nguồn tài liệu đi kèm chưa được xác minh (verified) hoặc thiếu thông tin xuất xứ.');
            }

            $cropSlug = (string) $chunk->crop_slug;
            $validCrop = $cropSlug === AgronomyKnowledgeChunk::REGIONAL_CROP_SLUG
                || Crop::published()->where('slug', $cropSlug)->exists();
            if (! $validCrop) {
                throw new InvalidArgumentException('Mã cây trồng (crop_slug) của chunk không khớp danh mục cây trồng đã phát hành.');
            }

            $sectionRef = trim((string) ($data['source_section_ref'] ?? ''));
            $excerpt = trim((string) ($data['content_verified_excerpt'] ?? ''));
            $verifierName = trim((string) ($data['content_verified_by_name'] ?? ''));
            if ($verifierName === '') {
                $verifierName = trim((string) ($admin->full_name ?: ('Admin #' . $admin->id)));
            }

            if (mb_strlen($sectionRef) < 3) {
                throw new InvalidArgumentException('Vui lòng nhập mục/trang tham chiếu cụ thể trong tài liệu gốc (tối thiểu 3 ký tự).');
            }
            if (mb_strlen($excerpt) < 10) {
                throw new InvalidArgumentException('Vui lòng nhập trích đoạn nguồn hoặc ghi chú đối chiếu (tối thiểu 10 ký tự).');
            }

            DB::transaction(static function () use ($chunk, $sectionRef, $excerpt, $verifierName, $admin): void {
                $chunk->source_section_ref = $sectionRef;
                $chunk->content_verified_at = now();
                $chunk->content_verified_by = $admin->id;
                $chunk->content_verified_by_name = mb_substr($verifierName, 0, 150);
                $chunk->content_verified_excerpt = $excerpt;
                $chunk->save();
            });

            MekaAiResponseCache::invalidateAll();

            Log::info('Admin AI Knowledge chunk content verified', [
                'admin_id' => $admin->id,
                'chunk_id' => $chunk->id,
                'chunk_code' => $chunk->chunk_code,
                'verification_status' => $chunk->verification_status,
                'source_section_ref' => $sectionRef,
                'verifier_name' => $verifierName,
                'excerpt_length' => mb_strlen($excerpt),
            ]);

            return $this->getChunkDetail($chunk->id);
        }

        if ($action === 'unverify') {
            $reason = trim((string) ($data['reason'] ?? ''));
            if (mb_strlen($reason) < 3) {
                throw new InvalidArgumentException('Vui lòng nhập lý do khi gỡ trạng thái xác minh nội dung.');
            }

            $wasVerified = $chunk->isContentVerified();
            $previousVerifier = $chunk->content_verified_by_name;
            $previousVerifiedAt = $chunk->content_verified_at?->toIso8601String();

            DB::transaction(static function () use ($chunk): void {
                $chunk->content_verified_at = null;
                $chunk->content_verified_by = null;
                $chunk->content_verified_by_name = null;
                $chunk->content_verified_excerpt = null;
                $chunk->save();
            });

            MekaAiResponseCache::invalidateAll();

            Log::info('Admin AI Knowledge chunk content verification revoked', [
                'admin_id' => $admin->id,
                'chunk_id' => $chunk->id,
                'chunk_code' => $chunk->chunk_code,
                'verification_status' => $chunk->verification_status,
                'was_verified' => $wasVerified,
                'previous_verifier_name' => $previousVerifier,
                'previous_verified_at' => $previousVerifiedAt,
                'reason' => $reason,
            ]);

            return $this->getChunkDetail($chunk->id);
        }

        throw new InvalidArgumentException('Hành động xác minh nội dung không hợp lệ.');
    }

    /**
     * Full version lineage history for a chunk (ordered newest version first, including before/after content comparison).
     *
     * @return array<string, mixed>
     */
    public function getChunkVersions(int $id): array
    {
        $chunk = AgronomyKnowledgeChunk::query()->findOrFail($id);
        $lineage = $this->collectLineageChunks($chunk);

        // Sort ascending first to pair previous content, then reverse for display
        usort($lineage, static fn (AgronomyKnowledgeChunk $a, AgronomyKnowledgeChunk $b): int => [$a->version, $a->id] <=> [$b->version, $b->id]);

        $items = [];
        $prev = null;
        foreach ($lineage as $ver) {
            $items[] = [
                'id' => $ver->id,
                'chunk_code' => $ver->chunk_code,
                'version' => (int) $ver->version,
                'parent_chunk_id' => $ver->parent_chunk_id,
                'verification_status' => $ver->verification_status,
                'is_active' => (bool) $ver->is_active,
                'title' => $ver->title,
                'content' => $ver->content,
                'previous_title' => $prev?->title,
                'previous_content' => $prev?->content,
                'content_hash' => $ver->content_hash,
                'source' => $ver->knowledgeSource ? [
                    'id' => $ver->knowledgeSource->id,
                    'code' => $ver->knowledgeSource->code,
                    'title' => $ver->knowledgeSource->title,
                    'verification_status' => $ver->knowledgeSource->verification_status,
                ] : null,
                'creator_name' => $ver->creator?->full_name,
                'reviewer_name' => $ver->reviewer?->full_name,
                'reviewed_at' => $ver->reviewed_at?->toIso8601String(),
                'archived_at' => $ver->archived_at?->toIso8601String(),
                'created_at' => $ver->created_at?->toIso8601String(),
                'updated_at' => $ver->updated_at?->toIso8601String(),
            ];
            $prev = $ver;
        }

        return [
            'chunk_id' => $chunk->id,
            'total_versions' => count($items),
            'versions' => array_reverse($items),
        ];
    }

    /**
     * Non-destructively restore a historical chunk version as a new `draft` version ready for Admin review.
     *
     * @return array<string, mixed>
     */
    public function restoreChunkVersion(int $id, string $reason, User $admin): array
    {
        $sourceVersion = AgronomyKnowledgeChunk::query()->findOrFail($id);
        $lineage = $this->collectLineageChunks($sourceVersion);

        $maxVersion = max(array_map(static fn (AgronomyKnowledgeChunk $c): int => (int) $c->version, $lineage));
        $nextVersion = $maxVersion + 1;

        // Attach parent_chunk_id to the currently active verified version in this lineage (or highest version)
        $activeVerified = null;
        foreach ($lineage as $item) {
            if ($item->verification_status === 'verified' && $item->is_active) {
                $activeVerified = $item;
            }
        }
        $parentId = $activeVerified?->id ?? $sourceVersion->id;

        $baseCode = (string) preg_replace('/--v\d+(?:-[a-z0-9]+)?$/', '', $sourceVersion->chunk_code);
        $nextCode = sprintf('%s--v%d', $baseCode, $nextVersion);
        if (AgronomyKnowledgeChunk::where('chunk_code', $nextCode)->exists()) {
            $nextCode .= '-' . Str::lower(Str::random(4));
        }

        $restored = DB::transaction(static function () use ($sourceVersion, $nextCode, $nextVersion, $parentId, $admin): AgronomyKnowledgeChunk {
            return AgronomyKnowledgeChunk::create([
                'chunk_code' => $nextCode,
                'crop_id' => $sourceVersion->crop_id,
                'crop_slug' => $sourceVersion->crop_slug,
                'category_key' => $sourceVersion->category_key,
                'topic_key' => $sourceVersion->topic_key,
                'stage_code' => $sourceVersion->stage_code,
                'region_scope' => $sourceVersion->region_scope,
                'variety_scope' => $sourceVersion->variety_scope,
                'intent_tags' => $sourceVersion->intent_tags,
                'title' => $sourceVersion->title,
                'content' => $sourceVersion->content,
                'search_text_ascii' => $sourceVersion->search_text_ascii,
                'structured_metrics' => $sourceVersion->structured_metrics,
                'knowledge_source_id' => $sourceVersion->knowledge_source_id,
                'source_section_ref' => $sourceVersion->source_section_ref,
                'content_hash' => $sourceVersion->content_hash,
                'version' => $nextVersion,
                'parent_chunk_id' => $parentId,
                'verification_status' => 'draft', // Restored version MUST still pass explicit Admin review
                'is_active' => true,
                'priority_weight' => $sourceVersion->priority_weight,
                'created_by' => $admin->id,
                'content_verified_at' => $sourceVersion->content_verified_at,
                'content_verified_by' => $sourceVersion->content_verified_by,
                'content_verified_by_name' => $sourceVersion->content_verified_by_name,
                'content_verified_excerpt' => $sourceVersion->content_verified_excerpt,
            ]);
        });

        Log::info('Admin AI Knowledge version restored as new draft', [
            'admin_id' => $admin->id,
            'restored_from_id' => $sourceVersion->id,
            'restored_from_version' => $sourceVersion->version,
            'new_chunk_id' => $restored->id,
            'new_version' => $nextVersion,
            'reason' => trim($reason),
        ]);

        return $this->getChunkDetail($restored->id);
    }

    /**
     * Module 6 — 0-Quota RAG Dry-Run Inspector.
     *
     * Calls `MekaRagRetriever::retrieve()` directly (ZERO Gemini calls, ZERO usage tracker increments,
     * ZERO conversation writes, ZERO mutations to RAG V2 retrieval algorithm).
     *
     * @param array<string, mixed> $data
     * @return array<string, mixed>
     */
    public function dryRunRetrieve(array $data): array
    {
        $question = trim((string) $data['question']);
        $cropSlugFilter = isset($data['crop_slug']) && trim((string) $data['crop_slug']) !== ''
            ? strtolower(trim((string) $data['crop_slug']))
            : null;
        $topicKeyFilter = isset($data['topic_key']) && trim((string) $data['topic_key']) !== ''
            ? trim((string) $data['topic_key'])
            : null;
        $maxChunks = max(1, min(8, (int) ($data['max_chunks'] ?? 8)));

        $cropNameParam = 'Cây trồng Nam Bộ';
        $categoryKey = 'other';
        if ($cropSlugFilter !== null && $cropSlugFilter !== AgronomyKnowledgeChunk::REGIONAL_CROP_SLUG) {
            $filterCrop = Crop::query()->with('category')->where('slug', $cropSlugFilter)->first();
            if ($filterCrop instanceof Crop) {
                $cropNameParam = (string) $filterCrop->common_name;
                $categoryKey = (string) ($filterCrop->category?->key ?: 'other');
            }
        }

        $t0 = hrtime(true);
        $isPureGreeting = SouthernAgronomyKnowledgeBase::isPureGreeting(mb_strtolower($question));
        $rag = MekaRagRetriever::retrieve($cropNameParam, $question, $categoryKey, []);
        $elapsedMs = round((hrtime(true) - $t0) / 1_000_000, 2);

        $normalizedQuery = VietnamAgronomyLexicon::normalizeAscii($question);
        $matchedCrop = $rag['matchedMySqlCrop'] ?? null;
        $matchedCropSlug = $matchedCrop instanceof Crop ? (string) $matchedCrop->slug : null;
        $lexiconAnalysis = VietnamAgronomyLexicon::analyze($question, $matchedCropSlug);

        $allEvidence = is_array($rag['evidenceItems'] ?? null) ? $rag['evidenceItems'] : [];
        $filteredEvidence = $allEvidence;
        if ($topicKeyFilter !== null) {
            $filteredEvidence = array_values(array_filter(
                $filteredEvidence,
                static fn (array $e): bool => (string) ($e['topicKey'] ?? '') === $topicKeyFilter
            ));
        }
        $displayEvidence = array_slice($filteredEvidence, 0, $maxChunks);

        // Sources corresponding strictly to the displayed chunks
        $sourcesById = [];
        foreach ($displayEvidence as $item) {
            $src = $item['source'] ?? null;
            if (is_array($src) && ! empty($src['id'])) {
                $sourcesById[(string) $src['id']] = $src;
            }
        }

        $emptyReason = null;
        if (count($displayEvidence) === 0) {
            if ($isPureGreeting) {
                $emptyReason = 'Câu hỏi là lời chào thuần túy (fast-path Backend, không kích hoạt RAG).';
            } elseif (($rag['domain'] ?? '') === 'general') {
                $emptyReason = 'Bộ định tuyến xác định đây là câu hỏi phổ thông / ngoài chuyên ngành nông nghiệp (Tier 3 General — 0 RAG).';
            } elseif ($topicKeyFilter !== null && count($allEvidence) > 0) {
                $emptyReason = sprintf(
                    'RAG V2 truy xuất được %d chunk nhưng không có chunk nào thuộc nhóm lọc hiển thị "%s".',
                    count($allEvidence),
                    self::TOPIC_LABELS[$topicKeyFilter] ?? $topicKeyFilter
                );
            } elseif (($rag['coverageTier'] ?? '') === 'tier2_unverified_fallback') {
                $emptyReason = 'Cây trồng hoặc chủ đề này chưa có chunk đã kiểm chứng (verified) trong MySQL — hệ thống tự chuyển sang Tier 2 Fallback an toàn (0 nguồn giả).';
            } else {
                $emptyReason = 'Không tìm thấy chunk đã kiểm chứng (verified & active) phù hợp với câu hỏi.';
            }
        }

        return [
            'notice' => 'Dry-Run chỉ kiểm tra tầng Truy xuất RAG V2 trên MySQL (0 gọi Gemini, 0 tốn quota RPD/TPM, không đánh giá chất lượng câu trả lời sinh ra bởi LLM).',
            'elapsed_ms' => $elapsedMs,
            'input' => [
                'question' => $question,
                'normalized_query' => $normalizedQuery,
                'crop_slug_filter' => $cropSlugFilter,
                'topic_key_filter' => $topicKeyFilter,
                'max_chunks' => $maxChunks,
            ],
            'routing' => [
                'is_pure_greeting' => $isPureGreeting,
                'domain' => $rag['domain'] ?? 'general',
                'rag_requested' => (bool) ($rag['ragRequested'] ?? false),
                'rag_retrieved' => (bool) ($rag['ragRetrieved'] ?? false),
                'coverage_tier' => $rag['coverageTier'] ?? 'tier3_general',
                'resolved_crop_name' => (string) ($rag['resolvedCropName'] ?? ''),
                'matched_crop_slug' => $matchedCropSlug,
                'intents' => is_array($rag['intents'] ?? null) ? $rag['intents'] : [],
                'inferred_topics' => array_keys(is_array($lexiconAnalysis['topicWeights'] ?? null) ? $lexiconAnalysis['topicWeights'] : []),
                'lexicon_notes' => is_array($rag['lexiconNotes'] ?? null) ? $rag['lexiconNotes'] : [],
            ],
            'applied_filters' => [
                'retrieval_gate' => 'verification_status = verified AND is_active = true AND archived_at IS NULL AND knowledge_source.verification_status = verified',
                'crop_context_passed' => $cropNameParam,
                'inspector_topic_filter' => $topicKeyFilter,
                'inspector_max_chunks' => $maxChunks,
            ],
            'budget_report' => $rag['budgetReport'] ?? [],
            'total_retrieved_before_inspector_filter' => count($allEvidence),
            'chunks' => array_map(static fn (array $e): array => [
                'evidence_id' => $e['evidenceId'] ?? '',
                'chunk_id' => $e['chunkId'] ?? null,
                'chunk_code' => $e['chunkCode'] ?? '',
                'crop_slug' => $e['cropSlug'] ?? '',
                'topic_key' => $e['topicKey'] ?? '',
                'topic_label' => self::TOPIC_LABELS[(string) ($e['topicKey'] ?? '')] ?? (string) ($e['topicKey'] ?? ''),
                'title' => $e['title'] ?? '',
                'content' => $e['content'] ?? '',
                'score' => $e['score'] ?? 0.0,
                'slot' => $e['slot'] ?? '',
                'tokens' => $e['tokens'] ?? 0,
                'source_section_ref' => $e['sourceSectionRef'] ?? '',
                'source' => $e['source'] ?? null,
                'structured_metrics' => $e['structuredMetrics'] ?? [],
            ], $displayEvidence),
            'sources' => array_values($sourcesById),
            'empty_reason' => $emptyReason,
        ];
    }

    /**
     * Collect all chunks in the same version lineage (walking up to root, then BFS down children).
     *
     * @return array<int, AgronomyKnowledgeChunk>
     */
    private function collectLineageChunks(AgronomyKnowledgeChunk $chunk): array
    {
        $root = $chunk;
        $visitedUp = [$root->id => true];
        while ($root->parent_chunk_id !== null && ! isset($visitedUp[$root->parent_chunk_id])) {
            $parent = AgronomyKnowledgeChunk::query()->find($root->parent_chunk_id);
            if (! $parent instanceof AgronomyKnowledgeChunk) {
                break;
            }
            $root = $parent;
            $visitedUp[$root->id] = true;
        }

        $all = [];
        $queue = [$root->id];
        $seen = [$root->id => true];

        while (count($queue) > 0) {
            $batchIds = $queue;
            $queue = [];

            $batch = AgronomyKnowledgeChunk::query()
                ->with(['creator:id,full_name', 'reviewer:id,full_name', 'knowledgeSource:id,code,title,verification_status'])
                ->whereIn('id', $batchIds)
                ->get();

            foreach ($batch as $item) {
                $all[] = $item;
            }

            $children = AgronomyKnowledgeChunk::query()
                ->whereIn('parent_chunk_id', $batchIds)
                ->pluck('id')
                ->all();

            foreach ($children as $cid) {
                if (! isset($seen[$cid])) {
                    $seen[$cid] = true;
                    $queue[] = $cid;
                }
            }
        }

        return $all;
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeSource(KnowledgeSource $s): array
    {
        return [
            'id' => $s->id,
            'code' => $s->code,
            'title' => $s->title,
            'author_organization' => $s->author_organization,
            'publisher' => $s->publisher,
            'legal_decision_no' => $s->legal_decision_no,
            'url' => $s->url,
            'scope' => $s->scope,
            'source_tier' => $s->source_tier ?: 'research_institute',
            'version_label' => $s->version_label,
            'effective_date' => $s->effective_date?->toDateString(),
            'accessed_at' => $s->accessed_at?->toDateString(),
            'verification_status' => $s->verification_status ?: 'draft',
            'verification_notes' => $s->verification_notes,
            'verified_by_name' => $s->verifiedByUser?->full_name,
            'verified_at' => $s->verified_at?->toIso8601String(),
            'passes_provenance_audit' => $s->passesProvenanceAudit(),
            'crops_count' => (int) ($s->crops_count ?? $s->crops->count()),
            'chunks_count' => (int) ($s->chunks_count ?? 0),
            'verified_chunks_count' => (int) ($s->verified_chunks_count ?? 0),
            'crops' => $s->crops->map(static fn (Crop $c): array => [
                'id' => $c->id,
                'slug' => $c->slug,
                'common_name' => $c->common_name,
            ])->values()->all(),
            'created_at' => $s->created_at?->toIso8601String(),
            'updated_at' => $s->updated_at?->toIso8601String(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeChunk(AgronomyKnowledgeChunk $c, bool $includeFullContent = false): array
    {
        return [
            'id' => $c->id,
            'chunk_code' => $c->chunk_code,
            'crop_id' => $c->crop_id,
            'crop_slug' => $c->crop_slug,
            'crop_name' => $c->crop_slug === AgronomyKnowledgeChunk::REGIONAL_CROP_SLUG
                ? 'Vùng Nam Bộ (Chung)'
                : ($c->crop?->common_name ?: $c->crop_slug),
            'category_key' => $c->category_key,
            'topic_key' => $c->topic_key,
            'topic_label' => self::TOPIC_LABELS[$c->topic_key] ?? $c->topic_key,
            'stage_code' => $c->stage_code,
            'region_scope' => $c->region_scope,
            'variety_scope' => $c->variety_scope,
            'intent_tags' => is_array($c->intent_tags) ? $c->intent_tags : [],
            'title' => $c->title,
            'content' => $includeFullContent ? $c->content : Str::limit((string) $c->content, 240),
            'content_length' => mb_strlen((string) $c->content),
            'structured_metrics' => is_array($c->structured_metrics) ? $c->structured_metrics : [],
            'knowledge_source_id' => $c->knowledge_source_id,
            'source_section_ref' => $c->source_section_ref,
            'source' => $c->knowledgeSource ? [
                'id' => $c->knowledgeSource->id,
                'code' => $c->knowledgeSource->code,
                'title' => $c->knowledgeSource->title,
                'author_organization' => $c->knowledgeSource->author_organization,
                'legal_decision_no' => $c->knowledgeSource->legal_decision_no,
                'verification_status' => $c->knowledgeSource->verification_status,
                'source_tier' => $c->knowledgeSource->source_tier,
            ] : null,
            'content_hash' => $c->content_hash,
            'version' => (int) $c->version,
            'parent_chunk_id' => $c->parent_chunk_id,
            'parent_chunk' => $c->parentChunk ? [
                'id' => $c->parentChunk->id,
                'chunk_code' => $c->parentChunk->chunk_code,
                'version' => (int) $c->parentChunk->version,
                'verification_status' => $c->parentChunk->verification_status,
            ] : null,
            'verification_status' => $c->verification_status,
            'is_active' => (bool) $c->is_active,
            'is_retrieval_eligible' => $c->verification_status === 'verified'
                && (bool) $c->is_active
                && $c->archived_at === null
                && $c->knowledgeSource !== null
                && $c->knowledgeSource->verification_status === 'verified',
            'priority_weight' => (int) $c->priority_weight,
            'creator_name' => $c->creator?->full_name,
            'reviewer_name' => $c->reviewer?->full_name,
            'reviewed_at' => $c->reviewed_at?->toIso8601String(),
            'is_content_verified' => $c->isContentVerified(),
            'content_verified_at' => $c->content_verified_at?->toIso8601String(),
            'content_verified_by' => $c->content_verified_by,
            'content_verified_by_name' => $c->content_verified_by_name,
            'content_verified_excerpt' => $includeFullContent ? $c->content_verified_excerpt : null,
            'archived_at' => $c->archived_at?->toIso8601String(),
            'created_at' => $c->created_at?->toIso8601String(),
            'updated_at' => $c->updated_at?->toIso8601String(),
        ];
    }

    /**
     * @return array<int, string>
     */
    private function tokenizeForJaccard(string $ascii): array
    {
        $words = preg_split('/[^a-z0-9]+/', $ascii) ?: [];
        $filtered = array_filter($words, static fn (string $w): bool => strlen($w) >= 2);

        return array_values(array_unique($filtered));
    }

    /**
     * @param array<int, string> $a
     * @param array<int, string> $b
     */
    private function jaccardSimilarity(array $a, array $b): float
    {
        if (count($a) === 0 || count($b) === 0) {
            return 0.0;
        }
        $intersection = count(array_intersect($a, $b));
        $union = count(array_unique(array_merge($a, $b)));

        return $union > 0 ? $intersection / $union : 0.0;
    }
}
