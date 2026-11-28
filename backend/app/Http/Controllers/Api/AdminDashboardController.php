<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\BuyerDemand;
use App\Models\HarvestListing;
use App\Models\ModerationLog;
use App\Models\ProcurementAgreement;
use App\Models\PurchaseProposal;
use App\Models\User;
use Illuminate\Http\JsonResponse;

class AdminDashboardController extends Controller
{
    /**
     * Real-data system overview for Admin P0 Dashboard.
     * Endpoint: GET /api/admin/dashboard
     */
    public function index(): JsonResponse
    {
        $userStats = User::query()
            ->selectRaw("
                COUNT(*) as total,
                SUM(CASE WHEN role = 'FARMER' THEN 1 ELSE 0 END) as farmers_total,
                SUM(CASE WHEN role = 'FARMER' AND status = 'ACTIVE' THEN 1 ELSE 0 END) as farmers_active,
                SUM(CASE WHEN role = 'FARMER' AND status = 'SUSPENDED' THEN 1 ELSE 0 END) as farmers_suspended,
                SUM(CASE WHEN role = 'BUYER' THEN 1 ELSE 0 END) as buyers_total,
                SUM(CASE WHEN role = 'BUYER' AND status = 'ACTIVE' THEN 1 ELSE 0 END) as buyers_active,
                SUM(CASE WHEN role = 'BUYER' AND status = 'SUSPENDED' THEN 1 ELSE 0 END) as buyers_suspended,
                SUM(CASE WHEN role = 'ADMIN' THEN 1 ELSE 0 END) as admins_total
            ")
            ->first();

        $listingStats = HarvestListing::query()
            ->selectRaw("
                COUNT(*) as total,
                SUM(CASE WHEN moderation_status = 'PENDING' THEN 1 ELSE 0 END) as pending_count,
                SUM(CASE WHEN moderation_status = 'APPROVED' THEN 1 ELSE 0 END) as approved_count,
                SUM(CASE WHEN moderation_status = 'HIDDEN' THEN 1 ELSE 0 END) as hidden_count,
                SUM(CASE WHEN moderation_status = 'REJECTED' THEN 1 ELSE 0 END) as rejected_count
            ")
            ->first();

        $demandStats = BuyerDemand::query()
            ->selectRaw("
                COUNT(*) as total,
                SUM(CASE WHEN moderation_status = 'PENDING' THEN 1 ELSE 0 END) as pending_count,
                SUM(CASE WHEN moderation_status = 'APPROVED' THEN 1 ELSE 0 END) as approved_count,
                SUM(CASE WHEN moderation_status = 'HIDDEN' THEN 1 ELSE 0 END) as hidden_count,
                SUM(CASE WHEN moderation_status = 'REJECTED' THEN 1 ELSE 0 END) as rejected_count
            ")
            ->first();

        $proposalStats = PurchaseProposal::query()
            ->selectRaw("
                COUNT(*) as total,
                SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END) as pending_count,
                SUM(CASE WHEN status = 'ACCEPTED' THEN 1 ELSE 0 END) as accepted_count
            ")
            ->first();

        $agreementStats = ProcurementAgreement::query()
            ->selectRaw("
                COUNT(*) as total,
                SUM(CASE WHEN status = 'PENDING_CONFIRMATION' THEN 1 ELSE 0 END) as pending_confirmation,
                SUM(CASE WHEN status = 'CONFIRMED' THEN 1 ELSE 0 END) as confirmed_count,
                SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END) as completed_count,
                SUM(CASE WHEN status = 'CANCELLED' THEN 1 ELSE 0 END) as cancelled_count,
                COALESCE(SUM(CASE WHEN status IN ('CONFIRMED', 'COMPLETED') THEN agreed_quantity_kg ELSE 0 END), 0) as committed_kg,
                COALESCE(SUM(CASE WHEN status = 'PENDING_CONFIRMATION' THEN agreed_quantity_kg ELSE 0 END), 0) as reserved_kg
            ")
            ->first();

        $recentLogs = ModerationLog::query()
            ->with('admin:id,full_name')
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(10)
            ->get()
            ->map(fn (ModerationLog $log) => [
                'id' => $log->id,
                'target_type' => $log->target_type,
                'target_id' => $log->target_id,
                'action' => $log->action,
                'reason' => $log->reason,
                'admin_name' => $log->admin?->full_name,
                'created_at' => $log->created_at?->toIso8601String(),
            ])
            ->values()
            ->all();

        $pendingListings = (int) ($listingStats->pending_count ?? 0);
        $pendingDemands = (int) ($demandStats->pending_count ?? 0);
        $pendingConf = (int) ($agreementStats->pending_confirmation ?? 0);
        $confirmed = (int) ($agreementStats->confirmed_count ?? 0);

        return response()->json([
            'data' => [
                'accounts' => [
                    'total' => (int) ($userStats->total ?? 0),
                    'farmers_total' => (int) ($userStats->farmers_total ?? 0),
                    'farmers_active' => (int) ($userStats->farmers_active ?? 0),
                    'farmers_suspended' => (int) ($userStats->farmers_suspended ?? 0),
                    'buyers_total' => (int) ($userStats->buyers_total ?? 0),
                    'buyers_active' => (int) ($userStats->buyers_active ?? 0),
                    'buyers_suspended' => (int) ($userStats->buyers_suspended ?? 0),
                    'admins_total' => (int) ($userStats->admins_total ?? 0),
                ],
                'moderation' => [
                    'pending_listings' => $pendingListings,
                    'approved_listings' => (int) ($listingStats->approved_count ?? 0),
                    'hidden_listings' => (int) ($listingStats->hidden_count ?? 0),
                    'pending_demands' => $pendingDemands,
                    'approved_demands' => (int) ($demandStats->approved_count ?? 0),
                    'hidden_demands' => (int) ($demandStats->hidden_count ?? 0),
                    'total_pending' => $pendingListings + $pendingDemands,
                ],
                'connections' => [
                    'proposals_total' => (int) ($proposalStats->total ?? 0),
                    'proposals_pending' => (int) ($proposalStats->pending_count ?? 0),
                    'proposals_accepted' => (int) ($proposalStats->accepted_count ?? 0),
                    'agreements_total' => (int) ($agreementStats->total ?? 0),
                    'agreements_pending_confirmation' => $pendingConf,
                    'agreements_confirmed' => $confirmed,
                    'agreements_completed' => (int) ($agreementStats->completed_count ?? 0),
                    'agreements_cancelled' => (int) ($agreementStats->cancelled_count ?? 0),
                    'agreements_active' => $pendingConf + $confirmed,
                    'total_committed_quantity_kg' => number_format((float) ($agreementStats->committed_kg ?? 0), 2, '.', ''),
                    'total_reserved_quantity_kg' => number_format((float) ($agreementStats->reserved_kg ?? 0), 2, '.', ''),
                ],
                'recent_moderation_logs' => $recentLogs,
            ],
        ], 200);
    }
}
