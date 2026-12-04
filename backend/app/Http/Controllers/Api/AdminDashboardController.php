<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ModerationLog;
use App\Services\AdminReportService;
use Illuminate\Http\JsonResponse;

class AdminDashboardController extends Controller
{
    public function __construct(
        private readonly AdminReportService $adminReportService
    ) {}

    /**
     * Real-data system overview for Admin Dashboard.
     * Shares core aggregates with AdminReportService so Dashboard & Reports numbers always match 100%.
     * Endpoint: GET /api/admin/dashboard
     */
    public function index(): JsonResponse
    {
        $core = $this->adminReportService->getCoreSummaries();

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

        return response()->json([
            'data' => [
                'accounts' => [
                    'total' => $core['accounts']['total'],
                    'farmers_total' => $core['accounts']['farmers_total'],
                    'farmers_active' => $core['accounts']['farmers_active'],
                    'farmers_suspended' => $core['accounts']['farmers_suspended'],
                    'buyers_total' => $core['accounts']['buyers_total'],
                    'buyers_active' => $core['accounts']['buyers_active'],
                    'buyers_suspended' => $core['accounts']['buyers_suspended'],
                    'admins_total' => $core['accounts']['admins_total'],
                ],
                'moderation' => [
                    'pending_listings' => $core['moderation']['pending_listings'],
                    'approved_listings' => $core['moderation']['approved_listings'],
                    'hidden_listings' => $core['moderation']['hidden_listings'],
                    'pending_demands' => $core['moderation']['pending_demands'],
                    'approved_demands' => $core['moderation']['approved_demands'],
                    'hidden_demands' => $core['moderation']['hidden_demands'],
                    'total_pending' => $core['moderation']['total_pending'],
                ],
                'connections' => [
                    'proposals_total' => $core['connections']['proposals_total'],
                    'proposals_pending' => $core['connections']['proposals_pending'],
                    'proposals_accepted' => $core['connections']['proposals_accepted'],
                    'agreements_total' => $core['connections']['agreements_total'],
                    'agreements_pending_confirmation' => $core['connections']['agreements_pending_confirmation'],
                    'agreements_confirmed' => $core['connections']['agreements_confirmed'],
                    'agreements_completed' => $core['connections']['agreements_completed'],
                    'agreements_cancelled' => $core['connections']['agreements_cancelled'],
                    'agreements_active' => $core['connections']['agreements_active'],
                    'total_committed_quantity_kg' => $core['connections']['total_committed_quantity_kg'],
                    'total_reserved_quantity_kg' => $core['connections']['total_reserved_quantity_kg'],
                ],
                'recent_moderation_logs' => $recentLogs,
            ],
        ], 200);
    }
}
