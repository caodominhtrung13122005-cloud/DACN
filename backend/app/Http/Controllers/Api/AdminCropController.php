<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\AdminCropResource;
use App\Http\Resources\AdminKnowledgeSourceResource;
use App\Http\Resources\CropCategoryResource;
use App\Models\Crop;
use App\Models\CropCategory;
use App\Models\KnowledgeSource;
use App\Services\AdminCropService;
use App\Support\SqlLikeEscape;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use InvalidArgumentException;

class AdminCropController extends Controller
{
    /** @var array<int, string> */
    private const DETAIL_RELATIONS = [
        'category',
        'growthStages',
        'sources',
        'approvedBy:id,full_name',
    ];

    public function __construct(
        private readonly AdminCropService $adminCropService
    ) {}

    /**
     * List all Southern Vietnam crop categories with crop counts for Admin.
     * Endpoint: GET /api/admin/crop-categories
     */
    public function categories(): JsonResponse
    {
        $categories = CropCategory::query()
            ->withCount(['crops', 'publishedCrops'])
            ->orderBy('display_order', 'asc')
            ->get();

        return response()->json([
            'data' => $categories->map(function (CropCategory $cat) {
                return array_merge((new CropCategoryResource($cat))->resolve(), [
                    'crops_count' => (int) $cat->crops_count,
                    'published_crops_count' => (int) $cat->published_crops_count,
                ]);
            })->values()->all(),
            'total' => $categories->count(),
            'scope' => 'SOUTHERN_VIETNAM_ONLY',
        ], 200);
    }

