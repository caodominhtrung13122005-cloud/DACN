<?php

namespace App\Support;

class PublicMapDisclosureSolver
{
    public const MIN_FARMERS = 3;
    private const MAX_FRAGILE_FARMERS = 60;
    private const PRIMES = [1000000007, 1000000009];

    /**
     * Solve which fixed queries and breakdown items within one province and one grain
     * can be disclosed simultaneously without enabling cross-query or linear reconstruction
     * of any group of fewer than 3 distinct farmers.
     *
     * Each cell represents an atomic disjoint bucket:
     * (category, published_crop_id, crop_key, crop_name, harvest_month).
     *
     * @param  array<int, array{
     *   category: string,
     *   crop_id: ?int,
     *   crop_key: string,
     *   crop_name: string,
     *   harvest_month: string,
     *   farmers: array<int, true>
     * }>  $cells
     * @return array{
     *   admitted_signatures: array<string, array{
     *     indices: array<int, int>,
     *     farmer_ids: array<int, int>,
     *     crop_breakdown: array{items: array<int, array<string, mixed>>, disclosed: bool, reason: ?string},
     *     harvest_breakdown: array{items: array<int, array<string, mixed>>, disclosed: bool, reason: ?string}
     *   }>
     * }
     */
    public function solveProvince(array $cells): array
    {
        $numCells = count($cells);
        if ($numCells === 0) {
            return ['admitted_signatures' => []];
        }

        $allIndices = range(0, $numCells - 1);
        $totalEntry = $this->makeEntry($allIndices, $cells);
        if (count($totalEntry['farmer_ids']) < self::MIN_FARMERS) {
            return ['admitted_signatures' => []];
        }

        $admittedRows = [$totalEntry];
        $admittedMeta = [
            $totalEntry['sig'] => [
                'entry' => $totalEntry,
                'crop_breakdown' => ['items' => [], 'disclosed' => false, 'reason' => 'INSUFFICIENT_BREAKDOWN_FARMERS'],
                'harvest_breakdown' => ['items' => [], 'disclosed' => false, 'reason' => 'INSUFFICIENT_BREAKDOWN_FARMERS'],
            ],
        ];

        // Tier 1a: Fixed category partition
        $categoryGroups = $this->groupCellIndices($cells, $allIndices, fn (array $c) => $c['category']);
        $admittedCategories = $this->admitSymmetricBatch(
            $categoryGroups,
            $totalEntry,
            $admittedRows,
            $cells,
            $numCells
        );
        foreach ($admittedCategories as $catEntry) {
            $this->registerAdmittedEntry($admittedMeta, $catEntry);
        }

        // Tier 1b: Fixed canonical harvest_month partition
        $monthGroups = $this->groupCellIndices($cells, $allIndices, fn (array $c) => $c['harvest_month']);
        $admittedMonths = $this->admitSymmetricBatch(
            $monthGroups,
            $totalEntry,
            $admittedRows,
            $cells,
            $numCells
        );
        foreach ($admittedMonths as $monthEntry) {
            $this->registerAdmittedEntry($admittedMeta, $monthEntry);
        }

        // Tier 2a: Published crop_id refinements within each category present
        $byCategoryForCrops = [];
        foreach ($cells as $idx => $cell) {
            if ($cell['crop_id'] !== null) {
                $byCategoryForCrops[$cell['category']][$cell['crop_id']][] = $idx;
            }
        }
        ksort($byCategoryForCrops);

        $admittedCropIds = [];
        foreach ($byCategoryForCrops as $cat => $cropMap) {
            $parentIndices = $categoryGroups[$cat] ?? [];
            $parentEntry = $this->makeEntry($parentIndices, $cells);
            if (count($parentEntry['farmer_ids']) < self::MIN_FARMERS) {
                continue;
            }

            // Only evaluate crop_ids when parent category itself is admitted (or equals Total)
            if (! isset($admittedMeta[$parentEntry['sig']])) {
                continue;
            }

            ksort($cropMap);
            $admittedCatCrops = $this->admitSymmetricBatch(
                $cropMap,
                $parentEntry,
                $admittedRows,
                $cells,
                $numCells
            );
            foreach ($admittedCatCrops as $cropId => $cropEntry) {
                $this->registerAdmittedEntry($admittedMeta, $cropEntry);
                $admittedCropIds[$cropId] = $cropEntry;
            }
        }

        // Also handle any published crop_id that might span >1 category label independently
        $globalCropIdGroups = [];
        foreach ($cells as $idx => $cell) {
            if ($cell['crop_id'] !== null) {
                $globalCropIdGroups[$cell['crop_id']][] = $idx;
            }
        }
        ksort($globalCropIdGroups);
        $missingCropGroups = array_diff_key($globalCropIdGroups, $admittedCropIds);
        foreach ($missingCropGroups as $cropId => $indices) {
            $entry = $this->makeEntry($indices, $cells);
            if ($this->tryAdmitSingle($entry, $totalEntry, $admittedRows, $cells)) {
                $this->registerAdmittedEntry($admittedMeta, $entry);
                $admittedCropIds[$cropId] = $entry;
            }
        }

        // Tier 2b: Province-level crop_breakdown and harvest_month_breakdown on Tier 0 Total
        $totalCropMeta = $this->admitBreakdownForScope(
            $allIndices,
            $totalEntry,
            $cells,
            $numCells,
            $admittedRows,
            fn (array $c) => $c['category'] . '|' . $c['crop_key']
        );
        $admittedMeta[$totalEntry['sig']]['crop_breakdown'] = $totalCropMeta;

        $totalHarvestMeta = $this->admitBreakdownForScope(
            $allIndices,
            $totalEntry,
            $cells,
            $numCells,
            $admittedRows,
            fn (array $c) => $c['harvest_month']
        );
        $admittedMeta[$totalEntry['sig']]['harvest_breakdown'] = $totalHarvestMeta;

        // Tier 3: Filtered breakdowns & 2D filter intersections (category+month, crop_id+month)
        foreach ($admittedCategories as $cat => $catEntry) {
            $catIndices = $catEntry['indices'];
            $admittedMeta[$catEntry['sig']]['crop_breakdown'] = $this->admitBreakdownForScope(
                $catIndices,
                $catEntry,
                $cells,
                $numCells,
                $admittedRows,
                fn (array $c) => $c['category'] . '|' . $c['crop_key']
            );
            $admittedMeta[$catEntry['sig']]['harvest_breakdown'] = $this->admitBreakdownForScope(
                $catIndices,
                $catEntry,
                $cells,
                $numCells,
                $admittedRows,
                fn (array $c) => $c['harvest_month']
            );

            // 2D category + harvest_month queries
            $catMonths = $this->groupCellIndices($cells, $catIndices, fn (array $c) => $c['harvest_month']);
            $admittedCatMonths = $this->admitSymmetricBatch($catMonths, $catEntry, $admittedRows, $cells, $numCells);
            foreach ($admittedCatMonths as $cmEntry) {
                $this->registerAdmittedEntry($admittedMeta, $cmEntry);
            }
        }

        foreach ($admittedMonths as $monthEntry) {
            $mIndices = $monthEntry['indices'];
            $admittedMeta[$monthEntry['sig']]['crop_breakdown'] = $this->admitBreakdownForScope(
                $mIndices,
                $monthEntry,
                $cells,
                $numCells,
                $admittedRows,
                fn (array $c) => $c['category'] . '|' . $c['crop_key']
            );
            $admittedMeta[$monthEntry['sig']]['harvest_breakdown'] = $this->admitBreakdownForScope(
                $mIndices,
                $monthEntry,
                $cells,
                $numCells,
                $admittedRows,
                fn (array $c) => $c['harvest_month']
            );
        }

        foreach ($admittedCropIds as $cropEntry) {
            $cidIndices = $cropEntry['indices'];
            $admittedMeta[$cropEntry['sig']]['crop_breakdown'] = $this->admitBreakdownForScope(
                $cidIndices,
                $cropEntry,
                $cells,
                $numCells,
                $admittedRows,
                fn (array $c) => $c['category'] . '|' . $c['crop_key']
            );
            $admittedMeta[$cropEntry['sig']]['harvest_breakdown'] = $this->admitBreakdownForScope(
                $cidIndices,
                $cropEntry,
                $cells,
                $numCells,
                $admittedRows,
                fn (array $c) => $c['harvest_month']
            );

            // 2D crop_id + harvest_month queries
            $cidMonths = $this->groupCellIndices($cells, $cidIndices, fn (array $c) => $c['harvest_month']);
            $admittedCidMonths = $this->admitSymmetricBatch($cidMonths, $cropEntry, $admittedRows, $cells, $numCells);
            foreach ($admittedCidMonths as $cmEntry) {
                $this->registerAdmittedEntry($admittedMeta, $cmEntry);
            }
        }

        $result = [];
        foreach ($admittedMeta as $sig => $meta) {
            $result[$sig] = [
                'indices' => $meta['entry']['indices'],
                'farmer_ids' => $meta['entry']['farmer_ids'],
                'crop_breakdown' => $meta['crop_breakdown'],
                'harvest_breakdown' => $meta['harvest_breakdown'],
            ];
        }

        return ['admitted_signatures' => $result];
    }

