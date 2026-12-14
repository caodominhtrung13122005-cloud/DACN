<?php

declare(strict_types=1);

namespace App\Services\MekaAi;

use InvalidArgumentException;

/**
 * Validates `structured_metrics` payloads on agronomy knowledge chunks.
 *
 * Guarantees every quantitative agronomic parameter preserves:
 * - canonical original technical unit (never silently converting EC mS/cm <-> ‰)
 * - variety scope, growth stage scope, region scope, source ID, and section reference
 * - read-only reference semantics (never auto-overrides 3 Farming Tools or Farmer records)
 */
class AgronomyMetricValidator
{
    /**
     * Allowed technical units preserved in original published measurement scale.
     *
     * @var array<int, string>
     */
    public const ALLOWED_UNITS = [
        '‰ (g/L)',
        'mS/cm (EC)',
        'pH',
        'cm',
        'm',
        'mm',
        'mm/năm',
        'kg/ha',
        'cây/ha',
        'tấn/ha',
        'ngày',
        'tuần',
        'tháng',
        '%',
        '°C',
        'giờ',
    ];

    /**
     * @param array<int, array<string, mixed>> $metrics
     * @return array<int, array<string, mixed>>
     */
    public static function validateMany(array $metrics): array
    {
        $validated = [];
        foreach ($metrics as $idx => $metric) {
            if (! is_array($metric)) {
                throw new InvalidArgumentException("structured_metrics[{$idx}] phải là đối tượng JSON hợp lệ.");
            }
            $validated[] = self::validateOne($metric, $idx);
        }

        return $validated;
    }

    /**
     * @param array<string, mixed> $metric
     * @return array<string, mixed>
     */
    public static function validateOne(array $metric, int $index = 0): array
    {
        $prefix = "structured_metrics[{$index}]";

        $metricKey = trim((string) ($metric['metric_key'] ?? ''));
        if ($metricKey === '' || ! preg_match('/^[a-z0-9_]{3,80}$/', $metricKey)) {
            throw new InvalidArgumentException("{$prefix}.metric_key không hợp lệ (chỉ dùng a-z, 0-9, _).");
        }

        $valueMin = $metric['value_min'] ?? null;
        $valueMax = $metric['value_max'] ?? null;
        if ($valueMin === null && $valueMax === null) {
            throw new InvalidArgumentException("{$prefix} phải có ít nhất value_min hoặc value_max.");
        }
        if ($valueMin !== null && ! is_numeric($valueMin)) {
            throw new InvalidArgumentException("{$prefix}.value_min phải là số.");
        }
        if ($valueMax !== null && ! is_numeric($valueMax)) {
            throw new InvalidArgumentException("{$prefix}.value_max phải là số.");
        }
        $numMin = $valueMin !== null ? (float) $valueMin : null;
        $numMax = $valueMax !== null ? (float) $valueMax : null;
        if ($numMin !== null && $numMax !== null && $numMin > $numMax) {
            throw new InvalidArgumentException("{$prefix}.value_min không được lớn hơn value_max.");
        }

        $unit = trim((string) ($metric['unit'] ?? ''));
        if (! in_array($unit, self::ALLOWED_UNITS, true)) {
            throw new InvalidArgumentException("{$prefix}.unit '{$unit}' không thuộc danh mục đơn vị kỹ thuật gốc cho phép.");
        }

        // Prevent fabricated cross-scale conversion inside salinity metrics
        if (str_contains($metricKey, 'salinity') && ! in_array($unit, ['‰ (g/L)', 'mS/cm (EC)'], true)) {
            throw new InvalidArgumentException("{$prefix} chỉ số độ mặn phải giữ đúng đơn vị gốc '‰ (g/L)' hoặc 'mS/cm (EC)'.");
        }

        $varietyScope = trim((string) ($metric['variety_scope'] ?? ''));
        $stageScope = trim((string) ($metric['growth_stage_scope'] ?? ''));
        $regionScope = trim((string) ($metric['region_scope'] ?? ''));
        $sectionRef = trim((string) ($metric['source_section_ref'] ?? ''));
        $sourceId = $metric['knowledge_source_id'] ?? null;

        if ($varietyScope === '') {
            throw new InvalidArgumentException("{$prefix}.variety_scope là bắt buộc.");
        }
        if ($stageScope === '') {
            throw new InvalidArgumentException("{$prefix}.growth_stage_scope là bắt buộc.");
        }
        if ($regionScope === '') {
            throw new InvalidArgumentException("{$prefix}.region_scope là bắt buộc.");
        }
        if (! is_int($sourceId) && ! (is_string($sourceId) && ctype_digit($sourceId))) {
            throw new InvalidArgumentException("{$prefix}.knowledge_source_id phải là ID số nguyên hợp lệ.");
        }
        if ((int) $sourceId <= 0) {
            throw new InvalidArgumentException("{$prefix}.knowledge_source_id phải lớn hơn 0.");
        }
        if ($sectionRef === '') {
            throw new InvalidArgumentException("{$prefix}.source_section_ref là bắt buộc.");
        }

        return [
            'metric_key' => $metricKey,
            'value_min' => $numMin,
            'value_max' => $numMax,
            'unit' => $unit,
            'variety_scope' => $varietyScope,
            'growth_stage_scope' => $stageScope,
            'region_scope' => $regionScope,
            'knowledge_source_id' => (int) $sourceId,
            'source_section_ref' => $sectionRef,
        ];
    }

    /**
     * Format validated metrics into concise human-readable lines for LLM grounding.
     *
     * @param array<int, array<string, mixed>> $metrics
     */
    public static function formatForPrompt(array $metrics): string
    {
        if (count($metrics) === 0) {
            return '';
        }

        $parts = [];
        foreach ($metrics as $m) {
            if (! is_array($m) || empty($m['metric_key']) || empty($m['unit'])) {
                continue;
            }
            $min = $m['value_min'] ?? null;
            $max = $m['value_max'] ?? null;
            if ($min !== null && $max !== null) {
                $range = $min == $max ? (string) $min : "{$min}–{$max}";
            } elseif ($max !== null) {
                $range = "<= {$max}";
            } else {
                $range = ">= {$min}";
            }

            $scope = implode(', ', array_filter([
                (string) ($m['variety_scope'] ?? ''),
                (string) ($m['growth_stage_scope'] ?? ''),
                (string) ($m['region_scope'] ?? ''),
            ]));

            $parts[] = sprintf('%s: %s %s (%s)', (string) $m['metric_key'], $range, (string) $m['unit'], $scope);
        }

        return count($parts) > 0 ? 'Thông số định lượng gốc: ' . implode(' | ', $parts) : '';
    }
}
