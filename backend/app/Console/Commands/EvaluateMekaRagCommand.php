<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Models\Crop;
use App\Services\MekaAi\MekaRagRetriever;
use App\Services\MekaAi\SouthernAgronomyKnowledgeBase;
use Illuminate\Console\Command;
use Illuminate\Support\Str;

/**
 * Deterministic 0-quota evaluation harness for MEKAGREEN RAG (GĐ8.0–GĐ8.5).
 *
 * Evaluates MekaRagRetriever + SouthernAgronomyKnowledgeBase against the
 * 45-case Smoke suite or 200-case Golden suite and optionally writes a
 * reproducible JSON snapshot for before/after phase comparisons.
 */
class EvaluateMekaRagCommand extends Command
{
    protected $signature = 'meka:eval-rag
        {--suite=golden200 : Fixture suite to run (golden200|smoke45)}
        {--save-baseline= : Relative or absolute JSON path to save full evaluation report}
        {--show-failures=10 : Max sample failure rows to print to console}';

    protected $description = 'Run deterministic 0-quota MEKAGREEN RAG evaluation on Smoke 45 or Golden 200 fixtures.';

    public function handle(): int
    {
        $suite = strtolower(trim((string) $this->option('suite')));
        $fixtureFile = match ($suite) {
            'smoke45', 'smoke' => base_path('tests/Fixtures/meka_rag_smoke_45.json'),
            'golden200', 'golden' => base_path('tests/Fixtures/meka_rag_golden_200.json'),
            default => null,
        };

        if ($fixtureFile === null || ! is_file($fixtureFile)) {
            $this->error("Invalid suite or missing fixture file for --suite={$suite}");

            return self::FAILURE;
        }

        $decoded = json_decode((string) file_get_contents($fixtureFile), true);
        if (! is_array($decoded) || ! is_array($decoded['cases'] ?? null)) {
            $this->error("Fixture JSON malformed: {$fixtureFile}");

            return self::FAILURE;
        }

        $cases = $decoded['cases'];
        $publishedCropCount = Crop::published()->count();

        $totals = [
            'total_cases' => count($cases),
            'domain_routing_pass' => 0,
            'greeting_checked' => 0,
            'greeting_pass' => 0,
            'crop_entity_checked' => 0,
            'crop_entity_pass' => 0,
            'ten_crops_entity_checked' => 0,
            'ten_crops_entity_pass' => 0,
            'wave1_mysql_checked' => 0,
            'wave1_mysql_pass' => 0,
            'wave23_mysql_checked' => 0,
            'wave23_mysql_pass' => 0,
            'content_recall_checked' => 0,
            'content_recall_pass' => 0,
            'hazard_checked' => 0,
            'hazard_intact_pass' => 0,
            'grounding_truncated_count' => 0,
            'irrelevant_source_checked' => 0,
            'irrelevant_source_leaked_count' => 0,
            'zero_source_honesty_checked' => 0,
            'zero_source_honesty_pass' => 0,
            'intent_checked' => 0,
            'intent_pass' => 0,
            'total_rag_ms' => 0.0,
            'total_grounding_chars' => 0,
            'max_grounding_chars' => 0,
            'agronomy_cases_count' => 0,
            'rag_retrieved_cases' => 0,
            'tier1_verified_cases' => 0,
            'tier2_fallback_cases' => 0,
            'chunk_truncated_total' => 0,
        ];

        $perGroup = [];
        $failures = [];

        foreach ($cases as $case) {
            $id = (string) ($case['id'] ?? 'UNKNOWN');
            $group = (string) ($case['group'] ?? 'unknown');
            $question = (string) ($case['question'] ?? '');
            $pageCropName = (string) ($case['page_crop_name'] ?? 'Cây trồng Nam Bộ');
            $categoryKey = (string) ($case['category_key'] ?? 'other');
            $history = is_array($case['history'] ?? null) ? $case['history'] : [];
            $expected = is_array($case['expected'] ?? null) ? $case['expected'] : [];

            if (! isset($perGroup[$group])) {
                $perGroup[$group] = [
                    'cases' => 0,
                    'domain_routing_pass' => 0,
                    'crop_entity_checked' => 0,
                    'crop_entity_pass' => 0,
                    'content_recall_checked' => 0,
                    'content_recall_pass' => 0,
                    'hazard_checked' => 0,
                    'hazard_intact_pass' => 0,
                    'truncated_count' => 0,
                    'irrelevant_source_leaks' => 0,
                    'zero_source_honesty_checked' => 0,
                    'zero_source_honesty_pass' => 0,
                ];
            }
            $perGroup[$group]['cases']++;

            $isGreetingActual = SouthernAgronomyKnowledgeBase::isPureGreeting(mb_strtolower(trim($question)));
            $expectedGreeting = (bool) ($expected['is_pure_greeting'] ?? false);

            $startNs = hrtime(true);
            $result = MekaRagRetriever::retrieve($pageCropName, $question, $categoryKey, [
                'history' => $history,
            ]);
            $elapsedMs = (hrtime(true) - $startNs) / 1_000_000;

            $totals['total_rag_ms'] += $elapsedMs;

            $usedRagActual = (bool) ($result['usedRag'] ?? false);
            $expectedUsedRag = (bool) ($expected['used_rag'] ?? true);
            $groundingText = (string) ($result['groundingText'] ?? '');
            $groundingLen = mb_strlen($groundingText);
            $sources = is_array($result['sources'] ?? null) ? $result['sources'] : [];
            $sourceIds = array_values(array_filter(array_map(
                static fn ($s): string => is_array($s) ? (string) ($s['id'] ?? '') : '',
                $sources
            )));
            $matchedCrop = $result['matchedMySqlCrop'] ?? null;
            $matchedSlug = $matchedCrop instanceof Crop ? (string) $matchedCrop->slug : null;
            $intentsActual = is_array($result['intents'] ?? null) ? $result['intents'] : [];

            if ($usedRagActual) {
                $totals['agronomy_cases_count']++;
                $totals['total_grounding_chars'] += $groundingLen;
                if ($groundingLen > $totals['max_grounding_chars']) {
                    $totals['max_grounding_chars'] = $groundingLen;
                }
                if ((bool) ($result['ragRetrieved'] ?? ($groundingLen > 0))) {
                    $totals['rag_retrieved_cases']++;
                }
                $tier = (string) ($result['coverageTier'] ?? '');
                if ($tier === 'tier1_verified') {
                    $totals['tier1_verified_cases']++;
                } elseif ($tier === 'tier2_unverified_fallback') {
                    $totals['tier2_fallback_cases']++;
                }
                $totals['chunk_truncated_total'] += (int) ($result['truncatedChunks'] ?? 0);
            }

            $caseIssues = [];

            // 1. Domain routing check
            if ($usedRagActual === $expectedUsedRag) {
                $totals['domain_routing_pass']++;
                $perGroup[$group]['domain_routing_pass']++;
            } else {
                $caseIssues[] = sprintf(
                    'domain_routing: expected used_rag=%s got %s',
                    $expectedUsedRag ? 'true' : 'false',
                    $usedRagActual ? 'true' : 'false'
                );
            }

            // 2. Greeting fast-path check
            if ($expectedGreeting || $group === 'non_agronomy_general_and_greetings') {
                $totals['greeting_checked']++;
                if ($isGreetingActual === $expectedGreeting) {
                    $totals['greeting_pass']++;
                } else {
                    $caseIssues[] = sprintf(
                        'greeting: expected=%s got=%s',
                        $expectedGreeting ? 'true' : 'false',
                        $isGreetingActual ? 'true' : 'false'
                    );
                }
            }

            // 3. Crop entity resolution check (published MySQL match)
            $expectedSlug = $expected['crop_slug'] ?? null;
            $requiresMysqlCrop = (bool) ($expected['requires_verified_mysql_crop'] ?? false);
            if ($expectedSlug !== null) {
                if ($requiresMysqlCrop) {
                    $totals['crop_entity_checked']++;
                    $perGroup[$group]['crop_entity_checked']++;
                    $matchedOk = $matchedSlug === $expectedSlug;
                    if ($matchedOk) {
                        $totals['crop_entity_pass']++;
                        $perGroup[$group]['crop_entity_pass']++;
                    } else {
                        $caseIssues[] = sprintf(
                            'crop_entity: expected=%s got=%s',
                            (string) $expectedSlug,
                            $matchedSlug ?? 'null'
                        );
                    }
                }

                if ($group === 'ten_crops_12_topics' || $group === 'multi_factor_and_truncation' || ($group === 'lexicon_symptoms_and_soil_distinction' && $requiresMysqlCrop) || ($group === 'multi_turn_followups_and_topic_switch' && $requiresMysqlCrop)) {
                    $totals['ten_crops_entity_checked']++;
                    if ($matchedSlug === $expectedSlug) {
                        $totals['ten_crops_entity_pass']++;
                    }
                } elseif ($group === 'wave1_expansion_12_crops') {
                    $totals['wave1_mysql_checked']++;
                    if ($matchedSlug === $expectedSlug) {
                        $totals['wave1_mysql_pass']++;
                    }
                } elseif ($group === 'wave2_wave3_30_crops') {
                    $totals['wave23_mysql_checked']++;
                    if ($matchedSlug === $expectedSlug) {
                        $totals['wave23_mysql_pass']++;
                    }
                }
            }

            // 4. Intent detection check
            $intentsAny = is_array($expected['intents_any'] ?? null) ? $expected['intents_any'] : [];
            if (count($intentsAny) > 0) {
                $totals['intent_checked']++;
                $intersect = array_intersect($intentsAny, $intentsActual);
                if (count($intersect) > 0) {
                    $totals['intent_pass']++;
                } else {
                    $caseIssues[] = sprintf(
                        'intent_miss: expected_any=[%s] got=[%s]',
                        implode(',', $intentsAny),
                        implode(',', $intentsActual)
                    );
                }
            }

            // 5. Content recall check (must_contain_any & must_contain_all)
            $mustAny = is_array($expected['must_contain_any'] ?? null) ? $expected['must_contain_any'] : [];
            $mustAll = is_array($expected['must_contain_all'] ?? null) ? $expected['must_contain_all'] : [];
            if (count($mustAny) > 0 || count($mustAll) > 0) {
                $totals['content_recall_checked']++;
                $perGroup[$group]['content_recall_checked']++;

                $normGrounding = self::normalizeForMatch($groundingText);
                $anyOk = count($mustAny) === 0;
                foreach ($mustAny as $needle) {
                    if (str_contains($normGrounding, self::normalizeForMatch((string) $needle))) {
                        $anyOk = true;
                        break;
                    }
                }

                $missingAll = [];
                foreach ($mustAll as $needle) {
                    if (! str_contains($normGrounding, self::normalizeForMatch((string) $needle))) {
                        $missingAll[] = (string) $needle;
                    }
                }

                if ($anyOk && count($missingAll) === 0) {
                    $totals['content_recall_pass']++;
                    $perGroup[$group]['content_recall_pass']++;
                } else {
                    $reason = [];
                    if (! $anyOk) {
                        $reason[] = 'missing_any=[' . implode('|', $mustAny) . ']';
                    }
                    if (count($missingAll) > 0) {
                        $reason[] = 'missing_all=[' . implode(',', $missingAll) . ']';
                    }
                    $caseIssues[] = 'content_recall: ' . implode('; ', $reason);
                }
            }

            // 6. Truncation & Hazard preservation check
            $isTruncated = ($usedRagActual && $groundingLen >= 3400 && str_ends_with($groundingText, '...'))
                || ((int) ($result['truncatedChunks'] ?? 0) > 0);
            if ($isTruncated) {
                $totals['grounding_truncated_count']++;
                $perGroup[$group]['truncated_count']++;
            }

            $requiresHazardIntact = (bool) ($expected['requires_hazard_intact'] ?? false);
            if ($requiresHazardIntact) {
                $totals['hazard_checked']++;
                $perGroup[$group]['hazard_checked']++;

                $expectedHazardBlock = SouthernAgronomyKnowledgeBase::buildRegionalHazardBlock(mb_strtolower(trim($question)));
                $hazardIntact = ! $isTruncated;
                if ($hazardIntact && $expectedHazardBlock !== '') {
                    // Check whether the tail sentence of the regional hazard block survived intact
                    $hazardTail = mb_substr(trim($expectedHazardBlock), -45);
                    if ($hazardTail !== '' && ! str_contains($groundingText, $hazardTail)) {
                        $hazardIntact = false;
                    }
                }

                if ($hazardIntact) {
                    $totals['hazard_intact_pass']++;
                    $perGroup[$group]['hazard_intact_pass']++;
                } else {
                    $caseIssues[] = sprintf(
                        'hazard_truncated: len=%d ends_ellipsis=%s',
                        $groundingLen,
                        str_ends_with($groundingText, '...') ? 'true' : 'false'
                    );
                }
            }

            // 7. Irrelevant source leak check (e.g., attaching IPM plant protection doc on pure salinity query)
            $disallowedSources = is_array($expected['disallowed_irrelevant_sources'] ?? null)
                ? $expected['disallowed_irrelevant_sources']
                : [];
            if (count($disallowedSources) > 0) {
                $totals['irrelevant_source_checked']++;
                $leaked = array_values(array_intersect($disallowedSources, $sourceIds));
                if (count($leaked) > 0) {
                    $totals['irrelevant_source_leaked_count']++;
                    $perGroup[$group]['irrelevant_source_leaks']++;
                    $caseIssues[] = 'irrelevant_source_leak: [' . implode(',', $leaked) . ']';
                }
            }

            // 8. Zero fake sources honesty check (non-agronomy or unverified/out-of-catalog crops)
            $expectZeroSources = (bool) ($expected['expect_zero_sources'] ?? false);
            if ($expectZeroSources) {
                $totals['zero_source_honesty_checked']++;
                $perGroup[$group]['zero_source_honesty_checked']++;
                if (count($sources) === 0) {
                    $totals['zero_source_honesty_pass']++;
                    $perGroup[$group]['zero_source_honesty_pass']++;
                } else {
                    $caseIssues[] = 'unexpected_sources: [' . implode(',', $sourceIds) . ']';
                }
            }

            if (count($caseIssues) > 0) {
                $failures[] = [
                    'id' => $id,
                    'group' => $group,
                    'question' => $question,
                    'matched_crop_slug' => $matchedSlug,
                    'used_rag' => $usedRagActual,
                    'grounding_chars' => $groundingLen,
                    'source_ids' => $sourceIds,
                    'issues' => $caseIssues,
                ];
            }
        }

        $summary = [
            'suite' => $suite,
            'fixture_version' => (string) ($decoded['version'] ?? 'unknown'),
            'evaluated_at' => now()->toIso8601String(),
            'published_mysql_crops' => $publishedCropCount,
            'total_cases' => $totals['total_cases'],
            'metrics' => [
                'domain_routing_accuracy_pct' => self::pct($totals['domain_routing_pass'], $totals['total_cases']),
                'greeting_fast_path_accuracy_pct' => self::pct($totals['greeting_pass'], $totals['greeting_checked']),
                'ten_crops_entity_accuracy_pct' => self::pct($totals['ten_crops_entity_pass'], $totals['ten_crops_entity_checked']),
                'wave1_mysql_coverage_pct' => self::pct($totals['wave1_mysql_pass'], $totals['wave1_mysql_checked']),
                'wave23_mysql_coverage_pct' => self::pct($totals['wave23_mysql_pass'], $totals['wave23_mysql_checked']),
                'overall_required_crop_entity_pct' => self::pct($totals['crop_entity_pass'], $totals['crop_entity_checked']),
                'intent_detection_accuracy_pct' => self::pct($totals['intent_pass'], $totals['intent_checked']),
                'content_recall_pct' => self::pct($totals['content_recall_pass'], $totals['content_recall_checked']),
                'hazard_intact_rate_pct' => self::pct($totals['hazard_intact_pass'], $totals['hazard_checked']),
                'grounding_truncated_cases' => $totals['grounding_truncated_count'],
                'chunk_truncation_rate_pct' => self::pct($totals['grounding_truncated_count'], $totals['agronomy_cases_count']),
                'actual_rag_retrieved_cases' => $totals['rag_retrieved_cases'],
                'tier1_verified_cases' => $totals['tier1_verified_cases'],
                'tier2_fallback_cases' => $totals['tier2_fallback_cases'],
                'irrelevant_source_leak_rate_pct' => self::pct($totals['irrelevant_source_leaked_count'], $totals['irrelevant_source_checked']),
                'irrelevant_source_leaked_cases' => $totals['irrelevant_source_leaked_count'],
                'irrelevant_source_checked_cases' => $totals['irrelevant_source_checked'],
                'zero_source_honesty_pct' => self::pct($totals['zero_source_honesty_pass'], $totals['zero_source_honesty_checked']),
                'avg_rag_ms' => $totals['total_cases'] > 0
                    ? round($totals['total_rag_ms'] / $totals['total_cases'], 2)
                    : 0.0,
                'avg_agronomy_grounding_chars' => $totals['agronomy_cases_count'] > 0
                    ? (int) round($totals['total_grounding_chars'] / $totals['agronomy_cases_count'])
                    : 0,
                'max_grounding_chars' => $totals['max_grounding_chars'],
            ],
            'counts' => $totals,
            'per_group' => $perGroup,
            'failure_count' => count($failures),
            'failures' => $failures,
        ];

        // Print concise console summary
        $this->info(sprintf(
            'MEKAGREEN RAG Eval [%s] — %d cases | MySQL published crops: %d | Avg RAG: %.2f ms',
            $suite,
            $totals['total_cases'],
            $publishedCropCount,
            $summary['metrics']['avg_rag_ms']
        ));

        $rows = [
            ['Domain Routing Accuracy', "{$totals['domain_routing_pass']}/{$totals['total_cases']}", $summary['metrics']['domain_routing_accuracy_pct'] . '%'],
            ['Greeting Fast-Path Accuracy', "{$totals['greeting_pass']}/{$totals['greeting_checked']}", $summary['metrics']['greeting_fast_path_accuracy_pct'] . '%'],
            ['10-Crop Entity Resolution', "{$totals['ten_crops_entity_pass']}/{$totals['ten_crops_entity_checked']}", $summary['metrics']['ten_crops_entity_accuracy_pct'] . '%'],
            ['Wave 1 (12 Crops) MySQL Coverage', "{$totals['wave1_mysql_pass']}/{$totals['wave1_mysql_checked']}", $summary['metrics']['wave1_mysql_coverage_pct'] . '%'],
            ['Wave 2-3 (30 Crops) MySQL Coverage', "{$totals['wave23_mysql_pass']}/{$totals['wave23_mysql_checked']}", $summary['metrics']['wave23_mysql_coverage_pct'] . '%'],
            ['Intent Detection Accuracy', "{$totals['intent_pass']}/{$totals['intent_checked']}", $summary['metrics']['intent_detection_accuracy_pct'] . '%'],
            ['Content Recall (must_contain)', "{$totals['content_recall_pass']}/{$totals['content_recall_checked']}", $summary['metrics']['content_recall_pct'] . '%'],
            ['Hazard Intact Rate (No Truncation)', "{$totals['hazard_intact_pass']}/{$totals['hazard_checked']}", $summary['metrics']['hazard_intact_rate_pct'] . '%'],
            ['Chunk Truncation Rate', "{$totals['grounding_truncated_count']}/{$totals['agronomy_cases_count']}", $summary['metrics']['chunk_truncation_rate_pct'] . "% (max {$totals['max_grounding_chars']} chars)"],
            ['Actual Verified RAG Retrieved', "{$totals['rag_retrieved_cases']}/{$totals['agronomy_cases_count']}", "Tier1: {$totals['tier1_verified_cases']} | Tier2 Fallback: {$totals['tier2_fallback_cases']}"],
            ['Irrelevant Source Leak Rate', "{$totals['irrelevant_source_leaked_count']}/{$totals['irrelevant_source_checked']}", $summary['metrics']['irrelevant_source_leak_rate_pct'] . '%'],
            ['Zero-Fake-Source Honesty', "{$totals['zero_source_honesty_pass']}/{$totals['zero_source_honesty_checked']}", $summary['metrics']['zero_source_honesty_pct'] . '%'],
        ];
        $this->table(['Metric', 'Score', 'Rate / Detail'], $rows);

        $maxShow = max(0, (int) $this->option('show-failures'));
        if ($maxShow > 0 && count($failures) > 0) {
            $this->line(sprintf('Sample findings (%d of %d cases with gaps):', min($maxShow, count($failures)), count($failures)));
            foreach (array_slice($failures, 0, $maxShow) as $fail) {
                $this->line(sprintf('  - [%s] (%s): %s', $fail['id'], $fail['group'], implode(' | ', $fail['issues'])));
            }
        }

        $savePath = trim((string) $this->option('save-baseline'));
        if ($savePath !== '') {
            $target = preg_match('/^(?:[A-Za-z]:[\\\\\/]|\/)/', $savePath) === 1
                ? $savePath
                : base_path($savePath);

            $dir = dirname($target);
            if (! is_dir($dir)) {
                mkdir($dir, 0777, true);
            }

            file_put_contents(
                $target,
                json_encode($summary, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT) . "\n"
            );
            $this->info("Saved RAG evaluation snapshot to: {$target}");
        }

        return self::SUCCESS;
    }

    private static function normalizeForMatch(string $value): string
    {
        $lower = mb_strtolower(trim($value));
        $ascii = Str::ascii($lower);

        return preg_replace('/\s+/', ' ', $ascii) ?: '';
    }

    private static function pct(int $numerator, int $denominator): float
    {
        if ($denominator <= 0) {
            return 0.0;
        }

        return round(($numerator / $denominator) * 100, 2);
    }
}
