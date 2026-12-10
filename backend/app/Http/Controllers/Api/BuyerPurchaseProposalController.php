<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\StateConflictException;
use App\Http\Controllers\Controller;
use App\Http\Requests\StorePurchaseProposalRequest;
use App\Http\Requests\WithdrawPurchaseProposalRequest;
use App\Http\Resources\PurchaseProposalResource;
use App\Models\PurchaseProposal;
use App\Services\PortalNotificationService;
use App\Services\PurchaseProposalService;
use DomainException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\Rule;
use InvalidArgumentException;

class BuyerPurchaseProposalController extends Controller
{
    public function __construct(
        private readonly PurchaseProposalService $proposalService,
        private readonly PortalNotificationService $notificationService
    ) {}

    /**
     * List purchase proposals sent by the authenticated Buyer.
     * Endpoint: GET /api/buyer/proposals
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        $this->authorize('viewAnyAsBuyer', PurchaseProposal::class);

        $validated = $request->validate([
            'status' => [
                'nullable',
                'string',
                Rule::in(array_merge(['ALL'], PurchaseProposal::STATUSES)),
            ],
            'listing_id' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);

        /** @var \App\Models\User $buyer */
        $buyer = $request->user();

        $proposals = $this->proposalService->listForBuyer(
            $buyer,
            [
                'status' => $validated['status'] ?? null,
                'listing_id' => isset($validated['listing_id']) ? (int) $validated['listing_id'] : null,
            ],
            (int) ($validated['per_page'] ?? 15)
        );

        return PurchaseProposalResource::collection($proposals);
    }

    /**
     * Submit a new purchase proposal on an approved harvest listing.
     * Endpoint: POST /api/buyer/proposals
     */
    public function store(StorePurchaseProposalRequest $request): JsonResponse
    {
        $this->authorize('create', PurchaseProposal::class);

        /** @var \App\Models\User $buyer */
        $buyer = $request->user();

        try {
            $proposal = $this->proposalService->createForBuyer($buyer, $request->validated());
            $this->notificationService->notifyProposalSubmitted($proposal);

            Log::info('Buyer submitted purchase proposal', [
                'actor_id' => $buyer->id,
                'proposal_id' => $proposal->id,
                'listing_id' => $proposal->listing_id,
                'proposed_quantity_kg' => $proposal->proposed_quantity_kg,
            ]);

            return response()->json([
                'message' => 'Đã gửi đề nghị thu mua tới nhà vườn thành công.',
                'data' => new PurchaseProposalResource($proposal),
            ], 201);
        } catch (ModelNotFoundException $e) {
            return response()->json(['message' => $e->getMessage()], 404);
        } catch (DomainException $e) {
            return response()->json(['message' => $e->getMessage()], 409);
        } catch (InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    /**
     * Show a single purchase proposal sent by the authenticated Buyer.
     * Endpoint: GET /api/buyer/proposals/{id}
     */
    public function show(int|string $id): PurchaseProposalResource|JsonResponse
    {
        $proposalId = $this->parsePositiveId($id);
        $proposal = $proposalId !== null ? PurchaseProposal::find($proposalId) : null;

        if (! $proposal) {
            return response()->json([
                'message' => 'Không tìm thấy đề nghị thu mua yêu cầu.',
            ], 404);
        }

        $this->authorize('viewAsBuyer', $proposal);

        return new PurchaseProposalResource($this->proposalService->loadDetails($proposal));
    }

    /**
     * Withdraw a PENDING proposal owned by the authenticated Buyer.
     * Endpoint: POST /api/buyer/proposals/{id}/withdraw
     */
    public function withdraw(WithdrawPurchaseProposalRequest $request, int|string $id): JsonResponse
    {
        $proposalId = $this->parsePositiveId($id);
        $proposal = $proposalId !== null ? PurchaseProposal::find($proposalId) : null;

        if (! $proposal) {
            return response()->json([
                'message' => 'Không tìm thấy đề nghị thu mua yêu cầu.',
            ], 404);
        }

        $this->authorize('withdraw', $proposal);

        /** @var \App\Models\User $buyer */
        $buyer = $request->user();

        try {
            $updated = $this->proposalService->withdrawForBuyer(
                $proposal,
                $buyer,
                $request->validated('reason')
            );
            $this->notificationService->notifyProposalWithdrawn($updated);

            Log::info('Buyer withdrew purchase proposal', [
                'actor_id' => $buyer->id,
                'proposal_id' => $updated->id,
                'listing_id' => $updated->listing_id,
            ]);

            return response()->json([
                'message' => 'Đã rút đề nghị thu mua thành công.',
                'data' => new PurchaseProposalResource($updated),
            ], 200);
        } catch (StateConflictException $e) {
            return response()->json(['message' => $e->getMessage()], 409);
        }
    }

    private function parsePositiveId(int|string $id): ?int
    {
        $raw = (string) $id;
        if (! ctype_digit($raw)) {
            return null;
        }

        $parsed = filter_var($raw, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);

        return $parsed === false ? null : $parsed;
    }
}
