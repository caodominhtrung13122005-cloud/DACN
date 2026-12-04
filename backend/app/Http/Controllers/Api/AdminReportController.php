<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\AdminReportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AdminReportController extends Controller
{
    public function __construct(
        private readonly AdminReportService $adminReportService
    ) {}

    /**
     * Read-only system-wide agricultural, moderation, and output connection analytics.
     * Endpoint: GET /api/admin/reports
     */
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'months' => ['nullable', 'integer', Rule::in([3, 6, 12])],
        ]);

        $months = (int) ($validated['months'] ?? 6);

        return response()->json([
            'data' => $this->adminReportService->buildReport($months),
        ], 200);
    }
}
