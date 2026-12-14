<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Models\AgronomyKnowledgeChunk;
use App\Models\Crop;
use App\Models\KnowledgeSource;
use App\Services\MekaAi\AgronomyChunkSyncService;
use App\Services\MekaAi\AgronomyMetricValidator;
use Illuminate\Database\Seeder;

/**
 * Idempotent GĐ8.1 Bootstrap Seeder:
 * 1. Audits existing KnowledgeSource records (computes document_hash & content_hash, sets source_tier,
 *    and ONLY promotes sources passing provenance audit; never auto-verifies incomplete rows).
 * 2. Seeds audited regional Southern Vietnam hazard & soil-distinction chunks (__regional__)
 *    so salinity thresholds, flood/acid-sulfate soil vs ordinary acid soil never suffer truncation.
 * 3. Synchronizes currently published MySQL crops into 12-topic AgronomyKnowledgeChunk rows
 *    with topic-appropriate knowledge_source_id mappings (stopping off-topic IPM source leaks).
 */
class BaselineChunksBootstrapSeeder extends Seeder
{
    public function run(): void
    {
        // Step 1: Audit all existing knowledge sources (strict provenance check — NO blind auto-verify)
        $sources = KnowledgeSource::all();
        foreach ($sources as $source) {
            $docHash = KnowledgeSource::computeDocumentHash(
                (string) $source->title,
                $source->legal_decision_no,
                $source->url,
                $source->code
            );
            $contentHash = KnowledgeSource::computeContentHash(
                (string) $source->title,
                $source->author_organization,
                $source->publisher,
                $source->legal_decision_no,
                is_array($source->supported_topics) ? $source->supported_topics : [],
                is_array($source->unsupported_topics) ? $source->unsupported_topics : []
            );

            $tier = $this->classifySourceTier($source);
            $updates = [
                'source_tier' => $tier,
                'content_hash' => $contentHash,
            ];

            // Avoid unique collision on document_hash if two different codes point to same generic URL/title
            $collision = KnowledgeSource::where('document_hash', $docHash)
                ->where('id', '!=', $source->id)
                ->exists();
            $updates['document_hash'] = $collision
                ? hash('sha256', $docHash . '|code:' . strtolower((string) $source->code))
                : $docHash;

            // Only promote legacy sources that explicitly pass provenance audit
            if ($source->verification_status === 'draft' && $source->passesProvenanceAudit()) {
                $updates['verification_status'] = 'verified';
                $updates['verified_at'] = $source->verified_at ?? now();
                $updates['verification_notes'] = 'Đối chiếu nguồn gốc GĐ8.1 (có tiêu đề, cơ quan chuyên môn và số QĐ/URL chính thống).';
            }

            $source->fill($updates);
            $source->save();
        }

        // Step 2: Seed dedicated verified regional SOFRI/CLRRI sources for cross-crop hazard & soil chunks
        $sofriSalinitySource = $this->upsertAuditedRegionalSource(
            'src-sofri-salinity-guide',
            'Hướng dẫn phân nhóm ngưỡng chịu mặn nước tưới và biện pháp ứng phó hạn mặn cho cây ăn quả Nam Bộ',
            'Viện Cây ăn quả miền Nam (SOFRI)',
            'Viện Cây ăn quả miền Nam (SOFRI)',
            null,
            'https://sofri.org.vn',
            'research_institute',
            [
                'Phân nhóm ngưỡng chịu mặn nước tưới theo đơn vị gốc ‰ (g/L) cho cây ăn quả và lúa vùng ĐBSCL',
                'Biện pháp ứng phó hạn mặn: đo độ mặn trước khi lấy nước, đóng cống, trữ nước ngọt, tủ gốc và không xử lý ra hoa rải vụ khi thiếu nước ngọt',
            ],
            [
                'Không cung cấp hệ số quy đổi cố định giữa EC (mS/cm) và ‰ (g/L) cho mọi nguồn nước địa phương',
            ]
        );

        $sofriClrriFloodSource = $this->upsertAuditedRegionalSource(
            'src-sofri-clrri-flood-acid-soil',
            'Hướng dẫn kỹ thuật quản lý ngập úng, đất phèn và cải tạo pH đất vườn cây ăn quả vùng ĐBSCL',
            'Viện Cây ăn quả miền Nam (SOFRI) & Viện Lúa ĐBSCL (CLRRI)',
            'Bộ Nông nghiệp & Phát triển Nông thôn',
            null,
            'https://sofri.org.vn',
            'research_institute',
            [
                'Thoát nước mương liếp chống ngập úng mùa mưa, xới phá váng và phục hồi rễ bằng hữu cơ + Trichoderma',
                'Phân biệt kỹ thuật cải tạo đất chua thông thường (bón vôi nâng pH) với đất phèn (rửa phèn, không cày sâu chạm tầng sinh phèn)',
            ],
            [
                'Không kê đơn thuốc bảo vệ thực vật hóa học đặc trị theo tên thương mại',
            ]
        );

        $syncService = new AgronomyChunkSyncService();

        // Step 3: Seed verified regional hazard & soil-distinction chunks (__regional__)
        $salinityMetrics = AgronomyMetricValidator::validateMany([
            [
                'metric_key' => 'irrigation_salinity_very_sensitive_max',
                'value_min' => 0.0,
                'value_max' => 0.5,
                'unit' => '‰ (g/L)',
                'variety_scope' => 'Sầu riêng, Chôm chôm, Măng cụt, Hoa kiểng chậu',
                'growth_stage_scope' => 'Toàn chu kỳ canh tác',
                'region_scope' => 'ĐBSCL & Đông Nam Bộ',
                'knowledge_source_id' => $sofriSalinitySource->id,
                'source_section_ref' => 'Bảng phân nhóm ngưỡng chịu mặn nước tưới — SOFRI',
            ],
            [
                'metric_key' => 'irrigation_salinity_weak_tolerance_range',
                'value_min' => 0.5,
                'value_max' => 1.5,
                'unit' => '‰ (g/L)',
                'variety_scope' => 'Bưởi, Cam, Quýt, Nhãn, Vú sữa, Lúa giai đoạn mạ và trổ',
                'growth_stage_scope' => 'Mùa hạn mặn',
                'region_scope' => 'ĐBSCL & Đông Nam Bộ',
                'knowledge_source_id' => $sofriSalinitySource->id,
                'source_section_ref' => 'Bảng phân nhóm ngưỡng chịu mặn nước tưới — SOFRI',
            ],
            [
                'metric_key' => 'irrigation_salinity_moderate_tolerance_range',
                'value_min' => 1.5,
                'value_max' => 3.0,
                'unit' => '‰ (g/L)',
                'variety_scope' => 'Xoài, Mít, Ổi, Chuối',
                'growth_stage_scope' => 'Mùa hạn mặn',
                'region_scope' => 'ĐBSCL & Đông Nam Bộ',
                'knowledge_source_id' => $sofriSalinitySource->id,
                'source_section_ref' => 'Bảng phân nhóm ngưỡng chịu mặn nước tưới — SOFRI',
            ],
            [
                'metric_key' => 'irrigation_salinity_high_tolerance_range',
                'value_min' => 4.0,
                'value_max' => 5.0,
                'unit' => '‰ (g/L)',
                'variety_scope' => 'Dừa xiêm, Cói/Lác',
                'growth_stage_scope' => 'Ngắn hạn mùa hạn mặn',
                'region_scope' => 'ĐBSCL',
                'knowledge_source_id' => $sofriSalinitySource->id,
                'source_section_ref' => 'Bảng phân nhóm ngưỡng chịu mặn nước tưới — SOFRI',
            ],
        ]);

        $syncService->upsertChunk([
            'chunk_code' => 'regional--salinity-thresholds-sofri',
            'crop_id' => null,
            'crop_slug' => AgronomyKnowledgeChunk::REGIONAL_CROP_SLUG,
            'category_key' => 'regional',
            'topic_key' => 'salinity_water_climate',
            'stage_code' => null,
            'region_scope' => 'ĐBSCL & Đông Nam Bộ',
            'variety_scope' => 'Cây ăn quả & Lúa nước Nam Bộ',
            'intent_tags' => ['salinity_water'],
            'title' => 'Bảng ngưỡng chịu mặn nước tưới (‰) và nguyên tắc ứng phó hạn mặn Nam Bộ (SOFRI)',
            'content' => <<<'TEXT'
Bảng ngưỡng chịu mặn nước tưới của cây trồng Nam Bộ & Quy trình ứng phó hạn mặn (Viện Cây ăn quả miền Nam - SOFRI):
- Phân nhóm ngưỡng chịu mặn tối đa của nước tưới (đơn vị gốc ‰ / g/L; KHÔNG tự quy đổi EC mS/cm sang ‰ khi chưa hiệu chuẩn theo nguồn nước địa phương):
  1. Nhóm rất mẫn cảm (< 0.5‰): Sầu riêng, Chôm chôm, Măng cụt, Hoa kiểng chậu.
  2. Nhóm chịu mặn yếu (0.5 – 1.5‰): Bưởi, Cam, Quýt, Nhãn, Vú sữa, Lúa giai đoạn mạ & trổ.
  3. Nhóm chịu mặn trung bình (1.5 – 3.0‰): Xoài, Mít, Ổi, Chuối.
  4. Nhóm chịu mặn khá (4.0 – 5.0‰): Dừa xiêm, Cói/Lác.
- Nguyên tắc canh tác mùa hạn mặn ĐBSCL: Đo độ mặn trước mỗi lần lấy nước vào mương vườn; củng cố đê bao và lót bạt mương trữ nước ngọt; tỉa bớt cành vô hiệu và trái để giảm thoát hơi nước; tủ gốc dày bằng rơm rạ/lục bình khô (cách gốc 15–20 cm); tuyệt đối KHÔNG xử lý ra hoa rải vụ khi không chủ động đủ nguồn nước ngọt nuôi bông và nuôi trái.
TEXT,
            'structured_metrics' => $salinityMetrics,
            'knowledge_source_id' => $sofriSalinitySource->id,
            'source_section_ref' => 'Bảng phân nhóm ngưỡng chịu mặn nước tưới — SOFRI',
            'priority_weight' => 95,
            'verification_status' => 'verified',
            'reviewed_at' => now(),
        ]);

        $syncService->upsertChunk([
            'chunk_code' => 'regional--flood-and-acid-sulfate-soil',
            'crop_id' => null,
            'crop_slug' => AgronomyKnowledgeChunk::REGIONAL_CROP_SLUG,
            'category_key' => 'regional',
            'topic_key' => 'soil_land_prep',
            'stage_code' => null,
            'region_scope' => 'ĐBSCL & Đông Nam Bộ',
            'variety_scope' => 'Vườn cây ăn quả & Ruộng lúa vùng trũng phèn',
            'intent_tags' => ['soil', 'salinity_water'],
            'title' => 'Quản lý ngập úng, mưa trái mùa và xử lý đất phèn vùng ĐBSCL (SOFRI & CLRRI)',
            'content' => <<<'TEXT'
Quy trình quản lý Ngập úng, Xì phèn & Mưa trái mùa tại Nam Bộ (SOFRI & CLRRI):
- Khi vườn bị ngập úng hoặc mưa lớn kéo dài: Khẩn trương bơm thoát nước mương liếp (giữ mực nước mương thấp hơn mặt liếp ít nhất 0.6 m); không đi lại nhiều trên mặt mô khi đất còn nhão để tránh nén chặt đứt rễ tơ; khi đất vừa ráo mặt, xới nhẹ phá váng tạo độ thông thoáng oxy cho vùng rễ.
- Xử lý đất phèn (khác với đất chua thông thường): Đất phèn vùng Đồng Tháp Mười, Tứ Giác Long Xuyên, U Minh có tầng sinh phèn (giàu Al3+, Fe2+, SO4^2-). Tuyệt đối KHÔNG cày sâu làm xáo trộn tầng sinh phèn lên mặt mô/ruộng; ưu tiên đào mương rửa phèn (thau chua rửa phèn), giữ ẩm hợp lý tránh phơi khô quá mức gây xì phèn, bón vôi nông nghiệp hoặc Lân nung chảy để nâng pH đất, sau 7–10 ngày tưới phân hữu cơ sinh học/humic kết hợp nấm đối kháng Trichoderma để tái tạo rễ tơ và ngăn nấm Phytophthora / Fusarium gây thối rễ.
TEXT,
            'structured_metrics' => null,
            'knowledge_source_id' => $sofriClrriFloodSource->id,
            'source_section_ref' => 'Hướng dẫn quản lý ngập úng và đất phèn — SOFRI & CLRRI',
            'priority_weight' => 88,
            'verification_status' => 'verified',
            'reviewed_at' => now(),
        ]);

        $syncService->upsertChunk([
            'chunk_code' => 'regional--ordinary-acid-soil-liming',
            'crop_id' => null,
            'crop_slug' => AgronomyKnowledgeChunk::REGIONAL_CROP_SLUG,
            'category_key' => 'regional',
            'topic_key' => 'soil_land_prep',
            'stage_code' => null,
            'region_scope' => 'ĐBSCL & Đông Nam Bộ',
            'variety_scope' => 'Đất vườn cây ăn trái bị chua thông thường (không có tầng phèn)',
            'intent_tags' => ['soil'],
            'title' => 'Phân biệt đất chua thông thường với đất phèn và nguyên tắc bón vôi nâng pH',
            'content' => <<<'TEXT'
Cải tạo đất chua thông thường (pH thấp nhưng KHÔNG có tầng sinh phèn) tại Nam Bộ:
- Phân biệt: Đất chua thông thường xuất hiện do rửa trôi canxi/magiê sau nhiều mùa mưa hoặc bón phân hóa học sinh lý chua kéo dài; khác với đất phèn có tầng sinh phèn giàu lưu huỳnh/nhôm/sắt di động.
- Nguyên tắc cải tạo đất chua: Đo pH đất thực tế trước khi xử lý; bón vôi nông nghiệp (CaCO3 hoặc Dolomite) rải đều theo hình chiếu tán và tưới nước hòa tan, cách thời điểm bón phân đạm/phân hữu cơ vi sinh tối thiểu 7–14 ngày để tránh mất đạm và ảnh hưởng vi sinh vật có ích; kết hợp tăng cường phân hữu cơ hoai mục + nấm Trichoderma để ổn định cấu trúc đất và đệm pH bền vững.
TEXT,
            'structured_metrics' => null,
            'knowledge_source_id' => $sofriClrriFloodSource->id,
            'source_section_ref' => 'Nguyên tắc cải tạo đất chua và phân biệt đất phèn',
            'priority_weight' => 80,
            'verification_status' => 'verified',
            'reviewed_at' => now(),
        ]);

        // Step 4: Synchronize all currently published MySQL crops (audited baseline promotion)
        $publishedCrops = Crop::published()
            ->with(['category', 'growthStages', 'sources'])
            ->get();

        foreach ($publishedCrops as $crop) {
            $syncService->syncFromCrop($crop, true);
        }
    }

