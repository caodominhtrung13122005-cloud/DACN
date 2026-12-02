<?php

namespace App\Services;

use App\Models\Crop;
use App\Models\CropGrowthStage;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use InvalidArgumentException;

class AdminCropService
{
    /** @var array<int, string> */
    public const AUTHORING_STATUSES = [
        'draft',
        'source_checked',
        'verified',
    ];

    /**
     * Create a new crop record.
     * Admin may either save as draft (`is_public = false`) or publish in one step (`is_public = true`),
     * provided content, at least 1 reference source, and explicit Admin source-verification confirmation are present.
     *
     * @param  array<string, mixed>  $data
     */
    public function createCrop(array $data, User $admin): Crop
    {
        return DB::transaction(function () use ($data, $admin): Crop {
            $slug = $this->normalizeSlug((string) ($data['slug'] ?? ''), (string) $data['common_name']);
            $code = $this->normalizeCode((string) ($data['code'] ?? ''), $slug);

            $wantPublic = (bool) ($data['is_public'] ?? false);
            $sourceVerifiedConfirmed = (bool) ($data['source_verified_confirmed'] ?? false);
            $sourceIds = array_key_exists('source_ids', $data) && is_array($data['source_ids'])
                ? $this->normalizeIds($data['source_ids'])
                : [];
            $growthStages = array_key_exists('growth_stages', $data) && is_array($data['growth_stages'])
                ? $data['growth_stages']
                : [];

            $soilReq = $this->trimOrNull($data['soil_requirements'] ?? null);
            $climateReq = $this->trimOrNull($data['climate_requirements'] ?? null);
            $shortDesc = trim((string) $data['short_description']);

            if ($wantPublic) {
                $this->assertReadyToPublish(
                    shortDescription: $shortDesc,
                    soilRequirements: $soilReq,
                    climateRequirements: $climateReq,
                    growthStagesCount: $this->countValidGrowthStages($growthStages),
                    sourcesCount: count($sourceIds),
                    sourceVerifiedConfirmed: $sourceVerifiedConfirmed
                );
            }

            $reviewedBy = $this->trimOrNull($data['reviewed_by'] ?? null);
            $reviewedAt = $this->parseDateOrNull($data['reviewed_at'] ?? null);
            $reviewerOrg = $this->trimOrNull($data['reviewer_organization'] ?? null);

            if ($wantPublic) {
                $authoringStatus = 'verified';
                $reviewedBy = $reviewedBy ?? $admin->full_name;
                $reviewedAt = $reviewedAt ?? now();
                $reviewerOrg = $reviewerOrg ?? 'MEKAGREEN';
            } else {
                $authoringStatus = (string) ($data['authoring_status'] ?? 'draft');
                if ($authoringStatus === 'verified' && ($reviewedBy === null || $reviewedAt === null)) {
                    $authoringStatus = count($sourceIds) > 0 ? 'source_checked' : 'draft';
                }
            }

            $crop = Crop::create([
                'code' => $code,
                'slug' => $slug,
                'common_name' => trim((string) $data['common_name']),
                'scientific_name' => $this->trimOrNull($data['scientific_name'] ?? null),
                'category_id' => (int) $data['category_id'],
                'short_description' => $shortDesc,
                'soil_requirements' => $soilReq,
                'climate_requirements' => $climateReq,
                'regional_suitability' => $this->trimOrNull($data['regional_suitability'] ?? null) ?? 'Nam Bộ',
                'authoring_status' => $authoringStatus,
                'reviewed_by' => $reviewedBy,
                'reviewed_at' => $reviewedAt,
                'reviewer_organization' => $reviewerOrg,
                'is_public' => $wantPublic,
                'publication_approved_by' => $wantPublic ? $admin->id : null,
                'publication_approved_at' => $wantPublic ? now() : null,
                'publication_notes' => $this->trimOrNull($data['publication_notes'] ?? null),
            ]);

            if ($growthStages !== []) {
                $this->syncGrowthStages($crop, $growthStages);
            }

            if ($sourceIds !== []) {
                $crop->sources()->sync($sourceIds);
            }

            return $crop;
        });
    }

