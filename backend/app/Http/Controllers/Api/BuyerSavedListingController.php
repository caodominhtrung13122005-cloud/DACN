<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\ApprovedHarvestSupplyResource;
use App\Models\BuyerDemand;
use App\Models\BuyerSavedListing;
use App\Models\HarvestListing;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class BuyerSavedListingController extends Controller
{
    /**
     * List saved harvest listings strictly scoped to authenticated Buyer.
     * Shows real-time availability status (available / out of stock / closed or hidden)
     * without ever leaking private Farmer GPS or contacts.
     * Endpoint: GET /api/buyer/saved-listings
     */
    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', BuyerDemand::class);

        $validated = $request->validate([
            'status' => ['nullable', 'string', Rule::in(['all', 'available', 'unavailable'])],
            'q' => ['nullable', 'string', 'max:100'],
        ]);

        /** @var \App\Models\User $buyer */
        $buyer = $request->user();
        $statusFilter = (string) ($validated['status'] ?? 'all');
        $keyword = isset($validated['q']) ? mb_strtolower(trim((string) $validated['q'])) : '';

        $savedRecords = BuyerSavedListing::query()
            ->forBuyer($buyer->id)
            ->with([
                'harvestListing.farmer.farmerProfile',
                'harvestListing.cropSeason.productionArea.commune.parent',
            ])
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->get();

        $publicVisibleIds = HarvestListing::query()
            ->publicVisible()
            ->whereIn('id', $savedRecords->pluck('harvest_listing_id')->all())
            ->pluck('id')
            ->map(fn ($id) => (int) $id)
            ->flip()
            ->all();

        $totalCount = $savedRecords->count();
        $availableCount = 0;
        $unavailableCount = 0;
        $items = [];

        foreach ($savedRecords as $record) {
            $listing = $record->harvestListing;
            if (! $listing) {
                continue;
            }

            $isPublicVisible = isset($publicVisibleIds[(int) $listing->id]);
            $canSubmitProposal = $isPublicVisible
                && in_array($listing->status, [
                    HarvestListing::STATUS_AVAILABLE,
                    HarvestListing::STATUS_PARTIALLY_COMMITTED,
                ], true)
                && ((float) $listing->available_quantity_kg > 0.0);

            if ($canSubmitProposal) {
                $availabilityState = 'AVAILABLE';
                $availabilityLabel = 'Đang mở kết nối';
                $availableCount++;
            } elseif ($isPublicVisible) {
                $availabilityState = 'OUT_OF_STOCK';
                $availabilityLabel = 'Tạm hết khối lượng khả dụng';
                $unavailableCount++;
            } else {
                $availabilityState = 'UNAVAILABLE';
                $availabilityLabel = 'Tin đã đóng, hủy hoặc ngừng hiển thị';
                $unavailableCount++;
            }

            $season = $listing->cropSeason;
            $area = $season?->productionArea;
            $commune = $area?->commune;
            $province = $commune?->parent;

            if ($keyword !== '') {
                $haystack = mb_strtolower(implode(' ', array_filter([
                    $listing->code,
                    $season?->crop_name,
                    $season?->variety,
                    $province?->name,
                    $commune?->name,
                    $record->note,
                ])));
                if (! str_contains($haystack, $keyword)) {
                    continue;
                }
            }

            if ($statusFilter === 'available' && ! $canSubmitProposal) {
                continue;
            }

            if ($statusFilter === 'unavailable' && $canSubmitProposal) {
                continue;
            }

            $supplyPayload = $isPublicVisible
                ? (new ApprovedHarvestSupplyResource($listing))->toArray($request)
                : [
                    'id' => $listing->id,
                    'code' => $listing->code,
                    'trace_code' => null,
                    'crop_name' => $season?->crop_name,
                    'variety' => $season?->variety,
                    'category' => $season?->category,
                    'expected_quantity_kg' => number_format((float) $listing->expected_quantity_kg, 2, '.', ''),
                    'reserved_quantity_kg' => '0.00',
                    'committed_quantity_kg' => '0.00',
                    'available_quantity_kg' => '0.00',
                    'can_submit_proposal' => false,
                    'expected_harvest_date' => $listing->expected_harvest_date?->format('Y-m-d'),
                    'harvest_window_days' => $listing->harvest_window_days,
                    'packaging_spec' => null,
                    'reference_price' => null,
                    'status' => $listing->status,
                    'published_at' => null,
                    'producer_summary' => [
                        'farm_name' => 'Nhà vườn MEKAGREEN',
                        'farming_standard' => $area?->farming_standard,
                    ],
                    'location' => [
                        'province_code' => $province?->code,
                        'province_name' => $province?->name,
                        'commune_code' => $commune?->code,
                        'commune_name' => $commune?->name,
                        'is_gps_public' => false,
                        'display_latitude' => null,
                        'display_longitude' => null,
                    ],
                ];

            $supplyPayload['is_saved'] = true;

            $items[] = [
                'id' => $record->id,
                'harvest_listing_id' => (int) $record->harvest_listing_id,
                'note' => $record->note,
                'saved_at' => $record->created_at?->toIso8601String(),
                'updated_at' => $record->updated_at?->toIso8601String(),
                'is_publicly_visible' => $isPublicVisible,
                'can_submit_proposal' => $canSubmitProposal,
                'availability_state' => $availabilityState,
                'availability_label' => $availabilityLabel,
                'supply' => $supplyPayload,
            ];
        }

        return response()->json([
            'data' => $items,
            'summary' => [
                'total' => $totalCount,
                'available' => $availableCount,
                'unavailable' => $unavailableCount,
            ],
            'disclaimer' => 'Danh sách nguồn cung đã lưu chỉ dùng để theo dõi; không giữ chỗ, không trừ khối lượng khả dụng và không tự động gửi đề nghị thu mua.',
        ], 200);
    }

    /**
     * Save (or update personal note for) a publicly visible harvest listing.
     * Endpoint: POST /api/buyer/saved-listings
     */
    public function store(Request $request): JsonResponse
    {
        $this->authorize('viewAny', BuyerDemand::class);

        $validated = $request->validate([
            'harvest_listing_id' => ['required', 'integer', 'min:1'],
            'note' => ['nullable', 'string', 'max:255'],
        ]);

        /** @var \App\Models\User $buyer */
        $buyer = $request->user();
        $listingId = (int) $validated['harvest_listing_id'];

        $listing = HarvestListing::query()
            ->publicVisible()
            ->with(['farmer.farmerProfile', 'cropSeason.productionArea.commune.parent'])
            ->where('id', $listingId)
            ->first();

        if (! $listing) {
            return response()->json([
                'message' => 'Tin nguồn cung không tồn tại hoặc chưa đủ điều kiện công bố để lưu theo dõi.',
            ], 404);
        }

        $note = array_key_exists('note', $validated) && $validated['note'] !== null
            ? trim((string) $validated['note'])
            : null;
        if ($note === '') {
            $note = null;
        }

        $existing = BuyerSavedListing::query()
            ->forBuyer($buyer->id)
            ->where('harvest_listing_id', $listing->id)
            ->first();

        $wasCreated = $existing === null;

        if ($existing) {
            if (array_key_exists('note', $validated)) {
                $existing->note = $note;
                $existing->save();
            }
            $saved = $existing;
        } else {
            $saved = BuyerSavedListing::create([
                'buyer_id' => $buyer->id,
                'harvest_listing_id' => $listing->id,
                'note' => $note,
            ]);
        }

        $supplyData = (new ApprovedHarvestSupplyResource($listing))->toArray($request);
        $supplyData['is_saved'] = true;

        return response()->json([
            'message' => $wasCreated
                ? 'Đã lưu tin nguồn cung vào danh sách theo dõi.'
                : 'Đã cập nhật ghi chú nguồn cung đã lưu.',
            'data' => [
                'id' => $saved->id,
                'harvest_listing_id' => (int) $saved->harvest_listing_id,
                'note' => $saved->note,
                'saved_at' => $saved->created_at?->toIso8601String(),
                'updated_at' => $saved->updated_at?->toIso8601String(),
                'supply' => $supplyData,
            ],
        ], $wasCreated ? 201 : 200);
    }

    /**
     * Remove a saved harvest listing owned by the authenticated Buyer.
     * Endpoint: DELETE /api/buyer/saved-listings/{harvestListingId}
     */
    public function destroy(Request $request, int|string $harvestListingId): JsonResponse
    {
        $this->authorize('viewAny', BuyerDemand::class);

        if (! ctype_digit((string) $harvestListingId)) {
            return response()->json(['message' => 'Không tìm thấy nguồn cung đã lưu yêu cầu.'], 404);
        }

        /** @var \App\Models\User $buyer */
        $buyer = $request->user();

        $saved = BuyerSavedListing::query()
            ->forBuyer($buyer->id)
            ->where('harvest_listing_id', (int) $harvestListingId)
            ->first();

        if (! $saved) {
            return response()->json(['message' => 'Không tìm thấy nguồn cung đã lưu yêu cầu.'], 404);
        }

        $saved->delete();

        return response()->json([
            'message' => 'Đã bỏ lưu tin nguồn cung khỏi danh sách theo dõi.',
        ], 200);
    }
}
