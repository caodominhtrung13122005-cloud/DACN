<?php

namespace Tests\Feature;

use App\Models\AdministrativeUnit;
use App\Models\FarmerProfile;
use App\Models\ProductionArea;
use App\Models\User;
use App\Services\MekaAi\AgronomyContextHelper;
use App\Services\MekaAi\MekaAiService;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use Mockery;
use RuntimeException;
use Tests\TestCase;

class FarmingAiControllerTest extends TestCase
{
    use DatabaseTransactions;

    private function createActiveFarmer(): User
    {
        return User::create([
            'full_name' => 'Nông dân Test AI',
            'email' => 'farmer.ai.' . uniqid() . '@mekagreen.local',
            'phone' => '0981' . random_int(100000, 999999),
            'password' => Hash::make('Secret@12345'),
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'status' => 'ACTIVE',
        ]);
    }
    protected function tearDown(): void
    {
        Mockery::close();
        parent::tearDown();
    }

    public function test_ai_assistant_returns_structured_response_when_service_succeeds(): void
    {
        $mock = Mockery::mock(MekaAiService::class);
        $mock->shouldReceive('handleChat')
            ->once()
            ->andReturn([
                'requestId' => 'meka_ai_test123',
                'cropName' => 'Xoài',
                'summary' => 'Bệnh thán thư trên xoài thường xuất hiện vào mùa mưa và giai đoạn ra hoa.',
                'observedContext' => ['Độ ẩm cao kéo dài'],
                'careRecommendations' => ['Tỉa cành thông thoáng sau thu hoạch.'],
                'preventionMeasures' => ['Thu gom lá và trái bị bệnh đem tiêu hủy.'],
                'safetyDisclaimer' => 'Thông tin mang tính tham khảo kỹ thuật canh tác.',
                'sources' => [],
                'answeredAt' => '2026-11-24T11:00:00+00:00',
            ]);

        $this->app->instance(MekaAiService::class, $mock);

        $farmer = $this->createActiveFarmer();
        $response = $this->actingAs($farmer, 'sanctum')->postJson('/api/farming/ai-assistant', [
            'crop_name' => 'Xoài',
            'category_key' => 'fruit',
            'growth_stage' => 'Sâu bệnh hại',
            'question' => 'Xoài bị thán thư xử lý sao?',
        ]);

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.cropName', 'Xoài')
            ->assertJsonPath('data.requestId', 'meka_ai_test123');
    }

    public function test_ai_assistant_rejects_empty_question_without_attachments(): void
    {
        $response = $this->postJson('/api/farming/ai-assistant', [
            'crop_name' => 'Xoài',
            'question' => '   ',
        ]);

        $response->assertStatus(422)
            ->assertJsonPath('success', false);
    }

    public function test_ai_assistant_maps_unavailable_exception_to_503(): void
    {
        $mock = Mockery::mock(MekaAiService::class);
        $mock->shouldReceive('handleChat')
            ->once()
            ->andThrow(new RuntimeException('Chưa cấu hình OPENAI_API_KEY.', 503));

        $this->app->instance(MekaAiService::class, $mock);

        $response = $this->postJson('/api/farming/ai-assistant', [
            'crop_name' => 'Xoài',
            'question' => 'Xin chào',
        ]);

        $response->assertStatus(503)
            ->assertJsonPath('success', false);
    }

    public function test_agronomy_helper_injects_mango_qd115_grounding(): void
    {
        $grounding = AgronomyContextHelper::buildVerifiedCropGrounding('Xoài', 'Bệnh thán thư trên xoài');

        $this->assertStringContainsString('115/QĐ-TT-VPPN', $grounding);
        $this->assertStringContainsString('Colletotrichum', $grounding);
    }

