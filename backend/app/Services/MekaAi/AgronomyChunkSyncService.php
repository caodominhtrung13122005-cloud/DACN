<?php

declare(strict_types=1);

namespace App\Services\MekaAi;

use App\Models\AgronomyKnowledgeChunk;
use App\Models\Crop;
use App\Models\CropGrowthStage;
use App\Models\KnowledgeSource;
use Illuminate\Support\Collection;

/**
 * Synchronizes Crop & CropGrowthStage records into 12-topic AgronomyKnowledgeChunk entries.
 *
 * GOVERNANCE INVARIANTS:
 * - Never auto-verifies new/updated chunks by default ($allowPromoteAudited = false).
 * - Resolves topic-appropriate KnowledgeSource per chunk so plant-protection/IPM sources
 *   are NEVER attached to pure salinity or soil-preparation chunks.
 * - Uses content_hash deduplication and non-destructive versioning when verified content changes.
 */
class AgronomyChunkSyncService
{
    /**
     * Convert a Crop model and its growth stages into structured knowledge chunks.
     *
     * @param bool $allowPromoteAudited Only true inside audited bootstrap seeders when BOTH Crop and KnowledgeSource pass strict verification checks.
     * @return array{created: int, updated: int, skipped_unchanged: int, draft_count: int, verified_count: int}
     */
    public function syncFromCrop(Crop $crop, bool $allowPromoteAudited = false, ?int $actorId = null): array
    {
        $crop->loadMissing(['category', 'growthStages', 'sources']);
        $categoryKey = (string) ($crop->category?->key ?: 'other');
        $slug = (string) $crop->slug;
        $sources = $crop->sources;

        $stats = [
            'created' => 0,
            'updated' => 0,
            'skipped_unchanged' => 0,
            'draft_count' => 0,
            'verified_count' => 0,
        ];

        $definitions = [];

        // 1. Overview & varieties
        if (! empty(trim((string) $crop->short_description))) {
            $overviewContent = sprintf(
                'Hồ sơ cây trồng %s%s tại %s: %s',
                $crop->common_name,
                $crop->scientific_name ? " ({$crop->scientific_name})" : '',
                $crop->regional_suitability ?: 'Nam Bộ',
                trim((string) $crop->short_description)
            );
            $definitions[] = [
                'chunk_code' => "{$slug}--overview-varieties",
                'topic_key' => 'overview_varieties',
                'stage_code' => null,
                'title' => "{$crop->common_name} — Tổng quan sinh học & vùng thích nghi",
                'content' => $overviewContent,
                'intent_tags' => ['growth_stage', 'overview'],
                'priority_weight' => 60,
                'source' => $this->selectSourceForTopic($sources, $slug, 'overview_varieties'),
                'source_section_ref' => 'Tổng quan hồ sơ cây trồng MEKAGREEN',
                'structured_metrics' => null,
            ];
        }

        // 2. Soil & land preparation
        if (! empty(trim((string) $crop->soil_requirements))) {
            $soilSource = $this->selectSourceForTopic($sources, $slug, 'soil_land_prep');
            $definitions[] = [
                'chunk_code' => "{$slug}--soil-land-prep",
                'topic_key' => 'soil_land_prep',
                'stage_code' => null,
                'title' => "{$crop->common_name} — Thổ nhưỡng, pH đất & thiết kế mương liếp",
                'content' => trim((string) $crop->soil_requirements),
                'intent_tags' => ['soil', 'planting_density'],
                'priority_weight' => 75,
                'source' => $soilSource,
                'source_section_ref' => 'Yêu cầu thổ nhưỡng và làm đất',
                'structured_metrics' => $this->extractSafeMetricsFromCropText($slug, 'soil_land_prep', (string) $crop->soil_requirements, $soilSource),
            ];
        }

        // 3. Salinity, water & climate
        if (! empty(trim((string) $crop->climate_requirements))) {
            $climateSource = $this->selectSourceForTopic($sources, $slug, 'salinity_water_climate');
            $definitions[] = [
                'chunk_code' => "{$slug}--salinity-water-climate",
                'topic_key' => 'salinity_water_climate',
                'stage_code' => null,
                'title' => "{$crop->common_name} — Khí hậu, nước tưới & ngưỡng chịu mặn",
                'content' => trim((string) $crop->climate_requirements),
                'intent_tags' => ['salinity_water'],
                'priority_weight' => 85,
                'source' => $climateSource,
                'source_section_ref' => 'Yêu cầu khí hậu, nguồn nước và ứng phó hạn mặn',
                'structured_metrics' => $this->extractSafeMetricsFromCropText($slug, 'salinity_water_climate', (string) $crop->climate_requirements, $climateSource),
            ];
        }

        // 4. Growth stages (classified to best topic_key while retaining full care tasks & sensitive issues)
        foreach ($crop->growthStages as $stage) {
            if (! $stage instanceof CropGrowthStage) {
                continue;
            }
            $tasks = is_array($stage->key_care_tasks) ? $stage->key_care_tasks : [];
            $issues = is_array($stage->sensitive_issues) ? $stage->sensitive_issues : [];
            $stageTopics = $this->classifyStageTopics($stage, $tasks, $issues);
            $primaryTopic = $stageTopics[0];
            $stageSource = $this->selectSourceForTopic($sources, $slug, $primaryTopic, $stage);

            $duration = ! empty($stage->approximate_duration_days) ? " [{$stage->approximate_duration_days}]" : '';
            $lines = ["Giai đoạn: {$stage->stage_name}{$duration}."];
            if (! empty(trim((string) $stage->description))) {
                $lines[] = trim((string) $stage->description);
            }
            if (count($tasks) > 0) {
                $lines[] = 'Công việc chăm sóc trọng tâm: ' . implode('; ', $tasks) . '.';
            }
            if (count($issues) > 0) {
                $lines[] = 'Dịch hại / rủi ro nhạy cảm cần theo dõi: ' . implode(', ', $issues) . '.';
            }

            $stageCode = sprintf('stage-%02d', (int) $stage->order_index);
            $definitions[] = [
                'chunk_code' => "{$slug}--{$stageCode}",
                'topic_key' => $primaryTopic,
                'stage_code' => $stageCode,
                'title' => "{$crop->common_name} — {$stage->stage_name}",
                'content' => implode("\n", $lines),
                'intent_tags' => $this->buildStageIntentTags($stageTopics, $issues),
                'priority_weight' => 70,
                'source' => $stageSource,
                'source_section_ref' => "Giai đoạn {$stage->order_index}: {$stage->stage_name}",
                'structured_metrics' => null,
            ];
        }

        foreach ($definitions as $def) {
            /** @var ?KnowledgeSource $source */
            $source = $def['source'];
            $canVerify = $allowPromoteAudited
                && $crop->isPublicEligible()
                && $source instanceof KnowledgeSource
                && $source->verification_status === 'verified'
                && $source->passesProvenanceAudit();

            $targetStatus = $canVerify ? 'verified' : 'draft';
            $outcome = $this->upsertChunk([
                'chunk_code' => $def['chunk_code'],
                'crop_id' => $crop->id,
                'crop_slug' => $slug,
                'category_key' => $categoryKey,
                'topic_key' => $def['topic_key'],
                'stage_code' => $def['stage_code'],
                'region_scope' => $this->normalizeRegionScope((string) ($crop->regional_suitability ?: 'Nam Bộ')),
                'variety_scope' => null,
                'intent_tags' => $def['intent_tags'],
                'title' => $def['title'],
                'content' => $def['content'],
                'structured_metrics' => $def['structured_metrics'],
                'knowledge_source_id' => $source?->id,
                'source_section_ref' => $def['source_section_ref'],
                'priority_weight' => $def['priority_weight'],
                'verification_status' => $targetStatus,
                'created_by' => $actorId,
                'reviewed_by' => $canVerify ? $actorId : null,
                'reviewed_at' => $canVerify ? now() : null,
            ]);

            $stats[$outcome]++;
            if ($targetStatus === 'verified') {
                $stats['verified_count']++;
            } else {
                $stats['draft_count']++;
            }
        }

        return $stats;
    }

