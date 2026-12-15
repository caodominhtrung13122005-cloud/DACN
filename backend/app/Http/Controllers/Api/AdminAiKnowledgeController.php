<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AgronomyKnowledgeChunk;
use App\Models\KnowledgeSource;
use App\Models\User;
use App\Services\AdminAiKnowledgeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use InvalidArgumentException;

/**
 * GĐ8.2 Admin AI Knowledge Center API Controller.
 * Protected by `auth:sanctum`, `active`, and `role:ADMIN` middleware.
 */
class AdminAiKnowledgeController extends Controller
{
    public function __construct(
        private readonly AdminAiKnowledgeService $service
    ) {}

    public function dashboard(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => $this->service->getDashboardStats(),
        ], 200);
    }

    public function sources(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'q' => ['nullable', 'string', 'max:120'],
            'verification_status' => ['nullable', 'string', Rule::in(KnowledgeSource::VERIFICATION_STATUSES)],
            'source_tier' => ['nullable', 'string', Rule::in(KnowledgeSource::SOURCE_TIERS)],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        return response()->json(array_merge(
            ['success' => true],
            $this->service->listSources($validated)
        ), 200);
    }

    public function showSource(int $id): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => $this->service->getSourceDetail($id),
        ], 200);
    }

    public function reviewSource(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'action' => ['required', 'string', Rule::in(['verify', 'archive', 'return_to_draft'])],
            'reason' => ['nullable', 'string', 'max:500'],
        ]);

        /** @var User $admin */
        $admin = $request->user();

        try {
            $updated = $this->service->reviewSource(
                $id,
                (string) $validated['action'],
                (string) ($validated['reason'] ?? ''),
                $admin
            );
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }

        return response()->json([
            'success' => true,
            'message' => 'Đã cập nhật trạng thái kiểm duyệt nguồn tài liệu.',
            'data' => $updated,
        ], 200);
    }

    public function chunks(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'q' => ['nullable', 'string', 'max:160'],
            'crop_slug' => ['nullable', 'string', 'max:100'],
            'topic_key' => ['nullable', 'string', Rule::in(AgronomyKnowledgeChunk::TOPIC_KEYS)],
            'knowledge_source_id' => ['nullable', 'integer', 'min:1'],
            'verification_status' => ['nullable', 'string', Rule::in(AgronomyKnowledgeChunk::VERIFICATION_STATUSES)],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        return response()->json(array_merge(
            ['success' => true],
            $this->service->listChunks($validated)
        ), 200);
    }

    public function showChunk(int $id): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => $this->service->getChunkDetail($id),
        ], 200);
    }

    public function checkDuplicates(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'crop_slug' => ['required', 'string', 'max:100'],
            'topic_key' => ['required', 'string', Rule::in(AgronomyKnowledgeChunk::TOPIC_KEYS)],
            'content' => ['required', 'string', 'min:10', 'max:10000'],
            'exclude_chunk_id' => ['nullable', 'integer', 'min:1'],
        ]);

        return response()->json([
            'success' => true,
            'data' => $this->service->checkDuplicates(
                (string) $validated['crop_slug'],
                (string) $validated['topic_key'],
                (string) $validated['content'],
                isset($validated['exclude_chunk_id']) ? (int) $validated['exclude_chunk_id'] : null
            ),
        ], 200);
    }

    public function storeChunk(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'chunk_code' => ['nullable', 'string', 'max:90'],
            'crop_slug' => ['required', 'string', 'max:100'],
            'category_key' => ['nullable', 'string', 'max:50'],
            'topic_key' => ['required', 'string', Rule::in(AgronomyKnowledgeChunk::TOPIC_KEYS)],
            'stage_code' => ['nullable', 'string', 'max:50'],
            'region_scope' => ['nullable', 'string', 'max:80'],
            'variety_scope' => ['nullable', 'string', 'max:120'],
            'intent_tags' => ['nullable', 'array', 'max:8'],
            'intent_tags.*' => ['string', 'max:40'],
            'title' => ['required', 'string', 'min:5', 'max:220'],
            'content' => ['required', 'string', 'min:20', 'max:10000'],
            'structured_metrics' => ['nullable', 'array', 'max:12'],
            'knowledge_source_id' => ['nullable', 'integer', 'exists:knowledge_sources,id'],
            'source_section_ref' => ['nullable', 'string', 'max:200'],
            'priority_weight' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        /** @var User $admin */
        $admin = $request->user();

        try {
            $result = $this->service->createChunk($validated, $admin);
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }

        return response()->json([
            'success' => true,
            'message' => 'Đã tạo chunk tri thức mới ở trạng thái Bản nháp (draft).',
            'data' => $result['chunk'],
            'near_duplicates' => $result['near_duplicates'],
        ], 201);
    }

    public function updateChunk(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'topic_key' => ['sometimes', 'string', Rule::in(AgronomyKnowledgeChunk::TOPIC_KEYS)],
            'region_scope' => ['sometimes', 'nullable', 'string', 'max:80'],
            'variety_scope' => ['sometimes', 'nullable', 'string', 'max:120'],
            'intent_tags' => ['sometimes', 'nullable', 'array', 'max:8'],
            'intent_tags.*' => ['string', 'max:40'],
            'title' => ['sometimes', 'string', 'min:5', 'max:220'],
            'content' => ['sometimes', 'string', 'min:20', 'max:10000'],
            'structured_metrics' => ['sometimes', 'nullable', 'array', 'max:12'],
            'knowledge_source_id' => ['sometimes', 'nullable', 'integer', 'exists:knowledge_sources,id'],
            'source_section_ref' => ['sometimes', 'nullable', 'string', 'max:200'],
            'priority_weight' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);

        /** @var User $admin */
        $admin = $request->user();

        try {
            $result = $this->service->updateChunk($id, $validated, $admin);
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }

        return response()->json([
            'success' => true,
            'message' => $result['created_new_version']
                ? 'Đã tạo phiên bản Bản nháp (draft) mới; phiên bản đã duyệt cũ vẫn được giữ nguyên cho đến khi duyệt bản mới.'
                : 'Đã cập nhật chunk tri thức.',
            'data' => $result['chunk'],
            'created_new_version' => $result['created_new_version'],
            'near_duplicates' => $result['near_duplicates'],
        ], 200);
    }

    public function reviewChunk(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'action' => ['required', 'string', Rule::in(['mark_source_checked', 'verify', 'request_revision', 'archive'])],
            'reason' => ['nullable', 'string', 'max:500'],
        ]);

        /** @var User $admin */
        $admin = $request->user();

        try {
            $updated = $this->service->reviewChunk(
                $id,
                (string) $validated['action'],
                (string) ($validated['reason'] ?? ''),
                $admin
            );
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }

        return response()->json([
            'success' => true,
            'message' => 'Đã cập nhật trạng thái kiểm duyệt chunk tri thức.',
            'data' => $updated,
        ], 200);
    }

    public function verifyChunkContent(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'action' => ['required', 'string', Rule::in(['verify', 'unverify'])],
            'source_section_ref' => ['required_if:action,verify', 'nullable', 'string', 'min:3', 'max:200'],
            'content_verified_excerpt' => ['required_if:action,verify', 'nullable', 'string', 'min:10', 'max:2000'],
            'content_verified_by_name' => ['nullable', 'string', 'min:2', 'max:150'],
            'reason' => ['required_if:action,unverify', 'nullable', 'string', 'min:3', 'max:500'],
        ]);

        /** @var User $admin */
        $admin = $request->user();

        try {
            $updated = $this->service->verifyChunkContent($id, $validated, $admin);
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }

        return response()->json([
            'success' => true,
            'message' => $validated['action'] === 'verify'
                ? 'Đã ghi nhận xác minh đối chiếu nội dung với tài liệu gốc.'
                : 'Đã gỡ trạng thái xác minh nội dung về Chưa kiểm tra.',
            'data' => $updated,
        ], 200);
    }

    public function chunkVersions(int $id): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => $this->service->getChunkVersions($id),
        ], 200);
    }

    public function restoreChunkVersion(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'reason' => ['required', 'string', 'min:3', 'max:500'],
        ]);

        /** @var User $admin */
        $admin = $request->user();

        $restored = $this->service->restoreChunkVersion($id, (string) $validated['reason'], $admin);

        return response()->json([
            'success' => true,
            'message' => 'Đã khôi phục nội dung phiên bản thành một Bản nháp (draft) mới để kiểm duyệt trước khi phát hành.',
            'data' => $restored,
        ], 201);
    }

    public function dryRun(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'question' => ['required', 'string', 'min:2', 'max:1500'],
            'crop_slug' => ['nullable', 'string', 'max:100'],
            'topic_key' => ['nullable', 'string', Rule::in(AgronomyKnowledgeChunk::TOPIC_KEYS)],
            'max_chunks' => ['nullable', 'integer', 'min:1', 'max:8'],
        ]);

        return response()->json([
            'success' => true,
            'data' => $this->service->dryRunRetrieve($validated),
        ], 200);
    }
}
