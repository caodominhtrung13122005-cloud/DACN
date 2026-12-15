<?php

declare(strict_types=1);

namespace App\Services\MekaAi;

/**
 * Elastic Token-Aware Context Assembler (Master Plan V2).
 *
 * Eliminates the legacy MAX_TOTAL_CHARS = 3400 mid-sentence truncation bug by:
 * - Allocating an elastic 1,800-token Vietnamese budget (~6,480 chars) across 3 priority slots:
 *   * Slot A (Mandatory Intent & Hazard Chunks): floor 750, ceiling 1,100 tokens.
 *   * Slot B (Personal Farm / Buyer / Workspace Context): up to 350 tokens (unused budget spills over to Slot C).
 *   * Slot C (Supporting Crop / Stage / Lexicon Chunks): receives all remaining budget.
 * - Enforcing the Atomic Chunk Invariant: NEVER truncates a chunk mid-text (0% Chunk Truncation Rate).
 * - Assigning explicit evidence handles [E1]..[Ek] for Claim-level Citation verification.
 */
class ElasticContextAssembler
{
    public const TOTAL_BUDGET_TOKENS = 1800;
    public const SLOT_A_CEILING_TOKENS = 1100;
    public const SLOT_B_MAX_TOKENS = 350;
    public const MAX_EVIDENCE_CHUNKS = 8;

    private const CHARS_PER_VIETNAMESE_TOKEN = 3.6;