    /**
     * Upsert a chunk with exact content_hash deduplication & non-destructive versioning on verified edits.
     *
     * @param array<string, mixed> $attributes
     * @return 'created'|'updated'|'skipped_unchanged'
     */
    public function upsertChunk(array $attributes): string
    {
        $cropSlug = (string) $attributes['crop_slug'];
        $topicKey = (string) $attributes['topic_key'];
        $content = trim((string) $attributes['content']);
        $title = trim((string) $attributes['title']);
        $intentTags = is_array($attributes['intent_tags'] ?? null) ? $attributes['intent_tags'] : [];
        $varietyScope = isset($attributes['variety_scope']) ? (string) $attributes['variety_scope'] : null;

        if (! in_array($topicKey, AgronomyKnowledgeChunk::TOPIC_KEYS, true)) {
            $topicKey = 'growth_stages';
        }

        $validatedMetrics = null;
        if (is_array($attributes['structured_metrics'] ?? null) && count($attributes['structured_metrics']) > 0) {
            $validatedMetrics = AgronomyMetricValidator::validateMany($attributes['structured_metrics']);
        }

        $contentHash = AgronomyKnowledgeChunk::computeContentHash($cropSlug, $topicKey, $content);
        $searchTextAscii = AgronomyKnowledgeChunk::buildSearchTextAscii(
            $title,
            $content,
            $cropSlug,
            $topicKey,
            $varietyScope,
            $intentTags
        );

        $existing = AgronomyKnowledgeChunk::where('chunk_code', $attributes['chunk_code'])->first();

        $payload = [
            'crop_id' => $attributes['crop_id'] ?? null,
            'crop_slug' => $cropSlug,
            'category_key' => (string) ($attributes['category_key'] ?? 'other'),
            'topic_key' => $topicKey,
            'stage_code' => $attributes['stage_code'] ?? null,
            'region_scope' => mb_substr(trim((string) ($attributes['region_scope'] ?? 'Nam Bộ')), 0, 80),
            'variety_scope' => $varietyScope,
            'intent_tags' => $intentTags,
            'title' => $title,
            'content' => $content,
            'search_text_ascii' => $searchTextAscii,
            'structured_metrics' => $validatedMetrics,
            'knowledge_source_id' => $attributes['knowledge_source_id'] ?? null,
            'source_section_ref' => $attributes['source_section_ref'] ?? null,
            'content_hash' => $contentHash,
            'priority_weight' => (int) ($attributes['priority_weight'] ?? 50),
            'verification_status' => (string) ($attributes['verification_status'] ?? 'draft'),
            'is_active' => true,
            'reviewed_by' => $attributes['reviewed_by'] ?? null,
            'reviewed_at' => $attributes['reviewed_at'] ?? null,
        ];

        if (! $existing instanceof AgronomyKnowledgeChunk) {
            AgronomyKnowledgeChunk::create(array_merge($payload, [
                'chunk_code' => (string) $attributes['chunk_code'],
                'version' => 1,
                'created_by' => $attributes['created_by'] ?? null,
            ]));

            return 'created';
        }

        // Guard (GĐ8.8b): never overwrite or revive an archived or Admin-versioned chunk on seeder re-runs
        if (
            $existing->verification_status === 'archived'
            || $existing->archived_at !== null
            || $existing->childVersions()->exists()
        ) {
            return 'skipped_unchanged';
        }

        $sameContent = $existing->content_hash === $contentHash
            && $existing->knowledge_source_id === $payload['knowledge_source_id']
            && $existing->verification_status === $payload['verification_status']
            && $existing->structured_metrics == $payload['structured_metrics'];

        if ($sameContent) {
            return 'skipped_unchanged';
        }

        // If an already verified chunk gets modified without audited re-verification, preserve old verified version & create a draft child version
        if ($existing->verification_status === 'verified' && $payload['verification_status'] === 'draft') {
            $nextVersion = ((int) $existing->version) + 1;
            $draftCode = sprintf('%s--v%d', $existing->chunk_code, $nextVersion);
            AgronomyKnowledgeChunk::updateOrCreate(
                ['chunk_code' => $draftCode],
                array_merge($payload, [
                    'version' => $nextVersion,
                    'parent_chunk_id' => $existing->id,
                    'created_by' => $attributes['created_by'] ?? null,
                ])
            );

            return 'updated';
        }

        $existing->fill($payload);
        $existing->save();

        return 'updated';
    }