    /**
     * Update an existing crop record, optionally syncing growth stages, sources, and publication state.
     * Automatically protects against leaking incomplete or unverified draft records.
     *
     * @param  array<string, mixed>  $data
     */
    public function updateCrop(Crop $crop, array $data, User $admin): Crop
    {
        return DB::transaction(function () use ($crop, $data, $admin): Crop {
            $wasPublic = (bool) $crop->is_public;
            $hasExplicitPublic = array_key_exists('is_public', $data);
            $wantPublic = $hasExplicitPublic ? (bool) $data['is_public'] : $wasPublic;
            $sourceVerifiedConfirmed = (bool) ($data['source_verified_confirmed'] ?? false);

            $updates = [];

            if (array_key_exists('common_name', $data)) {
                $updates['common_name'] = trim((string) $data['common_name']);
            }
            if (array_key_exists('slug', $data) && trim((string) $data['slug']) !== '') {
                $updates['slug'] = Str::slug(trim((string) $data['slug']));
            }
            if (array_key_exists('code', $data) && trim((string) $data['code']) !== '') {
                $updates['code'] = Str::lower(trim((string) $data['code']));
            }
            if (array_key_exists('scientific_name', $data)) {
                $updates['scientific_name'] = $this->trimOrNull($data['scientific_name']);
            }
            if (array_key_exists('category_id', $data)) {
                $updates['category_id'] = (int) $data['category_id'];
            }
            if (array_key_exists('short_description', $data)) {
                $updates['short_description'] = trim((string) $data['short_description']);
            }
            if (array_key_exists('soil_requirements', $data)) {
                $updates['soil_requirements'] = $this->trimOrNull($data['soil_requirements']);
            }
            if (array_key_exists('climate_requirements', $data)) {
                $updates['climate_requirements'] = $this->trimOrNull($data['climate_requirements']);
            }
            if (array_key_exists('regional_suitability', $data)) {
                $updates['regional_suitability'] = $this->trimOrNull($data['regional_suitability']) ?? 'Nam Bộ';
            }
            if (array_key_exists('authoring_status', $data)) {
                $updates['authoring_status'] = (string) $data['authoring_status'];
            }
            if (array_key_exists('reviewed_by', $data)) {
                $updates['reviewed_by'] = $this->trimOrNull($data['reviewed_by']);
            }
            if (array_key_exists('reviewed_at', $data)) {
                $updates['reviewed_at'] = $this->parseDateOrNull($data['reviewed_at']);
            }
            if (array_key_exists('reviewer_organization', $data)) {
                $updates['reviewer_organization'] = $this->trimOrNull($data['reviewer_organization']);
            }
            if (array_key_exists('publication_notes', $data)) {
                $updates['publication_notes'] = $this->trimOrNull($data['publication_notes']);
            }

            // Determine effective content & relations after applying this update
            $effectiveShortDesc = $updates['short_description'] ?? $crop->short_description;
            $effectiveSoil = array_key_exists('soil_requirements', $updates)
                ? $updates['soil_requirements']
                : $crop->soil_requirements;
            $effectiveClimate = array_key_exists('climate_requirements', $updates)
                ? $updates['climate_requirements']
                : $crop->climate_requirements;
            $effectiveStagesCount = array_key_exists('growth_stages', $data) && is_array($data['growth_stages'])
                ? $this->countValidGrowthStages($data['growth_stages'])
                : $crop->growthStages()->count();
            $effectiveSourcesCount = array_key_exists('source_ids', $data) && is_array($data['source_ids'])
                ? count($this->normalizeIds($data['source_ids']))
                : $crop->sources()->count();

            // Explicitly requesting public visibility validates content + sources + Admin confirmation
            if ($hasExplicitPublic && $wantPublic) {
                $this->assertReadyToPublish(
                    shortDescription: (string) $effectiveShortDesc,
                    soilRequirements: $effectiveSoil,
                    climateRequirements: $effectiveClimate,
                    growthStagesCount: $effectiveStagesCount,
                    sourcesCount: $effectiveSourcesCount,
                    sourceVerifiedConfirmed: $wasPublic ? true : $sourceVerifiedConfirmed
                );

                $updates['is_public'] = true;
                $updates['authoring_status'] = 'verified';
                $updates['reviewed_by'] = $updates['reviewed_by'] ?? $crop->reviewed_by ?? $admin->full_name;
                $updates['reviewed_at'] = $updates['reviewed_at'] ?? $crop->reviewed_at ?? now();
                $updates['reviewer_organization'] = $updates['reviewer_organization'] ?? $crop->reviewer_organization ?? 'MEKAGREEN';
                $updates['publication_approved_by'] = $admin->id;
                $updates['publication_approved_at'] = now();
            } elseif ($hasExplicitPublic && ! $wantPublic) {
                $updates['is_public'] = false;
            }

            if ($updates !== []) {
                $crop->fill($updates);
                $crop->save();
            }

            if (array_key_exists('growth_stages', $data) && is_array($data['growth_stages'])) {
                $this->syncGrowthStages($crop, $data['growth_stages']);
            }

            if (array_key_exists('source_ids', $data) && is_array($data['source_ids'])) {
                $crop->sources()->sync($this->normalizeIds($data['source_ids']));
            }

            $crop->refresh();

            // Safety invariant: never leave an unverified, empty, or unsourced crop publicly visible.
            $hasKnowledgeContent = ! empty(trim((string) $crop->soil_requirements))
                || ! empty(trim((string) $crop->climate_requirements))
                || $crop->growthStages()->count() > 0;

            if ($crop->is_public && (! $crop->isPublicEligible() || ! $hasKnowledgeContent || $crop->sources()->count() === 0)) {
                $crop->is_public = false;
                $crop->save();
            }

            return $crop;
        });
    }

