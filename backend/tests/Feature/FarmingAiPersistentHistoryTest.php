<?php

namespace Tests\Feature;

use App\Models\AiConversation;
use App\Models\AiMessage;
use App\Models\User;
use App\Services\MekaAi\MekaAiService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Mockery;
use RuntimeException;
use Tests\TestCase;

class FarmingAiPersistentHistoryTest extends TestCase
{
    use RefreshDatabase;

    protected function tearDown(): void
    {
        Mockery::close();
        parent::tearDown();
    }

    private function createUser(string $phone, string $role = 'FARMER', string $status = 'ACTIVE'): User
    {
        return User::create([
            'full_name' => 'Tài khoản Test ' . $phone,
            'phone' => $phone,
            'email' => null,
            'password' => bcrypt('Password123!'),
            'role' => $role,
            'account_type' => $role === 'FARMER' ? 'INDIVIDUAL' : null,
            'status' => $status,
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function fakeAiResponse(string $summary, string $cropName = 'Xoài', string $requestId = 'meka_ai_001'): array
    {
        return [
            'requestId' => $requestId,
            'cropName' => $cropName,
            'summary' => $summary,
            'observedContext' => ['Dấu hiệu sơ bộ tham khảo'],
            'careRecommendations' => ['Tỉa cành thông thoáng sau thu hoạch.'],
            'preventionMeasures' => ['Vệ sinh tàn dư lá bệnh quanh gốc.'],
            'safetyDisclaimer' => 'Thông tin mang tính tham khảo kỹ thuật canh tác.',
            'sources' => [],
            'answeredAt' => '2026-11-28T07:00:00+00:00',
        ];
    }

    public function test_active_user_creates_and_continues_conversation_with_authoritative_db_history(): void
    {
        $farmer = $this->createUser('0911000001');

        $mock = Mockery::mock(MekaAiService::class);
        $mock->shouldReceive('handleChat')
            ->once()
            ->withArgs(function (array $payload, ?User $user) use ($farmer) {
                return $user?->id === $farmer->id
                    && ($payload['question'] ?? '') === 'Xoài bị thán thư xử lý sao?'
                    && ($payload['conversation_history'] ?? null) === [];
            })
            ->andReturn($this->fakeAiResponse('Tỉa cành thông thoáng và vệ sinh lá bệnh trên xoài.', 'Xoài', 'meka_ai_turn1'));

        $mock->shouldReceive('handleChat')
            ->once()
            ->withArgs(function (array $payload, ?User $user) use ($farmer) {
                $history = $payload['conversation_history'] ?? [];
                return $user?->id === $farmer->id
                    && ($payload['question'] ?? '') === 'Bao trái khi nào thì hợp lý?'
                    && is_array($history)
                    && count($history) === 1
                    && ($history[0]['question'] ?? '') === 'Xoài bị thán thư xử lý sao?'
                    && str_contains((string) ($history[0]['summary'] ?? ''), 'Tỉa cành thông thoáng')
                    && ! str_contains(json_encode($history) ?: '', 'FAKE_INJECTED_HISTORY');
            })
            ->andReturn($this->fakeAiResponse('Nên bao trái xoài sau đậu quả 30–40 ngày.', 'Xoài', 'meka_ai_turn2'));

        $this->app->instance(MekaAiService::class, $mock);

        // Turn 1: creates new DB conversation & ignores spoofed client history
        $res1 = $this->actingAs($farmer, 'sanctum')->postJson('/api/farming/ai-assistant', [
            'crop_slug' => 'xoai',
            'crop_name' => 'Xoài',
            'category_key' => 'fruit',
            'topic_key' => 'pests_diseases',
            'growth_stage' => 'Sâu bệnh',
            'question' => 'Xoài bị thán thư xử lý sao?',
            'client_request_id' => 'req_turn_001',
            'conversation_history' => [
                ['question' => 'FAKE_INJECTED_HISTORY', 'summary' => 'FAKE_SUMMARY'],
            ],
        ]);

        $res1->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.requestId', 'meka_ai_turn1');

        $conversationId = (int) $res1->json('data.conversationId');
        $this->assertGreaterThan(0, $conversationId);
        $this->assertDatabaseCount('ai_conversations', 1);
        $this->assertDatabaseCount('ai_messages', 1);

        // Turn 2: continues saved DB conversation; spoofed client history is ignored in favor of DB turn 1
        $res2 = $this->actingAs($farmer, 'sanctum')->postJson('/api/farming/ai-assistant', [
            'conversation_id' => $conversationId,
            'crop_slug' => 'xoai',
            'crop_name' => 'Xoài',
            'category_key' => 'fruit',
            'topic_key' => 'planting_care',
            'growth_stage' => 'Trồng và chăm sóc',
            'question' => 'Bao trái khi nào thì hợp lý?',
            'client_request_id' => 'req_turn_002',
            'conversation_history' => [
                ['question' => 'FAKE_INJECTED_HISTORY', 'summary' => 'FAKE_SUMMARY'],
            ],
        ]);

        $res2->assertStatus(200)
            ->assertJsonPath('data.conversationId', $conversationId)
            ->assertJsonPath('data.requestId', 'meka_ai_turn2');

        $this->assertDatabaseCount('ai_conversations', 1);
        $this->assertDatabaseCount('ai_messages', 2);

        // Fetch conversation list & detail (simulates F5 / close tab / re-login)
        $listRes = $this->actingAs($farmer, 'sanctum')->getJson('/api/farming/ai-conversations');
        $listRes->assertStatus(200)
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.id', $conversationId)
            ->assertJsonPath('data.0.messageCount', 2);

        $detailRes = $this->actingAs($farmer, 'sanctum')->getJson("/api/farming/ai-conversations/{$conversationId}");
        $detailRes->assertStatus(200)
            ->assertJsonPath('meta.total', 2)
            ->assertJsonPath('data.messages.0.question', 'Xoài bị thán thư xử lý sao?')
            ->assertJsonPath('data.messages.1.question', 'Bao trái khi nào thì hợp lý?');
    }

    public function test_guest_does_not_persist_and_cannot_access_saved_conversation_endpoints(): void
    {
        $mock = Mockery::mock(MekaAiService::class);
        $mock->shouldReceive('handleChat')
            ->once()
            ->andReturn($this->fakeAiResponse('Xin chào khách vãng lai.', 'Cây trồng Nam Bộ', 'meka_ai_guest'));
        $this->app->instance(MekaAiService::class, $mock);

        // Guest agronomy/RAG query is blocked with 401 (0 AI calls, 0 DB persistence)
        $this->postJson('/api/farming/ai-assistant', [
            'question' => 'Đất phèn xử lý sao?',
        ])->assertStatus(401)->assertJsonPath('error_code', 'AUTH_REQUIRED_AI');

        // Guest pure greeting succeeds statelessly without persisting conversations
        $res = $this->postJson('/api/farming/ai-assistant', [
            'question' => 'Xin chào',
        ]);
        $res->assertStatus(200)
            ->assertJsonMissingPath('data.conversationId');

        $this->assertDatabaseCount('ai_conversations', 0);
        $this->assertDatabaseCount('ai_messages', 0);

        // Guest attempting to attach to a conversation_id is rejected with 401
        $this->postJson('/api/farming/ai-assistant', [
            'conversation_id' => 1,
            'question' => 'Tiếp tục hội thoại',
        ])->assertStatus(401);

        $this->getJson('/api/farming/ai-conversations')->assertStatus(401);
        $this->getJson('/api/farming/ai-conversations/1')->assertStatus(401);
        $this->deleteJson('/api/farming/ai-conversations/1')->assertStatus(401);
    }

    public function test_ownership_isolation_blocks_cross_account_access_continue_and_delete(): void
    {
        $userA = $this->createUser('0911000002');
        $userB = $this->createUser('0911000003');

        $convA = AiConversation::create([
            'user_id' => $userA->id,
            'title' => 'Hội thoại riêng của A',
            'crop_slug' => 'buoi',
            'crop_name' => 'Bưởi',
            'category_key' => 'fruit',
            'topic_key' => 'pests_diseases',
            'last_message_at' => now(),
        ]);

        AiMessage::create([
            'conversation_id' => $convA->id,
            'user_id' => $userA->id,
            'question' => 'Bưởi bị vàng lá?',
            'crop_slug' => 'buoi',
            'crop_name' => 'Bưởi',
            'category_key' => 'fruit',
            'topic_key' => 'pests_diseases',
            'topic_label' => 'Sâu bệnh',
            'response_json' => $this->fakeAiResponse('Kiểm tra rễ tơ và thoát nước.', 'Bưởi'),
        ]);

        // Ensure AI service is NEVER invoked when User B attempts to post into User A's conversation
        $mock = Mockery::mock(MekaAiService::class);
        $mock->shouldNotReceive('handleChat');
        $this->app->instance(MekaAiService::class, $mock);

        // User B list sees 0 conversations
        $this->actingAs($userB, 'sanctum')
            ->getJson('/api/farming/ai-conversations')
            ->assertStatus(200)
            ->assertJsonPath('meta.total', 0);

        // User B cannot view, delete, or append to User A's conversation
        $this->actingAs($userB, 'sanctum')
            ->getJson("/api/farming/ai-conversations/{$convA->id}")
            ->assertStatus(404);

        $this->actingAs($userB, 'sanctum')
            ->deleteJson("/api/farming/ai-conversations/{$convA->id}")
            ->assertStatus(404);

        $this->actingAs($userB, 'sanctum')
            ->postJson('/api/farming/ai-assistant', [
                'conversation_id' => $convA->id,
                'question' => 'Cố tình ghi vào hội thoại A',
            ])
            ->assertStatus(404);

        $this->assertDatabaseHas('ai_conversations', ['id' => $convA->id]);
        $this->assertDatabaseCount('ai_messages', 1);
    }

    public function test_suspended_user_cannot_access_or_persist_conversations(): void
    {
        $suspended = $this->createUser('0911000004', 'FARMER', 'SUSPENDED');

        $mock = Mockery::mock(MekaAiService::class);
        $mock->shouldReceive('handleChat')
            ->once()
            ->withArgs(fn (array $payload, ?User $user) => $user === null)
            ->andReturn($this->fakeAiResponse('Tư vấn chung.', 'Cây trồng Nam Bộ'));
        $this->app->instance(MekaAiService::class, $mock);

        $this->actingAs($suspended, 'sanctum')
            ->getJson('/api/farming/ai-conversations')
            ->assertStatus(403);

        $this->actingAs($suspended, 'sanctum')
            ->postJson('/api/farming/ai-assistant', [
                'conversation_id' => 99,
                'question' => 'Hỏi tiếp',
            ])
            ->assertStatus(403);

        $this->actingAs($suspended, 'sanctum')
            ->postJson('/api/farming/ai-assistant', [
                'question' => 'Hỏi chung khi bị khóa',
            ])
            ->assertStatus(401)
            ->assertJsonPath('error_code', 'AUTH_REQUIRED_AI');

        $this->actingAs($suspended, 'sanctum')
            ->postJson('/api/farming/ai-assistant', [
                'question' => 'Xin chào',
            ])
            ->assertStatus(200)
            ->assertJsonMissingPath('data.conversationId');

        $this->assertDatabaseCount('ai_conversations', 0);
        $this->assertDatabaseCount('ai_messages', 0);
    }

    public function test_failed_ai_call_does_not_persist_conversation_or_message(): void
    {
        $farmer = $this->createUser('0911000005');

        $mock = Mockery::mock(MekaAiService::class);
        $mock->shouldReceive('handleChat')
            ->once()
            ->andThrow(new RuntimeException('Không thể kết nối tới dịch vụ Meka AI: timeout', 502));
        $this->app->instance(MekaAiService::class, $mock);

        $this->actingAs($farmer, 'sanctum')
            ->postJson('/api/farming/ai-assistant', [
                'question' => 'Câu hỏi bị lỗi kết nối',
                'client_request_id' => 'req_fail_001',
            ])
            ->assertStatus(502)
            ->assertJsonPath('success', false);

        $this->assertDatabaseCount('ai_conversations', 0);
        $this->assertDatabaseCount('ai_messages', 0);
    }

    public function test_duplicate_client_request_id_is_deduplicated_without_calling_ai_twice(): void
    {
        $farmer = $this->createUser('0911000006');

        $mock = Mockery::mock(MekaAiService::class);
        $mock->shouldReceive('handleChat')
            ->once()
            ->andReturn($this->fakeAiResponse('Kết quả đã lưu duy nhất.', 'Xoài', 'meka_ai_dedup'));
        $this->app->instance(MekaAiService::class, $mock);

        $payload = [
            'crop_slug' => 'xoai',
            'crop_name' => 'Xoài',
            'question' => 'Tỉa cành xoài sau thu hoạch?',
            'client_request_id' => 'req_same_uuid_12345',
        ];

        $first = $this->actingAs($farmer, 'sanctum')->postJson('/api/farming/ai-assistant', $payload);
        $first->assertStatus(200)
            ->assertJsonPath('data.requestId', 'meka_ai_dedup');

        $second = $this->actingAs($farmer, 'sanctum')->postJson('/api/farming/ai-assistant', $payload);
        $second->assertStatus(200)
            ->assertJsonPath('data.conversationId', $first->json('data.conversationId'))
            ->assertJsonPath('data.messageId', $first->json('data.messageId'))
            ->assertJsonPath('data.deduplicated', true);

        $this->assertDatabaseCount('ai_conversations', 1);
        $this->assertDatabaseCount('ai_messages', 1);
    }

    public function test_base64_image_and_secrets_are_never_persisted_in_database(): void
    {
        $farmer = $this->createUser('0911000007');
        $tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

        $mock = Mockery::mock(MekaAiService::class);
        $mock->shouldReceive('handleChat')
            ->once()
            ->andReturn([
                'requestId' => 'meka_ai_img_safe',
                'cropName' => 'Xoài',
                'summary' => 'Gợi ý sơ bộ từ hình ảnh lá xoài.',
                'observedContext' => ['Đốm nâu trên mép lá'],
                'careRecommendations' => ['Kiểm tra vườn trực tiếp.'],
                'preventionMeasures' => [],
                'safetyDisclaimer' => 'Nhận định từ hình ảnh chỉ mang tính gợi ý sơ bộ.',
                'sources' => [],
                'answeredAt' => '2026-11-28T07:05:00+00:00',
                'apiKey' => 'SHOULD_NOT_BE_STORED',
                'imageDataUrl' => $tinyPng,
            ]);
        $this->app->instance(MekaAiService::class, $mock);

        $res = $this->actingAs($farmer, 'sanctum')->postJson('/api/farming/ai-assistant', [
            'crop_slug' => 'xoai',
            'crop_name' => 'Xoài',
            'question' => 'Xem giúp lá xoài này',
            'image_data_url' => $tinyPng,
            'attached_image_name' => 'C:\\Users\\demo\\la_xoai_01.png',
            'client_request_id' => 'req_img_001',
        ]);

        $res->assertStatus(200);

        $rawRow = DB::table('ai_messages')->first();
        $this->assertNotNull($rawRow);
        $this->assertSame('la_xoai_01.png', $rawRow->attached_image_name);
        $serialized = json_encode($rawRow) ?: '';
        $this->assertStringNotContainsString('base64,', $serialized);
        $this->assertStringNotContainsString('data:image', $serialized);
        $this->assertStringNotContainsString('SHOULD_NOT_BE_STORED', $serialized);
    }

    public function test_pagination_and_limits_are_enforced_and_owner_can_delete_cascade(): void
    {
        $farmer = $this->createUser('0911000008');

        $convIds = [];
        for ($i = 1; $i <= 25; $i++) {
            $conv = AiConversation::create([
                'user_id' => $farmer->id,
                'title' => "Hội thoại số {$i}",
                'crop_name' => 'Lúa',
                'category_key' => 'rice',
                'topic_key' => 'planting_care',
                'last_message_at' => now()->subMinutes(30 - $i),
            ]);
            $convIds[] = $conv->id;
        }

        // Seed 55 messages inside the newest conversation
        $newestConvId = end($convIds);
        for ($m = 1; $m <= 55; $m++) {
            AiMessage::create([
                'conversation_id' => $newestConvId,
                'user_id' => $farmer->id,
                'question' => "Câu hỏi {$m}",
                'crop_name' => 'Lúa',
                'category_key' => 'rice',
                'topic_key' => 'planting_care',
                'topic_label' => 'Trồng và chăm sóc',
                'response_json' => $this->fakeAiResponse("Trả lời {$m}", 'Lúa', "req_{$m}"),
            ]);
        }

        // Paginated conversation list
        $page1 = $this->actingAs($farmer, 'sanctum')->getJson('/api/farming/ai-conversations?per_page=10&page=1');
        $page1->assertStatus(200)
            ->assertJsonCount(10, 'data')
            ->assertJsonPath('meta.total', 25)
            ->assertJsonPath('meta.hasMore', true)
            ->assertJsonPath('data.0.id', $newestConvId);

        // Oversized per_page is clamped to 50
        $clampedList = $this->actingAs($farmer, 'sanctum')->getJson('/api/farming/ai-conversations?per_page=999');
        $clampedList->assertStatus(200)
            ->assertJsonPath('meta.perPage', 50);

        // Paginated messages inside conversation + clamped per_page=100
        $msgPage1 = $this->actingAs($farmer, 'sanctum')->getJson("/api/farming/ai-conversations/{$newestConvId}?per_page=20&page=1");
        $msgPage1->assertStatus(200)
            ->assertJsonCount(20, 'data.messages')
            ->assertJsonPath('meta.total', 55)
            ->assertJsonPath('meta.hasMore', true);

        $clampedMsgs = $this->actingAs($farmer, 'sanctum')->getJson("/api/farming/ai-conversations/{$newestConvId}?per_page=500");
        $clampedMsgs->assertStatus(200)
            ->assertJsonPath('meta.perPage', 100);

        // Owner deletes conversation -> cascade deletes all 55 messages
        $this->actingAs($farmer, 'sanctum')
            ->deleteJson("/api/farming/ai-conversations/{$newestConvId}")
            ->assertStatus(200)
            ->assertJsonPath('success', true);

        $this->assertDatabaseMissing('ai_conversations', ['id' => $newestConvId]);
        $this->assertDatabaseCount('ai_messages', 0);
    }
}