    public function test_knowledge_base_injects_multi_crop_and_salinity_grounding(): void
    {
        $rambutan = AgronomyContextHelper::buildVerifiedCropGrounding(
            'Chôm chôm',
            'Cây chôm chôm mùa hạn mặn cần lưu ý gì?'
        );

        $this->assertStringContainsString('Nephelium lappaceum', $rambutan);
        $this->assertStringContainsString('Oidium nepheliae', $rambutan);
        $this->assertStringContainsString('Bảng ngưỡng chịu mặn nước tưới', $rambutan);

        $durian = AgronomyContextHelper::buildVerifiedCropGrounding(
            'Sầu riêng',
            'Bệnh xì mủ sầu riêng Ri6'
        );
        $this->assertStringContainsString('Phytophthora palmivora', $durian);
        $this->assertStringContainsString('< 0.5‰', $durian);

        // Greeting should not inject technical crop profile grounding
        $greetingGrounding = AgronomyContextHelper::buildVerifiedCropGrounding(
            'Chôm chôm',
            'Xin chào'
        );
        $this->assertSame('', $greetingGrounding);

        // Question naming another crop should not mix in the sidebar filter crop
        $mixedFilterGrounding = AgronomyContextHelper::buildVerifiedCropGrounding(
            'Chôm chôm',
            'Xoài bị bệnh thán thư xử lý như thế nào?'
        );
        $this->assertStringContainsString('115/QĐ-TT-VPPN', $mixedFilterGrounding);
        $this->assertStringNotContainsString('Nephelium lappaceum', $mixedFilterGrounding);
    }

    public function test_agronomy_helper_builds_farmer_personal_context_without_leaking_gps_or_phone(): void
    {
        $province = new AdministrativeUnit(['code' => '82', 'name' => 'Tỉnh Đồng Tháp', 'level' => 'PROVINCE']);
        $commune = new AdministrativeUnit(['code' => '28405', 'name' => 'Xã Mỹ Đức Tây', 'level' => 'COMMUNE']);
        $commune->setRelation('parent', $province);

        $profile = new FarmerProfile([
            'farm_name' => 'Vườn Sầu Riêng Quốc Thái',
            'phone_contact' => '0901370772',
            'zalo_phone' => '0901370772',
        ]);
        $profile->setRelation('commune', $commune);

        $area = new ProductionArea([
            'name' => 'Khu A - Sầu riêng Ri6',
            'area_value' => '1.50',
            'area_unit' => 'ha',
            'farming_standard' => 'VietGAP',
            'exact_latitude' => '10.3456789',
            'exact_longitude' => '105.9876543',
        ]);
        $area->id = 42;
        $area->setRelation('commune', $commune);

        $farmer = new User([
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'phone' => '0901370772',
            'status' => 'ACTIVE',
        ]);
        $farmer->setRelation('farmerProfile', $profile);
        $farmer->setRelation('productionAreas', new Collection([$area]));

        $context = AgronomyContextHelper::buildFarmerPersonalContext($farmer, 42);

        $this->assertStringContainsString('Vườn Sầu Riêng Quốc Thái', $context);
        $this->assertStringContainsString('Khu A - Sầu riêng Ri6', $context);
        $this->assertStringContainsString('1.50 ha', $context);
        $this->assertStringContainsString('VietGAP', $context);
        $this->assertStringContainsString('Xã Mỹ Đức Tây, Tỉnh Đồng Tháp', $context);
        $this->assertStringNotContainsString('10.3456789', $context);
        $this->assertStringNotContainsString('105.9876543', $context);
        $this->assertStringNotContainsString('0901370772', $context);
    }

    public function test_suspended_farmer_receives_no_personal_orchard_context(): void
    {
        $profile = new FarmerProfile(['farm_name' => 'Vườn Bị Khóa']);
        $farmer = new User([
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'status' => 'SUSPENDED',
        ]);
        $farmer->setRelation('farmerProfile', $profile);
        $farmer->setRelation('productionAreas', new Collection([]));

        $context = AgronomyContextHelper::buildFarmerPersonalContext($farmer, null);
        $this->assertSame('', $context);
    }

