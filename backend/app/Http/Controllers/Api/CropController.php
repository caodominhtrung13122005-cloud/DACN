<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\CropCategoryResource;
use App\Http\Resources\PublicCropDetailResource;
use App\Http\Resources\PublicCropResource;
use App\Models\Crop;
use App\Models\CropCategory;
use App\Support\SqlLikeEscape;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class CropController extends Controller
{
    /**
     * Display a listing of all official Southern Vietnam crop categories.
     * Public endpoint: GET /api/crop-categories
     */
    public function categories(Request $request): JsonResponse
    {
        $categories = CropCategory::orderBy('display_order', 'asc')->get();

        return response()->json([
            'data' => CropCategoryResource::collection($categories),
            'total' => $categories->count(),
            'scope' => 'SOUTHERN_VIETNAM_ONLY',
        ], 200);
    }

    /**
     * Display a paginated listing of verified, Owner-approved crops.
     * Enforces the Publication Safety Gate: strictly zero draft or unapproved records.
     * Public endpoint: GET /api/crops
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        $validated = $request->validate([
            'category' => ['nullable', 'string', 'max:50'],
            'q' => ['nullable', 'string', 'max:100'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);

        $perPage = (int) ($validated['per_page'] ?? 15);

        $query = Crop::published()
            ->with(['category'])
            ->withCount('growthStages');

        // Optional category filter by key or slug
        if (! empty($validated['category'])) {
            $cat = trim($validated['category']);
            $query->whereHas('category', function ($q) use ($cat) {
                $q->where('key', $cat)->orWhere('slug', $cat);
            });
        }

        // Optional keyword search by common name or scientific name
        if (! empty($validated['q'])) {
            $keyword = SqlLikeEscape::contains((string) $validated['q']);
            if ($keyword !== null) {
                $query->where(function ($q) use ($keyword) {
                    $q->where('common_name', 'like', $keyword)
                        ->orWhere('scientific_name', 'like', $keyword);
                });
            }
        }

        $crops = $query->orderBy('common_name', 'asc')->paginate($perPage);

        return PublicCropResource::collection($crops)->additional([
            'meta' => [
                'scope' => 'SOUTHERN_VIETNAM_ONLY',
                'publication_gate' => 'ENFORCED',
            ],
        ]);
    }

    /**
     * Display the specified crop by slug.
     * Enforces the Publication Safety Gate: returns 404 for any draft, unverified, or unapproved crop.
     * Public endpoint: GET /api/crops/{slug}
     */
    public function show(Request $request, string $slug): PublicCropDetailResource|JsonResponse
    {
        $crop = Crop::published()
            ->with([
                'category',
                'growthStages' => fn ($q) => $q->orderBy('order_index', 'asc'),
                'sources',
            ])
            ->where('slug', trim($slug))
            ->first();

        if (! $crop) {
            return response()->json([
                'message' => 'Không tìm thấy thông tin cây trồng hoặc nội dung chưa được phê duyệt công bố.',
                'scope' => 'SOUTHERN_VIETNAM_ONLY',
            ], 404);
        }

        return new PublicCropDetailResource($crop);
    }
}