    /**
     * Assemble ranked atomic chunks into an [E1..Ek] grounded context block with dynamic spillover.
     *
     * @param array<int, array<string, mixed>> $rankedChunks
     * @param array<int, string> $lexiconNotes
     * @return array{
     *   groundingText: string,
     *   evidenceItems: array<int, array<string, mixed>>,
     *   sources: array<int, array<string, string>>,
     *   chunkCount: int,
     *   truncatedChunks: int,
     *   budgetReport: array{
     *     totalBudgetTokens: int,
     *     slotATokens: int,
     *     slotBTokens: int,
     *     slotCTokens: int,
     *     notesTokens: int,
     *     usedTokens: int,
     *     remainingTokens: int,
     *     slotBSpilloverTokens: int,
     *     skippedOversizeChunks: int,
     *     truncatedChunks: int
     *   }
     * }
     */
    public static function assemble(
        array $rankedChunks,
        string $resolvedCropLabel = '',
        string $personalContextText = '',
        array $lexiconNotes = [],
        int $totalBudgetTokens = self::TOTAL_BUDGET_TOKENS
    ): array {
        $slotBTokens = $personalContextText !== ''
            ? min(self::SLOT_B_MAX_TOKENS, self::estimateTokens($personalContextText))
            : 0;
        $slotBSpillover = self::SLOT_B_MAX_TOKENS - $slotBTokens;

        $notesBlock = '';
        $notesTokens = 0;
        if (count($lexiconNotes) > 0) {
            $notesLines = ['Lưu ý chuyên môn nông học (phân biệt triệu chứng / thổ nhưỡng):'];
            foreach ($lexiconNotes as $note) {
                $notesLines[] = '- ' . trim($note);
            }
            $notesBlock = implode("\n", $notesLines);
            $notesTokens = self::estimateTokens($notesBlock);
        }

        $headerLine = $resolvedCropLabel !== ''
            ? "Bằng chứng tri thức đã kiểm chứng trong MEKAGREEN (ưu tiên đối chiếu cho {$resolvedCropLabel}):"
            : 'Bằng chứng tri thức nông học đã kiểm chứng trong MEKAGREEN:';
        $headerTokens = self::estimateTokens($headerLine);

        $availableForChunks = max(0, $totalBudgetTokens - $slotBTokens - $notesTokens - $headerTokens);

        $mandatoryQueue = [];
        $supportingQueue = [];
        foreach ($rankedChunks as $chunk) {
            if (! empty($chunk['is_mandatory'])) {
                $mandatoryQueue[] = $chunk;
            } else {
                $supportingQueue[] = $chunk;
            }
        }

        $selected = [];
        $usedChunkCodes = [];
        $slotATokens = 0;
        $slotCTokens = 0;
        $skippedOversize = 0;
        $evidenceIndex = 1;

        // Pass 1 — Slot A (Mandatory Intent & Hazard Chunks, ceiling 1100 tokens)
        $slotALimit = min(self::SLOT_A_CEILING_TOKENS, $availableForChunks);
        foreach ($mandatoryQueue as $chunk) {
            if (count($selected) >= self::MAX_EVIDENCE_CHUNKS) {
                break;
            }
            $code = (string) ($chunk['chunk_code'] ?? '');
            if ($code !== '' && isset($usedChunkCodes[$code])) {
                continue;
            }

            $eid = 'E' . $evidenceIndex;
            $formatted = self::formatEvidenceBlock($eid, $chunk);
            $tokens = self::estimateTokens($formatted);

            // Atomic invariant: if it fits in Slot A (or total available when Slot A has 0 chunks yet), take whole chunk; NEVER truncate!
            $fitsSlotA = ($slotATokens + $tokens) <= $slotALimit;
            $fitsFallbackTotal = ($slotATokens === 0) && ($tokens <= $availableForChunks);

            if ($fitsSlotA || $fitsFallbackTotal) {
                $selected[] = self::buildEvidenceItem($eid, $chunk, $formatted, 'A', $tokens);
                $usedChunkCodes[$code] = true;
                $slotATokens += $tokens;
                $evidenceIndex++;
            } else {
                // Defer to Slot C so remaining budget can still pick it up whole if space allows
                array_unshift($supportingQueue, $chunk);
            }
        }

        // Pass 2 — Slot C (Supporting Chunks using all remaining budget including Slot B spillover)
        $remainingBudget = max(0, $availableForChunks - $slotATokens);
        foreach ($supportingQueue as $chunk) {
            if (count($selected) >= self::MAX_EVIDENCE_CHUNKS) {
                break;
            }
            $code = (string) ($chunk['chunk_code'] ?? '');
            if ($code !== '' && isset($usedChunkCodes[$code])) {
                continue;
            }

            $eid = 'E' . $evidenceIndex;
            $formatted = self::formatEvidenceBlock($eid, $chunk);
            $tokens = self::estimateTokens($formatted);

            if ($tokens <= $remainingBudget) {
                $selected[] = self::buildEvidenceItem($eid, $chunk, $formatted, 'C', $tokens);
                $usedChunkCodes[$code] = true;
                $slotCTokens += $tokens;
                $remainingBudget -= $tokens;
                $evidenceIndex++;
            } else {
                // Atomic invariant: skip oversize chunk and evaluate next smaller chunk
                $skippedOversize++;
            }
        }

        // Assemble final grounding text strictly from atomic blocks (ZERO mb_substr truncation!)
        $sections = [];
        if (count($selected) > 0) {
            $sections[] = $headerLine;
            foreach ($selected as $item) {
                $sections[] = $item['formattedBlock'];
            }
        }
        if ($notesBlock !== '') {
            $sections[] = $notesBlock;
        }

        $groundingText = count($sections) > 0
            ? "\n\n" . implode("\n\n", $sections)
            : '';

        // Collect unique sources strictly from the actually selected [E1..Ek] chunks
        // with ALL-verified content verification status aggregation (GĐ8.10-2a).
        $sourcesById = [];
        $sourceVerifyCounts = [];
        foreach ($selected as $item) {
            $src = $item['source'] ?? null;
            if (! is_array($src) || empty($src['id'])) {
                continue;
            }
            $sid = (string) $src['id'];
            $isVerified = (bool) ($item['contentVerified'] ?? false);
            if (! isset($sourcesById[$sid])) {
                $sourcesById[$sid] = $src;
                $sourceVerifyCounts[$sid] = ['total' => 1, 'verified' => $isVerified ? 1 : 0];
            } else {
                $sourceVerifyCounts[$sid]['total']++;
                if ($isVerified) {
                    $sourceVerifyCounts[$sid]['verified']++;
                }
            }
        }
        foreach ($sourcesById as $sid => &$srcEntry) {
            $counts = $sourceVerifyCounts[$sid] ?? ['total' => 0, 'verified' => 0];
            if ($counts['total'] > 0 && $counts['verified'] === $counts['total']) {
                $srcEntry['contentVerificationStatus'] = 'verified_original';
            } elseif ($counts['verified'] > 0) {
                $srcEntry['contentVerificationStatus'] = 'partially_verified';
            } else {
                $srcEntry['contentVerificationStatus'] = 'unverified_reference';
            }
        }
        unset($srcEntry);

        $usedTokens = $headerTokens + $notesTokens + $slotATokens + $slotBTokens + $slotCTokens;

        return [
            'groundingText' => $groundingText,
            'evidenceItems' => $selected,
            'sources' => array_values($sourcesById),
            'chunkCount' => count($selected),
            'truncatedChunks' => 0,
            'budgetReport' => [
                'totalBudgetTokens' => $totalBudgetTokens,
                'slotATokens' => $slotATokens,
                'slotBTokens' => $slotBTokens,
                'slotCTokens' => $slotCTokens,
                'notesTokens' => $notesTokens,
                'usedTokens' => $usedTokens,
                'remainingTokens' => max(0, $totalBudgetTokens - $usedTokens),
                'slotBSpilloverTokens' => $slotBSpillover,
                'skippedOversizeChunks' => $skippedOversize,
                'truncatedChunks' => 0,
            ],
        ];
    }

