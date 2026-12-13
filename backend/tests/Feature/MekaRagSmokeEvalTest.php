<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Crop;
use App\Services\MekaAi\MekaRagRetriever;
use App\Services\MekaAi\SouthernAgronomyKnowledgeBase;
use Database\Seeders\CropLibrarySeeder;
use Database\Seeders\SouthernPriorityCropsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * GĐ8.0 RAG Evaluation Dataset Integrity & 45-Case Smoke Regression Test.
 *
 * Runs 100% deterministically with 0 external Gemini API calls to guarantee:
 * - Fixture schema & exact case counts (200 Golden, 45 Smoke, unique IDs/questions)
 * - Zero runtime crashes across all 45 smoke cases
 * - 100% pure-greeting & non-agronomy isolation (usedRag=false, sources=[])
 * - 100% entity resolution on the 10 currently published MySQL crops
 * - 100% zero fake sources on unverified/out-of-catalog crops
 * - `php artisan meka:eval-rag --suite=smoke45` executes cleanly
 */
class MekaRagSmokeEvalTest extends TestCase
{
    use RefreshDatabase;

    private function seedPublishedCrops(): void
    {
        // Guard against stale/unpublished rows left by non-transactional tests earlier in the full PHPUnit suite
        Crop::whereIn('code', [
            'crop-xoai',
            'crop-sau-rieng',
            'crop-lua-nuoc',
            'crop-buoi-da-xanh',
            'crop-chom-chom',
            'crop-mit-thai',
            'crop-nhan',
            'crop-thanh-long',
            'CROP-THANH-LONG',
            'crop-dua-xiem',
            'crop-cam-sanh',
        ])
            ->orWhereIn('slug', [
                'xoai',
                'sau-rieng',
                'lua-nuoc',
                'buoi-da-xanh',
                'chom-chom',
                'mit-thai',
                'nhan',
                'thanh-long',
                'dua-xiem',
                'cam-sanh',
            ])
            ->delete();

        $this->seed(CropLibrarySeeder::class);
        $this->seed(SouthernPriorityCropsSeeder::class);
    }

    public function test_eval_fixture_files_have_exact_counts_and_unique_entries(): void
    {
        $goldenPath = base_path('tests/Fixtures/meka_rag_golden_200.json');
        $smokePath = base_path('tests/Fixtures/meka_rag_smoke_45.json');

        $this->assertFileExists($goldenPath);
        $this->assertFileExists($smokePath);

        $golden = json_decode((string) file_get_contents($goldenPath), true);
        $smoke = json_decode((string) file_get_contents($smokePath), true);

        $this->assertIsArray($golden);
        $this->assertIsArray($smoke);
        $this->assertSame(200, $golden['total_cases'] ?? null);
        $this->assertSame(45, $smoke['total_cases'] ?? null);
        $this->assertCount(200, $golden['cases'] ?? []);
        $this->assertCount(45, $smoke['cases'] ?? []);

        $goldenIds = array_column($golden['cases'], 'id');
        $goldenQuestions = array_column($golden['cases'], 'question');
        $this->assertCount(200, array_unique($goldenIds), 'Golden fixture IDs must be unique.');
        $this->assertCount(200, array_unique($goldenQuestions), 'Golden fixture questions must be unique.');

        $smokeIds = array_column($smoke['cases'], 'id');
        $this->assertCount(45, array_unique($smokeIds), 'Smoke fixture IDs must be unique.');
        $this->assertEmpty(array_diff($smokeIds, $goldenIds), 'All Smoke 45 IDs must be a strict subset of Golden 200.');
    }

    public function test_smoke_45_invariants_hold_with_zero_crashes_and_zero_fake_sources(): void
    {
        $this->seedPublishedCrops();

        $smoke = json_decode((string) file_get_contents(base_path('tests/Fixtures/meka_rag_smoke_45.json')), true);
        $cases = $smoke['cases'] ?? [];
        $this->assertCount(45, $cases);

        foreach ($cases as $case) {
            $id = (string) $case['id'];
            $group = (string) $case['group'];
            $question = (string) $case['question'];
            $pageCropName = (string) ($case['page_crop_name'] ?? 'Cây trồng Nam Bộ');
            $categoryKey = (string) ($case['category_key'] ?? 'other');
            $history = is_array($case['history'] ?? null) ? $case['history'] : [];
            $expected = is_array($case['expected'] ?? null) ? $case['expected'] : [];

            $result = MekaRagRetriever::retrieve($pageCropName, $question, $categoryKey, [
                'history' => $history,
            ]);

            $this->assertArrayHasKey('usedRag', $result, "Missing usedRag on {$id}");
            $this->assertArrayHasKey('sources', $result, "Missing sources on {$id}");
            $this->assertArrayHasKey('groundingText', $result, "Missing groundingText on {$id}");

            // Invariant 1: Domain routing matches expected (agronomy vs non-agronomy/greeting/topic-switch)
            $this->assertSame(
                (bool) $expected['used_rag'],
                (bool) $result['usedRag'],
                "Domain routing mismatch on {$id} ({$group}): {$question}"
            );

            // Invariant 2: Pure greeting fast-path accuracy
            if ((bool) ($expected['is_pure_greeting'] ?? false)) {
                $this->assertTrue(
                    SouthernAgronomyKnowledgeBase::isPureGreeting(mb_strtolower(trim($question))),
                    "Expected pure greeting fast-path on {$id}: {$question}"
                );
                $this->assertSame([], $result['sources'], "Greeting {$id} must return zero sources.");
            }

            // Invariant 3: Zero fake sources on non-agronomy or unverified/out-of-catalog cases
            if ((bool) ($expected['expect_zero_sources'] ?? false)) {
                $this->assertSame([], $result['sources'], "Case {$id} ({$group}) must NOT attach fake/unverified sources.");
            }

            // Invariant 4: 10 published MySQL crops resolve accurately in Group 1, 2, 3, and agronomy multi-turn
            if (
                in_array($group, ['ten_crops_12_topics', 'multi_factor_and_truncation', 'lexicon_symptoms_and_soil_distinction', 'multi_turn_followups_and_topic_switch'], true)
                && (bool) ($expected['requires_verified_mysql_crop'] ?? false)
                && ! empty($expected['crop_slug'])
            ) {
                $matched = $result['matchedMySqlCrop'] ?? null;
                $this->assertInstanceOf(Crop::class, $matched, "Expected published MySQL crop on {$id} ({$question})");
                $this->assertSame(
                    (string) $expected['crop_slug'],
                    (string) $matched->slug,
                    "Crop entity mismatch on {$id}: expected {$expected['crop_slug']}, got {$matched->slug}"
                );
            }
        }
    }

    public function test_eval_rag_artisan_command_runs_cleanly_on_smoke45(): void
    {
        $this->seedPublishedCrops();

        $this->artisan('meka:eval-rag', [
            '--suite' => 'smoke45',
            '--show-failures' => 0,
        ])
            ->expectsOutputToContain('MEKAGREEN RAG Eval [smoke45] — 45 cases')
            ->assertExitCode(0);
    }
}