    /**
     * Evaluate matching cell signature for caller's filters.
     *
     * @param  array<int, array<string, mixed>>  $cells
     */
    public function matchFilterSignature(array $cells, ?string $category, ?int $cropId, ?string $harvestMonth): ?string
    {
        $matched = [];
        foreach ($cells as $idx => $cell) {
            if ($category !== null && $cell['category'] !== $category) {
                continue;
            }
            if ($cropId !== null && $cell['crop_id'] !== $cropId) {
                continue;
            }
            if ($harvestMonth !== null && $cell['harvest_month'] !== $harvestMonth) {
                continue;
            }
            $matched[] = $idx;
        }

        return $matched === [] ? null : implode(',', $matched);
    }

    /**
     * @param  array<int, int>  $scopeIndices
     * @param  array<string, mixed>  $scopeEntry
     * @param  array<int, array<string, mixed>>  $cells
     * @param  array<int, array<string, mixed>>  $admittedRows
     * @return array{bucket_indices: array<string, array<int, int>>, disclosed: bool, reason: ?string}
     */
    private function admitBreakdownForScope(
        array $scopeIndices,
        array $scopeEntry,
        array $cells,
        int $numCells,
        array &$admittedRows,
        callable $keyFn
    ): array {
        $groups = $this->groupCellIndices($cells, $scopeIndices, $keyFn);
        if ($groups === []) {
            return ['bucket_indices' => [], 'disclosed' => false, 'reason' => 'INSUFFICIENT_BREAKDOWN_FARMERS'];
        }

        $eligibleKeys = [];
        $hiddenIndices = [];
        $hiddenFarmers = [];
        $visibleFarmers = [];

        foreach ($groups as $key => $indices) {
            $farmers = $this->collectFarmers($indices, $cells);
            if (count($farmers) >= self::MIN_FARMERS) {
                $eligibleKeys[$key] = $indices;
                foreach ($farmers as $fid) {
                    $visibleFarmers[$fid] = true;
                }
            } else {
                foreach ($indices as $idx) {
                    $hiddenIndices[] = $idx;
                }
                foreach ($farmers as $fid) {
                    $hiddenFarmers[$fid] = true;
                }
            }
        }

        if ($eligibleKeys === []) {
            return ['bucket_indices' => [], 'disclosed' => false, 'reason' => 'INSUFFICIENT_BREAKDOWN_FARMERS'];
        }

        if ($hiddenIndices !== []) {
            $exclusiveHidden = array_diff(array_keys($hiddenFarmers), array_keys($visibleFarmers));
            if (count($hiddenFarmers) < self::MIN_FARMERS || (count($exclusiveHidden) > 0 && count($exclusiveHidden) < self::MIN_FARMERS)) {
                return ['bucket_indices' => [], 'disclosed' => false, 'reason' => 'ANTI_INFERENCE_RESIDUAL_SUPPRESSION'];
            }
        }

        $admittedBatch = $this->admitSymmetricBatch(
            $eligibleKeys,
            $scopeEntry,
            $admittedRows,
            $cells,
            $numCells,
            $groups
        );

        if ($admittedBatch === []) {
            return ['bucket_indices' => [], 'disclosed' => false, 'reason' => 'ANTI_INFERENCE_RESIDUAL_SUPPRESSION'];
        }

        $bucketIndices = [];
        foreach ($admittedBatch as $k => $entry) {
            $bucketIndices[$k] = $entry['indices'];
        }

        return ['bucket_indices' => $bucketIndices, 'disclosed' => true, 'reason' => null];
    }

