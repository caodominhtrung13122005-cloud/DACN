<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\AdministrativeUnit;
use App\Models\AgronomyKnowledgeChunk;
use App\Models\Crop;
use App\Models\CropCategory;
use App\Models\KnowledgeSource;
use App\Models\User;
use App\Services\MekaAi\MekaAiService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * Isolated End-to-End Lifecycle Test covering all core MEKAGREEN flows:
 * Guest -> Auth/Login (Farmer/Buyer/Admin) -> Production Area & Season -> Listing & Demand ->
 * Admin Moderation -> Public Map Sync (no PII/GPS) -> Buyer->Farmer Proposal ->
 * Farmer->Buyer Proactive Quote -> Dual-Party Agreements & Contact Access ->
 * Meka AI (Guest, Farmer RAG, Buyer Business Context, Admin 0-Quota Dry-Run) with mocked Gemini API.
 *
 * Runs strictly on isolated `mekagreen_testing` DB with ZERO real Gemini API calls.
 */
class CoreFlowsEndToEndTest extends TestCase
{
    use RefreshDatabase;

    private function bindMockGeminiService(array &$capturedPrompts): void
    {
        $stub = new class($capturedPrompts) extends MekaAiService {
            /** @var array<int, string> */
            private array $prompts;

            /**
             * @param array<int, string> $captured
             */
            public function __construct(array &$captured)
            {
                parent::__construct('fake-e2e-key', 'https://generativelanguage.googleapis.com/v1beta/openai', 'gemini-3.5-flash');
                $this->prompts = &$captured;
            }

            protected function requestNativeGenerateContent(string $endpoint, string $apiKey, array $payload, int $timeoutSeconds = 22): array
            {
                $serialized = json_encode($payload, JSON_UNESCAPED_UNICODE) ?: '';
                $this->prompts[] = $serialized;

                $isBuyerMode = str_contains($serialized, 'Cổng Thương nhân')
                    || str_contains($serialized, 'DỮ LIỆU NGUỒN CUNG');

                $replyJson = $isBuyerMode
                    ? json_encode([
                        'responseStyle' => 'direct',
                        'includeReferences' => false,
                        'summary' => 'Hiện hệ thống ghi nhận nguồn cung Sầu riêng Ri6 tại Tỉnh Đồng Tháp còn khả dụng 2.500 kg.',
                        'observedContext' => ['Nguồn cung đã được kiểm duyệt trên hệ thống MEKAGREEN.'],
                        'careRecommendations' => ['Bạn có thể xem mục Khám phá nguồn cung để gửi đề nghị thu mua.'],
                        'preventionMeasures' => [],
                        'safetyDisclaimer' => 'Sản lượng thực tế có thể thay đổi theo tiến độ thỏa thuận.',
                    ], JSON_UNESCAPED_UNICODE)
                    : json_encode([
                        'responseStyle' => 'detailed',
                        'includeReferences' => true,
                        'summary' => 'Theo QĐ 116/QĐ-TT-VPPN, tại ĐBSCL cần đào mương rộng 1,5–2,0 m và đắp mô cao ≥ 1,0 m cho vườn lên liếp [E1].',
                        'observedContext' => ['Đất trồng sầu riêng cần tầng canh tác sâu > 1 m và pH 5,5–6,5 [E1].'],
                        'careRecommendations' => ['Hoàn chỉnh làm mô trước khi trồng 2–3 tuần và không bón vôi nếu pH > 6,5 [E1].'],
                        'preventionMeasures' => ['Bồi đắp, mở rộng mô hàng năm theo tán cây để tránh ngập úng [E1].'],
                        'safetyDisclaimer' => 'Cần kiểm tra mực thủy cấp và pH thực tế tại vườn trước khi thiết kế.',
                    ], JSON_UNESCAPED_UNICODE);

                $geminiEnvelope = json_encode([
                    'candidates' => [[
                        'content' => [
                            'parts' => [['text' => $replyJson]],
                        ],
                        'finishReason' => 'STOP',
                    ]],
                ], JSON_UNESCAPED_UNICODE);

                return [
                    'httpCode' => 200,
                    'rawResponse' => (string) $geminiEnvelope,
                    'curlError' => '',
                ];
            }
        };

        $this->app->instance(MekaAiService::class, $stub);
    }

