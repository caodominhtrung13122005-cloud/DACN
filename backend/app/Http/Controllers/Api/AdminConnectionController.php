<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\ProcurementAgreementResource;
use App\Http\Resources\PurchaseProposalResource;
use App\Models\ModerationLog;
use App\Models\ProcurementAgreement;
use App\Models\PurchaseProposal;
use App\Services\ProcurementAgreementService;
use App\Services\PurchaseProposalService;
use App\Support\SqlLikeEscape;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;

class AdminConnectionController extends Controller
{
    /**
     * Read-only monitoring of purchase proposals between Farmers and Buyers.
     * Strictly hides private exact GPS and off-platform contact details.
     * Endpoint: GET /api/admin/proposals
     */
    public function proposals(Request $request): AnonymousResourceCollection
    {
        $validated = $request->validate([
            'status' => ['nullable', 'string', Rule::in(array_merge(['ALL'], PurchaseProposal::STATUSES))],
            'initiated_by' => ['nullable', 'string', Rule::in(array_merge(['ALL'], PurchaseProposal::INITIATORS))],
            'q' => ['nullable', 'string', 'max:100'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);

        $query = PurchaseProposal::query()
            ->with(PurchaseProposalService::DETAIL_RELATIONS)
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        if (! empty($validated['status']) && $validated['status'] !== 'ALL') {
            $query->where('status', (string) $validated['status']);
        }

        if (! empty($validated['initiated_by']) && $validated['initiated_by'] !== 'ALL') {
            $query->where('initiated_by', (string) $validated['initiated_by']);
        }

        if (! empty($validated['q'])) {
            $keyword = SqlLikeEscape::contains((string) $validated['q']);
            if ($keyword !== null) {
                $query->where(function (Builder $q) use ($keyword) {
                    $q->whereHas('listing', fn (Builder $l) => $l->where('code', 'like', $keyword))
                        ->orWhereHas('buyerDemand', fn (Builder $bd) => $bd->where('code', 'like', $keyword)->orWhere('title', 'like', $keyword))
                        ->orWhereHas('listing.cropSeason', fn (Builder $cs) => $cs->where('crop_name', 'like', $keyword)->orWhere('variety', 'like', $keyword))
                        ->orWhereHas('farmer.farmerProfile', fn (Builder $fp) => $fp->where('farm_name', 'like', $keyword))
                        ->orWhereHas('buyer.buyerProfile', fn (Builder $bp) => $bp->where('company_name', 'like', $keyword));
                });
            }
        }

        return PurchaseProposalResource::collection($query->paginate((int) ($validated['per_page'] ?? 20)));
    }

    /**
     * Read-only monitoring of procurement agreements between Farmers and Buyers.
     * Admin cannot alter agreement status, quantities, or unlock private contact info here.
     * Endpoint: GET /api/admin/agreements
     */
    public function agreements(Request $request): AnonymousResourceCollection
    {
        $validated = $request->validate([
            'status' => ['nullable', 'string', Rule::in(array_merge(['ALL'], ProcurementAgreement::STATUSES))],
            'q' => ['nullable', 'string', 'max:100'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);

        $query = ProcurementAgreement::query()
            ->with(ProcurementAgreementService::DETAIL_RELATIONS)
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        if (! empty($validated['status']) && $validated['status'] !== 'ALL') {
            $query->where('status', (string) $validated['status']);
        }

        if (! empty($validated['q'])) {
            $keyword = SqlLikeEscape::contains((string) $validated['q']);
            if ($keyword !== null) {
                $query->where(function (Builder $q) use ($keyword) {
                    $q->where('code', 'like', $keyword)
                        ->orWhere('agreed_crop_name', 'like', $keyword)
                        ->orWhere('agreed_variety', 'like', $keyword)
                        ->orWhereHas('farmer.farmerProfile', fn (Builder $fp) => $fp->where('farm_name', 'like', $keyword))
                        ->orWhereHas('buyer.buyerProfile', fn (Builder $bp) => $bp->where('company_name', 'like', $keyword));
                });
            }
        }

        return ProcurementAgreementResource::collection($query->paginate((int) ($validated['per_page'] ?? 20)));
    }

    /**
     * Read-only audit trail of Admin moderation & account actions.
     * Endpoint: GET /api/admin/moderation-logs
     */
    public function moderationLogs(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'target_type' => [
                'nullable',
                'string',
                Rule::in(['ALL', 'HARVEST_LISTING', 'BUYER_DEMAND', 'USER', 'PRODUCTION_AREA']),
            ],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);

        $query = ModerationLog::query()
            ->with('admin:id,full_name')
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        if (! empty($validated['target_type']) && $validated['target_type'] !== 'ALL') {
            $query->where('target_type', (string) $validated['target_type']);
        }

        $paginated = $query->paginate((int) ($validated['per_page'] ?? 20));

        return response()->json([
            'data' => collect($paginated->items())->map(fn (ModerationLog $log) => [
                'id' => $log->id,
                'target_type' => $log->target_type,
                'target_id' => $log->target_id,
                'action' => $log->action,
                'reason' => $log->reason,
                'admin_name' => $log->admin?->full_name,
                'created_at' => $log->created_at?->toIso8601String(),
            ])->values()->all(),
            'meta' => [
                'current_page' => $paginated->currentPage(),
                'last_page' => $paginated->lastPage(),
                'per_page' => $paginated->perPage(),
                'total' => $paginated->total(),
            ],
        ], 200);
    }
}