    /**
     * Admit all >= 3-farmer groups symmetrically as a batch if and only if they
     * leave 0 or >= 3 exclusive hidden farmers AND preserve full rank safety across <= 2 farmers.
     *
     * @param  array<string|int, array<int, int>>  $groups
     * @param  array<string, mixed>  $parentEntry
     * @param  array<int, array<string, mixed>>  $admittedRows
     * @param  array<int, array<string, mixed>>  $cells
     * @param  array<string|int, array<int, int>>|null  $fullSiblingGroups
     * @return array<string|int, array<string, mixed>>
     */
    private function admitSymmetricBatch(
        array $groups,
        array $parentEntry,
        array &$admittedRows,
        array $cells,
        int $numCells,
        ?array $fullSiblingGroups = null
    ): array {
        $allGroups = $fullSiblingGroups ?? $groups;
        $batchEntries = [];
        $hiddenFarmerSet = [];
        $visibleFarmerSet = [];
        $hasHiddenGroup = false;

        foreach ($allGroups as $key => $indices) {
            $entry = $this->makeEntry($indices, $cells);
            if (array_key_exists($key, $groups) && count($entry['farmer_ids']) >= self::MIN_FARMERS) {
                $batchEntries[$key] = $entry;
                foreach ($entry['farmer_ids'] as $fid) {
                    $visibleFarmerSet[$fid] = true;
                }
            } else {
                $hasHiddenGroup = true;
                foreach ($entry['farmer_ids'] as $fid) {
                    $hiddenFarmerSet[$fid] = true;
                }
            }
        }

        if ($batchEntries === []) {
            return [];
        }

        if ($hasHiddenGroup) {
            $exclusiveHidden = array_diff(array_keys($hiddenFarmerSet), array_keys($visibleFarmerSet));
            if (count($hiddenFarmerSet) < self::MIN_FARMERS || (count($exclusiveHidden) > 0 && count($exclusiveHidden) < self::MIN_FARMERS)) {
                return [];
            }
        }

        $candidateList = array_values($batchEntries);
        if (! $this->passesSupersetFarmerDiffCheck($candidateList, $parentEntry, $admittedRows, $cells)) {
            return [];
        }

        if (! $this->passesLinearSafetyCheck($admittedRows, $candidateList, $cells, $numCells)) {
            return [];
        }

        foreach ($candidateList as $entry) {
            $admittedRows[] = $entry;
        }

        return $batchEntries;
    }