    public static function estimateTokens(string $text): int
    {
        $len = mb_strlen(trim($text));
        if ($len === 0) {
            return 0;
        }

        return (int) ceil($len / self::CHARS_PER_VIETNAMESE_TOKEN);
    }

    /**
     * @param array<string, mixed> $chunk
     */
    private static function formatEvidenceBlock(string $evidenceId, array $chunk): string
    {
        $title = trim((string) ($chunk['title'] ?? ''));
        $topic = (string) ($chunk['topic_key'] ?? '');
        $content = trim((string) ($chunk['content'] ?? ''));
        $source = is_array($chunk['source'] ?? null) ? $chunk['source'] : null;
        $metrics = is_array($chunk['structured_metrics'] ?? null) ? $chunk['structured_metrics'] : [];
        $sectionRef = trim((string) ($chunk['source_section_ref'] ?? ''));

        $lines = [sprintf('[%s] (%s) %s', $evidenceId, $topic, $title)];
        $lines[] = $content;

        if (count($metrics) > 0) {
            $metricLine = AgronomyMetricValidator::formatForPrompt($metrics);
            if ($metricLine !== '') {
                $lines[] = $metricLine;
            }
        }

        if ($source !== null && ! empty($source['title'])) {
            $srcLine = 'Nguồn: ' . (string) $source['title'];
            if (! empty($source['legalDecisionNo'])) {
                $srcLine .= ' (' . (string) $source['legalDecisionNo'] . ')';
            }
            if ($sectionRef !== '') {
                $srcLine .= ' — ' . $sectionRef;
            }
            $lines[] = $srcLine;
        }

        return implode("\n", $lines);
    }

    /**
     * @param array<string, mixed> $chunk
     * @return array<string, mixed>
     */
    private static function buildEvidenceItem(
        string $evidenceId,
        array $chunk,
        string $formattedBlock,
        string $slot,
        int $tokens
    ): array {
        return [
            'evidenceId' => $evidenceId,
            'chunkId' => $chunk['id'] ?? null,
            'chunkCode' => (string) ($chunk['chunk_code'] ?? ''),
            'cropSlug' => (string) ($chunk['crop_slug'] ?? ''),
            'topicKey' => (string) ($chunk['topic_key'] ?? ''),
            'title' => (string) ($chunk['title'] ?? ''),
            'content' => (string) ($chunk['content'] ?? ''),
            'searchTextAscii' => (string) ($chunk['search_text_ascii'] ?? ''),
            'structuredMetrics' => is_array($chunk['structured_metrics'] ?? null) ? $chunk['structured_metrics'] : [],
            'source' => is_array($chunk['source'] ?? null) ? $chunk['source'] : null,
            'sourceSectionRef' => (string) ($chunk['source_section_ref'] ?? ''),
            'contentVerified' => (bool) ($chunk['content_verified'] ?? false),
            'slot' => $slot,
            'tokens' => $tokens,
            'score' => (float) ($chunk['rerank_score'] ?? 0.0),
            'formattedBlock' => $formattedBlock,
        ];
    }
}
