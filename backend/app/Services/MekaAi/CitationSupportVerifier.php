<?php

declare(strict_types=1);

namespace App\Services\MekaAi;

use Illuminate\Support\Str;

/**
 * Deterministic 0-API-call Claim-level Citation & Grounding Support Verifier (Master Plan V2).
 *
 * Verifies citations across:
 * 1. Evidence-ID Whitelisting: drops any fabricated [E#] handle not present in retrieved evidenceItems.
 * 2. Claim & Content Support Overlap: checks numbers, original technical units, crop scope, and
 *    agronomic terms so ONLY sources that actually support the response are returned in `sources[]`.
 * 3. Unsupported Legal / Quantitative / Unit-Conversion Guardrail: flags fabricated QĐ numbers or
 *    unfounded EC<->‰ conversions and appends a transparent safety notice when triggered.
 */
class CitationSupportVerifier
{
    private const STOPWORDS = [
        'cay', 'trong', 'cua', 'cho', 'voi', 'cac', 'nhung', 'khi', 'tai', 'nam', 'bo', 'dbscl',
        'can', 'nen', 'khong', 'duoc', 'theo', 'hoac', 'nhu', 'the', 'nao', 'nguoi', 'vuon',
        'giai', 'doan', 'quy', 'trinh', 'ky', 'thuat', 'canh', 'tac', 'huong', 'dan', 'tai', 'lieu',
        'tham', 'khao', 'mekagreen', 'thong', 'tin', 'nguon', 'chinh', 'xac', 'bao', 'gom',
        // Exclude bare crop name tokens so sharing only the crop name never falsely validates an off-topic chunk
        'buoi', 'xanh', 'xoai', 'rieng', 'chom', 'nhan', 'thanh', 'long', 'xiem', 'sanh', 'thai',
    ];