    private function tryAdmitSingle(array $entry, array $parentEntry, array &$admittedRows, array $cells): bool
    {
        if (count($entry['farmer_ids']) < self::MIN_FARMERS) {
            return false;
        }
        if (! $this->passesSupersetFarmerDiffCheck([$entry], $parentEntry, $admittedRows, $cells)) {
            return false;
        }
        if (! $this->passesLinearSafetyCheck($admittedRows, [$entry], $cells, count($cells))) {
            return false;
        }
        $admittedRows[] = $entry;

        return true;
    }

    /**
     * Enforce exclusive-farmer difference (0 or >= 3) against parent and all admitted rows,
     * blocking contributing_farmers_count side-channels as well as cell-union gaps.
     *
     * @param  array<int, array<string, mixed>>  $candidates
     * @param  array<string, mixed>  $parentEntry
     * @param  array<int, array<string, mixed>>  $admittedRows
     * @param  array<int, array<string, mixed>>  $cells
     */
    private function passesSupersetFarmerDiffCheck(
        array $candidates,
        array $parentEntry,
        array $admittedRows,
        array $cells
    ): bool {
        $batchCellSet = [];
        $batchFarmerSet = [];
        foreach ($candidates as $cand) {
            foreach ($cand['indices'] as $idx) {
                $batchCellSet[$idx] = true;
            }
            foreach ($cand['farmer_ids'] as $fid) {
                $batchFarmerSet[$fid] = true;
            }
        }

        $parentExtraCells = array_values(array_diff($parentEntry['indices'], array_keys($batchCellSet)));
        if ($parentExtraCells !== []) {
            $cellFarmers = $this->collectFarmers($parentExtraCells, $cells);
            $exclusiveFarmers = array_diff($parentEntry['farmer_ids'], array_keys($batchFarmerSet));
            if (count($cellFarmers) < self::MIN_FARMERS || (count($exclusiveFarmers) > 0 && count($exclusiveFarmers) < self::MIN_FARMERS)) {
                return false;
            }
        }

        $rowsToCheck = array_merge($admittedRows, [$parentEntry]);
        foreach ($candidates as $cand) {
            foreach ($rowsToCheck as $existing) {
                if ($cand['sig'] === $existing['sig']) {
                    continue;
                }

                // Check subset relations on cell indices
                $inCandNotExisting = array_values(array_diff($cand['indices'], $existing['indices']));
                $inExistingNotCand = array_values(array_diff($existing['indices'], $cand['indices']));

                if ($inCandNotExisting === [] && $inExistingNotCand !== []) {
                    $extraCellFarmers = $this->collectFarmers($inExistingNotCand, $cells);
                    $exclusiveFarmers = array_diff($existing['farmer_ids'], $cand['farmer_ids']);
                    if (count($extraCellFarmers) < self::MIN_FARMERS || (count($exclusiveFarmers) > 0 && count($exclusiveFarmers) < self::MIN_FARMERS)) {
                        return false;
                    }
                } elseif ($inExistingNotCand === [] && $inCandNotExisting !== []) {
                    $extraCellFarmers = $this->collectFarmers($inCandNotExisting, $cells);
                    $exclusiveFarmers = array_diff($cand['farmer_ids'], $existing['farmer_ids']);
                    if (count($extraCellFarmers) < self::MIN_FARMERS || (count($exclusiveFarmers) > 0 && count($exclusiveFarmers) < self::MIN_FARMERS)) {
                        return false;
                    }
                }
            }
        }

        return true;
    }

