<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AiConversation;
use App\Models\AiMessage;
use App\Models\User;
use App\Services\MekaAi\MekaAiService;
use App\Services\MekaAi\MekaAiServiceException;
use App\Services\MekaAi\SouthernAgronomyKnowledgeBase;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use RuntimeException;
use Throwable;

class FarmingAiController extends Controller
{
    private const MAX_CONTEXT_TURNS = 6;
    private const DEFAULT_CONVERSATIONS_PER_PAGE = 20;
    private const MAX_CONVERSATIONS_PER_PAGE = 50;
    private const DEFAULT_MESSAGES_PER_PAGE = 50;
    private const MAX_MESSAGES_PER_PAGE = 100;
    private const DEFAULT_CROP_NAME = 'Cây trồng Nam Bộ';
    private const DEFAULT_TOPIC_KEY = 'planting_care';
    private const DEFAULT_TOPIC_LABEL = 'Trồng và chăm sóc';

    public function __construct(private MekaAiService $aiService)
    {
    }

    /**
     * Handle a Meka AI farming consultation request.
     * Endpoint: POST /api/farming/ai-assistant
     *
     * - Guest: stateless call using bounded client conversation_history, no DB persistence.
     * - ACTIVE authenticated user: authoritative DB history (never trusts client history for saved threads),
     *   client_request_id deduplication, persists ONLY on successful AI response (no base64/API keys in DB).
     */
    public function ask(Request $request): JsonResponse
    {
        try {
            $authUser = $request->user('sanctum') ?? Auth::guard('web')->user();

            $conversationId = $this->parseOptionalPositiveInt(
                $request->input('conversation_id') ?? $request->input('conversationId'),
                'conversation_id'
            );
            $clientRequestId = $this->parseOptionalClientRequestId(
                $request->input('client_request_id') ?? $request->input('clientRequestId')
            );

            if ($authUser instanceof User && $authUser->status !== 'ACTIVE') {
                if ($conversationId !== null) {
                    return response()->json([
                        'success' => false,
                        'message' => 'Tài khoản đang bị tạm khóa, không thể truy cập hội thoại đã lưu.',
                    ], 403);
                }
                $user = null;
            } else {
                $user = $authUser instanceof User ? $authUser : null;
            }

            if ($user === null && $conversationId !== null) {
                return response()->json([
                    'success' => false,
                    'message' => 'Vui lòng đăng nhập để tiếp tục hội thoại đã lưu.',
                ], 401);
            }

            $conversation = null;
            if ($user !== null && $conversationId !== null) {
                $conversation = AiConversation::ownedBy($user->id)->find($conversationId);
                if (! $conversation) {
                    return response()->json([
                        'success' => false,
                        'message' => 'Không tìm thấy hội thoại hoặc bạn không có quyền truy cập.',
                    ], 404);
                }
            }

            // Idempotency / duplicate-request protection BEFORE calling Gemini API
            if ($user !== null && $clientRequestId !== null) {
                $existing = AiMessage::with('conversation')
                    ->where('user_id', $user->id)
                    ->where('client_request_id', $clientRequestId)
                    ->first();

                if ($existing !== null) {
                    if ($conversation !== null && $existing->conversation_id !== $conversation->id) {
                        return response()->json([
                            'success' => false,
                            'message' => 'Mã yêu cầu đã được sử dụng cho một hội thoại khác.',
                        ], 409);
                    }

                    return response()->json([
                        'success' => true,
                        'data' => array_merge($existing->response_json ?? [], [
                            'conversationId' => $existing->conversation_id,
                            'messageId' => $existing->id,
                            'conversationTitle' => (string) ($existing->conversation?->title ?? ''),
                            'deduplicated' => true,
                        ]),
                    ], 200);
                }
            }

            $servicePayload = $request->all();

            // Guest Access Gate (Quota & RAG Protection):
            // - Guests can ONLY send basic greetings or short Meka AI intro questions (0 RAG, 0 Gemini quota).
            // - All image recognition, file/Drive attachments, RAG agronomy, and deep AI queries require login.
            if ($user === null) {
                $rawDriveUrl = trim((string) ($servicePayload['drive_url'] ?? $servicePayload['driveUrl'] ?? ''));
                if ($rawDriveUrl !== '') {
                    return response()->json([
                        'success' => false,
                        'error_code' => 'AUTH_REQUIRED',
                        'retry_allowed' => false,
                        'message' => 'Vui lòng đăng nhập tài khoản MEKAGREEN để đính kèm tệp qua liên kết Google Drive.',
                    ], 401);
                }

                $rawImageDataUrl = trim((string) ($servicePayload['image_data_url'] ?? $servicePayload['imageDataUrl'] ?? ''));
                if ($rawImageDataUrl !== '') {
                    return response()->json([
                        'success' => false,
                        'error_code' => 'AUTH_REQUIRED_IMAGE',
                        'retry_allowed' => false,
                        'message' => 'Vui lòng đăng nhập tài khoản MEKAGREEN để sử dụng tính năng nhận diện dấu hiệu sâu bệnh bằng hình ảnh.',
                    ], 401);
                }

                $rawAttachment = $servicePayload['attachment_text'] ?? null;
                $hasAttachment = (is_string($rawAttachment) && trim($rawAttachment) !== '')
                    || (is_array($rawAttachment) && count($rawAttachment) > 0);
                if ($hasAttachment) {
                    return response()->json([
                        'success' => false,
                        'error_code' => 'AUTH_REQUIRED',
                        'retry_allowed' => false,
                        'message' => 'Vui lòng đăng nhập tài khoản MEKAGREEN để gửi tệp đính kèm cho Meka AI.',
                    ], 401);
                }

                $rawQuestion = trim((string) ($servicePayload['question'] ?? $servicePayload['message'] ?? ''));
                if ($rawQuestion === '') {
                    return response()->json([
                        'success' => false,
                        'message' => 'Thông tin câu hỏi chưa hợp lệ. Vui lòng nhập câu hỏi hoặc đăng nhập để gửi ảnh.',
                    ], 422);
                }

                $lowerQuestion = mb_strtolower($rawQuestion);
                if (
                    ! SouthernAgronomyKnowledgeBase::isPureGreeting($lowerQuestion)
                    && ! SouthernAgronomyKnowledgeBase::isGuestIntroQuery($lowerQuestion)
                ) {
                    return response()->json([
                        'success' => false,
                        'error_code' => 'AUTH_REQUIRED_AI',
                        'retry_allowed' => false,
                        'message' => 'Vui lòng đăng nhập tài khoản MEKAGREEN để đặt câu hỏi kỹ thuật nông vụ (RAG) và nhận tư vấn chuyên sâu từ Meka AI.',
                    ], 401);
                }
            }

            // Validate, whitelist and sanitize optional workspace_context BEFORE AI invocation
            $rawWorkspaceContext = $request->has('workspace_context')
                ? $request->input('workspace_context')
                : ($request->has('workspaceContext') ? $request->input('workspaceContext') : null);
            $sanitizedWorkspaceContext = MekaAiService::sanitizeWorkspaceContext($rawWorkspaceContext);
            unset($servicePayload['workspace_context'], $servicePayload['workspaceContext']);
            if ($sanitizedWorkspaceContext !== null) {
                $servicePayload['workspace_context'] = $sanitizedWorkspaceContext;
            }

            // Requirement #4: For authenticated users, NEVER trust client-supplied conversation_history
            if ($user !== null) {
                unset(
                    $servicePayload['conversation_history'],
                    $servicePayload['conversationHistory'],
                    $servicePayload['past_conversations'],
                    $servicePayload['pastConversations']
                );

                if ($conversation !== null) {
                    $servicePayload['conversation_history'] = AiMessage::where('conversation_id', $conversation->id)
                        ->where('user_id', $user->id)
                        ->orderByDesc('id')
                        ->limit(self::MAX_CONTEXT_TURNS)
                        ->get()
                        ->reverse()
                        ->values()
                        ->map(static fn (AiMessage $msg): array => [
                            'question' => (string) $msg->question,
                            'summary' => (string) ($msg->response_json['summary'] ?? ''),
                        ])
                        ->all();
                } else {
                    $servicePayload['conversation_history'] = [];
                }
            }

            $structured = $this->aiService->handleChat($servicePayload, $user);

            // Persist ONLY after AI succeeds, and ONLY for ACTIVE authenticated users
            if ($user !== null) {
                $persisted = $this->persistSuccessfulTurn(
                    $user,
                    $conversation,
                    $request,
                    $structured,
                    $clientRequestId
                );

                $structured['conversationId'] = $persisted['conversationId'];
                $structured['messageId'] = $persisted['messageId'];
                $structured['conversationTitle'] = $persisted['conversationTitle'];
                if ($persisted['deduplicated']) {
                    $structured['deduplicated'] = true;
                }
            }

            return response()->json([
                'success' => true,
                'data' => $structured,
            ], 200);
        } catch (RuntimeException $e) {
            $code = (int) $e->getCode();
            $status = in_array($code, [400, 401, 403, 404, 409, 422, 429, 500, 502, 503, 504], true)
                ? $code
                : 500;

            if ($status >= 500 || in_array($status, [401, 403], true)) {
                Log::warning('Meka AI controller handled runtime failure', [
                    'status' => $status,
                    'detail' => MekaAiService::redactSensitiveText($e->getMessage()),
                ]);
            }

            $errorBody = [
                'success' => false,
                'message' => $this->toSafeClientErrorMessage($e->getMessage(), $status),
            ];

            if ($e instanceof MekaAiServiceException) {
                $errorBody['error_code'] = $e->errorCode;
                $errorBody['retry_allowed'] = $e->retryAllowed;
                if ($e->retryAfterSeconds !== null) {
                    $errorBody['retry_after_seconds'] = $e->retryAfterSeconds;
                }
            }

            return response()->json($errorBody, $status);
        } catch (Throwable $e) {
            Log::error('Meka AI unexpected error', [
                'exception' => get_class($e),
                'detail' => MekaAiService::redactSensitiveText($e->getMessage()),
            ]);

            return response()->json([
                'success' => false,
                'message' => 'Meka AI hiện đang tạm gián đoạn. Vui lòng thử lại sau ít phút.',
            ], 500);
        }
    }