    /**
     * Publish a crop after enforcing:
     * 1. Non-empty agronomy content (soil/climate or >= 1 growth stage)
     * 2. At least 1 verified KnowledgeSource attached
     * 3. Explicit Admin confirmation (`source_verified_confirmed = true`) that content was checked against sources
     * Automatically stamps reviewer & approval metadata from the acting Admin (no manual typing required).
     */
    public function publishCrop(
        Crop $crop,
        User $admin,
        bool $sourceVerifiedConfirmed = false,
        ?string $notes = null
    ): Crop {
        return DB::transaction(function () use ($crop, $admin, $sourceVerifiedConfirmed, $notes): Crop {
            $crop->refresh();

            $this->assertReadyToPublish(
                shortDescription: (string) $crop->short_description,
                soilRequirements: $crop->soil_requirements,
                climateRequirements: $crop->climate_requirements,
                growthStagesCount: $crop->growthStages()->count(),
                sourcesCount: $crop->sources()->count(),
                sourceVerifiedConfirmed: $sourceVerifiedConfirmed
            );

            $crop->authoring_status = 'verified';
            $crop->reviewed_by = ! empty(trim((string) $crop->reviewed_by))
                ? $crop->reviewed_by
                : $admin->full_name;
            $crop->reviewed_at = $crop->reviewed_at ?? now();
            $crop->reviewer_organization = ! empty(trim((string) $crop->reviewer_organization))
                ? $crop->reviewer_organization
                : 'MEKAGREEN';
            $crop->is_public = true;
            $crop->publication_approved_by = $admin->id;
            $crop->publication_approved_at = now();

            $cleanNotes = $this->trimOrNull($notes);
            if ($cleanNotes !== null) {
                $crop->publication_notes = $cleanNotes;
            }

            $crop->save();

            return $crop;
        });
    }

    /**
     * Hide a published crop from public library and new selections without breaking existing seasons.
     */
    public function unpublishCrop(Crop $crop, User $admin, ?string $notes = null): Crop
    {
        return DB::transaction(function () use ($crop, $notes): Crop {
            $crop->refresh();

            $crop->is_public = false;

            $cleanNotes = $this->trimOrNull($notes);
            if ($cleanNotes !== null) {
                $crop->publication_notes = $cleanNotes;
            }

            $crop->save();

            return $crop;
        });
    }