    /**
     * List verified agricultural knowledge sources for attaching to crops.
     * Endpoint: GET /api/admin/knowledge-sources
     */
    public function knowledgeSources(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'q' => ['nullable', 'string', 'max:120'],
        ]);

        $query = KnowledgeSource::query()
            ->withCount('crops')
            ->orderByDesc('id');

        if (! empty($validated['q'])) {
            $keyword = SqlLikeEscape::contains((string) $validated['q']);
            if ($keyword !== null) {
                $query->where(function ($q) use ($keyword) {
                    $q->where('title', 'like', $keyword)
                        ->orWhere('code', 'like', $keyword)
                        ->orWhere('author_organization', 'like', $keyword)
                        ->orWhere('legal_decision_no', 'like', $keyword);
                });
            }
        }

        $sources = $query->get();

        return response()->json([
            'data' => AdminKnowledgeSourceResource::collection($sources)->resolve(),
            'total' => $sources->count(),
        ], 200);
    }

    /**
     * Create a new verified agricultural knowledge source.
     * Endpoint: POST /api/admin/knowledge-sources
     */
    public function storeKnowledgeSource(Request $request): JsonResponse
    {
        $rawTitle = trim((string) $request->input('title', ''));
        $rawCode = Str::lower(trim((string) $request->input('code', '')));
        if ($rawCode === '' && $rawTitle !== '') {
            $rawCode = Str::limit('src-'.Str::slug(Str::limit($rawTitle, 40, '')), 50, '');
        }

        $request->merge(['code' => $rawCode]);

        $validated = $request->validate([
            'code' => ['required', 'string', 'max:50', 'regex:/^[a-z0-9-]+$/', Rule::unique('knowledge_sources', 'code')],
            'title' => ['required', 'string', 'min:5', 'max:255'],
            'author_organization' => ['required', 'string', 'min:2', 'max:200'],
            'publisher' => ['required', 'string', 'min:2', 'max:200'],
            'legal_decision_no' => ['nullable', 'string', 'max:100'],
            'url' => ['nullable', 'url:http,https', 'max:255'],
            'accessed_at' => ['nullable', 'date'],
            'scope' => ['nullable', 'string', 'max:150'],
            'supported_topics' => ['nullable', 'array', 'max:30'],
            'supported_topics.*' => ['string', 'max:300'],
            'unsupported_topics' => ['nullable', 'array', 'max:30'],
            'unsupported_topics.*' => ['string', 'max:300'],
        ], [
            'code.required' => 'Vui lòng nhập mã nguồn tài liệu.',
            'code.regex' => 'Mã nguồn tài liệu chỉ gồm chữ thường không dấu, số và dấu gạch ngang.',
            'code.unique' => 'Mã nguồn tài liệu này đã tồn tại.',
            'title.required' => 'Vui lòng nhập tiêu đề tài liệu nguồn.',
            'author_organization.required' => 'Vui lòng nhập cơ quan biên soạn.',
            'publisher.required' => 'Vui lòng nhập đơn vị ban hành hoặc xuất bản.',
            'url.url' => 'Đường dẫn tài liệu nguồn không hợp lệ.',
        ]);

        $source = KnowledgeSource::create([
            'code' => $validated['code'],
            'title' => trim($validated['title']),
            'author_organization' => trim($validated['author_organization']),
            'publisher' => trim($validated['publisher']),
            'legal_decision_no' => isset($validated['legal_decision_no']) && trim((string) $validated['legal_decision_no']) !== ''
                ? trim((string) $validated['legal_decision_no'])
                : null,
            'url' => isset($validated['url']) && trim((string) $validated['url']) !== ''
                ? trim((string) $validated['url'])
                : null,
            'accessed_at' => $validated['accessed_at'] ?? null,
            'scope' => isset($validated['scope']) && trim((string) $validated['scope']) !== ''
                ? trim((string) $validated['scope'])
                : 'SOUTHERN_VIETNAM_ONLY',
            'supported_topics' => array_values(array_filter(array_map('trim', $validated['supported_topics'] ?? []))),
            'unsupported_topics' => array_values(array_filter(array_map('trim', $validated['unsupported_topics'] ?? []))),
        ]);

        $source->loadCount('crops');

        return response()->json([
            'message' => 'Đã thêm nguồn tài liệu nông học mới.',
            'data' => new AdminKnowledgeSourceResource($source),
        ], 201);
    }

    /**
     * Update an existing agricultural knowledge source (title, URL, decision number, topics...).
     * Endpoint: PUT|PATCH /api/admin/knowledge-sources/{id}
     */
    public function updateKnowledgeSource(Request $request, int|string $id): JsonResponse
    {
        $source = $this->findKnowledgeSourceOrNull($id);
        if (! $source) {
            return response()->json(['message' => 'Không tìm thấy nguồn tài liệu yêu cầu.'], 404);
        }

        if ($request->has('code') && trim((string) $request->input('code')) !== '') {
            $request->merge(['code' => Str::limit(Str::lower(trim((string) $request->input('code'))), 50, '')]);
        }

        $validated = $request->validate([
            'code' => ['sometimes', 'string', 'max:50', 'regex:/^[a-z0-9-]+$/', Rule::unique('knowledge_sources', 'code')->ignore($source->id)],
            'title' => ['sometimes', 'required', 'string', 'min:5', 'max:255'],
            'author_organization' => ['sometimes', 'required', 'string', 'min:2', 'max:200'],
            'publisher' => ['sometimes', 'required', 'string', 'min:2', 'max:200'],
            'legal_decision_no' => ['nullable', 'string', 'max:100'],
            'url' => ['nullable', 'url:http,https', 'max:255'],
            'accessed_at' => ['nullable', 'date'],
            'scope' => ['nullable', 'string', 'max:150'],
            'supported_topics' => ['nullable', 'array', 'max:30'],
            'supported_topics.*' => ['string', 'max:300'],
            'unsupported_topics' => ['nullable', 'array', 'max:30'],
            'unsupported_topics.*' => ['string', 'max:300'],
        ], [
            'code.regex' => 'Mã nguồn tài liệu chỉ gồm chữ thường không dấu, số và dấu gạch ngang.',
            'code.unique' => 'Mã nguồn tài liệu này đã tồn tại.',
            'title.required' => 'Vui lòng nhập tiêu đề tài liệu nguồn.',
            'author_organization.required' => 'Vui lòng nhập cơ quan biên soạn.',
            'publisher.required' => 'Vui lòng nhập đơn vị ban hành hoặc xuất bản.',
            'url.url' => 'Đường dẫn tài liệu nguồn không hợp lệ.',
        ]);

        $updates = [];
        if (array_key_exists('code', $validated) && trim((string) $validated['code']) !== '') {
            $updates['code'] = $validated['code'];
        }
        if (array_key_exists('title', $validated)) {
            $updates['title'] = trim((string) $validated['title']);
        }
        if (array_key_exists('author_organization', $validated)) {
            $updates['author_organization'] = trim((string) $validated['author_organization']);
        }
        if (array_key_exists('publisher', $validated)) {
            $updates['publisher'] = trim((string) $validated['publisher']);
        }
        if (array_key_exists('legal_decision_no', $validated)) {
            $val = trim((string) ($validated['legal_decision_no'] ?? ''));
            $updates['legal_decision_no'] = $val !== '' ? $val : null;
        }
        if (array_key_exists('url', $validated)) {
            $val = trim((string) ($validated['url'] ?? ''));
            $updates['url'] = $val !== '' ? $val : null;
        }
        if (array_key_exists('accessed_at', $validated)) {
            $updates['accessed_at'] = $validated['accessed_at'] ?: null;
        }
        if (array_key_exists('scope', $validated)) {
            $val = trim((string) ($validated['scope'] ?? ''));
            $updates['scope'] = $val !== '' ? $val : 'SOUTHERN_VIETNAM_ONLY';
        }
        if (array_key_exists('supported_topics', $validated)) {
            $updates['supported_topics'] = array_values(array_filter(array_map('trim', $validated['supported_topics'] ?? [])));
        }
        if (array_key_exists('unsupported_topics', $validated)) {
            $updates['unsupported_topics'] = array_values(array_filter(array_map('trim', $validated['unsupported_topics'] ?? [])));
        }

        if (! empty($updates)) {
            $source->update($updates);
        }

        $source->refresh()->loadCount('crops');

        return response()->json([
            'message' => 'Đã cập nhật nguồn tài liệu nông học.',
            'data' => new AdminKnowledgeSourceResource($source),
        ], 200);
    }

    /**
     * List all crops (draft, source_checked, verified, published/hidden) for Admin.
     * Endpoint: GET /api/admin/crops
     */
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'category_id' => ['nullable', 'integer', 'min:1'],
            'authoring_status' => ['nullable', 'string', Rule::in(array_merge(['ALL'], AdminCropService::AUTHORING_STATUSES))],
            'is_public' => ['nullable', 'string', Rule::in(['ALL', 'true', 'false', '1', '0'])],
            'q' => ['nullable', 'string', 'max:120'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);

        $perPage = (int) ($validated['per_page'] ?? 20);

        $query = Crop::query()
            ->with(['category', 'approvedBy:id,full_name'])
            ->withCount(['growthStages', 'sources', 'cropSeasons'])
            ->orderByDesc('is_public')
            ->orderBy('common_name', 'asc');

        if (! empty($validated['category_id'])) {
            $query->where('category_id', (int) $validated['category_id']);
        }

        if (! empty($validated['authoring_status']) && $validated['authoring_status'] !== 'ALL') {
            $query->where('authoring_status', $validated['authoring_status']);
        }

        if (isset($validated['is_public']) && $validated['is_public'] !== 'ALL') {
            $isPublicBool = in_array($validated['is_public'], ['true', '1'], true);
            $query->where('is_public', $isPublicBool);
        }

        if (! empty($validated['q'])) {
            $keyword = SqlLikeEscape::contains((string) $validated['q']);
            if ($keyword !== null) {
                $query->where(function ($q) use ($keyword) {
                    $q->where('common_name', 'like', $keyword)
                        ->orWhere('scientific_name', 'like', $keyword)
                        ->orWhere('slug', 'like', $keyword)
                        ->orWhere('code', 'like', $keyword);
                });
            }
        }

        $crops = $query->paginate($perPage);

        $summaryRow = Crop::query()
            ->selectRaw("
                COUNT(*) as total,
                SUM(CASE WHEN is_public = 1 AND authoring_status = 'verified' AND reviewed_by IS NOT NULL AND reviewed_by != '' AND reviewed_at IS NOT NULL THEN 1 ELSE 0 END) as published_count,
                SUM(CASE WHEN authoring_status = 'verified' AND is_public = 0 THEN 1 ELSE 0 END) as verified_unpublished_count,
                SUM(CASE WHEN authoring_status = 'source_checked' THEN 1 ELSE 0 END) as source_checked_count,
                SUM(CASE WHEN authoring_status = 'draft' THEN 1 ELSE 0 END) as draft_count
            ")
            ->first();

        return AdminCropResource::collection($crops)->additional([
            'summary' => [
                'total' => (int) ($summaryRow->total ?? 0),
                'published' => (int) ($summaryRow->published_count ?? 0),
                'verified_unpublished' => (int) ($summaryRow->verified_unpublished_count ?? 0),
                'source_checked' => (int) ($summaryRow->source_checked_count ?? 0),
                'draft' => (int) ($summaryRow->draft_count ?? 0),
            ],
        ])->response();
    }

    /**
     * Get detailed crop record including growth stages and knowledge sources for Admin.
     * Endpoint: GET /api/admin/crops/{id}
     */
    public function show(int|string $id): JsonResponse
    {
        $crop = $this->findCropOrNull($id);
        if (! $crop) {
            return response()->json(['message' => 'Không tìm thấy hồ sơ cây trồng yêu cầu.'], 404);
        }

        $crop->load(self::DETAIL_RELATIONS)->loadCount(['growthStages', 'sources', 'cropSeasons']);

        return response()->json([
            'data' => new AdminCropResource($crop),
        ], 200);
    }

    /**
     * Create a new crop record (always starts unpublished until explicitly published).
     * Endpoint: POST /api/admin/crops
     */
    public function store(Request $request): JsonResponse
    {
        $commonName = trim((string) $request->input('common_name', ''));
        $rawSlug = trim((string) $request->input('slug', ''));
        $normalizedSlug = Str::slug($rawSlug !== '' ? $rawSlug : $commonName);
        $rawCode = Str::lower(trim((string) $request->input('code', '')));
        $normalizedCode = $rawCode !== '' ? $rawCode : ($normalizedSlug !== '' ? 'crop-'.$normalizedSlug : '');

        $request->merge([
            'slug' => Str::limit($normalizedSlug, 100, ''),
            'code' => Str::limit($normalizedCode, 50, ''),
        ]);

        $validated = $request->validate($this->cropRules(), $this->cropMessages());

        try {
            $crop = $this->adminCropService->createCrop($validated, $request->user());
        } catch (InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }

        $crop->load(self::DETAIL_RELATIONS)->loadCount(['growthStages', 'sources', 'cropSeasons']);

        $message = $crop->is_public
            ? 'Đã tạo và hiển thị công khai hồ sơ cây trồng.'
            : 'Đã lưu hồ sơ cây trồng ở trạng thái bản nháp.';

        return response()->json([
            'message' => $message,
            'data' => new AdminCropResource($crop),
        ], 201);
    }

    /**
     * Update an existing crop record, including growth stages, attached sources, and visibility.
     * Endpoint: PUT /api/admin/crops/{id}
     */
    public function update(Request $request, int|string $id): JsonResponse
    {
        $crop = $this->findCropOrNull($id);
        if (! $crop) {
            return response()->json(['message' => 'Không tìm thấy hồ sơ cây trồng yêu cầu.'], 404);
        }

        if ($request->has('slug') && trim((string) $request->input('slug')) !== '') {
            $request->merge(['slug' => Str::limit(Str::slug((string) $request->input('slug')), 100, '')]);
        }
        if ($request->has('code') && trim((string) $request->input('code')) !== '') {
            $request->merge(['code' => Str::limit(Str::lower(trim((string) $request->input('code'))), 50, '')]);
        }

        $validated = $request->validate($this->cropRules($crop->id, true), $this->cropMessages());

        try {
            $updated = $this->adminCropService->updateCrop($crop, $validated, $request->user());
        } catch (InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }

        $updated->load(self::DETAIL_RELATIONS)->loadCount(['growthStages', 'sources', 'cropSeasons']);

        return response()->json([
            'message' => 'Đã cập nhật hồ sơ cây trồng.',
            'data' => new AdminCropResource($updated),
        ], 200);
    }

    /**
     * Publish a crop after checking content, attached sources, and explicit Admin source-verification confirmation.
     * Endpoint: POST /api/admin/crops/{id}/publish
     */
    public function publish(Request $request, int|string $id): JsonResponse
    {
        $crop = $this->findCropOrNull($id);
        if (! $crop) {
            return response()->json(['message' => 'Không tìm thấy hồ sơ cây trồng yêu cầu.'], 404);
        }

        $validated = $request->validate([
            'source_verified_confirmed' => ['nullable', 'boolean'],
            'publication_notes' => ['nullable', 'string', 'max:500'],
        ]);

        try {
            $published = $this->adminCropService->publishCrop(
                $crop,
                $request->user(),
                (bool) ($validated['source_verified_confirmed'] ?? false),
                $validated['publication_notes'] ?? null
            );

            $published->load(self::DETAIL_RELATIONS)->loadCount(['growthStages', 'sources', 'cropSeasons']);

            return response()->json([
                'message' => 'Đã hiển thị công khai cây trồng trên thư viện và các bộ lọc hệ thống.',
                'data' => new AdminCropResource($published),
            ], 200);
        } catch (InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    /**
     * Hide a published crop from public visibility while preserving existing farm records.
     * Endpoint: POST /api/admin/crops/{id}/unpublish
     */
    public function unpublish(Request $request, int|string $id): JsonResponse
    {
        $crop = $this->findCropOrNull($id);
        if (! $crop) {
            return response()->json(['message' => 'Không tìm thấy hồ sơ cây trồng yêu cầu.'], 404);
        }

        $validated = $request->validate([
            'publication_notes' => ['nullable', 'string', 'max:500'],
        ]);

        $hidden = $this->adminCropService->unpublishCrop(
            $crop,
            $request->user(),
            $validated['publication_notes'] ?? null
        );

        $hidden->load(self::DETAIL_RELATIONS)->loadCount(['growthStages', 'sources', 'cropSeasons']);

        return response()->json([
            'message' => 'Đã ẩn cây trồng khỏi thư viện công khai.',
            'data' => new AdminCropResource($hidden),
        ], 200);
    }

    /**
     * @return array<string, mixed>
     */
    private function cropRules(?int $ignoreId = null, bool $isUpdate = false): array
    {
        $requiredOrSometimes = $isUpdate ? 'sometimes' : 'required';

        return [
            'common_name' => [$requiredOrSometimes, 'string', 'min:2', 'max:150'],
            'slug' => [
                $requiredOrSometimes,
                'string',
                'max:100',
                'regex:/^[a-z0-9-]+$/',
                Rule::unique('crops', 'slug')->ignore($ignoreId),
            ],
            'code' => [
                $requiredOrSometimes,
                'string',
                'max:50',
                'regex:/^[a-z0-9-]+$/',
                Rule::unique('crops', 'code')->ignore($ignoreId),
            ],
            'scientific_name' => ['nullable', 'string', 'max:150'],
            'category_id' => [$requiredOrSometimes, 'integer', Rule::exists('crop_categories', 'id')],
            'short_description' => [$requiredOrSometimes, 'string', 'min:10', 'max:2000'],
            'soil_requirements' => ['nullable', 'string', 'max:5000'],
            'climate_requirements' => ['nullable', 'string', 'max:5000'],
            'regional_suitability' => ['nullable', 'string', 'max:255'],
            'authoring_status' => ['sometimes', 'string', Rule::in(AdminCropService::AUTHORING_STATUSES)],
            'reviewed_by' => ['nullable', 'string', 'max:150'],
            'reviewed_at' => ['nullable', 'date'],
            'reviewer_organization' => ['nullable', 'string', 'max:200'],
            'is_public' => ['sometimes', 'boolean'],
            'source_verified_confirmed' => ['sometimes', 'boolean'],
            'publication_notes' => ['nullable', 'string', 'max:1000'],
            'source_ids' => ['sometimes', 'array', 'max:20'],
            'source_ids.*' => ['integer', Rule::exists('knowledge_sources', 'id')],
            'growth_stages' => ['sometimes', 'array', 'max:15'],
            'growth_stages.*.stage_code' => ['nullable', 'string', 'max:50'],
            'growth_stages.*.stage_name' => ['required_with:growth_stages', 'string', 'min:2', 'max:100'],
            'growth_stages.*.order_index' => ['nullable', 'integer', 'min:1', 'max:100'],
            'growth_stages.*.approximate_duration_days' => ['nullable', 'string', 'max:50'],
            'growth_stages.*.description' => ['nullable', 'string', 'max:2000'],
            'growth_stages.*.key_care_tasks' => ['nullable', 'array', 'max:20'],
            'growth_stages.*.key_care_tasks.*' => ['string', 'max:500'],
            'growth_stages.*.sensitive_issues' => ['nullable', 'array', 'max:20'],
            'growth_stages.*.sensitive_issues.*' => ['string', 'max:200'],
        ];
    }

    /**
     * @return array<string, string>
     */
    private function cropMessages(): array
    {
        return [
            'common_name.required' => 'Vui lòng nhập tên cây trồng.',
            'slug.required' => 'Vui lòng nhập đường dẫn (slug) cây trồng.',
            'slug.regex' => 'Đường dẫn (slug) chỉ gồm chữ thường không dấu, số và dấu gạch ngang.',
            'slug.unique' => 'Đường dẫn (slug) cây trồng này đã tồn tại.',
            'code.required' => 'Vui lòng nhập mã cây trồng.',
            'code.regex' => 'Mã cây trồng chỉ gồm chữ thường không dấu, số và dấu gạch ngang.',
            'code.unique' => 'Mã cây trồng này đã tồn tại.',
            'category_id.required' => 'Vui lòng chọn nhóm cây trồng.',
            'category_id.exists' => 'Nhóm cây trồng đã chọn không hợp lệ.',
            'short_description.required' => 'Vui lòng nhập mô tả ngắn cho cây trồng.',
            'short_description.min' => 'Mô tả ngắn cần tối thiểu 10 ký tự.',
            'source_ids.*.exists' => 'Một hoặc nhiều nguồn tài liệu được chọn không tồn tại.',
            'growth_stages.*.stage_name.required_with' => 'Mỗi giai đoạn sinh trưởng cần có tên giai đoạn.',
        ];
    }

    private function findCropOrNull(int|string $id): ?Crop
    {
        $raw = (string) $id;
        if (! ctype_digit($raw)) {
            return null;
        }

        $parsed = filter_var($raw, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        if ($parsed === false) {
            return null;
        }

        return Crop::find($parsed);
    }

    private function findKnowledgeSourceOrNull(int|string $id): ?KnowledgeSource
    {
        $raw = (string) $id;
        if (! ctype_digit($raw)) {
            return null;
        }

        $parsed = filter_var($raw, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        if ($parsed === false) {
            return null;
        }

        return KnowledgeSource::find($parsed);
    }
}