    /**
     * Never leak internal config names, API keys, cURL errors, or raw provider messages to clients.
     */
    private function toSafeClientErrorMessage(string $rawMessage, int $status): string
    {
        $containsSensitiveOrTechnical = (bool) preg_match(
            '/OPENAI_API_KEY|\.env|cURL|curl|stack|exception|SQLSTATE|Bearer|x-goog-api-key|sk-|AIza|AQ\.|gemini-|quota|HTTP\s*[45]\d\d/i',
            $rawMessage
        );

        $isSafeUserMessage = in_array($status, [400, 404, 409, 422, 429, 502, 503, 504], true)
            && ! $containsSensitiveOrTechnical;

        if ($isSafeUserMessage && trim($rawMessage) !== '') {
            return $rawMessage;
        }

        return match ($status) {
            429 => 'Meka AI đang có nhiều lượt hỏi cùng lúc. Vui lòng chờ một lát rồi thử lại.',
            504 => 'Meka AI phản hồi lâu hơn bình thường. Vui lòng thử lại sau ít phút.',
            503 => 'Meka AI hiện đang tạm bận do lượng truy cập tăng cao. Vui lòng thử lại sau ít phút.',
            502 => 'Không thể kết nối tới Meka AI lúc này. Vui lòng kiểm tra đường truyền mạng và thử lại.',
            default => 'Meka AI hiện đang tạm gián đoạn. Vui lòng thử lại sau ít phút.',
        };
    }