    public function test_history_context_truncates_oversized_turns(): void
    {
        $hugeQuestion = str_repeat('Xoài bị bệnh thán thư ', 60);
        $context = AgronomyContextHelper::buildHistoryContext([
            'conversation_history' => [
                ['question' => $hugeQuestion, 'summary' => 'Tóm tắt ngắn'],
            ],
        ]);

        $this->assertLessThan(650, mb_strlen($context));
        $this->assertStringContainsString('...', $context);
    }

    public function test_ai_assistant_accepts_general_question_without_crop_name(): void
    {
        $mock = Mockery::mock(MekaAiService::class);
        $mock->shouldReceive('handleChat')
            ->once()
            ->withArgs(function (array $payload) {
                return ($payload['question'] ?? '') === 'Cách cải tạo đất phèn ở Nam Bộ?'
                    && empty($payload['crop_name']);
            })
            ->andReturn([
                'requestId' => 'meka_ai_general01',
                'cropName' => 'Cây trồng Nam Bộ',
                'summary' => 'Bón vôi và rửa phèn đầu vụ giúp ổn định pH đất.',
                'observedContext' => [],
                'careRecommendations' => ['Kiểm tra pH đất trước khi gieo trồng.'],
                'preventionMeasures' => [],
                'safetyDisclaimer' => '',
                'sources' => [],
                'answeredAt' => '2026-11-26T07:50:00+00:00',
            ]);

        $this->app->instance(MekaAiService::class, $mock);

        $farmer = $this->createActiveFarmer();
        $response = $this->actingAs($farmer, 'sanctum')->postJson('/api/farming/ai-assistant', [
            'question' => 'Cách cải tạo đất phèn ở Nam Bộ?',
        ]);

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.cropName', 'Cây trồng Nam Bộ');
    }

    public function test_image_validation_accepts_valid_png_and_rejects_invalid_format_or_oversized(): void
    {
        // 1x1 transparent PNG
        $tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
        $this->assertSame($tinyPng, AgronomyContextHelper::validateImageDataUrl($tinyPng));

        // Invalid MIME (GIF)
        try {
            AgronomyContextHelper::validateImageDataUrl('data:image/gif;base64,R0lGODlhAQABAAAAACw=');
            $this->fail('Expected RuntimeException for unsupported image/gif MIME.');
        } catch (RuntimeException $e) {
            $this->assertSame(422, $e->getCode());
        }

        // Oversized (> 4 MB decoded)
        $oversized = 'data:image/jpeg;base64,' . base64_encode(str_repeat('A', 4 * 1024 * 1024 + 16));
        try {
            AgronomyContextHelper::validateImageDataUrl($oversized);
            $this->fail('Expected RuntimeException for oversized image payload.');
        } catch (RuntimeException $e) {
            $this->assertSame(422, $e->getCode());
        }
    }

    public function test_ai_assistant_rejects_invalid_image_mime_422(): void
    {
        $farmer = $this->createActiveFarmer();
        $responseInvalid = $this->actingAs($farmer, 'sanctum')->postJson('/api/farming/ai-assistant', [
            'crop_name' => 'Xoài',
            'question' => '',
            'image_data_url' => 'data:image/gif;base64,R0lGODlhAQABAAAAACw=',
        ]);
        $responseInvalid->assertStatus(422)->assertJsonPath('success', false);
    }

    public function test_ai_assistant_accepts_image_only_without_text_when_mocked(): void
    {
        $tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
        $mock = Mockery::mock(MekaAiService::class);
        $mock->shouldReceive('handleChat')
            ->once()
            ->withArgs(fn (array $payload) => ($payload['image_data_url'] ?? '') === $tinyPng)
            ->andReturn([
                'requestId' => 'meka_ai_img01',
                'cropName' => 'Xoài',
                'summary' => 'Ảnh cho thấy dấu hiệu sơ bộ có thể liên quan đến đốm lá, cần kiểm tra thực tế tại vườn.',
                'observedContext' => ['Xuất hiện đốm tối màu trên phiến lá'],
                'careRecommendations' => ['Kiểm tra mặt dưới lá và độ ẩm tán cây.'],
                'preventionMeasures' => [],
                'safetyDisclaimer' => 'Nhận định từ hình ảnh chỉ mang tính gợi ý sơ bộ.',
                'sources' => [],
                'answeredAt' => '2026-11-26T07:50:00+00:00',
            ]);

        $this->app->instance(MekaAiService::class, $mock);

        $farmer = $this->createActiveFarmer();
        $responseValid = $this->actingAs($farmer, 'sanctum')->postJson('/api/farming/ai-assistant', [
            'crop_name' => 'Xoài',
            'question' => '',
            'image_data_url' => $tinyPng,
        ]);

        $responseValid->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.requestId', 'meka_ai_img01');
    }

