<?php

namespace Tests\Feature;

use App\Models\CropSeason;
use App\Models\HarvestListing;
use App\Models\ProductionArea;
use App\Models\User;
use App\Services\MekaAi\AgronomyContextHelper;
use App\Services\MekaAi\MekaAiService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class BuyerProcurementAiTest extends TestCase
{
    use RefreshDatabase;

    private function seedProcurementScenario(): array
    {
        DB::table('administrative_units')->insert([
            ['code' => '75', 'name' => 'Tỉnh Đồng Nai', 'level' => 'PROVINCE', 'parent_code' => null],
            ['code' => '75001', 'name' => 'Phường Long Khánh', 'level' => 'COMMUNE', 'parent_code' => '75'],
            ['code' => '72', 'name' => 'Tỉnh Tây Ninh', 'level' => 'PROVINCE', 'parent_code' => null],
            ['code' => '72001', 'name' => 'Xã Châu Thành', 'level' => 'COMMUNE', 'parent_code' => '72'],
        ]);

        $farmer = User::create([
            'full_name' => 'Nông dân Sáu Hưng',
            'email' => 'farmer-sauhung@test.local',
            'phone' => '0911222333',
            'password' => Hash::make('Password@123'),
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'status' => 'ACTIVE',
        ]);
        DB::table('farmer_profiles')->insert([
            'user_id' => $farmer->id,
            'farm_name' => 'Trang trại Sáu Hưng',
            'contact_person' => 'Nông dân Sáu Hưng',
            'phone_contact' => '0911222333',
            'commune_code' => '72001',
            'address_detail' => 'Ấp 2, Châu Thành',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $buyer = User::create([
            'full_name' => 'Thương nhân Hoàng Anh',
            'email' => 'buyer-hoanganh@test.local',
            'phone' => '0988111222',
            'password' => Hash::make('Password@123'),
            'role' => 'BUYER',
            'account_type' => 'INDIVIDUAL',
            'status' => 'ACTIVE',
        ]);
        DB::table('buyer_profiles')->insert([
            'user_id' => $buyer->id,
            'company_name' => 'Công ty Thu mua Nam Bộ',
            'buyer_type' => 'PURCHASING_COMPANY',
            'commune_code' => '75001',
            'address_detail' => 'Số 10, Long Khánh',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $areaTayNinh = ProductionArea::create([
            'farmer_id' => $farmer->id,
            'name' => 'Vườn Thanh long Tây Ninh',
            'commune_code' => '72001',
            'area_value' => '2.50',
            'area_unit' => 'ha',
            'farming_standard' => 'VietGAP',
            'latitude' => 11.312345,
            'longitude' => 106.098765,
            'status' => 'ACTIVE',
        ]);
        $seasonDragon = CropSeason::create([
            'production_area_id' => $areaTayNinh->id,
            'crop_id' => null,
            'season_name' => 'Vụ Đông Xuân',
            'crop_name' => 'Thanh long',
            'variety' => 'Ruột đỏ LĐ1',
            'category' => 'Cây ăn trái',
            'start_date' => '2026-08-01',
            'expected_harvest_start' => '2027-01-14',
            'expected_harvest_end' => '2027-02-14',
            'expected_yield_kg' => 9000,
            'status' => 'ACTIVE',
        ]);
        $listingDragon = new HarvestListing();
        $listingDragon->code = 'HL-2026-Q0RPIC';
        $listingDragon->trace_code = 'TRC-DRAGON01';
        $listingDragon->farmer_id = $farmer->id;
        $listingDragon->crop_season_id = $seasonDragon->id;
        $listingDragon->expected_quantity_kg = '8500.00';
        $listingDragon->committed_quantity_kg = '0.00';
        $listingDragon->reserved_quantity_kg = '0.00';
        $listingDragon->expected_harvest_date = '2027-01-14';
        $listingDragon->harvest_window_days = 10;
        $listingDragon->packaging_spec = 'Thùng carton 20 kg';
        $listingDragon->reference_price = '23.500 đ/kg';
        $listingDragon->status = HarvestListing::STATUS_AVAILABLE;
        $listingDragon->moderation_status = HarvestListing::MODERATION_APPROVED;
        $listingDragon->published_at = now();
        $listingDragon->save();

        $areaDongNai = ProductionArea::create([
            'farmer_id' => $farmer->id,
            'name' => 'Vườn Chôm chôm Đồng Nai',
            'commune_code' => '75001',
            'area_value' => '3.00',
            'area_unit' => 'ha',
            'farming_standard' => 'VietGAP',
            'latitude' => 10.931234,
            'longitude' => 107.241234,
            'status' => 'ACTIVE',
        ]);
        $seasonRambutan = CropSeason::create([
            'production_area_id' => $areaDongNai->id,
            'crop_id' => null,
            'season_name' => 'Vụ chính',
            'crop_name' => 'Chôm chôm',
            'variety' => 'Chôm chôm tróc',
            'category' => 'Cây ăn trái',
            'start_date' => '2026-07-01',
            'expected_harvest_start' => '2027-01-20',
            'expected_harvest_end' => '2027-02-20',
            'expected_yield_kg' => 12000,
            'status' => 'ACTIVE',
        ]);
        $listingRambutan = new HarvestListing();
        $listingRambutan->code = 'HL-2026-DN1234';
        $listingRambutan->trace_code = 'TRC-RAMBUT01';
        $listingRambutan->farmer_id = $farmer->id;
        $listingRambutan->crop_season_id = $seasonRambutan->id;
        $listingRambutan->expected_quantity_kg = '12000.00';
        $listingRambutan->committed_quantity_kg = '0.00';
        $listingRambutan->reserved_quantity_kg = '0.00';
        $listingRambutan->expected_harvest_date = '2027-01-20';
        $listingRambutan->harvest_window_days = 10;
        $listingRambutan->packaging_spec = 'Sọt nhựa 25 kg';
        $listingRambutan->reference_price = '31.500 đ/kg';
        $listingRambutan->status = HarvestListing::STATUS_AVAILABLE;
        $listingRambutan->moderation_status = HarvestListing::MODERATION_APPROVED;
        $listingRambutan->published_at = now();
        $listingRambutan->save();

        return [$farmer, $buyer];
    }

    public function test_buyer_procurement_intent_classifier_separates_sourcing_from_cultivation(): void
    {
        [$farmer, $buyer] = $this->seedProcurementScenario();

        $this->assertTrue(AgronomyContextHelper::isBuyerProcurementQuery($buyer, 'tôi cần mua thanh long'));
        $this->assertTrue(AgronomyContextHelper::isBuyerProcurementQuery($buyer, 'đồng nai hiện tại có bao nhiêu nguồn tin'));
        $this->assertTrue(AgronomyContextHelper::isBuyerProcurementQuery($buyer, 'tìm nguồn cung chôm chôm ở Đồng Nai'));

        // Technical cultivation question from Buyer must NOT be intercepted as procurement
        $this->assertFalse(AgronomyContextHelper::isBuyerProcurementQuery($buyer, 'kỹ thuật trồng thanh long và phòng trừ bệnh đốm nâu'));

        // Farmer must NEVER trigger Buyer procurement classifier
        $this->assertFalse(AgronomyContextHelper::isBuyerProcurementQuery($farmer, 'tôi cần mua thanh long'));
    }

    public function test_buyer_procurement_context_filters_live_db_by_province_and_crop_without_leaking_codes_or_pii(): void
    {
        [, $buyer] = $this->seedProcurementScenario();

        $dongNaiCtx = AgronomyContextHelper::buildBuyerProcurementContext(
            $buyer,
            null,
            'đồng nai hiện tại có bao nhiêu nguồn tin'
        );
        $this->assertStringContainsString('Tổng quan nguồn cung đã kiểm duyệt đang mở trên MEKAGREEN: 2 tin', $dongNaiCtx);
        $this->assertStringContainsString('khu vực "Đồng Nai": 1 tin nguồn cung đang mở', $dongNaiCtx);
        $this->assertStringContainsString('Chôm chôm (Chôm chôm tróc)', $dongNaiCtx);
        $this->assertStringNotContainsString('HL-2026-DN1234', $dongNaiCtx);
        $this->assertStringNotContainsString('0911222333', $dongNaiCtx);
        $this->assertStringNotContainsString('10.931234', $dongNaiCtx);

        $dragonCtx = AgronomyContextHelper::buildBuyerProcurementContext(
            $buyer,
            null,
            'tôi cần mua thanh long'
        );
        $this->assertStringContainsString('nông sản "Thanh long": 1 tin nguồn cung đang mở', $dragonCtx);
        $this->assertStringContainsString('8.500 kg', $dragonCtx);
        $this->assertStringNotContainsString('HL-2026-Q0RPIC', $dragonCtx);

        $emptyCropCtx = AgronomyContextHelper::buildBuyerProcurementContext(
            $buyer,
            null,
            'tôi cần mua măng cụt'
        );
        $this->assertStringContainsString('Hiện có 0 tin nguồn cung đang mở phù hợp', $emptyCropCtx);
    }

    public function test_meka_ai_service_routes_buyer_sourcing_to_business_context_without_agronomy_rag(): void
    {
        [, $buyer] = $this->seedProcurementScenario();

        $capturedPrompts = [];
        $service = new class($capturedPrompts) extends MekaAiService
        {
            /** @var array<int, string> */
            public array $prompts;

            public function __construct(array &$prompts)
            {
                parent::__construct('fake-test-key', 'https://generativelanguage.googleapis.com/v1beta/models', 'gemini-3.5-flash');
                $this->prompts = &$prompts;
            }

            protected function requestNativeGenerateContent(
                string $endpoint,
                string $apiKey,
                array $payload,
                int $timeoutSeconds = 22
            ): array {
                $userText = (string) ($payload['contents'][0]['parts'][0]['text'] ?? '');
                $this->prompts[] = $userText;

                $reply = json_encode([
                    'domain' => 'general',
                    'responseStyle' => 'medium',
                    'includeReferences' => false,
                    'summary' => 'Hiện trên MEKAGREEN có 1 tin nguồn cung Thanh long (Ruột đỏ LĐ1) tại Xã Châu Thành, Tỉnh Tây Ninh với 8.500 kg khả dụng.',
                    'observedContext' => [],
                    'careRecommendations' => [],
                    'preventionMeasures' => [],
                    'safetyDisclaimer' => '',
                    'usedEvidenceIds' => [],
                    'claimCitations' => [],
                ], JSON_UNESCAPED_UNICODE);

                return [
                    'httpCode' => 200,
                    'rawResponse' => json_encode([
                        'candidates' => [
                            ['content' => ['parts' => [['text' => $reply]]]],
                        ],
                    ], JSON_UNESCAPED_UNICODE),
                    'curlError' => '',
                    'retryAfterHeader' => null,
                ];
            }
        };

        $res = $service->handleChat([
            'question' => 'tôi cần mua thanh long',
            'crop_name' => 'Cây trồng Nam Bộ',
        ], $buyer);

        $this->assertCount(1, $capturedPrompts);
        $this->assertStringContainsString('Trợ lý hỗ trợ thu mua cho Thương nhân', $capturedPrompts[0]);
        $this->assertStringContainsString('<user_profile>', $capturedPrompts[0]);
        $this->assertStringContainsString('nông sản "Thanh long": 1 tin nguồn cung đang mở', $capturedPrompts[0]);
        $this->assertStringNotContainsString('<documents>', $capturedPrompts[0]);
        $this->assertSame([], $res['sources']);
        $this->assertSame([], $res['careRecommendations']);
        $this->assertSame([], $res['preventionMeasures']);

        $res2 = $service->handleChat([
            'question' => 'đồng nai hiện tại có bao nhiêu nguồn tin',
            'crop_name' => 'Cây trồng Nam Bộ',
        ], $buyer);

        $this->assertCount(2, $capturedPrompts);
        $this->assertStringContainsString('khu vực "Đồng Nai": 1 tin nguồn cung đang mở', $capturedPrompts[1]);
        $this->assertStringNotContainsString('<documents>', $capturedPrompts[1]);
        $this->assertSame([], $res2['sources']);
    }
}