    public function test_full_platform_e2e_lifecycle_guest_farmer_buyer_admin_map_and_meka_ai(): void
    {
        $capturedPrompts = [];
        $this->bindMockGeminiService($capturedPrompts);

        // ---------------------------------------------------------------------
        // 0. Seed isolated reference data (Province/Commune, Published Crop, Verified QĐ 116 Chunk)
        // ---------------------------------------------------------------------
        AdministrativeUnit::create([
            'code' => '82',
            'name' => 'Tỉnh Đồng Tháp',
            'level' => 'PROVINCE',
            'parent_code' => null,
            'centroid_latitude' => 10.4938000,
            'centroid_longitude' => 105.6881000,
            'is_active' => true,
        ]);

        AdministrativeUnit::create([
            'code' => '28405',
            'name' => 'Xã Mỹ Đức Tây',
            'level' => 'COMMUNE',
            'parent_code' => '82',
            'centroid_latitude' => 10.3551000,
            'centroid_longitude' => 105.9822000,
            'is_active' => true,
        ]);

        $category = CropCategory::create([
            'key' => 'fruit',
            'name' => 'Cây ăn trái',
            'slug' => 'cay-an-trai',
            'display_order' => 1,
        ]);

        $qd116 = KnowledgeSource::create([
            'code' => 'src-sofri-durian-116',
            'title' => 'Quy trình kỹ thuật thâm canh tổng hợp cây sầu riêng cho các tỉnh Nam Bộ',
            'author_organization' => 'Viện Cây ăn quả miền Nam (SOFRI)',
            'publisher' => 'Cục Trồng trọt — Bộ NN&PTNT',
            'legal_decision_no' => 'Quyết định số 116/QĐ-TT-VPPN ngày 20/03/2023',
            'source_tier' => 'legal_decision',
            'verification_status' => 'verified',
        ]);

        $durian = Crop::create([
            'category_id' => $category->id,
            'code' => 'CROP-DURIAN-E2E',
            'slug' => 'sau-rieng',
            'common_name' => 'Sầu riêng',
            'scientific_name' => 'Durio zibethinus',
            'short_description' => 'Cây ăn quả đặc sản Nam Bộ (QĐ 116/QĐ-TT-VPPN).',
            'soil_requirements' => 'Tầng canh tác sâu > 1 m, thoát nước tốt, pH 5,5–6,5.',
            'climate_requirements' => 'Nhiệt độ 24–30°C, nước tưới độ mặn < 0,5‰.',
            'regional_suitability' => 'Đồng bằng sông Cửu Long & Đông Nam Bộ',
            'authoring_status' => 'verified',
            'is_public' => true,
            'reviewed_by' => 'Quản trị viên MEKAGREEN',
            'reviewed_at' => now(),
        ]);

        AgronomyKnowledgeChunk::create([
            'chunk_code' => 'sau-rieng--soil-land-prep--v2',
            'crop_id' => $durian->id,
            'crop_slug' => 'sau-rieng',
            'category_key' => 'fruit',
            'topic_key' => 'soil_land_prep',
            'region_scope' => 'Đồng bằng sông Cửu Long & Đông Nam Bộ',
            'intent_tags' => ['soil', 'planting_density'],
            'title' => 'Sầu riêng — Thổ nhưỡng, pH đất & thiết kế mương liếp (QĐ 116)',
            'content' => 'Theo QĐ 116/QĐ-TT-VPPN (SOFRI, 2023), sầu riêng yêu cầu tầng canh tác sâu > 1 m, pH đất thích hợp 5,5–6,5 (pH > 6,5 không nên bón vôi). Tại ĐBSCL đào mương rộng 1,5–2,0 m, sâu 1,0–1,2 m; đắp mô cao ≥ 1,0 m (vườn lên liếp) hoặc ≥ 1,2 m (vườn lên từ đất ruộng), hoàn chỉnh trước trồng 2–3 tuần.',
            'search_text_ascii' => AgronomyKnowledgeChunk::buildSearchTextAscii(
                'Sầu riêng — Thổ nhưỡng, pH đất & thiết kế mương liếp (QĐ 116)',
                'dao muong rong 1,5-2,0 m sau 1,0-1,2 m dap mo cao >= 1,0 m pH 5,5-6,5 sau rieng DBSCL',
                'sau-rieng',
                'soil_land_prep',
                null,
                ['soil', 'planting_density']
            ),
            'knowledge_source_id' => $qd116->id,
            'source_section_ref' => 'QĐ 116/QĐ-TT-VPPN (SOFRI, 2023) — Phần II Mục 1 & Mục 2.1 (Tr. 3)',
            'content_hash' => hash('sha256', 'sau-rieng-e2e-qd116-soil'),
            'version' => 2,
            'verification_status' => 'verified',
            'is_active' => true,
            'priority_weight' => 80,
            'content_verified_at' => now(),
            'content_verified_by_name' => 'Quản trị viên MEKAGREEN',
            'content_verified_excerpt' => 'Mương rộng 1,5–2,0 m, sâu 1,0–1,2 m; mô cao ≥ 1,0 m (lên liếp) / ≥ 1,2 m (đất ruộng).',
        ]);

        // Create 3 role accounts
        $farmer = User::create([
            'phone' => '0911000111',
            'password' => Hash::make('FarmerPass123!'),
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Nông dân E2E',
            'status' => 'ACTIVE',
        ]);
        $buyer = User::create([
            'phone' => '0922000222',
            'password' => Hash::make('BuyerPass123!'),
            'role' => 'BUYER',
            'account_type' => null,
            'full_name' => 'Thương nhân E2E',
            'status' => 'ACTIVE',
        ]);
        $admin = User::create([
            'phone' => '0933000333',
            'password' => Hash::make('AdminPass123!'),
            'role' => 'ADMIN',
            'account_type' => null,
            'full_name' => 'Quản trị viên E2E',
            'status' => 'ACTIVE',
        ]);

        // ---------------------------------------------------------------------
        // 1. GUEST FLOW (Public crops, Map empty before approval, AI + M4 guard, RBAC 401)
        // ---------------------------------------------------------------------
        $this->getJson('/api/crops')->assertStatus(200)->assertJsonFragment(['slug' => 'sau-rieng']);
        $this->getJson('/api/crops/sau-rieng')->assertStatus(200)->assertJsonPath('data.common_name', 'Sầu riêng');
        $this->getJson('/api/public/map/options')->assertStatus(200);
        $this->getJson('/api/public/map/stats')
            ->assertStatus(200)
            ->assertJsonCount(0, 'data.provinces');

        // Guest blocked from portals & blocked from drive_url (M4)
        $this->getJson('/api/farmer/dashboard')->assertStatus(401);
        $this->getJson('/api/buyer/dashboard')->assertStatus(401);
        $this->getJson('/api/admin/dashboard')->assertStatus(401);
        $this->postJson('/api/farming/ai-assistant', [
            'crop_name' => 'Sầu riêng',
            'question' => 'Đọc file này giúp tôi',
            'drive_url' => 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view',
        ])->assertStatus(401);

        // Guest allowed basic greeting / intro (0 RAG, 0 Gemini) and blocked from RAG & image recognition (401)
        $this->postJson('/api/farming/ai-assistant', [
            'question' => 'Xin chào Meka AI',
        ])->assertStatus(200)->assertJsonPath('success', true);

        $this->postJson('/api/farming/ai-assistant', [
            'crop_name' => 'Sầu riêng',
            'question' => 'Thiết kế mương liếp và đắp mô trồng sầu riêng ở ĐBSCL cao bao nhiêu?',
        ])->assertStatus(401)->assertJsonPath('error_code', 'AUTH_REQUIRED_AI');

        // Authenticated Farmer AI consultation (Mock Gemini + RAG V2)
        Sanctum::actingAs($farmer);
        $farmerRagAi = $this->postJson('/api/farming/ai-assistant', [
            'crop_name' => 'Sầu riêng',
            'question' => 'Thiết kế mương liếp và đắp mô trồng sầu riêng ở ĐBSCL cao bao nhiêu?',
        ]);
        $farmerRagAi->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonFragment(['title' => 'Quy trình kỹ thuật thâm canh tổng hợp cây sầu riêng cho các tỉnh Nam Bộ']);

        // ---------------------------------------------------------------------
        // 2. LOGIN & RBAC ISOLATION (Farmer / Buyer / Admin)
        // ---------------------------------------------------------------------
        $this->postJson('/api/login', ['phone' => '0911000111', 'password' => 'FarmerPass123!'])->assertStatus(200);
        $this->postJson('/api/login', ['phone' => '0922000222', 'password' => 'BuyerPass123!'])->assertStatus(200);
        $this->postJson('/api/login', ['phone' => '0933000333', 'password' => 'AdminPass123!'])->assertStatus(200);

        // ---------------------------------------------------------------------
        // 3. FARMER FLOW: Profile -> Production Area -> Season -> Harvest Listing (PENDING)
        // ---------------------------------------------------------------------
        Sanctum::actingAs($farmer);
        $this->getJson('/api/buyer/dashboard')->assertStatus(403);
        $this->getJson('/api/admin/dashboard')->assertStatus(403);

        $this->putJson('/api/farmer/profile', [
            'farm_name' => 'Vườn Sầu Riêng Ri6 Mỹ Đức Tây',
            'contact_person' => 'Nguyễn Văn Sầu',
            'phone_contact' => '0911000111',
            'commune_code' => '28405',
            'address_detail' => 'Ấp 1, Xã Mỹ Đức Tây',
        ])->assertStatus(200);

        $this->getJson('/api/farmer/dashboard')
            ->assertStatus(200)
            ->assertJsonPath('data.profile_completed', true);

        $areaRes = $this->postJson('/api/farmer/production-areas', [
            'name' => 'Khu A — Sầu riêng Ri6',
            'commune_code' => '28405',
            'area_value' => 2.5,
            'area_unit' => 'ha',
            'farming_standard' => 'VietGAP',
            'exact_latitude' => 10.3551234,
            'exact_longitude' => 105.9822345,
            'is_gps_public' => false,
            'is_stats_public' => true,
        ])->assertStatus(201);
        $areaId = (int) $areaRes->json('data.id');

        $seasonRes = $this->postJson('/api/farmer/seasons', [
            'production_area_id' => $areaId,
            'crop_id' => $durian->id,
            'season_name' => 'Vụ Thuận 2027',
            'variety' => 'Ri6',
            'expected_yield_kg' => 6000,
            'start_date' => '2026-12-01',
            'expected_harvest_start' => '2027-04-01',
            'expected_harvest_end' => '2027-05-15',
            'is_stats_public' => true,
        ])->assertStatus(201);
        $seasonId = (int) $seasonRes->json('data.id');

        $listingRes = $this->postJson('/api/farmer/harvest-listings', [
            'crop_season_id' => $seasonId,
            'expected_quantity_kg' => 5000,
            'expected_harvest_date' => '2027-04-15',
            'harvest_window_days' => 10,
            'packaging_spec' => 'Đóng thùng carton 18 kg, trái già 8,5 tuổi',
            'reference_price' => '75.000 đ/kg',
            'public_stats_consent' => true,
        ])->assertStatus(201)
            ->assertJsonPath('data.moderation_status', 'PENDING');
        $listingId = (int) $listingRes->json('data.id');
        $listingCode = (string) $listingRes->json('data.code');

        // ---------------------------------------------------------------------
        // 4. BUYER FLOW: Profile -> Create Buyer Demand (PENDING)
        // ---------------------------------------------------------------------
        Sanctum::actingAs($buyer);
        $this->getJson('/api/farmer/dashboard')->assertStatus(403);
        $this->getJson('/api/admin/dashboard')->assertStatus(403);

        $this->putJson('/api/buyer/profile', [
            'company_name' => 'Công ty Thu mua Trái cây Đồng Tháp',
            'buyer_type' => 'PURCHASING_COMPANY',
            'commune_code' => '28405',
            'address_detail' => 'Quốc lộ 1A, Mỹ Đức Tây',
            'warehouse_info' => 'Kho lạnh 50 tấn',
            'target_crops' => 'Sầu riêng, Xoài',
        ])->assertStatus(200);

        // Before Admin approval, Buyer CANNOT see the pending listing
        $this->getJson('/api/buyer/approved-supplies')
            ->assertStatus(200)
            ->assertJsonCount(0, 'data');

        $demandRes = $this->postJson('/api/buyer/demands', [
            'crop_id' => $durian->id,
            'title' => 'Cần thu mua Sầu riêng Ri6 xuất khẩu',
            'variety' => 'Ri6',
            'required_quantity_kg' => 3000,
            'province_code' => '82',
            'commune_code' => '28405',
            'needed_from_date' => '2027-04-05',
            'needed_to_date' => '2027-05-10',
            'pickup_method' => 'AT_FARM',
            'reference_price' => '76.000 đ/kg',
        ])->assertStatus(201)
            ->assertJsonPath('data.moderation_status', 'PENDING');
        $demandId = (int) $demandRes->json('data.id');

        // ---------------------------------------------------------------------
        // 5. ADMIN MODERATION -> PUBLIC MAP SYNC (Zero PII / GPS)
        // ---------------------------------------------------------------------
        Sanctum::actingAs($admin);
        $this->getJson('/api/admin/harvest-listings?moderation_status=PENDING&q=' . urlencode($listingCode))
            ->assertStatus(200)
            ->assertJsonCount(1, 'data');

        $this->postJson("/api/admin/harvest-listings/{$listingId}/approve", [
            'moderation_note' => 'Đủ điều kiện minh bạch nguồn cung E2E.',
        ])->assertStatus(200);

        $this->postJson("/api/admin/buyer-demands/{$demandId}/approve", [
            'moderation_note' => 'Nhu cầu thu mua hợp lệ.',
        ])->assertStatus(200);

        // Public map now reflects approved consented supply WITHOUT leaking Farmer phone or exact GPS
        $mapRes = $this->getJson('/api/public/map/stats?province_code=82')->assertStatus(200);
        $mapRes->assertJsonCount(1, 'data.provinces')
            ->assertJsonPath('data.provinces.0.province_code', '82')
            ->assertJsonPath('data.provinces.0.published_supply_stats.approved_listings_count', 1)
            ->assertJsonPath('data.provinces.0.published_supply_stats.published_available_quantity_kg', '5000.00');
        $mapBody = $mapRes->getContent();
        $this->assertStringNotContainsString('0911000111', (string) $mapBody);
        $this->assertStringNotContainsString('10.3551234', (string) $mapBody);
        $this->assertStringNotContainsString('105.9822345', (string) $mapBody);

        // ---------------------------------------------------------------------
        // 6A. PROCUREMENT DIRECTION 1: BUYER -> FARMER PROPOSAL -> AGREEMENT -> CONTACT ACCESS
        // ---------------------------------------------------------------------
        Sanctum::actingAs($buyer);
        $this->getJson('/api/buyer/approved-supplies')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data');

        $buyerProposalRes = $this->postJson('/api/buyer/proposals', [
            'listing_id' => $listingId,
            'proposed_quantity_kg' => 1500,
            'proposed_price' => '75.500 đ/kg',
            'pickup_date' => '2027-04-16',
            'pickup_method' => 'AT_FARM',
            'note' => 'Xe lạnh vào tận vườn nhận hàng.',
        ])->assertStatus(201);
        $buyerProposalId = (int) $buyerProposalRes->json('data.id');

        Sanctum::actingAs($farmer);
        $accept1 = $this->postJson("/api/farmer/proposals/{$buyerProposalId}/accept")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'ACCEPTED');
        $agreement1Id = (int) $accept1->json('agreement.id');

