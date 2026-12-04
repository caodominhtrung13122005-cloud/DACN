<?php

namespace App\Services;

use App\Models\BuyerDemand;
use App\Models\BuyerSavedListing;
use App\Models\ProcurementAgreement;
use App\Models\PurchaseProposal;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Schema;

class BuyerPortalAnalyticsService
{
    public function __construct(
        private readonly BuyerDemandService $buyerDemandService
    ) {}

    /**
     * Unified real-data procurement report for GET /api/buyer/reports.
     * Strictly separates reserved (PENDING_CONFIRMATION), confirmed (CONFIRMED),
     * and completed (COMPLETED) quantities — never double-counts proposals with agreements,
     * never treats committed volume as delivered/received, and never fabricates revenue.
     *
     * @return array<string, mixed>
     */
    public function getReport(User $buyer, int $months = 6): array
    {
        $months = in_array($months, [3, 6, 12], true) ? $months : 6;
        $demandSummary = $this->buyerDemandService->summarizeCountsForBuyer($buyer);

        $savedCount = Schema::hasTable('buyer_saved_listings')
            ? BuyerSavedListing::query()->forBuyer($buyer->id)->count()
            : 0;

        $proposals = PurchaseProposal::query()
            ->forBuyer($buyer->id)
            ->select(['id', 'status', 'proposed_quantity_kg', 'created_at'])
            ->get();

        $proposalsTotal = $proposals->count();
        $proposalsPending = 0;
        $proposalsAccepted = 0;
        $proposalsRejected = 0;
        $proposalsWithdrawn = 0;
        $proposalsExpired = 0;

        foreach ($proposals as $proposal) {
            match ($proposal->status) {
                PurchaseProposal::STATUS_PENDING => $proposalsPending++,
                PurchaseProposal::STATUS_ACCEPTED => $proposalsAccepted++,
                PurchaseProposal::STATUS_REJECTED => $proposalsRejected++,
                PurchaseProposal::STATUS_WITHDRAWN => $proposalsWithdrawn++,
                PurchaseProposal::STATUS_EXPIRED => $proposalsExpired++,
                default => null,
            };
        }

        $decidedProposals = $proposalsAccepted + $proposalsRejected;
        $acceptanceRatePct = $decidedProposals > 0
            ? round(($proposalsAccepted / $decidedProposals) * 100, 1)
            : null;

        $agreements = ProcurementAgreement::query()
            ->forBuyer($buyer->id)
            ->with(['listing.cropSeason.productionArea.commune.parent'])
            ->get();

        $agreementsTotal = $agreements->count();
        $agreementsPending = 0;
        $agreementsConfirmed = 0;
        $agreementsCompleted = 0;
        $agreementsCancelled = 0;

        $reservedKg = 0.0;
        $confirmedKg = 0.0;
        $completedKg = 0.0;

        $byCropMap = [];
        $byProvinceMap = [];

        foreach ($agreements as $agreement) {
            $qty = (float) $agreement->agreed_quantity_kg;

            match ($agreement->status) {
                ProcurementAgreement::STATUS_PENDING_CONFIRMATION => (function () use (&$agreementsPending, &$reservedKg, $qty) {
                    $agreementsPending++;
                    $reservedKg += $qty;
                })(),
                ProcurementAgreement::STATUS_CONFIRMED => (function () use (&$agreementsConfirmed, &$confirmedKg, $qty) {
                    $agreementsConfirmed++;
                    $confirmedKg += $qty;
                })(),
                ProcurementAgreement::STATUS_COMPLETED => (function () use (&$agreementsCompleted, &$completedKg, $qty) {
                    $agreementsCompleted++;
                    $completedKg += $qty;
                })(),
                ProcurementAgreement::STATUS_CANCELLED => $agreementsCancelled++,
                default => null,
            };

            if (! in_array($agreement->status, [
                ProcurementAgreement::STATUS_CONFIRMED,
                ProcurementAgreement::STATUS_COMPLETED,
            ], true)) {
                continue;
            }

            $season = $agreement->listing?->cropSeason;
            $cropName = trim((string) ($season?->crop_name ?: 'Chưa phân loại'));
            $cropCategory = (string) ($season?->category ?: 'Khác');
            $cropKey = mb_strtolower($cropName);

            if (! isset($byCropMap[$cropKey])) {
                $byCropMap[$cropKey] = [
                    'crop_name' => $cropName,
                    'category' => $cropCategory,
                    'agreements_count' => 0,
                    'confirmed_quantity_kg' => 0.0,
                    'completed_quantity_kg' => 0.0,
                    'total_committed_kg' => 0.0,
                ];
            }

            $byCropMap[$cropKey]['agreements_count']++;
            if ($agreement->status === ProcurementAgreement::STATUS_CONFIRMED) {
                $byCropMap[$cropKey]['confirmed_quantity_kg'] += $qty;
            } else {
                $byCropMap[$cropKey]['completed_quantity_kg'] += $qty;
            }
            $byCropMap[$cropKey]['total_committed_kg'] += $qty;

            $province = $season?->productionArea?->commune?->parent;
            $provCode = (string) ($province?->code ?: 'UNKNOWN');
            $provName = (string) ($province?->name ?: 'Chưa rõ địa bàn');

            if (! isset($byProvinceMap[$provCode])) {
                $byProvinceMap[$provCode] = [
                    'province_code' => $provCode,
                    'province_name' => $provName,
                    'agreements_count' => 0,
                    'confirmed_quantity_kg' => 0.0,
                    'completed_quantity_kg' => 0.0,
                    'total_committed_kg' => 0.0,
                ];
            }

            $byProvinceMap[$provCode]['agreements_count']++;
            if ($agreement->status === ProcurementAgreement::STATUS_CONFIRMED) {
                $byProvinceMap[$provCode]['confirmed_quantity_kg'] += $qty;
            } else {
                $byProvinceMap[$provCode]['completed_quantity_kg'] += $qty;
            }
            $byProvinceMap[$provCode]['total_committed_kg'] += $qty;
        }

        $totalCommittedAndCompletedKg = $confirmedKg + $completedKg;

        // Monthly trend for last $months months
        $nowMonth = CarbonImmutable::now()->startOfMonth();
        $monthBuckets = [];
        for ($i = $months - 1; $i >= 0; $i--) {
            $cursor = $nowMonth->subMonths($i);
            $key = $cursor->format('Y-m');
            $monthBuckets[$key] = [
                'month' => $key,
                'label' => 'Thg ' . $cursor->format('m/y'),
                'proposals_sent' => 0,
                'agreements_created' => 0,
                'agreements_confirmed_or_completed' => 0,
                'committed_quantity_kg' => 0.0,
                'completed_quantity_kg' => 0.0,
            ];
        }

        foreach ($proposals as $proposal) {
            $k = $proposal->created_at?->format('Y-m');
            if ($k && isset($monthBuckets[$k])) {
                $monthBuckets[$k]['proposals_sent']++;
            }
        }

        foreach ($agreements as $agreement) {
            $createdKey = $agreement->created_at?->format('Y-m');
            if ($createdKey && isset($monthBuckets[$createdKey])) {
                $monthBuckets[$createdKey]['agreements_created']++;
            }

            if (in_array($agreement->status, [
                ProcurementAgreement::STATUS_CONFIRMED,
                ProcurementAgreement::STATUS_COMPLETED,
            ], true)) {
                $effectiveDate = $agreement->confirmed_at ?? $agreement->updated_at ?? $agreement->created_at;
                $effKey = $effectiveDate?->format('Y-m');
                if ($effKey && isset($monthBuckets[$effKey])) {
                    $qty = (float) $agreement->agreed_quantity_kg;
                    $monthBuckets[$effKey]['agreements_confirmed_or_completed']++;
                    $monthBuckets[$effKey]['committed_quantity_kg'] += $qty;
                    if ($agreement->status === ProcurementAgreement::STATUS_COMPLETED) {
                        $monthBuckets[$effKey]['completed_quantity_kg'] += $qty;
                    }
                }
            }
        }

        $monthlyTrend = array_values(array_map(fn (array $row) => [
            'month' => $row['month'],
            'label' => $row['label'],
            'proposals_sent' => $row['proposals_sent'],
            'agreements_created' => $row['agreements_created'],
            'agreements_confirmed_or_completed' => $row['agreements_confirmed_or_completed'],
            'committed_quantity_kg' => number_format($row['committed_quantity_kg'], 2, '.', ''),
            'completed_quantity_kg' => number_format($row['completed_quantity_kg'], 2, '.', ''),
        ], $monthBuckets));

        $byCrop = array_values($byCropMap);
        usort($byCrop, fn (array $a, array $b) => $b['total_committed_kg'] <=> $a['total_committed_kg']);
        $byCrop = array_map(fn (array $item) => [
            'crop_name' => $item['crop_name'],
            'category' => $item['category'],
            'agreements_count' => $item['agreements_count'],
            'confirmed_quantity_kg' => number_format($item['confirmed_quantity_kg'], 2, '.', ''),
            'completed_quantity_kg' => number_format($item['completed_quantity_kg'], 2, '.', ''),
            'total_committed_kg' => number_format($item['total_committed_kg'], 2, '.', ''),
            'share_pct' => $totalCommittedAndCompletedKg > 0
                ? round(($item['total_committed_kg'] / $totalCommittedAndCompletedKg) * 100, 1)
                : 0.0,
        ], $byCrop);

        $byProvince = array_values($byProvinceMap);
        usort($byProvince, fn (array $a, array $b) => $b['total_committed_kg'] <=> $a['total_committed_kg']);
        $byProvince = array_map(fn (array $item) => [
            'province_code' => $item['province_code'],
            'province_name' => $item['province_name'],
            'agreements_count' => $item['agreements_count'],
            'confirmed_quantity_kg' => number_format($item['confirmed_quantity_kg'], 2, '.', ''),
            'completed_quantity_kg' => number_format($item['completed_quantity_kg'], 2, '.', ''),
            'total_committed_kg' => number_format($item['total_committed_kg'], 2, '.', ''),
            'share_pct' => $totalCommittedAndCompletedKg > 0
                ? round(($item['total_committed_kg'] / $totalCommittedAndCompletedKg) * 100, 1)
                : 0.0,
        ], $byProvince);

        $funnel = [
            [
                'key' => 'proposals_sent',
                'label' => 'Đề nghị thu mua đã gửi',
                'count' => $proposalsTotal,
            ],
            [
                'key' => 'proposals_accepted',
                'label' => 'Nhà vườn chấp nhận đề nghị',
                'count' => $proposalsAccepted,
            ],
            [
                'key' => 'agreements_confirmed',
                'label' => 'Thỏa thuận đã xác nhận 2 phía',
                'count' => $agreementsConfirmed + $agreementsCompleted,
            ],
            [
                'key' => 'agreements_completed',
                'label' => 'Thỏa thuận xác nhận hoàn tất',
                'count' => $agreementsCompleted,
            ],
        ];

        return [
            'months' => $months,
            'generated_at' => now()->toIso8601String(),
            'kpi' => [
                'demands_total' => $demandSummary['total'],
                'demands_open' => $demandSummary['open'],
                'demands_approved_open' => $demandSummary['approved_open'],
                'demands_pending_moderation' => $demandSummary['pending_moderation'],
                'demands_closed_or_cancelled' => $demandSummary['closed_or_cancelled'],
                'demands_rejected' => $demandSummary['rejected'],
                'saved_listings_count' => $savedCount,
                'proposals_total' => $proposalsTotal,
                'proposals_pending' => $proposalsPending,
                'proposals_accepted' => $proposalsAccepted,
                'proposals_rejected' => $proposalsRejected,
                'proposals_withdrawn' => $proposalsWithdrawn,
                'proposals_expired' => $proposalsExpired,
                'proposal_acceptance_rate_pct' => $acceptanceRatePct,
                'agreements_total' => $agreementsTotal,
                'agreements_pending_confirmation' => $agreementsPending,
                'agreements_confirmed' => $agreementsConfirmed,
                'agreements_completed' => $agreementsCompleted,
                'agreements_cancelled' => $agreementsCancelled,
                'reserved_quantity_kg' => number_format($reservedKg, 2, '.', ''),
                'confirmed_committed_kg' => number_format($confirmedKg, 2, '.', ''),
                'completed_quantity_kg' => number_format($completedKg, 2, '.', ''),
                'total_committed_and_completed_kg' => number_format($totalCommittedAndCompletedKg, 2, '.', ''),
            ],
            'monthly_trend' => $monthlyTrend,
            'by_crop' => $byCrop,
            'by_province' => $byProvince,
            'funnel' => $funnel,
            'notes' => [
                'quantity_semantics' => 'Khối lượng giữ chỗ (chờ xác nhận 2 phía), khối lượng đã cam kết (đã xác nhận, chưa hoàn tất) và khối lượng đã xác nhận hoàn tất được tách riêng và không cộng trùng với đề nghị thu mua.',
                'no_financial_estimation' => 'MEKAGREEN không tính doanh thu, lợi nhuận hay thanh toán tự động; số liệu hoàn toàn dựa trên bản ghi thỏa thuận và đề nghị thực tế trong hệ thống.',
            ],
        ];
    }