    /**
     * Exact linear-algebra check: guarantee NO nonzero w in rowspace(V) has
     * support covering fewer than 3 distinct farmers:
     * rank(V) === rank(V_B) for every small-farmer subset A (|F(A)| <= 2), B = {0..m-1} \ A.
     *
     * @param  array<int, array<string, mixed>>  $admittedRows
     * @param  array<int, array<string, mixed>>  $newEntries
     * @param  array<int, array<string, mixed>>  $cells
     */
    private function passesLinearSafetyCheck(
        array $admittedRows,
        array $newEntries,
        array $cells,
        int $numCells
    ): bool {
        $uniqueRows = [];
        foreach (array_merge($admittedRows, $newEntries) as $row) {
            $uniqueRows[$row['sig']] = $row['index_map'];
        }
        $rowMaps = array_values($uniqueRows);
        $numRows = count($rowMaps);
        if ($numRows === 0) {
            return true;
        }

        // Group cells by exact 0/1 column signature in V
        $sigBuckets = [];
        for ($j = 0; $j < $numCells; $j++) {
            $colVec = [];
            $bits = '';
            $nonZero = false;
            for ($r = 0; $r < $numRows; $r++) {
                $val = isset($rowMaps[$r][$j]) ? 1 : 0;
                $colVec[] = $val;
                $bits .= $val;
                if ($val === 1) {
                    $nonZero = true;
                }
            }
            if (! $nonZero) {
                continue;
            }
            if (! isset($sigBuckets[$bits])) {
                $sigBuckets[$bits] = ['vec' => $colVec, 'farmers' => []];
            }
            foreach (array_keys($cells[$j]['farmers']) as $fid) {
                $sigBuckets[$bits]['farmers'][$fid] = true;
            }
        }

        // Any column pattern covered by >= 3 distinct farmers cannot be eliminated by <= 2 farmers
        $permCols = [];
        $fragileCols = [];
        foreach ($sigBuckets as $bucket) {
            $fids = array_keys($bucket['farmers']);
            if (count($fids) >= self::MIN_FARMERS) {
                $permCols[] = $bucket['vec'];
            } else {
                $fragileCols[] = ['vec' => $bucket['vec'], 'farmers' => $fids];
            }
        }

        $allCols = $permCols;
        foreach ($fragileCols as $fc) {
            $allCols[] = $fc['vec'];
        }
        $fullRank = $this->matrixRankDual($allCols, $numRows);

        if ($fragileCols === []) {
            return true;
        }

        $permBasis = $this->extractColumnBasis($permCols, $numRows);
        if ($this->matrixRankDual($permBasis, $numRows) === $fullRank) {
            return true;
        }

        $fragileFarmerSet = [];
        foreach ($fragileCols as $fc) {
            foreach ($fc['farmers'] as $fid) {
                $fragileFarmerSet[$fid] = true;
            }
        }
        $fragileFarmers = array_keys($fragileFarmerSet);
        sort($fragileFarmers);

        // Fail closed rather than risk unverified linear reconstruction if too many fragile variables
        if (count($fragileFarmers) > self::MAX_FRAGILE_FARMERS) {
            return false;
        }

        // Check every singleton {f}
        foreach ($fragileFarmers as $fid) {
            if (! $this->survivesDeletingFarmerSet($permBasis, $fragileCols, [$fid => true], $numRows, $fullRank)) {
                return false;
            }
        }

        // Check every pair {fa, fb}
        $fCount = count($fragileFarmers);
        for ($a = 0; $a < $fCount; $a++) {
            for ($b = $a + 1; $b < $fCount; $b++) {
                $dropSet = [$fragileFarmers[$a] => true, $fragileFarmers[$b] => true];
                if (! $this->survivesDeletingFarmerSet($permBasis, $fragileCols, $dropSet, $numRows, $fullRank)) {
                    return false;
                }
            }
        }

        return true;
    }

