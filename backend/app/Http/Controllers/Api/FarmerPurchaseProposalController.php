<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\StateConflictException;
use App\Http\Controllers\Controller;
use App\Http\Requests\RejectPurchaseProposalRequest;
use App\Http\Requests\StoreFarmerProposalRequest;
use App\Http\Requests\WithdrawPurchaseProposalRequest;
use App\Http\Resources\ProcurementAgreementResource;
use App\Http\Resources\PurchaseProposalResource;
use App\Models\PurchaseProposal;
use App\Services\PortalNotificationService;
use App\Services\PurchaseProposalService;
use DomainException;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\Rule;
use InvalidArgumentException;

class FarmerPurchaseProposalController extends Controller
{
    public function __construct(
        private readonly PurchaseProposalService $proposalService,
        private readonly PortalNotificationService $notificationService
    ) {}

    /**
     * List purchase proposals received on listings owned by the authenticated Farmer.
     * Endpoint: GET /api/farmer/proposals
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        $this->authorize('viewAnyAsFarmer', PurchaseProposal::class);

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

        /** @var \App\Models\User $farmer */
        $farmer = $request->user();

        $proposals = $this->proposalService->listForFarmer(
            $farmer,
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
     * Farmer submits a proactive quote on an approved, open BuyerDemand using an owned approved HarvestListing.
     * Endpoint: POST /api/farmer/proposals
     */
    public function store(StoreFarmerProposalRequest $request): JsonResponse
    {
        $this->authorize('createAsFarmer', PurchaseProposal::class);

        /** @var \App\Models\User $farmer */
        $farmer = $request->user();

        try {
            $proposal = $this->proposalService->createForFarmer($farmer, $request->validated());
            $this->notificationService->notifyFarmerQuoteSubmitted($proposal);

            Log::info('Farmer submitted proactive quote to buyer demand', [
                'actor_id' => $farmer->id,
                'proposal_id' => $proposal->id,
                'listing_id' => $proposal->listing_id,
                'buyer_demand_id' => $proposal->buyer_demand_id,
                'buyer_id' => $proposal->buyer_id,
                'proposed_quantity_kg' => $proposal->proposed_quantity_kg,
            ]);

            return response()->json([
                'message' => 'Đã gửi báo giá tới thương nhân thành công.',
                'data' => new PurchaseProposalResource($proposal),
            ], 201);
        } catch (ModelNotFoundException $e) {
            return response()->json(['message' => $e->getMessage()], 404);
        } catch (AuthorizationException $e) {
            return response()->json(['message' => $e->getMessage()], 403);
        } catch (DomainException $e) {
            return response()->json(['message' => $e->getMessage()], 409);
        } catch (InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    /**
     * Farmer withdraws an owned PENDING quote initiated by the Farmer.
     * Endpoint: POST /api/farmer/proposals/{id}/withdraw
     */
    public function withdraw(WithdrawPurchaseProposalRequest $request, int|string $id): JsonResponse
    {
        $proposalId = $this->parsePositiveId($id);
        $proposal = $proposalId !== null ? PurchaseProposal::find($proposalId) : null;

        if (! $proposal) {
            return response()->json([
                'message' => 'Không tìm thấy báo giá yêu cầu.',
            ], 404);
        }

        $this->authorize('withdrawAsFarmer', $proposal);

        /** @var \App\Models\User $farmer */
        $farmer = $request->user();

        try {
            $updated = $this->proposalService->withdrawForFarmer(
                $proposal,
                $farmer,
                $request->validated('reason')
            );
            $this->notificationService->notifyFarmerQuoteWithdrawn($updated);

            Log::info('Farmer withdrew proactive quote', [
                'actor_id' => $farmer->id,
                'proposal_id' => $updated->id,
                'listing_id' => $updated->listing_id,
                'buyer_demand_id' => $updated->buyer_demand_id,
            ]);

            return response()->json([
                'message' => 'Đã rút báo giá thành công.',
                'data' => new PurchaseProposalResource($updated),
            ], 200);
        } catch (StateConflictException $e) {
            return response()->json(['message' => $e->getMessage()], 409);
        }
    }

    /**
     * Show a single purchase proposal belonging to the authenticated Farmer.
     * Endpoint: GET /api/farmer/proposals/{id}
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

        $this->authorize('viewAsFarmer', $proposal);

        return new PurchaseProposalResource($this->proposalService->loadDetails($proposal));
    }

    /**
     * Farmer accepts a PENDING purchase proposal, soft-reserves quantity, and creates
     * a PENDING_CONFIRMATION ProcurementAgreement without auto-confirming.
     * Endpoint: POST /api/farmer/proposals/{id}/accept
     */
    public function accept(Request $request, int|string $id): JsonResponse
    {
        $proposalId = $this->parsePositiveId($id);
        $proposal = $proposalId !== null ? PurchaseProposal::find($proposalId) : null;

        if (! $proposal) {
            return response()->json([
                'message' => 'Không tìm thấy đề nghị thu mua yêu cầu.',
            ], 404);
        }

        $this->authorize('respond', $proposal);

        /** @var \App\Models\User $farmer */
        $farmer = $request->user();

        try {
            $result = $this->proposalService->acceptForFarmer($proposal, $farmer);
            $this->notificationService->notifyProposalAccepted($result['proposal'], $result['agreement']);

            Log::info('Farmer accepted purchase proposal and initialized agreement', [
                'actor_id' => $farmer->id,
                'proposal_id' => $result['proposal']->id,
                'agreement_id' => $result['agreement']->id,
                'listing_id' => $result['proposal']->listing_id,
                'agreed_quantity_kg' => $result['agreement']->agreed_quantity_kg,
            ]);

            return response()->json([
                'message' => 'Đã chấp nhận đề nghị và khởi tạo thỏa thuận thu mua chờ hai bên xác nhận.',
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
     * Farmer rejects a PENDING purchase proposal with a mandatory reason.
     * Endpoint: POST /api/farmer/proposals/{id}/reject
     */
    public function reject(RejectPurchaseProposalRequest $request, int|string $id): JsonResponse
    {
        $proposalId = $this->parsePositiveId($id);
        $proposal = $proposalId !== null ? PurchaseProposal::find($proposalId) : null;

        if (! $proposal) {
            return response()->json([
                'message' => 'Không tìm thấy đề nghị thu mua yêu cầu.',
            ], 404);
        }

        $this->authorize('respond', $proposal);

        /** @var \App\Models\User $farmer */
        $farmer = $request->user();

        try {
            $updated = $this->proposalService->rejectForFarmer(
                $proposal,
                $farmer,
                (string) $request->validated('reason')
            );
            $this->notificationService->notifyProposalRejected($updated);

            Log::info('Farmer rejected purchase proposal', [
                'actor_id' => $farmer->id,
                'proposal_id' => $updated->id,
                'listing_id' => $updated->listing_id,
            ]);

            return response()->json([
                'message' => 'Đã từ chối đề nghị thu mua.',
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