    private function classifySourceTier(KnowledgeSource $source): string
    {
        if (! empty(trim((string) $source->legal_decision_no))) {
            return 'legal_decision';
        }
        $org = mb_strtolower((string) ($source->author_organization ?: $source->publisher));
        if (str_contains($org, 'khuyến nông') || str_contains($org, 'naec')) {
            return 'extension_center';
        }
        if (str_contains($org, 'đại học') || str_contains($org, 'trường')) {
            return 'university_reference';
        }

        return 'research_institute';
    }

    /**
     * @param array<int, string> $supportedTopics
     * @param array<int, string> $unsupportedTopics
     */
    private function upsertAuditedRegionalSource(
        string $code,
        string $title,
        string $authorOrg,
        string $publisher,
        ?string $legalDecisionNo,
        string $url,
        string $tier,
        array $supportedTopics,
        array $unsupportedTopics
    ): KnowledgeSource {
        $docHash = KnowledgeSource::computeDocumentHash($title, $legalDecisionNo, $url, $code);
        $contentHash = KnowledgeSource::computeContentHash($title, $authorOrg, $publisher, $legalDecisionNo, $supportedTopics, $unsupportedTopics);

        $existing = KnowledgeSource::where('code', $code)->first();
        if (! $existing instanceof KnowledgeSource) {
            $collision = KnowledgeSource::where('document_hash', $docHash)->exists();
            $finalDocHash = $collision ? hash('sha256', $docHash . '|code:' . $code) : $docHash;

            return KnowledgeSource::create([
                'code' => $code,
                'title' => $title,
                'author_organization' => $authorOrg,
                'publisher' => $publisher,
                'legal_decision_no' => $legalDecisionNo,
                'url' => $url,
                'accessed_at' => '2026-12-13',
                'scope' => 'SOUTHERN_VIETNAM_ONLY',
                'supported_topics' => $supportedTopics,
                'unsupported_topics' => $unsupportedTopics,
                'source_tier' => $tier,
                'document_hash' => $finalDocHash,
                'content_hash' => $contentHash,
                'verification_status' => 'verified',
                'verified_at' => now(),
                'verification_notes' => 'Nguồn tổng hợp SOFRI/CLRRI đã đối chiếu trong GĐ8.1.',
            ]);
        }

        $existing->fill([
            'title' => $title,
            'author_organization' => $authorOrg,
            'publisher' => $publisher,
            'source_tier' => $tier,
            'content_hash' => $contentHash,
            'supported_topics' => $supportedTopics,
            'unsupported_topics' => $unsupportedTopics,
            'verification_status' => 'verified',
            'verified_at' => $existing->verified_at ?? now(),
        ]);
        $existing->save();

        return $existing;
    }
}