    /**
     * @param  array<int, array<int, int>>  $permBasis
     * @param  array<int, array{vec: array<int, int>, farmers: array<int, int>}>  $fragileCols
     * @param  array<int, true>  $dropFarmers
     */
    private function survivesDeletingFarmerSet(
        array $permBasis,
        array $fragileCols,
        array $dropFarmers,
        int $numRows,
        int $fullRank
    ): bool {
        $surviving = $permBasis;
        $droppedAny = false;

        foreach ($fragileCols as $fc) {
            $coveredByDrop = true;
            foreach ($fc['farmers'] as $fid) {
                if (! isset($dropFarmers[$fid])) {
                    $coveredByDrop = false;
                    break;
                }
            }
            if ($coveredByDrop) {
                $droppedAny = true;
            } else {
                $surviving[] = $fc['vec'];
            }
        }

        if (! $droppedAny) {
            return true;
        }

        return $this->matrixRankDual($surviving, $numRows) === $fullRank;
    }

    /**
     * Extract linearly independent pivot columns from $cols via RREF mod first large prime.
     *
     * @param  array<int, array<int, int>>  $cols
     * @return array<int, array<int, int>>
     */
    private function extractColumnBasis(array $cols, int $numRows): array
    {
        if ($cols === [] || $numRows === 0) {
            return [];
        }

        $numCols = count($cols);
        $p = self::PRIMES[0];
        $mat = [];
        for ($r = 0; $r < $numRows; $r++) {
            $row = [];
            for ($c = 0; $c < $numCols; $c++) {
                $row[] = $cols[$c][$r];
            }
            $mat[] = $row;
        }

        $pivotCols = [];
        $pivotRow = 0;
        for ($c = 0; $c < $numCols && $pivotRow < $numRows; $c++) {
            $sel = -1;
            for ($r = $pivotRow; $r < $numRows; $r++) {
                if ($mat[$r][$c] !== 0) {
                    $sel = $r;
                    break;
                }
            }
            if ($sel === -1) {
                continue;
            }

            if ($sel !== $pivotRow) {
                $tmp = $mat[$sel];
                $mat[$sel] = $mat[$pivotRow];
                $mat[$pivotRow] = $tmp;
            }

            $inv = $this->modInverse($mat[$pivotRow][$c], $p);
            for ($j = $c; $j < $numCols; $j++) {
                $mat[$pivotRow][$j] = ($mat[$pivotRow][$j] * $inv) % $p;
            }
            for ($r = 0; $r < $numRows; $r++) {
                if ($r !== $pivotRow && $mat[$r][$c] !== 0) {
                    $factor = $mat[$r][$c];
                    for ($j = $c; $j < $numCols; $j++) {
                        $sub = ($factor * $mat[$pivotRow][$j]) % $p;
                        $mat[$r][$j] = ($mat[$r][$j] - $sub + $p) % $p;
                    }
                }
            }

            $pivotCols[] = $cols[$c];
            $pivotRow++;
        }

        return $pivotCols;
    }

    /**
     * @param  array<int, array<int, int>>  $cols
     */
    private function matrixRankDual(array $cols, int $numRows): int
    {
        if ($cols === [] || $numRows === 0) {
            return 0;
        }

        return max(
            $this->matrixRankMod($cols, $numRows, self::PRIMES[0]),
            $this->matrixRankMod($cols, $numRows, self::PRIMES[1])
        );
    }