    /**
     * List paginated AI conversations owned by the active authenticated user.
     * Endpoint: GET /api/farming/ai-conversations
     */
    public function indexConversations(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $perPage = $this->clampPerPage(
            $request->query('per_page'),
            self::DEFAULT_CONVERSATIONS_PER_PAGE,
            self::MAX_CONVERSATIONS_PER_PAGE
        );

        $paginator = AiConversation::ownedBy($user->id)
            ->withCount('messages')
            ->orderByDesc('last_message_at')
            ->orderByDesc('id')
            ->paginate($perPage);

        $items = collect($paginator->items())
            ->map(fn (AiConversation $conv): array => $this->serializeConversationSummary($conv))
            ->values()
            ->all();

        return response()->json([
            'success' => true,
            'data' => $items,
            'meta' => [
                'currentPage' => $paginator->currentPage(),
                'lastPage' => $paginator->lastPage(),
                'perPage' => $paginator->perPage(),
                'total' => $paginator->total(),
                'hasMore' => $paginator->hasMorePages(),
            ],
        ], 200);
    }

    /**
     * Retrieve a single owned AI conversation with its paginated messages.
     * Endpoint: GET /api/farming/ai-conversations/{id}
     */
    public function showConversation(Request $request, int $id): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $conversation = AiConversation::ownedBy($user->id)
            ->withCount('messages')
            ->find($id);

        if (! $conversation) {
            return response()->json([
                'success' => false,
                'message' => 'Không tìm thấy hội thoại hoặc bạn không có quyền truy cập.',
            ], 404);
        }

