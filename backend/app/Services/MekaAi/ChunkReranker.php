<?php

declare(strict_types=1);

namespace App\Services\MekaAi;

use App\Models\AgronomyKnowledgeChunk;

/**
 * Multi-Signal Chunk Reranker for MEKAGREEN Structured Chunk RAG V2.
 *
 * Scores candidate chunks across:
 * 1. Exact crop entity / regional applicability match
 * 2. 12-topic alignment & intent tag overlap
 * 3. Lexical query tokens + 4-layer VietnamAgronomyLexicon expanded tokens
 * 4. Optional MySQL FULLTEXT relevance score
 * 5. Source authority tier & structured quantitative metrics boost
 * 6. Mandatory Slot-A classification for safety/hazard & direct intent chunks
 */
class ChunkReranker
{
    private const SOURCE_TIER_BONUS = [
        'legal_decision' => 6.0,
        'research_institute' => 4.0,
        'extension_center' => 2.0,
        'university_reference' => 2.0,
    ];

    /**
     * Rank normalized chunk arrays descending by relevance score and mark Slot-A mandatory candidates.
     *
     * @param array<int, array<string, mixed>> $candidates
     * @param array<int, string> $queryTokens
     * @param array<string, mixed> $lexiconAnalysis
     * @return array<int, array<string, mixed>>
     */
    public static function rank(
        array $candidates,
        ?string $resolvedCropSlug,
        array $queryTokens,
        array $lexiconAnalysis
    ): array {
        $intents = is_array($lexiconAnalysis['intents'] ?? null) ? $lexiconAnalysis['intents'] : [];
        $topicWeights = is_array($lexiconAnalysis['topicWeights'] ?? null) ? $lexiconAnalysis['topicWeights'] : [];
        $expandedTokens = is_array($lexiconAnalysis['expandedTokens'] ?? null) ? $lexiconAnalysis['expandedTokens'] : [];
        $isSalinity = (bool) ($lexiconAnalysis['isSalinityQuery'] ?? false);
        $isAcidSulfate = (bool) ($lexiconAnalysis['isAcidSulfateQuery'] ?? false);
        $isOrdinaryAcid = (bool) ($lexiconAnalysis['isOrdinaryAcidSoilQuery'] ?? false);
        $isFloodOrRain = (bool) ($lexiconAnalysis['isFloodOrRainQuery'] ?? false);
        $isQuant = (bool) ($lexiconAnalysis['isQuantitativeQuery'] ?? false);

        $scored = [];

        foreach ($candidates as $cand) {
            // Defense-in-depth governance guard: reject non-verified, inactive, or archived candidates
            if (
                (isset($cand['verification_status']) && (string) $cand['verification_status'] !== 'verified')
                || (array_key_exists('is_active', $cand) && ! (bool) $cand['is_active'])
                || ! empty($cand['archived_at'])
            ) {
                continue;
            }

            $chunkCropSlug = (string) ($cand['crop_slug'] ?? '');
            $chunkTopic = (string) ($cand['topic_key'] ?? '');
            $chunkCode = (string) ($cand['chunk_code'] ?? '');
            $searchAscii = (string) ($cand['search_text_ascii'] ?? '');
            $intentTags = is_array($cand['intent_tags'] ?? null) ? $cand['intent_tags'] : [];
            $metrics = is_array($cand['structured_metrics'] ?? null) ? $cand['structured_metrics'] : [];
            $sourceTier = (string) ($cand['source_tier'] ?? 'research_institute');
            $priorityWeight = (int) ($cand['priority_weight'] ?? 50);
            $fulltextScore = (float) ($cand['fulltext_score'] ?? 0.0);

            $score = 0.0;
            $isMandatory = false;

            // 1. Entity / Regional relevance (GĐ8.2.2 MUST FIX 3: dynamic topic/intent matching — zero hardcoded chunk_codes)
            if ($resolvedCropSlug !== null && $chunkCropSlug === $resolvedCropSlug) {
                $score += 36.0;
            } elseif ($chunkCropSlug === AgronomyKnowledgeChunk::REGIONAL_CROP_SLUG) {
                $titleAscii = AgronomyKnowledgeChunk::normalizeAscii((string) ($cand['title'] ?? ''));

                $isRegionalSalinityChunk = $chunkTopic === 'salinity_water_climate'
                    || (in_array('salinity_water', $intentTags, true) && str_contains($titleAscii, 'man'));

                $isRegionalOrdinaryAcidChunk = $chunkTopic === 'soil_land_prep'
                    && (
                        str_contains($titleAscii, 'dat chua')
                        || str_contains($titleAscii, 'bon voi')
                        || str_contains($titleAscii, 'nang ph')
                    );

                $isRegionalFloodAcidSulfateChunk = $chunkTopic === 'soil_land_prep'
                    && ! $isRegionalOrdinaryAcidChunk
                    && (
                        str_contains($titleAscii, 'phen')
                        || str_contains($titleAscii, 'ngap')
                        || str_contains($titleAscii, 'pyrit')
                        || str_contains($searchAscii, 'rua phen')
                    );

                if ($isSalinity && $isRegionalSalinityChunk) {
                    $score += 48.0;
                    $isMandatory = true;
                } elseif (($isAcidSulfate || $isFloodOrRain) && $isRegionalFloodAcidSulfateChunk) {
                    $score += 44.0;
                    $isMandatory = true;
                } elseif ($isOrdinaryAcid && $isRegionalOrdinaryAcidChunk) {
                    $score += 42.0;
                    $isMandatory = true;
                } elseif (
                    ! $isRegionalSalinityChunk
                    && ! $isRegionalFloodAcidSulfateChunk
                    && ! $isRegionalOrdinaryAcidChunk
                    && (isset($topicWeights[$chunkTopic]) || count(array_intersect($intents, $intentTags)) > 0)
                ) {
                    // Dynamic support for future Admin-created verified regional topic chunks
                    $score += 38.0;
                } else {
                    // Regional chunk not relevant to this query -> exclude
                    continue;
                }
            }

            // 2. 12-Topic alignment
            if (isset($topicWeights[$chunkTopic])) {
                $score += 24.0 * (float) $topicWeights[$chunkTopic];
            }

            // 3. Intent tag overlap
            $intentMatches = array_intersect($intents, $intentTags);
            if (count($intentMatches) > 0) {
                $score += count($intentMatches) * 8.0;
            }

            // 4. Direct lexical query token overlap
            foreach ($queryTokens as $tok) {
                if ($tok !== '' && str_contains($searchAscii, $tok)) {
                    $score += str_contains($tok, ' ') ? 6.0 : 2.5;
                }
            }

            // 5. 4-Layer Lexicon expanded token overlap
            foreach ($expandedTokens as $exp) {
                $tok = (string) ($exp['token'] ?? '');
                $weight = (float) ($exp['weight'] ?? 0.5);
                if ($tok !== '' && str_contains($searchAscii, $tok)) {
                    $score += (str_contains($tok, ' ') ? 5.0 : 2.5) * $weight;
                }
            }

            // 6. MySQL FULLTEXT relevance boost (bounded so it complements structured signals)
            if ($fulltextScore > 0.0) {
                $score += min(18.0, $fulltextScore * 3.0);
            }

            // 7. Source authority tier, priority weight, and quantitative metrics boost
            $score += self::SOURCE_TIER_BONUS[$sourceTier] ?? 2.0;
            $score += ($priorityWeight / 20.0);
            if ($isQuant && count($metrics) > 0) {
                $score += 8.0;
            }

            // 8. Exclude off-topic pest/disease chunks on pure salinity/soil queries (prevents off-topic source leaks!)
            $isPureSalinityOrSoil = ($isSalinity || in_array('soil', $intents, true))
                && ! in_array('pest_disease', $intents, true)
                && ! isset($topicWeights['pests_insects'])
                && ! isset($topicWeights['diseases_pathology']);
            $sourceCode = strtolower((string) ($cand['source']['id'] ?? ''));
            if ($isPureSalinityOrSoil) {
                if (str_contains($sourceCode, 'plant-protection') || str_contains($sourceCode, 'pest-research')) {
                    continue;
                }
                if (in_array($chunkTopic, ['pests_insects', 'diseases_pathology'], true)) {
                    $score -= 40.0;
                }
            }

            // 9. Exclude Durian pruning-only QĐ 362 on pure salinity queries
            if (
                $resolvedCropSlug === 'sau-rieng'
                && $isSalinity
                && ! isset($topicWeights['pruning_canopy_flowering'])
                && ! in_array('harvest_output', $intents, true)
                && $sourceCode === 'src-mard-durian-362'
            ) {
                continue;
            }

            // 10. Mark crop-level mandatory chunks for Slot A
            if ($resolvedCropSlug !== null && $chunkCropSlug === $resolvedCropSlug) {
                if ($isSalinity && $chunkTopic === 'salinity_water_climate') {
                    $isMandatory = true;
                }
                if (in_array('soil', $intents, true) && $chunkTopic === 'soil_land_prep') {
                    $isMandatory = true;
                }
                if (isset($topicWeights[$chunkTopic]) && $topicWeights[$chunkTopic] >= 1.0 && $score >= 55.0) {
                    $isMandatory = true;
                }
            }

            $cand['rerank_score'] = round($score, 2);
            $cand['is_mandatory'] = $isMandatory;
            $scored[] = $cand;
        }

        usort($scored, static function (array $a, array $b): int {
            if ($b['rerank_score'] !== $a['rerank_score']) {
                return $b['rerank_score'] <=> $a['rerank_score'];
            }

            return strcmp((string) ($a['chunk_code'] ?? ''), (string) ($b['chunk_code'] ?? ''));
        });

        // Drop strongly penalized off-topic chunks (score <= 15) when higher-scoring chunks exist
        if (count($scored) > 0 && $scored[0]['rerank_score'] >= 40.0) {
            $filtered = array_values(array_filter(
                $scored,
                static fn (array $c): bool => (float) $c['rerank_score'] > 20.0
            ));
            if (count($filtered) > 0) {
                return $filtered;
            }
        }

        return $scored;
    }
}