    /**
     * Select the most topic-appropriate KnowledgeSource for a chunk deterministically.
     * - Independent of MySQL InnoDB join scan order or seed insertion order.
     * - Excludes generic `plant-protection` / `pest-research` bulletins from all non-pest topics
     *   (including `harvest_postharvest` and `pruning_canopy_flowering`).
     *
     * @param Collection<int, KnowledgeSource> $sources
     */
    private function selectSourceForTopic(
        Collection $sources,
        string $slug,
        string $topicKey,
        ?CropGrowthStage $stage = null
    ): ?KnowledgeSource {
        if ($sources->isEmpty()) {
            return null;
        }

        $tierRanks = [
            'legal_decision' => 0,
            'research_institute' => 1,
            'extension_center' => 2,
            'university_reference' => 3,
        ];
        $slugLower = strtolower(trim($slug));

        // Deterministic sort completely independent of DB primary key / InnoDB scan order
        $orderedSources = $sources->sort(static function (KnowledgeSource $a, KnowledgeSource $b) use ($tierRanks, $slugLower): int {
            $codeA = strtolower((string) $a->code);
            $codeB = strtolower((string) $b->code);

            $matchesSlugA = ($slugLower !== '' && str_contains($codeA, $slugLower)) ? 0 : 1;
            $matchesSlugB = ($slugLower !== '' && str_contains($codeB, $slugLower)) ? 0 : 1;
            if ($matchesSlugA !== $matchesSlugB) {
                return $matchesSlugA <=> $matchesSlugB;
            }

            $isGenericPestA = (str_contains($codeA, 'plant-protection') || str_contains($codeA, 'pest-research')) ? 1 : 0;
            $isGenericPestB = (str_contains($codeB, 'plant-protection') || str_contains($codeB, 'pest-research')) ? 1 : 0;
            if ($isGenericPestA !== $isGenericPestB) {
                return $isGenericPestA <=> $isGenericPestB;
            }

            $tierA = $tierRanks[(string) $a->source_tier] ?? 4;
            $tierB = $tierRanks[(string) $b->source_tier] ?? 4;
            if ($tierA !== $tierB) {
                return $tierA <=> $tierB;
            }

            return strcmp($codeA, $codeB);
        })->values();

        $byCode = $orderedSources->keyBy('code');

        // Durian QĐ 362 is strictly for flower/fruit pruning and harvest
        if ($slug === 'sau-rieng') {
            if (in_array($topicKey, ['pruning_canopy_flowering', 'harvest_postharvest'], true) && $byCode->has('src-mard-durian-362')) {
                return $byCode->get('src-mard-durian-362');
            }
            if ($byCode->has('src-sofri-durian-116')) {
                return $byCode->get('src-sofri-durian-116');
            }
        }

        // Mango pest/disease chunks can cite SOFRI pest research; all other topics MUST cite QĐ 115 general mango
        if ($slug === 'xoai') {
            if (in_array($topicKey, ['pests_insects', 'diseases_pathology'], true) && $byCode->has('src-sofri-pest-research')) {
                return $byCode->get('src-sofri-pest-research');
            }
            if ($byCode->has('src-sofri-general-mango')) {
                return $byCode->get('src-sofri-general-mango');
            }
        }

        // For all 10 non-pest topics (including harvest_postharvest & pruning_canopy_flowering):
        // NEVER choose generic NAEC plant-protection / pest-research bulletins when a crop source exists.
        $nonPestTopics = [
            'overview_varieties',
            'soil_land_prep',
            'salinity_water_climate',
            'planting_density',
            'growth_stages',
            'pruning_canopy_flowering',
            'nutrition_fertilizer',
            'physiological_disorders',
            'harvest_postharvest',
            'standards_output_safety',
        ];
        if (in_array($topicKey, $nonPestTopics, true)) {
            $nonPlantProtection = $orderedSources->first(static function (KnowledgeSource $s): bool {
                $code = strtolower((string) $s->code);

                return ! str_contains($code, 'plant-protection') && ! str_contains($code, 'pest-research');
            });
            if ($nonPlantProtection instanceof KnowledgeSource) {
                return $nonPlantProtection;
            }
        }

        // For pest/disease topics, prefer dedicated pest/IPM source deterministically, else primary crop source
        if (in_array($topicKey, ['pests_insects', 'diseases_pathology'], true)) {
            $pestSource = $orderedSources->first(static function (KnowledgeSource $s): bool {
                $code = strtolower((string) $s->code);

                return str_contains($code, 'pest') || str_contains($code, 'plant-protection');
            });
            if ($pestSource instanceof KnowledgeSource) {
                return $pestSource;
            }
        }

        return $orderedSources->first();
    }