    public function test_guest_is_restricted_to_greetings_and_intro_while_image_and_rag_require_login(): void
    {
        $tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

        // 1. Guest pure greeting succeeds with 0 Gemini / 0 RAG
        $greet = $this->postJson('/api/farming/ai-assistant', [
            'question' => 'Xin chào Meka AI',
        ]);
        $greet->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.sources', []);
        $this->assertStringContainsString('đăng nhập', (string) $greet->json('data.summary'));

        // 2. Guest intro / capability discovery succeeds with 0 Gemini / 0 RAG
        foreach ([
            'Meka AI làm được những gì?',
            'Cách sử dụng nhận diện sâu bệnh bằng ảnh?',
            'MEKAGREEN là gì?',
        ] as $introQuery) {
            $intro = $this->postJson('/api/farming/ai-assistant', [
                'question' => $introQuery,
            ]);
            $intro->assertStatus(200)
                ->assertJsonPath('success', true)
                ->assertJsonPath('data.sources', []);
            $this->assertStringContainsString('đăng nhập', (string) $intro->json('data.summary'));
        }

        // 3. Guest image upload (even with greeting text) is strictly blocked with 401 AUTH_REQUIRED_IMAGE
        $imgBlocked = $this->postJson('/api/farming/ai-assistant', [
            'crop_name' => 'Sầu riêng',
            'question' => 'Xin chào',
            'image_data_url' => $tinyPng,
        ]);
        $imgBlocked->assertStatus(401)
            ->assertJsonPath('success', false)
            ->assertJsonPath('error_code', 'AUTH_REQUIRED_IMAGE')
            ->assertJsonPath('retry_allowed', false);

        // 4. Guest RAG agronomy query is strictly blocked with 401 AUTH_REQUIRED_AI (never touches RAG/Gemini)
        $ragBlocked = $this->postJson('/api/farming/ai-assistant', [
            'crop_name' => 'Bưởi da xanh',
            'question' => 'Ngưỡng độ mặn nước tưới khuyến cáo của bưởi da xanh là bao nhiêu?',
        ]);
        $ragBlocked->assertStatus(401)
            ->assertJsonPath('success', false)
            ->assertJsonPath('error_code', 'AUTH_REQUIRED_AI')
            ->assertJsonPath('retry_allowed', false);

        // 5. Guest general non-agronomy AI question is also blocked to protect Gemini quota
        $generalBlocked = $this->postJson('/api/farming/ai-assistant', [
            'question' => 'React là gì?',
        ]);
        $generalBlocked->assertStatus(401)
            ->assertJsonPath('success', false)
            ->assertJsonPath('error_code', 'AUTH_REQUIRED_AI')
            ->assertJsonPath('retry_allowed', false);

        // 6. Guest text attachment is blocked with 401 AUTH_REQUIRED
        $attachBlocked = $this->postJson('/api/farming/ai-assistant', [
            'question' => 'Xin chào',
            'attachment_text' => ['name' => 'nhat_ky.txt', 'content' => 'Độ mặn 1.5‰'],
        ]);
        $attachBlocked->assertStatus(401)
            ->assertJsonPath('success', false)
            ->assertJsonPath('error_code', 'AUTH_REQUIRED')
            ->assertJsonPath('retry_allowed', false);
    }
}