        // Dual confirmation unlocks controlled contact access
        $this->postJson("/api/agreements/{$agreement1Id}/confirm")->assertStatus(200);
        Sanctum::actingAs($buyer);
        $this->postJson("/api/agreements/{$agreement1Id}/confirm")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'CONFIRMED');

        $contactRes = $this->postJson("/api/agreements/{$agreement1Id}/contact-access")
            ->assertStatus(200);
        $this->assertStringContainsString('0911000111', (string) $contactRes->getContent());
        $this->getJson("/api/agreements/{$agreement1Id}/contact-access-logs")
            ->assertStatus(200)
            ->assertJsonCount(1, 'data');

        // ---------------------------------------------------------------------
        // 6B. PROCUREMENT DIRECTION 2: FARMER -> BUYER PROACTIVE QUOTE -> AGREEMENT
        // ---------------------------------------------------------------------
        Sanctum::actingAs($farmer);
        $farmerQuoteRes = $this->postJson('/api/farmer/proposals', [
            'buyer_demand_id' => $demandId,
            'listing_id' => $listingId,
            'proposed_quantity_kg' => 1000,
            'proposed_price' => '76.000 đ/kg',
            'pickup_date' => '2027-04-20',
            'pickup_method' => 'AT_FARM',
            'note' => 'Báo giá đợt 2 cho nhu cầu thu mua của quý công ty.',
        ])->assertStatus(201)
            ->assertJsonPath('data.initiated_by', 'FARMER');
        $farmerQuoteId = (int) $farmerQuoteRes->json('data.id');

        Sanctum::actingAs($buyer);
        $accept2 = $this->postJson("/api/buyer/proposals/{$farmerQuoteId}/accept")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'ACCEPTED');
        $agreement2Id = (int) $accept2->json('agreement.id');

        $this->postJson("/api/agreements/{$agreement2Id}/confirm")->assertStatus(200);
        Sanctum::actingAs($farmer);
        $this->postJson("/api/agreements/{$agreement2Id}/confirm")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'CONFIRMED');

        // Verify accurate remaining available quantity: 5000 - 1500 - 1000 = 2500 kg
        $listingAfterRes = $this->getJson("/api/farmer/harvest-listings/{$listingId}")
            ->assertStatus(200);
        $this->assertEquals(2500.0, (float) $listingAfterRes->json('data.committed_quantity_kg'));
        $this->assertEquals(2500.0, (float) $listingAfterRes->json('data.available_quantity_kg'));

        // ---------------------------------------------------------------------
        // 7. MEKA AI END-TO-END (Farmer RAG + Buyer Business Context + Admin 0-Quota Dry-Run)
        // ---------------------------------------------------------------------
        // 7A. Farmer Meka AI -> persisted conversation + QĐ 116 citation
        Sanctum::actingAs($farmer);
        $farmerAi = $this->postJson('/api/farming/ai-assistant', [
            'crop_name' => 'Sầu riêng',
            'question' => 'Đắp mô trồng sầu riêng ở ĐBSCL cao bao nhiêu mét và pH đất bao nhiêu?',
        ])->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonFragment(['title' => 'Quy trình kỹ thuật thâm canh tổng hợp cây sầu riêng cho các tỉnh Nam Bộ']);
        $conversationId = $farmerAi->json('data.conversationId');
        $this->assertNotNull($conversationId);
        $this->getJson("/api/farming/ai-conversations/{$conversationId}")->assertStatus(200);

        // 7B. Buyer Meka AI -> Business Context contains remaining 2.500 kg, hides listing code & farmer phone
        Sanctum::actingAs($buyer);
        $promptsBeforeBuyer = count($capturedPrompts);
        $this->postJson('/api/farming/ai-assistant', [
            'crop_name' => 'Sầu riêng',
            'question' => 'Tôi cần mua sầu riêng ở Đồng Tháp hiện có nguồn cung nào?',
        ])->assertStatus(200)->assertJsonPath('success', true);

        $buyerPromptSent = $capturedPrompts[$promptsBeforeBuyer] ?? '';
        $this->assertStringContainsString('2.500 kg', $buyerPromptSent);
        $this->assertStringContainsString('Đồng Tháp', $buyerPromptSent);
        $this->assertStringNotContainsString($listingCode, $buyerPromptSent);
        $this->assertStringNotContainsString('0911000111', $buyerPromptSent);

        // 7C. Admin Connection Monitoring + 0-Quota Dry-Run Inspector
        Sanctum::actingAs($admin);
        $this->getJson('/api/admin/proposals')->assertStatus(200)->assertJsonCount(2, 'data');
        $this->getJson('/api/admin/agreements')->assertStatus(200)->assertJsonCount(2, 'data');
        $this->getJson('/api/admin/moderation-logs')->assertStatus(200);

        $promptsBeforeDryRun = count($capturedPrompts);
        $this->postJson('/api/admin/ai-knowledge/dry-run', [
            'question' => 'Thiết kế mương liếp và đắp mô sầu riêng ĐBSCL',
            'crop_slug' => 'sau-rieng',
            'max_chunks' => 5,
        ])->assertStatus(200)
            ->assertJsonPath('data.routing.coverage_tier', 'tier1_verified')
            ->assertJsonPath('data.chunks.0.chunk_code', 'sau-rieng--soil-land-prep--v2');
        $this->assertSame($promptsBeforeDryRun, count($capturedPrompts), 'Admin Dry-Run MUST make 0 Gemini calls');
    }
}