        $perPage = $this->clampPerPage(
            $request->query('per_page'),
            self::DEFAULT_MESSAGES_PER_PAGE,
            self::MAX_MESSAGES_PER_PAGE
        );

        $messagesPaginator = AiMessage::where('conversation_id', $conversation->id)
            ->where('user_id', $user->id)
            ->orderBy('id', 'asc')
            ->paginate($perPage);

        $messages = collect($messagesPaginator->items())
            ->map(fn (AiMessage $msg): array => $this->serializeMessage($msg))
            ->values()
            ->all();

        return response()->json([
            'success' => true,
            'data' => [
                'conversation' => $this->serializeConversationSummary($conversation),
                'messages' => $messages,
            ],
            'meta' => [
                'currentPage' => $messagesPaginator->currentPage(),
                'lastPage' => $messagesPaginator->lastPage(),
                'perPage' => $messagesPaginator->perPage(),
                'total' => $messagesPaginator->total(),
                'hasMore' => $messagesPaginator->hasMorePages(),
            ],
        ], 200);
    }

    /**
     * Delete an owned AI conversation and cascade-delete all its messages.
     * Endpoint: DELETE /api/farming/ai-conversations/{id}
     */
    public function destroyConversation(Request $request, int $id): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $conversation = AiConversation::ownedBy($user->id)->find($id);

        if (! $conversation) {
            return response()->json([
                'success' => false,
                'message' => 'Không tìm thấy hội thoại hoặc bạn không có quyền truy cập.',
            ], 404);
        }

        $conversation->delete();

        return response()->json([
            'success' => true,
            'message' => 'Đã xóa hội thoại.',
        ], 200);
    }

    /**
     * @param array<string, mixed> $structured
     * @return array{conversationId: int, messageId: int, conversationTitle: string, deduplicated: bool}
     */
    private function persistSuccessfulTurn(
        User $user,
        ?AiConversation $conversation,
        Request $request,
        array $structured,
        ?string $clientRequestId
    ): array {
        $rawQuestion = trim((string) ($request->input('question') ?? $request->input('message') ?? ''));
        $attachedImageName = $this->sanitizeImageFilename(
            $request->input('attached_image_name') ?? $request->input('attachedImageName')
        );
        $hasImagePayload = is_string($request->input('image_data_url') ?? $request->input('imageDataUrl'))
            && trim((string) ($request->input('image_data_url') ?? $request->input('imageDataUrl'))) !== '';

        $questionToStore = $rawQuestion !== ''
            ? mb_substr($rawQuestion, 0, 1500)
            : ($hasImagePayload
                ? 'Quan sát sơ bộ hình ảnh cây trồng đính kèm và gợi ý hướng kiểm tra an toàn.'
                : 'Yêu cầu tư vấn canh tác.');

        if ($attachedImageName === null && $hasImagePayload) {
            $attachedImageName = 'anh_cay_trong';
        }

        $cropSlug = $this->sanitizeShortString(
            $request->input('crop_slug') ?? $request->input('cropSlug'),
            120
        );
        $cropName = $this->sanitizeShortString(
            $structured['cropName'] ?? $request->input('crop_name') ?? $request->input('cropName'),
            150
        ) ?? self::DEFAULT_CROP_NAME;
        $categoryKey = $this->sanitizeShortString(
            $request->input('category_key') ?? $request->input('categoryKey'),
            60
        ) ?? 'other';
        $topicKey = $this->sanitizeShortString(
            $request->input('topic_key') ?? $request->input('topicKey'),
            60
        ) ?? self::DEFAULT_TOPIC_KEY;
        $topicLabel = $this->sanitizeShortString(
            $request->input('growth_stage') ?? $request->input('growthStage'),
            120
        ) ?? self::DEFAULT_TOPIC_LABEL;

        // Strictly whitelist safe structured fields (never persist base64 images, raw payloads, or secrets)
        $safeResponse = [
            'requestId' => (string) ($structured['requestId'] ?? ''),
            'cropName' => $cropName,
            'summary' => (string) ($structured['summary'] ?? ''),
            'observedContext' => $this->normalizeStringList($structured['observedContext'] ?? []),
            'careRecommendations' => $this->normalizeStringList($structured['careRecommendations'] ?? []),
            'preventionMeasures' => $this->normalizeStringList($structured['preventionMeasures'] ?? []),
            'safetyDisclaimer' => (string) ($structured['safetyDisclaimer'] ?? ''),
            'sources' => $this->normalizeSources($structured['sources'] ?? []),
            'answeredAt' => (string) ($structured['answeredAt'] ?? gmdate('c')),
        ];

        $title = mb_substr($questionToStore, 0, 180);

        try {
            return DB::transaction(function () use (
                $user,
                $conversation,
                $title,
                $cropSlug,
                $cropName,
                $categoryKey,
                $topicKey,
                $topicLabel,
                $questionToStore,
                $attachedImageName,
                $safeResponse,
                $clientRequestId
            ): array {
                $now = now();

                if ($conversation === null) {
                    $conversation = AiConversation::create([
                        'user_id' => $user->id,
                        'title' => $title,
                        'crop_slug' => $cropSlug,
                        'crop_name' => $cropName,
                        'category_key' => $categoryKey,
                        'topic_key' => $topicKey,
                        'last_message_at' => $now,
                    ]);
                } else {
                    $conversation->update([
                        'crop_slug' => $cropSlug,
                        'crop_name' => $cropName,
                        'category_key' => $categoryKey,
                        'topic_key' => $topicKey,
                        'last_message_at' => $now,
                    ]);
                }

                $message = AiMessage::create([
                    'conversation_id' => $conversation->id,
                    'user_id' => $user->id,
                    'client_request_id' => $clientRequestId,
                    'question' => $questionToStore,
                    'crop_slug' => $cropSlug,
                    'crop_name' => $cropName,
                    'category_key' => $categoryKey,
                    'topic_key' => $topicKey,
                    'topic_label' => $topicLabel,
                    'attached_image_name' => $attachedImageName,
                    'response_json' => $safeResponse,
                ]);

                return [
                    'conversationId' => $conversation->id,
                    'messageId' => $message->id,
                    'conversationTitle' => (string) $conversation->title,
                    'deduplicated' => false,
                ];
            });
        } catch (QueryException $e) {
            // Handle concurrent duplicate client_request_id race gracefully via unique index
            if ($clientRequestId !== null && (string) $e->getCode() === '23000') {
                $existing = AiMessage::with('conversation')
                    ->where('user_id', $user->id)
                    ->where('client_request_id', $clientRequestId)
                    ->first();

                if ($existing !== null) {
                    return [
                        'conversationId' => $existing->conversation_id,
                        'messageId' => $existing->id,
                        'conversationTitle' => (string) ($existing->conversation?->title ?? ''),
                        'deduplicated' => true,
                    ];
                }
            }

            throw $e;
        }
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeConversationSummary(AiConversation $conv): array
    {
        return [
            'id' => $conv->id,
            'title' => (string) $conv->title,
            'cropSlug' => (string) ($conv->crop_slug ?? ''),
            'cropName' => (string) ($conv->crop_name ?: self::DEFAULT_CROP_NAME),
            'categoryKey' => (string) ($conv->category_key ?: 'other'),
            'topicKey' => (string) ($conv->topic_key ?: self::DEFAULT_TOPIC_KEY),
            'messageCount' => (int) ($conv->messages_count ?? 0),
            'lastMessageAt' => $conv->last_message_at?->toIso8601String(),
            'createdAt' => $conv->created_at?->toIso8601String(),
            'updatedAt' => $conv->updated_at?->toIso8601String(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeMessage(AiMessage $msg): array
    {
        return [
            'id' => $msg->id,
            'conversationId' => $msg->conversation_id,
            'clientRequestId' => $msg->client_request_id,
            'question' => (string) $msg->question,
            'cropSlug' => (string) ($msg->crop_slug ?? ''),
            'cropName' => (string) ($msg->crop_name ?: self::DEFAULT_CROP_NAME),
            'categoryKey' => (string) ($msg->category_key ?: 'other'),
            'topicKey' => (string) ($msg->topic_key ?: self::DEFAULT_TOPIC_KEY),
            'topicLabel' => (string) ($msg->topic_label ?: self::DEFAULT_TOPIC_LABEL),
            'attachedImageName' => $msg->attached_image_name,
            'response' => $msg->response_json,
            'createdAt' => $msg->created_at?->toIso8601String(),
        ];
    }

    private function parseOptionalPositiveInt(mixed $raw, string $fieldName): ?int
    {
        if ($raw === null || $raw === '') {
            return null;
        }
        if (is_int($raw)) {
            if ($raw > 0) {
                return $raw;
            }
            throw new RuntimeException("Tham số {$fieldName} không hợp lệ.", 422);
        }
        if (is_string($raw) && preg_match('/^[1-9][0-9]*$/', trim($raw))) {
            return (int) trim($raw);
        }

        throw new RuntimeException("Tham số {$fieldName} không hợp lệ.", 422);
    }

    private function parseOptionalClientRequestId(mixed $raw): ?string
    {
        if ($raw === null || $raw === '') {
            return null;
        }
        if (! is_string($raw)) {
            throw new RuntimeException('Tham số client_request_id không hợp lệ.', 422);
        }
        $trimmed = trim($raw);
        if ($trimmed === '') {
            return null;
        }
        if (strlen($trimmed) > 64 || ! preg_match('/^[A-Za-z0-9._-]+$/', $trimmed)) {
            throw new RuntimeException('Tham số client_request_id không hợp lệ.', 422);
        }

        return $trimmed;
    }

    private function sanitizeShortString(mixed $raw, int $maxLength): ?string
    {
        if (! is_string($raw)) {
            return null;
        }
        $trimmed = trim($raw);
        if ($trimmed === '') {
            return null;
        }

        return mb_substr($trimmed, 0, $maxLength);
    }

    private function sanitizeImageFilename(mixed $raw): ?string
    {
        if (! is_string($raw)) {
            return null;
        }
        $trimmed = trim($raw);
        if ($trimmed === '' || stripos($trimmed, 'data:') === 0 || stripos($trimmed, ';base64,') !== false) {
            return null;
        }
        $clean = basename(str_replace('\\', '/', $trimmed));
        $clean = preg_replace('/[\x00-\x1F\x7F]+/u', '', $clean) ?? '';
        $clean = trim($clean);
        if ($clean === '' || $clean === '.' || $clean === '..') {
            return null;
        }

        return mb_substr($clean, 0, 255);
    }

    /**
     * @return array<int, string>
     */
    private function normalizeStringList(mixed $items): array
    {
        if (! is_array($items)) {
            return [];
        }

        return array_values(array_filter(array_map(static fn ($v): string => trim((string) $v), $items)));
    }

    /**
     * @return array<int, array<string, string>>
     */
    private function normalizeSources(mixed $sources): array
    {
        if (! is_array($sources)) {
            return [];
        }

        $clean = [];
        foreach ($sources as $src) {
            if (! is_array($src)) {
                continue;
            }
            $entry = [
                'id' => trim((string) ($src['id'] ?? '')),
                'title' => trim((string) ($src['title'] ?? '')),
                'organization' => trim((string) ($src['organization'] ?? '')),
            ];
            if (! empty($src['legalDecisionNo']) && is_string($src['legalDecisionNo'])) {
                $entry['legalDecisionNo'] = trim($src['legalDecisionNo']);
            }
            if (! empty($src['url']) && is_string($src['url'])) {
                $entry['url'] = trim($src['url']);
            }
            if (! empty($src['sectionRef']) && is_string($src['sectionRef'])) {
                $entry['sectionRef'] = trim($src['sectionRef']);
            }
            if (! empty($src['evidenceIds']) && is_array($src['evidenceIds'])) {
                $cleanEvidenceIds = [];
                foreach ($src['evidenceIds'] as $eid) {
                    $norm = strtoupper(trim((string) $eid));
                    if (preg_match('/^E\d+$/', $norm) === 1 && ! in_array($norm, $cleanEvidenceIds, true)) {
                        $cleanEvidenceIds[] = $norm;
                    }
                }
                if (count($cleanEvidenceIds) > 0) {
                    $entry['evidenceIds'] = $cleanEvidenceIds;
                }
            }
            if (! empty($src['contentVerificationStatus']) && is_string($src['contentVerificationStatus'])) {
                $allowedStatuses = ['verified_original', 'partially_verified', 'unverified_reference'];
                $normStatus = trim($src['contentVerificationStatus']);
                if (in_array($normStatus, $allowedStatuses, true)) {
                    $entry['contentVerificationStatus'] = $normStatus;
                }
            }
            if ($entry['title'] !== '') {
                $clean[] = $entry;
            }
        }

        return $clean;
    }

    private function clampPerPage(mixed $raw, int $default, int $max): int
    {
        if ($raw === null || $raw === '') {
            return $default;
        }
        $value = (int) $raw;
        if ($value < 1) {
            return $default;
        }

        return min($value, $max);
    }
}