    /**
     * Classify a CropGrowthStage into 1+ of the 12 canonical topics.
     *
     * @param array<int, string> $tasks
     * @param array<int, string> $issues
     * @return array<int, string>
     */
    private function classifyStageTopics(CropGrowthStage $stage, array $tasks, array $issues): array
    {
        $blob = VietnamAgronomyLexicon::normalizeAscii(implode(' ', [
            (string) $stage->stage_name,
            (string) ($stage->description ?? ''),
            implode(' ', $tasks),
            implode(' ', $issues),
        ]));

        $topics = [];
        if (VietnamAgronomyLexicon::containsAnyAsciiKeyword($blob, ['thu hoach', 'sau thu hoach', 'rom ra', 'do chin', 'bao quan'])) {
            $topics[] = 'harvest_postharvest';
        }
        if (VietnamAgronomyLexicon::containsAnyAsciiKeyword($blob, ['tia canh', 'tao tan', 'ra hoa', 'tuyen trai', 'bao trai', 'chong den', 'phan hoa mam hoa'])) {
            $topics[] = 'pruning_canopy_flowering';
        }
        if (VietnamAgronomyLexicon::containsAnyAsciiKeyword($blob, ['awd', 'tuoi ngap kho', 'han man', 'do man', 'thoat nuoc', 'lam dong'])) {
            $topics[] = 'salinity_water_climate';
        }
        if (VietnamAgronomyLexicon::containsAnyAsciiKeyword($blob, ['san phang', 'lam dat', 'bon lot', 'dap mo', 'len liep'])) {
            $topics[] = 'soil_land_prep';
        }
        if (VietnamAgronomyLexicon::containsAnyAsciiKeyword($blob, ['bon phan', 'npk', 'n-p-k', 'canxi-bo', 'kali', 'huu co'])) {
            $topics[] = 'nutrition_fertilizer';
        }
        if (count($issues) > 0) {
            $topics[] = 'diseases_pathology';
        }
        if (count($topics) === 0) {
            $topics[] = 'growth_stages';
        }

        return array_values(array_unique($topics));
    }