    /**
     * @param  array<int, array<int, int>>  $cols
     */
    private function matrixRankMod(array $cols, int $numRows, int $p): int
    {
        $numCols = count($cols);
        $mat = [];
        for ($r = 0; $r < $numRows; $r++) {
            $row = [];
            for ($c = 0; $c < $numCols; $c++) {
                $row[] = $cols[$c][$r];
            }
            $mat[] = $row;
        }

        $rank = 0;
        for ($c = 0; $c < $numCols && $rank < $numRows; $c++) {
            $sel = -1;
            for ($r = $rank; $r < $numRows; $r++) {
                if ($mat[$r][$c] !== 0) {
                    $sel = $r;
                    break;
                }
            }
            if ($sel === -1) {
                continue;
            }

            if ($sel !== $rank) {
                $tmp = $mat[$sel];
                $mat[$sel] = $mat[$rank];
                $mat[$rank] = $tmp;
            }

            $inv = $this->modInverse($mat[$rank][$c], $p);
            for ($r = $rank + 1; $r < $numRows; $r++) {
                if ($mat[$r][$c] !== 0) {
                    $factor = ($mat[$r][$c] * $inv) % $p;
                    for ($j = $c; $j < $numCols; $j++) {
                        $sub = ($factor * $mat[$rank][$j]) % $p;
                        $mat[$r][$j] = ($mat[$r][$j] - $sub + $p) % $p;
                    }
                }
            }
            $rank++;
        }

        return $rank;
    }

    private function modInverse(int $a, int $p): int
    {
        $t = 0;
        $newT = 1;
        $r = $p;
        $newR = $a % $p;
        if ($newR < 0) {
            $newR += $p;
        }

        while ($newR !== 0) {
            $q = intdiv($r, $newR);
            [$t, $newT] = [$newT, $t - $q * $newT];
            [$r, $newR] = [$newR, $r - $q * $newR];
        }

        if ($t < 0) {
            $t += $p;
        }

        return $t;
    }

    /**
     * @param  array<int, array<string, mixed>>  $cells
     * @param  array<int, int>  $indices
     * @return array<string, array<int, int>>
     */
    private function groupCellIndices(array $cells, array $indices, callable $keyFn): array
    {
        $groups = [];
        foreach ($indices as $idx) {
            $key = (string) $keyFn($cells[$idx]);
            $groups[$key][] = $idx;
        }
        ksort($groups);

        return $groups;
    }

    /**
     * @param  array<int, int>  $indices
     * @param  array<int, array<string, mixed>>  $cells
     * @return array<string, mixed>
     */
    private function makeEntry(array $indices, array $cells): array
    {
        sort($indices);
        $indexMap = [];
        $farmerSet = [];
        foreach ($indices as $idx) {
            $indexMap[$idx] = true;
            foreach (array_keys($cells[$idx]['farmers']) as $fid) {
                $farmerSet[$fid] = true;
            }
        }
        $farmerIds = array_keys($farmerSet);
        sort($farmerIds);

        return [
            'indices' => $indices,
            'index_map' => $indexMap,
            'farmer_ids' => $farmerIds,
            'sig' => implode(',', $indices),
        ];
    }

    /**
     * @param  array<int, int>  $indices
     * @param  array<int, array<string, mixed>>  $cells
     * @return array<int, int>
     */
    private function collectFarmers(array $indices, array $cells): array
    {
        $set = [];
        foreach ($indices as $idx) {
            foreach (array_keys($cells[$idx]['farmers']) as $fid) {
                $set[$fid] = true;
            }
        }
        $ids = array_keys($set);
        sort($ids);

        return $ids;
    }

    private function registerAdmittedEntry(array &$admittedMeta, array $entry): void
    {
        if (! isset($admittedMeta[$entry['sig']])) {
            $admittedMeta[$entry['sig']] = [
                'entry' => $entry,
                'crop_breakdown' => ['items' => [], 'disclosed' => false, 'reason' => 'INSUFFICIENT_BREAKDOWN_FARMERS'],
                'harvest_breakdown' => ['items' => [], 'disclosed' => false, 'reason' => 'INSUFFICIENT_BREAKDOWN_FARMERS'],
            ];
        }
    }
}
