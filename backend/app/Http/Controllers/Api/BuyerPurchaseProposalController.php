<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\StateConflictException;
use App\Http\Controllers\Controller;
use App\Http\Requests\RejectPurchaseProposalRequest;
use App\Http\Requests\StorePurchaseProposalRequest;
use App\Http\Requests\WithdrawPurchaseProposalRequest;
use App\Http\Resources\ProcurementAgreementResource;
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
            'initiated_by' => [
                'nullable',
                'string',
                Rule::in(array_merge(['ALL'], PurchaseProposal::INITIATORS)),
            ],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);

        /** @var \App\Models\User $buyer */
        $buyer = $request->user();

        $proposals = $this->proposalService->listForBuyer(
            $buyer,
            [
                'status' => $validated['status'] ?? null,
                'listing_id' => isset($validated['listing_id']) ? (int) $validated['listing_id'] : null,
                'initiated_by' => $validated['initiated_by'] ?? null,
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

    /**
     * Buyer accepts a PENDING Farmer-initiated quote, soft-reserves listing quantity,
     * and creates a PENDING_CONFIRMATION ProcurementAgreement without auto-confirming.
     * Endpoint: POST /api/buyer/proposals/{id}/accept
     */
    public function accept(Request $request, int|string $id): JsonResponse
    {
        $proposalId = $this->parsePositiveId($id);
        $proposal = $proposalId !== null ? PurchaseProposal::find($proposalId) : null;

        if (! $proposal) {
            return response()->json([
                'message' => 'Không tìm thấy báo giá yêu cầu.',
            ], 404);
        }

        $this->authorize('respondAsBuyer', $proposal);

        /** @var \App\Models\User $buyer */
        $buyer = $request->user();

        try {
            $result = $this->proposalService->acceptForBuyer($proposal, $buyer);
            $this->notificationService->notifyFarmerQuoteAccepted($result['proposal'], $result['agreement']);

            Log::info('Buyer accepted farmer quote and initialized agreement', [
                'actor_id' => $buyer->id,
                'proposal_id' => $result['proposal']->id,
                'agreement_id' => $result['agreement']->id,
                'listing_id' => $result['proposal']->listing_id,
                'buyer_demand_id' => $result['proposal']->buyer_demand_id,
                'agreed_quantity_kg' => $result['agreement']->agreed_quantity_kg,
            ]);

            return response()->json([
                'message' => 'Đã chấp nhận báo giá và khởi tạo thỏa thuận thu mua chờ hai bên xác nhận.',
                'data' => new PurchaseProposalResource($result['proposal']),
                'agreement' => new ProcurementAgreementResource($result['agreement']),
            ], 200);
        } catch (StateConflictException $e) {
            return response()->json(['message' => $e->getMessage()], 409);
        } catch (InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    /**
     * Buyer rejects a PENDING Farmer-initiated quote with a mandatory reason.
     * Endpoint: POST /api/buyer/proposals/{id}/reject
     */
    public function reject(RejectPurchaseProposalRequest $request, int|string $id): JsonResponse
    {
        $proposalId = $this->parsePositiveId($id);
        $proposal = $proposalId !== null ? PurchaseProposal::find($proposalId) : null;

        if (! $proposal) {
            return response()->json([
                'message' => 'Không tìm thấy báo giá yêu cầu.',
            ], 404);
        }

        $this->authorize('respondAsBuyer', $proposal);

        /** @var \App\Models\User $buyer */
        $buyer = $request->user();

        try {
            $updated = $this->proposalService->rejectForBuyer(
                $proposal,
                $buyer,
                (string) $request->validated('reason')
            );
            $this->notificationService->notifyFarmerQuoteRejected($updated);

            Log::info('Buyer rejected farmer quote', [
                'actor_id' => $buyer->id,
                'proposal_id' => $updated->id,
                'listing_id' => $updated->listing_id,
                'buyer_demand_id' => $updated->buyer_demand_id,
            ]);

            return response()->json([
                'message' => 'Đã từ chối báo giá của nhà vườn.',
                'data' => new PurchaseProposalResource($updated),
            ], 200);
        } catch (StateConflictException $e) {
            return response()->json(['message' => $e->getMessage()], 409);
        } catch (InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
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