    private function assertReadyToPublish(
        string $shortDescription,
        ?string $soilRequirements,
        ?string $climateRequirements,
        int $growthStagesCount,
        int $sourcesCount,
        bool $sourceVerifiedConfirmed
    ): void {
        if (mb_strlen(trim($shortDescription)) < 10) {
            throw new InvalidArgumentException(
                'Hồ sơ cần có mô tả ngắn tối thiểu 10 ký tự trước khi hiển thị công khai.'
            );
        }

        $hasAgronomyContent = ! empty(trim((string) $soilRequirements))
            || ! empty(trim((string) $climateRequirements))
            || $growthStagesCount > 0;

        if (! $hasAgronomyContent) {
            throw new InvalidArgumentException(
                'Cần nhập nội dung hướng dẫn kỹ thuật (điều kiện đất/khí hậu hoặc ít nhất 1 giai đoạn sinh trưởng) trước khi hiển thị công khai.'
            );
        }

        if ($sourcesCount < 1) {
            throw new InvalidArgumentException(
                'Cần đính kèm ít nhất 1 nguồn tài liệu khuyến nông tham khảo trước khi hiển thị công khai.'
            );
        }

        if (! $sourceVerifiedConfirmed) {
            throw new InvalidArgumentException(
                'Quản trị viên cần tick xác nhận đã kiểm tra đối chiếu nội dung với tài liệu nguồn trước khi hiển thị công khai.'
            );
        }
    }

    /**
     * @param  array<int, array<string, mixed>>  $stages
     */
    private function countValidGrowthStages(array $stages): int
    {
        $count = 0;
        foreach ($stages as $stage) {
            if (trim((string) ($stage['stage_name'] ?? '')) !== '') {
                $count++;
            }
        }

        return $count;
    }

    /**
     * Replace growth stages for a crop in normalized display order.
     *
     * @param  array<int, array<string, mixed>>  $stages
     */
    private function syncGrowthStages(Crop $crop, array $stages): void
    {
        $crop->growthStages()->delete();

        $order = 1;
        foreach ($stages as $stage) {
            $stageName = trim((string) ($stage['stage_name'] ?? ''));
            if ($stageName === '') {
                continue;
            }

            $stageCode = trim((string) ($stage['stage_code'] ?? ''));
            if ($stageCode === '') {
                $stageCode = 'stage-'.$crop->slug.'-'.$order.'-'.Str::slug(Str::limit($stageName, 24, ''));
            }

            CropGrowthStage::create([
                'crop_id' => $crop->id,
                'stage_code' => Str::limit($stageCode, 50, ''),
                'stage_name' => Str::limit($stageName, 100, ''),
                'order_index' => isset($stage['order_index']) && is_numeric($stage['order_index'])
                    ? (int) $stage['order_index']
                    : $order,
                'approximate_duration_days' => $this->trimOrNull($stage['approximate_duration_days'] ?? null),
                'description' => $this->trimOrNull($stage['description'] ?? null),
                'key_care_tasks' => $this->normalizeStringList($stage['key_care_tasks'] ?? []),
                'sensitive_issues' => $this->normalizeStringList($stage['sensitive_issues'] ?? []),
            ]);

            $order++;
        }
    }

    private function normalizeSlug(string $slug, string $fallbackName): string
    {
        $clean = trim($slug);
        if ($clean === '') {
            $clean = Str::slug($fallbackName);
        } else {
            $clean = Str::slug($clean);
        }

        return Str::limit($clean !== '' ? $clean : 'crop-'.Str::lower(Str::random(6)), 100, '');
    }

    private function normalizeCode(string $code, string $slug): string
    {
        $clean = Str::lower(trim($code));
        if ($clean === '') {
            $clean = 'crop-'.$slug;
        }

        return Str::limit($clean, 50, '');
    }

    private function trimOrNull(mixed $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $trimmed = trim((string) $value);

        return $trimmed === '' ? null : $trimmed;
    }

    private function parseDateOrNull(mixed $value): ?Carbon
    {
        $trimmed = $this->trimOrNull($value);
        if ($trimmed === null) {
            return null;
        }

        return Carbon::parse($trimmed);
    }

    /**
     * @param  array<int, mixed>  $ids
     * @return array<int, int>
     */
    private function normalizeIds(array $ids): array
    {
        return array_values(array_unique(array_map('intval', array_filter($ids, fn ($id) => is_numeric($id) && (int) $id > 0))));
    }

    /**
     * @return array<int, string>
     */
    private function normalizeStringList(mixed $items): array
    {
        if (! is_array($items)) {
            return [];
        }

        $result = [];
        foreach ($items as $item) {
            $trimmed = trim((string) $item);
            if ($trimmed !== '') {
                $result[] = $trimmed;
            }
        }

        return $result;
    }
}
