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
     * Multi-word generic conversational / platform phrases stripped BEFORE token matching (GĐ8.4b).
     * Uses full phrases instead of bare ASCII syllables so diacritic collisions are avoided:
     *   - strips "ke hoach" while preserving "thu hoach"
     *   - strips "mua vu" while preserving "mua keo dai"
     *   - strips "dong hanh" while preserving "dong cong"
     *   - strips "nong dan", "hom nay", "cong cu" without touching genuine agronomic terms.
     *
     * @var array<int, string>
     */
    private const GENERIC_CHAT_PHRASES = [
        'ke hoach',
        'nong dan',
        'nha vuon',
        'mua vu',
        'hom nay',
        'cong cu nong vu',
        'cong cu',
        'quan ly',
        'dong hanh',
        'ho tro',
        'tu cach',
        'chao ban',
        'xin chao',
        'rat vui',
        'van de',
        'cap nhat',
        'nen tang',
        'he thong',
        'ky thuat canh tac',
    ];

    /**
     * Canonical multi-word agronomy phrases recognized directly as substantive domain terms
     * (including phrases with 3-letter syllables such as "mua keo dai", "do man", "xi mu").
     *
     * @var array<int, string>
     */
    private const SUBSTANTIVE_AGRONOMY_PHRASES = [
        'mua keo dai',
        'dong cong',
        'thu hoach',
        'ngan man',
        'rua man',
        'nhap man',
        'han man',
        'do man',
        'ph dat',
        'dat phen',
        'dat chua',
        'bon voi',
        'bon phan',
        'phan bon',
        'bao trai',
        'nuoi trai',
        'dau trai',
        'ra hoa',
        'tia canh',
        'cat tia',
        'tu goc',
        'xi mu',
        'thoi re',
        'than thu',
        'dom nau',
        'thoat nuoc',
        'nuoc tuoi',
        'tuoi uot kho xen ke',
        'chong den',
        'cham soc',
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
        $sourceVerificationCounts = [];

        $registerSupportedSource = static function (string $eid, array $item) use (&$sourcesById, &$sourceVerificationCounts): void {
            $src = $item['source'] ?? null;
            if (! is_array($src) || empty($src['id'])) {
                return;
            }
            $sid = (string) $src['id'];
            $chunkVerified = (bool) ($item['contentVerified'] ?? false);

            if (! isset($sourcesById[$sid])) {
                $src['evidenceIds'] = [$eid];
                $sourcesById[$sid] = $src;
                $sourceVerificationCounts[$sid] = [
                    'seenEids' => [$eid => true],
                    'total' => 1,
                    'verified' => $chunkVerified ? 1 : 0,
                ];

                return;
            }

            if (! in_array($eid, $sourcesById[$sid]['evidenceIds'], true)) {
                $sourcesById[$sid]['evidenceIds'][] = $eid;
            }
            if (! isset($sourceVerificationCounts[$sid]['seenEids'][$eid])) {
                $sourceVerificationCounts[$sid]['seenEids'][$eid] = true;
                $sourceVerificationCounts[$sid]['total']++;
                if ($chunkVerified) {
                    $sourceVerificationCounts[$sid]['verified']++;
                }
            }
        };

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
                    $registerSupportedSource($eid, $item);
                }
            }

            // Safe fallback: if LLM declared IDs that didn't match wording tightly, check remaining evidence with strict overlap
            if (count($supportedIds) === 0 && $hasExplicitDeclarations) {
                foreach ($evidenceById as $eid => $item) {
                    if (self::doesEvidenceSupportText($item, $fullResponseText, false)) {
                        $supportedIds[] = $eid;
                        $registerSupportedSource($eid, $item);
                    }
                }
            }
        }

        // Strict ALL-verified aggregation per source card (GĐ8.10-2a):
        // A source card is `verified_original` ONLY when EVERY supported chunk backing it has been
        // explicitly cross-checked against the original document (`content_verified_at !== null`).
        foreach ($sourcesById as $sid => &$srcEntry) {
            $counts = $sourceVerificationCounts[$sid] ?? ['total' => 0, 'verified' => 0];
            if ($counts['total'] > 0 && $counts['verified'] === $counts['total']) {
                $srcEntry['contentVerificationStatus'] = 'verified_original';
            } elseif ($counts['verified'] > 0) {
                $srcEntry['contentVerificationStatus'] = 'partially_verified';
            } else {
                $srcEntry['contentVerificationStatus'] = 'unverified_reference';
            }
        }
        unset($srcEntry);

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
        $textAscii = self::stripGenericChatPhrases(self::normalizeAscii($text));
        if ($textAscii === '') {
            return false;
        }

        // Match substantive tokens from chunk content + legal decision (not generic title/crop prefixes)
        $chunkContentBlob = implode(' ', array_filter([
            (string) ($evidenceItem['content'] ?? ''),
            (string) ($evidenceItem['source']['legalDecisionNo'] ?? ''),
        ]));
        $chunkAscii = self::stripGenericChatPhrases(self::normalizeAscii($chunkContentBlob));

        // Check numeric+unit signature matches (e.g. "0.8", "15", "20", "145", "5.5", "6.5")
        $textNums = self::extractNumericUnitSignatures($text);
        $chunkNums = self::extractNumericUnitSignatures($chunkContentBlob);
        $matchedNums = array_intersect($textNums, $chunkNums);

        // Check meaningful agronomic keyword + phrase overlap using whole-word boundaries (\b...\b)
        $chunkTokens = self::extractDomainTokens($chunkAscii);
        $matchedTokens = 0;
        foreach ($chunkTokens as $tok) {
            if (self::matchesWholePhrase($textAscii, $tok)) {
                $matchedTokens++;
            }
        }

        if ($declaredByModel) {
            // Model explicitly cited this chunk: require >=1 numeric match OR >=2 domain terms
            return count($matchedNums) >= 1 || $matchedTokens >= 2;
        }

        // Undeclared fallback: require stronger corroboration (>=1 numeric + >=1 token, OR >=4 whole-word domain terms)
        return (count($matchedNums) >= 1 && $matchedTokens >= 1) || $matchedTokens >= 4;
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
     * Extract substantive domain terms & canonical agronomy phrases after removing generic chat phrases.
     *
     * @return array<int, string>
     */
    public static function extractSubstantiveDomainTerms(string $text): array
    {
        $cleanAscii = self::stripGenericChatPhrases(self::normalizeAscii($text));
        if ($cleanAscii === '') {
            return [];
        }

        return self::extractDomainTokens($cleanAscii);
    }

    private static function stripGenericChatPhrases(string $ascii): string
    {
        if ($ascii === '') {
            return '';
        }

        $cleaned = $ascii;
        foreach (self::GENERIC_CHAT_PHRASES as $phrase) {
            $cleaned = preg_replace('/(?<![a-z0-9])' . preg_quote($phrase, '/') . '(?![a-z0-9])/', ' ', $cleaned) ?? $cleaned;
        }

        return trim((string) preg_replace('/\s+/', ' ', $cleaned));
    }

    private static function matchesWholePhrase(string $haystackAscii, string $needle): bool
    {
        if ($haystackAscii === '' || $needle === '') {
            return false;
        }

        return (bool) preg_match('/(?<![a-z0-9])' . preg_quote($needle, '/') . '(?![a-z0-9])/', $haystackAscii);
    }

    /**
     * @return array<int, string>
     */
    private static function extractDomainTokens(string $ascii): array
    {
        $terms = [];
        foreach (self::SUBSTANTIVE_AGRONOMY_PHRASES as $phrase) {
            if (self::matchesWholePhrase($ascii, $phrase)) {
                $terms[] = $phrase;
            }
        }

        $words = preg_split('/[^a-z0-9]+/', $ascii) ?: [];
        foreach ($words as $w) {
            if (strlen($w) >= 4 && ! in_array($w, self::STOPWORDS, true) && ! ctype_digit($w)) {
                $terms[] = $w;
            }
        }

        return array_values(array_unique($terms));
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