    /**
     * @param array<string, mixed> $parsedPayload
     * @param array<int, array<string, mixed>> $evidenceItems
     * @return array{
     *   supportedEvidenceIds: array<int, string>,
     *   verifiedClaimCitations: array<int, array{claim: string, evidenceId: string, supported: bool}>,
     *   sources: array<int, array<string, string>>,
     *   unverifiedLegalRefs: array<int, string>,
     *   unsupportedUnitConversions: bool,
     *   additionalDisclaimer: string
     * }
     */
    public static function verify(
        array $parsedPayload,
        array $evidenceItems,
        string $coverageTier = 'tier1_verified'
    ): array {
        $summary = is_string($parsedPayload['summary'] ?? null) ? trim($parsedPayload['summary']) : '';
        $observed = is_array($parsedPayload['observedContext'] ?? null) ? $parsedPayload['observedContext'] : [];
        $care = is_array($parsedPayload['careRecommendations'] ?? null) ? $parsedPayload['careRecommendations'] : [];
        $prevention = is_array($parsedPayload['preventionMeasures'] ?? null) ? $parsedPayload['preventionMeasures'] : [];

        $fullResponseText = trim(implode("\n", array_filter([
            $summary,
            implode(' ', array_map('strval', $observed)),
            implode(' ', array_map('strval', $care)),
            implode(' ', array_map('strval', $prevention)),
        ])));
        $responseAscii = self::normalizeAscii($fullResponseText);
        $responseNumbers = self::extractNumericUnitSignatures($fullResponseText);

        // Index retrieved [E1..Ek] by evidenceId
        $evidenceById = [];
        $allEvidenceText = '';
        foreach ($evidenceItems as $item) {
            $eid = strtoupper(trim((string) ($item['evidenceId'] ?? '')));
            if ($eid === '') {
                continue;
            }
            $evidenceById[$eid] = $item;
            $allEvidenceText .= ' ' . ((string) ($item['title'] ?? '')) . ' ' . ((string) ($item['content'] ?? ''));
            if (is_array($item['source'] ?? null)) {
                $allEvidenceText .= ' ' . ((string) ($item['source']['title'] ?? '')) . ' ' . ((string) ($item['source']['legalDecisionNo'] ?? ''));
            }
        }

        // 1. Whitelist declared usedEvidenceIds
        $declaredIds = [];
        if (is_array($parsedPayload['usedEvidenceIds'] ?? null)) {
            foreach ($parsedPayload['usedEvidenceIds'] as $rawId) {
                $normId = strtoupper(trim((string) $rawId));
                $normId = ltrim(rtrim($normId, ']'), '[');
                if (isset($evidenceById[$normId])) {
                    $declaredIds[$normId] = true;
                }
            }
        }

        // 2. Verify claimCitations (numbers, units, crop & applicability overlap with target evidence chunk)
        $verifiedClaims = [];
        if (is_array($parsedPayload['claimCitations'] ?? null)) {
            foreach (array_slice($parsedPayload['claimCitations'], 0, 8) as $claimRow) {
                if (! is_array($claimRow)) {
                    continue;
                }
                $claimText = trim((string) ($claimRow['claim'] ?? ''));
                $rawEid = strtoupper(trim((string) ($claimRow['evidenceId'] ?? '')));
                $eid = ltrim(rtrim($rawEid, ']'), '[');

                if ($claimText === '' || ! isset($evidenceById[$eid])) {
                    continue;
                }

                $supported = self::doesEvidenceSupportText($evidenceById[$eid], $claimText, true);
                $verifiedClaims[] = [
                    'claim' => $claimText,
                    'evidenceId' => $eid,
                    'supported' => $supported,
                ];
                if ($supported) {
                    $declaredIds[$eid] = true;
                }
            }
        }

        // 3. Evaluate support for every retrieved evidence item against the full answer
        $supportedIds = [];
        $sourcesById = [];

        if ($coverageTier === 'tier1_verified' && count($evidenceById) > 0) {
            $hasExplicitDeclarations = count($declaredIds) > 0;

            foreach ($evidenceById as $eid => $item) {
                $isDeclared = isset($declaredIds[$eid]);

                // If LLM explicitly declared usedEvidenceIds, check declared items first (strict precision);
                // otherwise evaluate all retrieved chunks with stricter support threshold.
                if ($hasExplicitDeclarations && ! $isDeclared) {
                    continue;
                }

                $supported = self::doesEvidenceSupportText($item, $fullResponseText, $isDeclared);
                if ($supported) {
                    $supportedIds[] = $eid;
                    $src = $item['source'] ?? null;
                    if (is_array($src) && ! empty($src['id'])) {
                        $sid = (string) $src['id'];
                        if (! isset($sourcesById[$sid])) {
                            $src['evidenceIds'] = [$eid];
                            $sourcesById[$sid] = $src;
                        } elseif (! in_array($eid, $sourcesById[$sid]['evidenceIds'], true)) {
                            $sourcesById[$sid]['evidenceIds'][] = $eid;
                        }
                    }
                }
            }

            // Safe fallback: if LLM declared IDs that didn't match wording tightly, check remaining evidence with strict overlap
            if (count($supportedIds) === 0 && $hasExplicitDeclarations) {
                foreach ($evidenceById as $eid => $item) {
                    if (self::doesEvidenceSupportText($item, $fullResponseText, false)) {
                        $supportedIds[] = $eid;
                        $src = $item['source'] ?? null;
                        if (is_array($src) && ! empty($src['id'])) {
                            $sid = (string) $src['id'];
                            if (! isset($sourcesById[$sid])) {
                                $src['evidenceIds'] = [$eid];
                                $sourcesById[$sid] = $src;
                            } elseif (! in_array($eid, $sourcesById[$sid]['evidenceIds'], true)) {
                                $sourcesById[$sid]['evidenceIds'][] = $eid;
                            }
                        }
                    }
                }
            }
        }

        // 4. Detect fabricated legal decision references (e.g. "QĐ 999/QĐ-..." not present in evidence)
        $unverifiedLegalRefs = self::findUnverifiedLegalDecisions($fullResponseText, $allEvidenceText);

        // 5. Detect fabricated universal EC (mS/cm) -> ‰ conversion formulas when unsupported in evidence
        $unsupportedUnitConversions = self::detectUnsupportedEcConversion($responseAscii, self::normalizeAscii($allEvidenceText));

        $warnings = [];
        if (count($unverifiedLegalRefs) > 0) {
            $warnings[] = 'Một số mã văn bản pháp lý được nhắc tới (' . implode(', ', $unverifiedLegalRefs) . ') chưa có trong bằng chứng truy xuất của MEKAGREEN, bạn cần đối chiếu lại văn bản gốc trước khi áp dụng.';
        }
        if ($unsupportedUnitConversions) {
            $warnings[] = 'Lưu ý về đơn vị đo: Không có hệ số quy đổi cố định giữa độ dẫn điện EC (mS/cm) và độ mặn (‰) cho mọi nguồn nước địa phương; cần giữ đúng đơn vị đo gốc hoặc hiệu chuẩn tại hiện trường.';
        }

        return [
            'supportedEvidenceIds' => $supportedIds,
            'verifiedClaimCitations' => $verifiedClaims,
            'sources' => array_values($sourcesById),
            'unverifiedLegalRefs' => $unverifiedLegalRefs,
            'unsupportedUnitConversions' => $unsupportedUnitConversions,
            'additionalDisclaimer' => implode(' ', $warnings),
        ];
    }