    /**
     * Real pickup schedule calendar for GET /api/buyer/calendar?month=YYYY-MM.
     * Built strictly from procurement_agreements.agreed_pickup_date; distinguishes
     * confirmed pickups vs tentative (PENDING_CONFIRMATION) vs completed; never leaks private GPS/contacts.
     *
     * @return array<string, mixed>
     */
    public function getCalendar(User $buyer, ?string $month = null, bool $includeCancelled = false): array
    {
        $monthStart = $month
            ? CarbonImmutable::createFromFormat('Y-m', $month)->startOfMonth()
            : CarbonImmutable::now()->startOfMonth();
        $monthEnd = $monthStart->endOfMonth();

        $todayStr = CarbonImmutable::today()->format('Y-m-d');
        $next14Str = CarbonImmutable::today()->addDays(14)->format('Y-m-d');

        $agreements = ProcurementAgreement::query()
            ->forBuyer($buyer->id)
            ->with([
                'listing.cropSeason.productionArea.commune.parent',
                'farmer.farmerProfile',
            ])
            ->orderBy('agreed_pickup_date', 'asc')
            ->orderByDesc('id')
            ->get();

        $events = [];
        $upcoming = [];
        $unscheduledActiveCount = 0;

        $confirmedCount = 0;
        $tentativeCount = 0;
        $completedCount = 0;
        $cancelledCount = 0;
        $scheduledConfirmedOrCompletedKg = 0.0;
        $scheduledTentativeKg = 0.0;

        foreach ($agreements as $agreement) {
            $status = (string) $agreement->status;
            $pickupDate = $agreement->agreed_pickup_date?->format('Y-m-d');

            if ($pickupDate === null) {
                if (in_array($status, [
                    ProcurementAgreement::STATUS_PENDING_CONFIRMATION,
                    ProcurementAgreement::STATUS_CONFIRMED,
                ], true)) {
                    $unscheduledActiveCount++;
                }

                continue;
            }

            $eventPayload = $this->formatCalendarEvent($agreement);

            if (
                $pickupDate >= $todayStr
                && $pickupDate <= $next14Str
                && $status !== ProcurementAgreement::STATUS_CANCELLED
            ) {
                $upcoming[] = $eventPayload;
            }

            if ($pickupDate < $monthStart->format('Y-m-d') || $pickupDate > $monthEnd->format('Y-m-d')) {
                continue;
            }

            if ($status === ProcurementAgreement::STATUS_CANCELLED) {
                $cancelledCount++;
                if (! $includeCancelled) {
                    continue;
                }
            }

            $qty = (float) $agreement->agreed_quantity_kg;
            match ($status) {
                ProcurementAgreement::STATUS_CONFIRMED => (function () use (&$confirmedCount, &$scheduledConfirmedOrCompletedKg, $qty) {
                    $confirmedCount++;
                    $scheduledConfirmedOrCompletedKg += $qty;
                })(),
                ProcurementAgreement::STATUS_COMPLETED => (function () use (&$completedCount, &$scheduledConfirmedOrCompletedKg, $qty) {
                    $completedCount++;
                    $scheduledConfirmedOrCompletedKg += $qty;
                })(),
                ProcurementAgreement::STATUS_PENDING_CONFIRMATION => (function () use (&$tentativeCount, &$scheduledTentativeKg, $qty) {
                    $tentativeCount++;
                    $scheduledTentativeKg += $qty;
                })(),
                default => null,
            };

            $events[] = $eventPayload;
        }

        usort($upcoming, fn (array $a, array $b) => strcmp($a['agreed_pickup_date'], $b['agreed_pickup_date']));

        return [
            'month' => $monthStart->format('Y-m'),
            'month_label' => 'Tháng ' . $monthStart->format('m/Y'),
            'range' => [
                'start' => $monthStart->format('Y-m-d'),
                'end' => $monthEnd->format('Y-m-d'),
            ],
            'include_cancelled' => $includeCancelled,
            'summary' => [
                'confirmed_count' => $confirmedCount,
                'tentative_count' => $tentativeCount,
                'completed_count' => $completedCount,
                'cancelled_count' => $cancelledCount,
                'unscheduled_active_count' => $unscheduledActiveCount,
                'scheduled_confirmed_or_completed_kg' => number_format($scheduledConfirmedOrCompletedKg, 2, '.', ''),
                'scheduled_tentative_kg' => number_format($scheduledTentativeKg, 2, '.', ''),
            ],
            'events' => $events,
            'upcoming_14d' => array_slice($upcoming, 0, 10),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function formatCalendarEvent(ProcurementAgreement $agreement): array
    {
        $season = $agreement->listing?->cropSeason;
        $area = $season?->productionArea;
        $commune = $area?->commune;
        $province = $commune?->parent;
        $farmName = $agreement->farmer?->farmerProfile?->farm_name ?: 'Nhà vườn MEKAGREEN';

        [$eventType, $eventLabel] = match ($agreement->status) {
            ProcurementAgreement::STATUS_CONFIRMED => ['CONFIRMED_PICKUP', 'Lịch nhận hàng đã xác nhận'],
            ProcurementAgreement::STATUS_COMPLETED => ['COMPLETED_PICKUP', 'Đã xác nhận hoàn tất'],
            ProcurementAgreement::STATUS_PENDING_CONFIRMATION => ['TENTATIVE_PICKUP', 'Dự kiến (chờ xác nhận 2 phía)'],
            ProcurementAgreement::STATUS_CANCELLED => ['CANCELLED_PICKUP', 'Thỏa thuận đã hủy'],
            default => ['OTHER', (string) $agreement->status],
        };

        return [
            'agreement_id' => $agreement->id,
            'agreement_code' => $agreement->code,
            'listing_id' => $agreement->listing_id,
            'listing_code' => $agreement->listing?->code,
            'status' => $agreement->status,
            'event_type' => $eventType,
            'event_label' => $eventLabel,
            'agreed_pickup_date' => $agreement->agreed_pickup_date?->format('Y-m-d'),
            'agreed_quantity_kg' => number_format((float) $agreement->agreed_quantity_kg, 2, '.', ''),
            'agreed_reference_price' => $agreement->agreed_price,
            'pickup_method' => $agreement->agreed_pickup_method,
            'crop_name' => $agreement->agreed_crop_name ?: $season?->crop_name,
            'variety' => $agreement->agreed_variety ?: $season?->variety,
            'category' => $season?->category,
            'farm_name' => $farmName,
            'location' => [
                'province_code' => $province?->code,
                'province_name' => $province?->name,
                'commune_code' => $commune?->code,
                'commune_name' => $commune?->name,
            ],
            'buyer_confirmed' => $agreement->buyer_confirmed_at !== null,
            'farmer_confirmed' => $agreement->farmer_confirmed_at !== null,
            'can_reveal_contact' => $agreement->isDualConfirmed(),
        ];
    }
}