    /**
     * @param array<int, string> $stageTopics
     * @param array<int, string> $issues
     * @return array<int, string>
     */
    private function buildStageIntentTags(array $stageTopics, array $issues): array
    {
        $tags = ['growth_stage'];
        foreach ($stageTopics as $topic) {
            match ($topic) {
                'soil_land_prep' => $tags[] = 'soil',
                'salinity_water_climate' => $tags[] = 'salinity_water',
                'harvest_postharvest', 'standards_output_safety' => $tags[] = 'harvest_output',
                'pests_insects', 'diseases_pathology' => $tags[] = 'pest_disease',
                default => null,
            };
        }
        if (count($issues) > 0) {
            $tags[] = 'pest_disease';
        }

        return array_values(array_unique($tags));
    }

    /**
     * Extract strictly grounded quantitative metrics ONLY when exact original numbers & units appear in the verified crop text.
     *
     * @return array<int, array<string, mixed>>|null
     */
    private function extractSafeMetricsFromCropText(
        string $slug,
        string $topicKey,
        string $text,
        ?KnowledgeSource $source
    ): ?array {
        if (! $source instanceof KnowledgeSource || $source->id === null) {
            return null;
        }

        $metrics = [];

        // Extract exact pH range when explicitly stated in the verified text (e.g. "pH đất thích hợp: 5,0 - 6,5")
        if ($topicKey === 'soil_land_prep' && preg_match('/pH[^0-9]{0,25}(\d+(?:[.,]\d+)?)\s*(?:-|–|đến)\s*(\d+(?:[.,]\d+)?)/iu', $text, $m)) {
            $min = (float) str_replace(',', '.', $m[1]);
            $max = (float) str_replace(',', '.', $m[2]);
            if ($min >= 3.0 && $max <= 9.0 && $min <= $max) {
                $metrics[] = [
                    'metric_key' => 'soil_ph_optimal',
                    'value_min' => $min,
                    'value_max' => $max,
                    'unit' => 'pH',
                    'variety_scope' => $slug,
                    'growth_stage_scope' => 'Toàn chu kỳ canh tác',
                    'region_scope' => 'Nam Bộ',
                    'knowledge_source_id' => $source->id,
                    'source_section_ref' => 'Yêu cầu thổ nhưỡng hồ sơ MEKAGREEN',
                ];
            }
        }

        return count($metrics) > 0 ? AgronomyMetricValidator::validateMany($metrics) : null;
    }

    private function normalizeRegionScope(string $raw): string
    {
        $clean = trim($raw);
        if ($clean === '') {
            return 'Nam Bộ';
        }
        if (mb_strlen($clean) <= 75) {
            return $clean;
        }
        $ascii = VietnamAgronomyLexicon::normalizeAscii($clean);
        $hasDbscl = str_contains($ascii, 'dbscl') || str_contains($ascii, 'dong bang song cuu long');
        $hasDnb = str_contains($ascii, 'dong nam bo');
        if ($hasDbscl && $hasDnb) {
            return 'ĐBSCL & Đông Nam Bộ';
        }
        if ($hasDbscl) {
            return 'Đồng bằng sông Cửu Long';
        }
        if ($hasDnb) {
            return 'Đông Nam Bộ';
        }

        return mb_substr($clean, 0, 75);
    }
}