    /**
     * Check whether an evidence chunk genuinely supports a claim or full response
     * by checking numbers + original units, crop/topic context, and domain terms.
     *
     * @param array<string, mixed> $evidenceItem
     */
    private static function doesEvidenceSupportText(
        array $evidenceItem,
        string $text,
        bool $declaredByModel
    ): bool {
        $textAscii = self::normalizeAscii($text);
        if ($textAscii === '') {
            return false;
        }

        // Match substantive tokens from chunk content + legal decision (not generic title/crop prefixes)
        $chunkContentBlob = implode(' ', array_filter([
            (string) ($evidenceItem['content'] ?? ''),
            (string) ($evidenceItem['source']['legalDecisionNo'] ?? ''),
        ]));
        $chunkAscii = self::normalizeAscii($chunkContentBlob);

        // Check numeric+unit signature matches (e.g. "0.8", "15", "20", "145", "5.5", "6.5")
        $textNums = self::extractNumericUnitSignatures($text);
        $chunkNums = self::extractNumericUnitSignatures($chunkContentBlob);
        $matchedNums = array_intersect($textNums, $chunkNums);

        // Check meaningful agronomic keyword overlap from chunk content
        $chunkTokens = self::extractDomainTokens($chunkAscii);
        $matchedTokens = 0;
        foreach ($chunkTokens as $tok) {
            if (str_contains($textAscii, $tok)) {
                $matchedTokens++;
            }
        }

        if ($declaredByModel) {
            // Model explicitly cited this chunk: require >=1 numeric match OR >=2 domain terms
            return count($matchedNums) >= 1 || $matchedTokens >= 2;
        }

        // Undeclared fallback: require stronger corroboration (>=1 numeric + >=1 token, OR >=3 domain terms)
        return (count($matchedNums) >= 1 && $matchedTokens >= 1) || $matchedTokens >= 3;
    }

    /**
     * Detect legal decision numbers mentioned in answer that do NOT appear in any retrieved evidence chunk.
     *
     * @return array<int, string>
     */
    private static function findUnverifiedLegalDecisions(string $responseText, string $evidenceText): array
    {
        if (! preg_match_all('/(?:QĐ|Quyết\s+định(?:\s+số)?)\s*(\d{2,4}(?:\/[A-ZĐ0-9\-]+)?)/iu', $responseText, $matches)) {
            return [];
        }

        $evidenceNorm = self::normalizeAscii($evidenceText);
        $unverified = [];
        foreach ($matches[1] as $rawCode) {
            $code = trim((string) $rawCode);
            $numOnly = preg_replace('/[^0-9].*$/', '', $code) ?: $code;
            if ($numOnly !== '' && ! preg_match('/(?:^|[^0-9])' . preg_quote($numOnly, '/') . '(?:$|[^0-9])/', $evidenceNorm)) {
                $unverified[] = 'QĐ ' . $code;
            }
        }

        return array_values(array_unique($unverified));
    }

    /**
     * Flag fabricated universal EC (mS/cm) -> ‰ conversions (e.g. "1 mS/cm = 0.64 ‰" or "nhân 0.64").
     */
    private static function detectUnsupportedEcConversion(string $responseAscii, string $evidenceAscii): bool
    {
        $mentionsEc = str_contains($responseAscii, 'ms/cm') || (bool) preg_match('/\bec\b/', $responseAscii);
        if (! $mentionsEc) {
            return false;
        }

        $claimsConversionFactor = (bool) preg_match(
            '/(?:1\s*ms\/cm\s*(?:=|tuong duong|bang)\s*0[.,]\d+|nhan\s*(?:voi\s*)?0[.,](?:5|6|64|65|7))/',
            $responseAscii
        );

        if (! $claimsConversionFactor) {
            return false;
        }

        return ! str_contains($evidenceAscii, '0.64') && ! str_contains($evidenceAscii, '0,64');
    }

    /**
     * @return array<int, string>
     */
    private static function extractNumericUnitSignatures(string $text): array
    {
        if (! preg_match_all('/\b\d+(?:[.,]\d+)?\b/u', $text, $matches)) {
            return [];
        }

        $sigs = [];
        foreach ($matches[0] as $num) {
            $norm = str_replace(',', '.', trim((string) $num));
            // Skip tiny single-digit list counters like "1", "2", "3" unless decimal
            if (strlen($norm) === 1 && ctype_digit($norm)) {
                continue;
            }
            $sigs[] = $norm;
        }

        return array_values(array_unique($sigs));
    }

    /**
     * @return array<int, string>
     */
    private static function extractDomainTokens(string $ascii): array
    {
        $words = preg_split('/[^a-z0-9]+/', $ascii) ?: [];
        $filtered = array_values(array_filter(
            $words,
            static fn (string $w): bool => strlen($w) >= 4 && ! in_array($w, self::STOPWORDS, true) && ! ctype_digit($w)
        ));

        return array_values(array_unique($filtered));
    }

    private static function normalizeAscii(string $value): string
    {
        $trimmed = trim($value);
        if ($trimmed === '') {
            return '';
        }

        return preg_replace('/\s+/', ' ', Str::ascii(mb_strtolower($trimmed))) ?: '';
    }
}
