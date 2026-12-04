<?php

namespace Tests\Feature;

use App\Models\BuyerDemand;
use App\Models\BuyerProfile;
use App\Models\CropSeason;
use App\Models\FarmerProfile;
use App\Models\HarvestListing;
use App\Models\ProcurementAgreement;
use App\Models\ProductionArea;
use App\Models\PurchaseProposal;
use App\Models\User;
use App\Services\MekaAi\AgronomyContextHelper;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class BuyerPortalGd6ApiTest extends TestCase
{
    private User $buyer;
    private User $otherBuyer;
    private User $farmer;
    private User $admin;
    private ProductionArea $privateArea;
    private CropSeason $season;

    protected function setUp(): void
    {
        parent::setUp();
        $this->cleanAll();
        $this->seedFixtures();
    }

    protected function tearDown(): void
    {
        $this->cleanAll();
        parent::tearDown();
    }

    private function cleanAll(): void
    {
        DB::table('buyer_saved_listings')->delete();
        DB::table('farmer_reminders')->delete();
        DB::table('moderation_logs')->delete();
        DB::table('contact_access_logs')->delete();
        DB::table('procurement_agreements')->delete();
        DB::table('purchase_proposals')->delete();
        DB::table('farming_log_photos')->delete();
        DB::table('farming_logs')->delete();
        DB::table('harvest_listings')->delete();
        DB::table('buyer_demands')->delete();
        DB::table('crop_seasons')->delete();
        DB::table('production_area_documents')->delete();
        DB::table('production_areas')->delete();
        DB::table('farmer_profiles')->delete();
        DB::table('buyer_profiles')->delete();
        DB::table('personal_access_tokens')->delete();
        DB::table('administrative_units')->whereNotNull('parent_code')->delete();
        DB::table('administrative_units')->delete();
        DB::table('users')->delete();
    }

    private function seedFixtures(): void
    {
        DB::table('administrative_units')->insert([
            [
                'code' => '82',
                'name' => 'Tỉnh Đồng Tháp',
                'level' => 'PROVINCE',
                'parent_code' => null,
                'centroid_latitude' => 10.4938000,
                'centroid_longitude' => 105.6882000,
            ],
            [
                'code' => '80',
                'name' => 'Tỉnh Tây Ninh',
                'level' => 'PROVINCE',
                'parent_code' => null,
                'centroid_latitude' => 11.3352000,
                'centroid_longitude' => 106.1099000,
            ],
            [
                'code' => '28405',
                'name' => 'Xã Mỹ Đức Tây',
                'level' => 'COMMUNE',
                'parent_code' => '82',
                'centroid_latitude' => 10.3510000,
                'centroid_longitude' => 105.9120000,
            ],
            [
                'code' => '25401',
                'name' => 'Xã Thạnh Đức',
                'level' => 'COMMUNE',
                'parent_code' => '80',
                'centroid_latitude' => 11.1500000,
                'centroid_longitude' => 106.2100000,
            ],
        ]);

        $this->farmer = User::create([
            'phone' => '0911888001',
            'password' => Hash::make('secret123'),
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Nguyễn Văn Nhà Vườn Riêng Tư',
            'status' => 'ACTIVE',
        ]);

        FarmerProfile::create([
            'user_id' => $this->farmer->id,
            'farm_name' => 'Vườn Xoài Cát Chu Cao Lãnh',
            'contact_person' => 'Nguyễn Văn Nhà Vườn Riêng Tư',
            'phone_contact' => '0911888001',
            'commune_code' => '28405',
            'zalo_contact' => 'https://zalo.me/0911888001',
        ]);

        $this->buyer = User::create([
            'phone' => '0911888002',
            'password' => Hash::make('secret123'),
            'role' => 'BUYER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Trần Thị Thu Mua',
            'status' => 'ACTIVE',
        ]);

        BuyerProfile::create([
            'user_id' => $this->buyer->id,
            'company_name' => 'Công ty Nông Sản Nam Bộ Xanh',
            'buyer_type' => 'WHOLESALER',
            'commune_code' => '28405',
            'address_detail' => 'Số 12 Quốc lộ 30, Mỹ Đức Tây',
            'target_crops' => 'Xoài, Sầu riêng',
        ]);

        $this->otherBuyer = User::create([
            'phone' => '0911888003',
            'password' => Hash::make('secret123'),
            'role' => 'BUYER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Thương Nhân Khác',
            'status' => 'ACTIVE',
        ]);

        $this->admin = User::create([
            'phone' => '0911888004',
            'password' => Hash::make('secret123'),
            'role' => 'ADMIN',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Quản trị viên',
            'status' => 'ACTIVE',
        ]);

        $this->privateArea = ProductionArea::create([
            'farmer_id' => $this->farmer->id,
            'code' => 'PA-GD6-001',
            'name' => 'Vườn Xoài Khu A',
            'commune_code' => '28405',
            'area_value' => 2.5,
            'area_unit' => 'HA',
            'farming_standard' => 'VietGAP',
            'is_gps_public' => false,
            'exact_latitude' => 10.4567890,
            'exact_longitude' => 105.6789010,
            'status' => 'ACTIVE',
        ]);

        $this->season = CropSeason::create([
            'farmer_id' => $this->farmer->id,
            'production_area_id' => $this->privateArea->id,
            'season_name' => 'Vụ Xoài Xuân Hè',
            'crop_name' => 'Xoài',
            'variety' => 'Cát Chu',
            'category' => 'Cây ăn trái',
            'start_date' => CarbonImmutable::today()->subDays(60)->format('Y-m-d'),
            'expected_harvest_start' => CarbonImmutable::today()->addDays(5)->format('Y-m-d'),
            'expected_harvest_end' => CarbonImmutable::today()->addDays(25)->format('Y-m-d'),
            'expected_yield_kg' => 8000,
            'status' => CropSeason::STATUS_ACTIVE,
        ]);
    }

    private function createApprovedListing(array $overrides = []): HarvestListing
    {
        $listing = new HarvestListing(array_merge([
            'code' => 'HL-GD6-' . strtoupper(bin2hex(random_bytes(3))),
            'crop_season_id' => $this->season->id,
            'expected_quantity_kg' => '5000.00',
            'expected_harvest_date' => CarbonImmutable::today()->addDays(10)->format('Y-m-d'),
            'harvest_window_days' => 10,
            'packaging_spec' => 'Thùng carton 10kg',
            'reference_price' => '28.000 - 32.000 đ/kg',
            'trace_code' => 'TRC-' . strtoupper(bin2hex(random_bytes(3))),
        ], $overrides));

        $listing->farmer_id = $this->farmer->id;
        $listing->status = $overrides['status'] ?? HarvestListing::STATUS_AVAILABLE;
        $listing->moderation_status = $overrides['moderation_status'] ?? HarvestListing::MODERATION_APPROVED;
        $listing->published_at = array_key_exists('published_at', $overrides)
            ? $overrides['published_at']
            : ($listing->moderation_status === HarvestListing::MODERATION_APPROVED ? now() : null);
        $listing->committed_quantity_kg = $overrides['committed_quantity_kg'] ?? '0.00';
        $listing->reserved_quantity_kg = $overrides['reserved_quantity_kg'] ?? '0.00';
        $listing->save();

        return $listing->fresh();
    }

    private function createDemand(User $owner, array $overrides = []): BuyerDemand
    {
        $demand = new BuyerDemand(array_merge([
            'title' => 'Thu mua Xoài Cát Chu xuất xưởng',
            'crop_name' => 'Xoài',
            'variety' => 'Cát Chu',
            'category' => 'Cây ăn trái',
            'required_quantity_kg' => '4000.00',
            'province_code' => '82',
            'commune_code' => '28405',
            'needed_from_date' => CarbonImmutable::today()->addDays(5)->format('Y-m-d'),
            'needed_to_date' => CarbonImmutable::today()->addDays(25)->format('Y-m-d'),
            'quality_requirements' => 'Đạt chuẩn VietGAP, trái đồng đều',
            'pickup_method' => BuyerDemand::PICKUP_AT_FARM,
            'reference_price' => '30.000 đ/kg',
            'notes' => 'Thu gom định kỳ',
            'status' => BuyerDemand::STATUS_OPEN,
        ], $overrides));

        $demand->buyer_id = $owner->id;
        $demand->code = 'BD-GD6-' . strtoupper(bin2hex(random_bytes(3)));
        $demand->moderation_status = $overrides['moderation_status'] ?? BuyerDemand::MODERATION_PENDING;
        $demand->published_at = ($demand->moderation_status === BuyerDemand::MODERATION_APPROVED) ? now() : null;
        $demand->save();

        return $demand->fresh();
    }

    public function test_gd6_buyer_endpoints_require_authenticated_buyer_role(): void
    {
        $this->getJson('/api/buyer/reports')->assertStatus(401);
        $this->getJson('/api/buyer/calendar')->assertStatus(401);
        $this->getJson('/api/buyer/output-matches')->assertStatus(401);
        $this->getJson('/api/buyer/saved-listings')->assertStatus(401);

        Sanctum::actingAs($this->farmer);
        $this->getJson('/api/buyer/reports')->assertStatus(403);
        $this->getJson('/api/buyer/calendar')->assertStatus(403);
        $this->getJson('/api/buyer/output-matches')->assertStatus(403);
        $this->getJson('/api/buyer/saved-listings')->assertStatus(403);

        Sanctum::actingAs($this->admin);
        $this->getJson('/api/buyer/reports')->assertStatus(403);
        $this->getJson('/api/buyer/saved-listings')->assertStatus(403);
    }

    public function test_regression_terminal_demands_excluded_from_pending_kpi_and_closed_edit_does_not_reset_moderation(): void
    {
        // 1 active OPEN + PENDING, 3 terminal PENDING demands
        $openPending = $this->createDemand($this->buyer, [
            'status' => BuyerDemand::STATUS_OPEN,
            'moderation_status' => BuyerDemand::MODERATION_PENDING,
        ]);
        $this->createDemand($this->buyer, [
            'status' => BuyerDemand::STATUS_CLOSED,
            'moderation_status' => BuyerDemand::MODERATION_PENDING,
        ]);
        $this->createDemand($this->buyer, [
            'status' => BuyerDemand::STATUS_CANCELLED,
            'moderation_status' => BuyerDemand::MODERATION_PENDING,
        ]);
        $this->createDemand($this->buyer, [
            'status' => BuyerDemand::STATUS_FULFILLED,
            'moderation_status' => BuyerDemand::MODERATION_PENDING,
        ]);

        // Closed + Approved demand should NOT reset moderation_status to PENDING on edit
        $closedApproved = $this->createDemand($this->buyer, [
            'status' => BuyerDemand::STATUS_CLOSED,
            'moderation_status' => BuyerDemand::MODERATION_APPROVED,
        ]);

        // Open + Approved demand being closed in same update should NOT reset to PENDING
        $closingApproved = $this->createDemand($this->buyer, [
            'status' => BuyerDemand::STATUS_OPEN,
            'moderation_status' => BuyerDemand::MODERATION_APPROVED,
        ]);

        Sanctum::actingAs($this->buyer);

        // Bug #1 check on Dashboard, Reports, and Demands list
        $this->getJson('/api/buyer/dashboard')
            ->assertStatus(200)
            ->assertJsonPath('data.demands.pending_moderation', 1);

        $this->getJson('/api/buyer/reports?months=6')
            ->assertStatus(200)
            ->assertJsonPath('data.kpi.demands_pending_moderation', 1);

        $pendingListRes = $this->getJson('/api/buyer/demands?moderation_status=PENDING')
            ->assertStatus(200)
            ->assertJsonPath('summary.pending_moderation', 1);

        $returnedIds = collect($pendingListRes->json('data'))->pluck('id')->all();
        $this->assertSame([$openPending->id], $returnedIds);

        // Bug #2 check: editing a CLOSED + APPROVED demand keeps moderation_status = APPROVED
        $this->putJson("/api/buyer/demands/{$closedApproved->id}", [
            'notes' => 'Ghi chú lưu trữ sau khi đã đóng nhu cầu',
        ])
            ->assertStatus(200)
            ->assertJsonPath('data.status', BuyerDemand::STATUS_CLOSED)
            ->assertJsonPath('data.moderation_status', BuyerDemand::MODERATION_APPROVED);

        // Closing an OPEN + APPROVED demand alongside note update does NOT queue it as PENDING
        $this->patchJson("/api/buyer/demands/{$closingApproved->id}", [
            'status' => BuyerDemand::STATUS_CLOSED,
            'notes' => 'Đã đủ sản lượng, đóng nhu cầu',
        ])
            ->assertStatus(200)
            ->assertJsonPath('data.status', BuyerDemand::STATUS_CLOSED)
            ->assertJsonPath('data.moderation_status', BuyerDemand::MODERATION_APPROVED);

        // Re-check pending_moderation is STILL 1
        $this->getJson('/api/buyer/dashboard')
            ->assertStatus(200)
            ->assertJsonPath('data.demands.pending_moderation', 1);
    }

    public function test_reports_separate_reserved_confirmed_completed_quantities_and_isolate_buyers(): void
    {
        $listing = $this->createApprovedListing(['expected_quantity_kg' => '20000.00']);

        $makeProposalAndAgreement = function (User $buyerUser, string $agreementStatus, string $qty, ?string $pickupDate = null) use ($listing): void {
            $proposal = new PurchaseProposal();
            $proposal->listing_id = $listing->id;
            $proposal->buyer_id = $buyerUser->id;
            $proposal->farmer_id = $this->farmer->id;
            $proposal->proposed_quantity_kg = $qty;
            $proposal->proposed_price = '30.000 đ/kg';
            $proposal->pickup_date = $pickupDate ?? CarbonImmutable::today()->addDays(7)->format('Y-m-d');
            $proposal->pickup_method = PurchaseProposal::PICKUP_AT_FARM;
            $proposal->status = PurchaseProposal::STATUS_ACCEPTED;
            $proposal->save();

            $agreement = new ProcurementAgreement();
            $agreement->code = 'PA-' . strtoupper(bin2hex(random_bytes(3)));
            $agreement->proposal_id = $proposal->id;
            $agreement->listing_id = $listing->id;
            $agreement->farmer_id = $this->farmer->id;
            $agreement->buyer_id = $buyerUser->id;
            $agreement->agreed_crop_name = 'Xoài';
            $agreement->agreed_variety = 'Cát Chu';
            $agreement->agreed_quantity_kg = $qty;
            $agreement->agreed_price = '30.000 đ/kg';
            $agreement->agreed_pickup_date = $pickupDate ?? CarbonImmutable::today()->addDays(7)->format('Y-m-d');
            $agreement->agreed_pickup_method = PurchaseProposal::PICKUP_AT_FARM;
            $agreement->agreed_packaging = 'Thùng carton 10kg';
            $agreement->status = $agreementStatus;
            if (in_array($agreementStatus, [
                ProcurementAgreement::STATUS_CONFIRMED,
                ProcurementAgreement::STATUS_COMPLETED,
            ], true)) {
                $agreement->farmer_confirmed_at = now();
                $agreement->buyer_confirmed_at = now();
                $agreement->confirmed_at = now();
            }
            if ($agreementStatus === ProcurementAgreement::STATUS_COMPLETED) {
                $agreement->farmer_completed_at = now();
                $agreement->buyer_completed_at = now();
                $agreement->completed_at = now();
                $agreement->completed_by_user_id = $buyerUser->id;
            }
            if ($agreementStatus === ProcurementAgreement::STATUS_CANCELLED) {
                $agreement->cancelled_by = ProcurementAgreement::CANCELLED_BY_BUYER;
                $agreement->cancelled_by_user_id = $buyerUser->id;
                $agreement->cancellation_reason = 'Thay đổi kế hoạch';
                $agreement->cancelled_at = now();
            }
            $agreement->save();
        };

        // Target buyer agreements: 1000 reserved, 2500 confirmed, 1500 completed, 900 cancelled
        $makeProposalAndAgreement($this->buyer, ProcurementAgreement::STATUS_PENDING_CONFIRMATION, '1000.00');
        $makeProposalAndAgreement($this->buyer, ProcurementAgreement::STATUS_CONFIRMED, '2500.00');
        $makeProposalAndAgreement($this->buyer, ProcurementAgreement::STATUS_COMPLETED, '1500.00');
        $makeProposalAndAgreement($this->buyer, ProcurementAgreement::STATUS_CANCELLED, '900.00');

        // Additional rejected proposal for acceptance rate test (4 accepted, 1 rejected => 80%)
        $rejectedProposal = new PurchaseProposal();
        $rejectedProposal->listing_id = $listing->id;
        $rejectedProposal->buyer_id = $this->buyer->id;
        $rejectedProposal->farmer_id = $this->farmer->id;
        $rejectedProposal->proposed_quantity_kg = '500.00';
        $rejectedProposal->proposed_price = '29.000 đ/kg';
        $rejectedProposal->pickup_date = CarbonImmutable::today()->addDays(8)->format('Y-m-d');
        $rejectedProposal->pickup_method = PurchaseProposal::PICKUP_AT_FARM;
        $rejectedProposal->status = PurchaseProposal::STATUS_REJECTED;
        $rejectedProposal->save();

        // Other buyer's huge agreement (must NOT leak into $this->buyer's report)
        $makeProposalAndAgreement($this->otherBuyer, ProcurementAgreement::STATUS_CONFIRMED, '9999.00');

        Sanctum::actingAs($this->buyer);

        $res = $this->getJson('/api/buyer/reports?months=3')
            ->assertStatus(200)
            ->assertJsonPath('data.months', 3)
            ->assertJsonPath('data.kpi.reserved_quantity_kg', '1000.00')
            ->assertJsonPath('data.kpi.confirmed_committed_kg', '2500.00')
            ->assertJsonPath('data.kpi.completed_quantity_kg', '1500.00')
            ->assertJsonPath('data.kpi.total_committed_and_completed_kg', '4000.00')
            ->assertJsonPath('data.kpi.proposals_total', 5)
            ->assertJsonPath('data.kpi.proposals_accepted', 4)
            ->assertJsonPath('data.kpi.proposals_rejected', 1)
            ->assertJsonPath('data.kpi.proposal_acceptance_rate_pct', 80)
            ->assertJsonPath('data.kpi.agreements_cancelled', 1);

        $this->assertCount(3, $res->json('data.monthly_trend'));
        $this->assertSame('Xoài', $res->json('data.by_crop.0.crop_name'));
        $this->assertSame('4000.00', $res->json('data.by_crop.0.total_committed_kg'));
        $this->assertSame('82', $res->json('data.by_province.0.province_code'));
        $this->assertSame('4000.00', $res->json('data.by_province.0.total_committed_kg'));
    }

    public function test_calendar_distinguishes_confirmed_vs_tentative_excludes_cancelled_and_hides_private_contact(): void
    {
        $listing = $this->createApprovedListing();
        $targetMonth = CarbonImmutable::now()->format('Y-m');
        $day10 = CarbonImmutable::now()->startOfMonth()->addDays(9)->format('Y-m-d');
        $day15 = CarbonImmutable::now()->startOfMonth()->addDays(14)->format('Y-m-d');

        $makeAg = function (User $buyerUser, string $status, ?string $date, string $qty) use ($listing): void {
            $proposal = new PurchaseProposal();
            $proposal->listing_id = $listing->id;
            $proposal->buyer_id = $buyerUser->id;
            $proposal->farmer_id = $this->farmer->id;
            $proposal->proposed_quantity_kg = $qty;
            $proposal->proposed_price = '30.000 đ/kg';
            $proposal->pickup_date = $date ?? CarbonImmutable::now()->startOfMonth()->addDays(5)->format('Y-m-d');
            $proposal->pickup_method = PurchaseProposal::PICKUP_AT_FARM;
            $proposal->status = PurchaseProposal::STATUS_ACCEPTED;
            $proposal->save();

            $agreement = new ProcurementAgreement();
            $agreement->code = 'PA-CAL-' . strtoupper(bin2hex(random_bytes(3)));
            $agreement->proposal_id = $proposal->id;
            $agreement->listing_id = $listing->id;
            $agreement->farmer_id = $this->farmer->id;
            $agreement->buyer_id = $buyerUser->id;
            $agreement->agreed_crop_name = 'Xoài';
            $agreement->agreed_variety = 'Cát Chu';
            $agreement->agreed_quantity_kg = $qty;
            $agreement->agreed_price = '30.000 đ/kg';
            $agreement->agreed_pickup_date = $date;
            $agreement->agreed_pickup_method = PurchaseProposal::PICKUP_AT_FARM;
            $agreement->agreed_packaging = 'Thùng carton 10kg';
            $agreement->status = $status;
            if (in_array($status, [
                ProcurementAgreement::STATUS_CONFIRMED,
                ProcurementAgreement::STATUS_COMPLETED,
            ], true)) {
                $agreement->farmer_confirmed_at = now();
                $agreement->buyer_confirmed_at = now();
                $agreement->confirmed_at = now();
            }
            if ($status === ProcurementAgreement::STATUS_CANCELLED) {
                $agreement->cancelled_by = ProcurementAgreement::CANCELLED_BY_BUYER;
                $agreement->cancelled_by_user_id = $buyerUser->id;
                $agreement->cancellation_reason = 'Hủy lịch mẫu';
                $agreement->cancelled_at = now();
            }
            $agreement->save();
        };

        $nextMonthDay = CarbonImmutable::now()->startOfMonth()->addMonth()->addDays(5)->format('Y-m-d');

        $makeAg($this->buyer, ProcurementAgreement::STATUS_CONFIRMED, $day10, '1200.00');
        $makeAg($this->buyer, ProcurementAgreement::STATUS_PENDING_CONFIRMATION, $day15, '800.00');
        $makeAg($this->buyer, ProcurementAgreement::STATUS_CANCELLED, $day15, '500.00');
        $makeAg($this->buyer, ProcurementAgreement::STATUS_CONFIRMED, $nextMonthDay, '300.00');
        $makeAg($this->otherBuyer, ProcurementAgreement::STATUS_CONFIRMED, $day10, '4000.00');

        Sanctum::actingAs($this->buyer);

        $res = $this->getJson("/api/buyer/calendar?month={$targetMonth}")
            ->assertStatus(200)
            ->assertJsonPath('data.summary.confirmed_count', 1)
            ->assertJsonPath('data.summary.tentative_count', 1)
            ->assertJsonPath('data.summary.cancelled_count', 1)
            ->assertJsonPath('data.summary.unscheduled_active_count', 0)
            ->assertJsonPath('data.summary.scheduled_confirmed_or_completed_kg', '1200.00')
            ->assertJsonPath('data.summary.scheduled_tentative_kg', '800.00');

        $events = $res->json('data.events');
        $this->assertCount(2, $events);
        $types = collect($events)->pluck('event_type')->sort()->values()->all();
        $this->assertSame(['CONFIRMED_PICKUP', 'TENTATIVE_PICKUP'], $types);

        $rawBody = $res->getContent();
        $this->assertStringNotContainsString('0911888001', $rawBody);
        $this->assertStringNotContainsString('10.456789', $rawBody);
    }

    public function test_saved_listings_crud_idempotency_non_reservation_and_unavailable_state(): void
    {
        $approved = $this->createApprovedListing(['expected_quantity_kg' => '5000.00']);
        $pending = $this->createApprovedListing([
            'moderation_status' => HarvestListing::MODERATION_PENDING,
            'published_at' => null,
        ]);

        Sanctum::actingAs($this->buyer);

        // Cannot save unapproved listing
        $this->postJson('/api/buyer/saved-listings', [
            'harvest_listing_id' => $pending->id,
        ])->assertStatus(404);

        // Save approved listing with personal note
        $this->postJson('/api/buyer/saved-listings', [
            'harvest_listing_id' => $approved->id,
            'note' => 'Ưu tiên thu gom đợt 1',
        ])
            ->assertStatus(201)
            ->assertJsonPath('data.harvest_listing_id', $approved->id)
            ->assertJsonPath('data.note', 'Ưu tiên thu gom đợt 1');

        // Saving MUST NOT deduct or reserve quantity
        $approved->refresh();
        $this->assertSame('5000.00', (string) $approved->available_quantity_kg);
        $this->assertSame('0.00', (string) $approved->reserved_quantity_kg);
        $this->assertSame('0.00', (string) $approved->committed_quantity_kg);

        // Saving same listing again updates note idempotently (unique pair enforced)
        $this->postJson('/api/buyer/saved-listings', [
            'harvest_listing_id' => $approved->id,
            'note' => 'Cập nhật ghi chú đợt 2',
        ])
            ->assertStatus(200)
            ->assertJsonPath('data.note', 'Cập nhật ghi chú đợt 2');

        $this->getJson('/api/buyer/saved-listings')
            ->assertStatus(200)
            ->assertJsonPath('summary.total', 1)
            ->assertJsonPath('summary.available', 1)
            ->assertJsonPath('data.0.availability_state', 'AVAILABLE');

        // Other Buyer cannot see or delete this Buyer's saved item
        Sanctum::actingAs($this->otherBuyer);
        $this->getJson('/api/buyer/saved-listings')
            ->assertStatus(200)
            ->assertJsonPath('summary.total', 0);
        $this->deleteJson("/api/buyer/saved-listings/{$approved->id}")
            ->assertStatus(404);

        // If Farmer closes the listing, saved list still exposes safe unavailable status without private GPS/phone
        $approved->status = HarvestListing::STATUS_CLOSED;
        $approved->save();

        Sanctum::actingAs($this->buyer);
        $closedRes = $this->getJson('/api/buyer/saved-listings')
            ->assertStatus(200)
            ->assertJsonPath('summary.total', 1)
            ->assertJsonPath('summary.unavailable', 1)
            ->assertJsonPath('data.0.availability_state', 'UNAVAILABLE')
            ->assertJsonPath('data.0.can_submit_proposal', false);

        $this->assertStringNotContainsString('0911888001', $closedRes->getContent());
        $this->assertStringNotContainsString('10.456789', $closedRes->getContent());

        // Delete saved listing
        $this->deleteJson("/api/buyer/saved-listings/{$approved->id}")
            ->assertStatus(200);

        $this->getJson('/api/buyer/saved-listings')
            ->assertStatus(200)
            ->assertJsonPath('summary.total', 0);
    }

    public function test_output_matches_for_buyer_uses_100_point_rubric_privacy_and_ownership_checks(): void
    {
        $demand = $this->createDemand($this->buyer, [
            'required_quantity_kg' => '4000.00',
            'moderation_status' => BuyerDemand::MODERATION_APPROVED,
        ]);
        $otherDemand = $this->createDemand($this->otherBuyer, [
            'moderation_status' => BuyerDemand::MODERATION_APPROVED,
        ]);

        // Full-fulfillment approved listing (5000 >= 4000)
        $fullListing = $this->createApprovedListing(['expected_quantity_kg' => '5000.00']);
        // Partial-fulfillment approved listing (1200 < 4000)
        $partialListing = $this->createApprovedListing(['expected_quantity_kg' => '1200.00']);
        // Unapproved listing (MUST NOT appear)
        $this->createApprovedListing([
            'expected_quantity_kg' => '6000.00',
            'moderation_status' => HarvestListing::MODERATION_PENDING,
            'published_at' => null,
        ]);
        // Zero-available fully committed listing (MUST NOT appear)
        $this->createApprovedListing([
            'expected_quantity_kg' => '5000.00',
            'committed_quantity_kg' => '5000.00',
            'status' => HarvestListing::STATUS_FULLY_COMMITTED,
        ]);

        Sanctum::actingAs($this->buyer);

        // Cross-buyer IDOR check
        $this->getJson("/api/buyer/output-matches?demand_id={$otherDemand->id}")
            ->assertStatus(403);

        $res = $this->getJson("/api/buyer/output-matches?demand_id={$demand->id}")
            ->assertStatus(200)
            ->assertJsonPath('data.evaluated_demands_count', 1)
            ->assertJsonPath('data.evaluated_supplies_count', 2);

        $matches = $res->json('data.matches');
        $this->assertCount(2, $matches);
        $this->assertSame($fullListing->id, $matches[0]['harvest_supply']['id']);
        $this->assertSame(100, $matches[0]['match_score']);
        $this->assertSame('FULL', $matches[0]['fulfillment_tier']);
        $this->assertFalse($matches[0]['is_transaction']);

        $this->assertSame($partialListing->id, $matches[1]['harvest_supply']['id']);
        $this->assertSame('PARTIAL', $matches[1]['fulfillment_tier']);
        $this->assertSame(88, $matches[1]['match_score']);

        // Privacy check: private GPS and Farmer phone MUST NOT appear
        $raw = $res->getContent();
        $this->assertStringNotContainsString('0911888001', $raw);
        $this->assertStringNotContainsString('10.456789', $raw);
        $this->assertStringNotContainsString('105.678901', $raw);
    }

    public function test_meka_ai_buyer_context_respects_ownership_privacy_and_does_not_affect_farmer_context(): void
    {
        $ownDemand = $this->createDemand($this->buyer, [
            'title' => 'Nhu cầu riêng của Nam Bộ Xanh',
            'moderation_status' => BuyerDemand::MODERATION_APPROVED,
        ]);
        $otherDemand = $this->createDemand($this->otherBuyer, [
            'title' => 'Nhu cầu bí mật của thương nhân khác',
            'moderation_status' => BuyerDemand::MODERATION_APPROVED,
        ]);
        $this->createApprovedListing(['expected_quantity_kg' => '5000.00']);

        $buyerContext = AgronomyContextHelper::buildBuyerProcurementContext($this->buyer, $ownDemand->id);
        $this->assertStringContainsString('Công ty Nông Sản Nam Bộ Xanh', $buyerContext);
        $this->assertStringContainsString('Nhu cầu riêng của Nam Bộ Xanh', $buyerContext);
        $this->assertStringContainsString('Xoài', $buyerContext);
        $this->assertStringNotContainsString('Nhu cầu bí mật của thương nhân khác', $buyerContext);
        $this->assertStringNotContainsString('0911888001', $buyerContext);
        $this->assertStringNotContainsString('zalo.me', $buyerContext);
        $this->assertStringNotContainsString('10.456789', $buyerContext);
        $this->assertStringNotContainsString('105.678901', $buyerContext);

        // Passing another buyer's demand_id must NOT leak it
        $idorContext = AgronomyContextHelper::buildBuyerProcurementContext($this->buyer, $otherDemand->id);
        $this->assertStringNotContainsString('Nhu cầu bí mật của thương nhân khác', $idorContext);

        // Strict role isolation: Farmer gets empty buyer context, Buyer gets empty farmer context
        $this->assertSame('', AgronomyContextHelper::buildBuyerProcurementContext($this->farmer, $ownDemand->id));
        $this->assertSame('', AgronomyContextHelper::buildFarmerPersonalContext($this->buyer, $this->privateArea->id));

        // Farmer GĐ5 context still works intact
        $farmerContext = AgronomyContextHelper::buildFarmerPersonalContext($this->farmer, $this->privateArea->id, $this->season->id);
        $this->assertStringContainsString('Vườn Xoài Khu A', $farmerContext);
        $this->assertStringContainsString('Vụ Xoài Xuân Hè', $farmerContext);
    }

    public function test_supply_map_summary_and_approved_supplies_never_leak_private_gps_or_farmer_contact(): void
    {
        $this->createApprovedListing(['expected_quantity_kg' => '5000.00']);

        Sanctum::actingAs($this->buyer);

        $mapRes = $this->getJson('/api/buyer/supply-map-summary')
            ->assertStatus(200)
            ->assertJsonPath('meta.aggregation_level', 'PROVINCE')
            ->assertJsonPath('data.summary.total_approved_listings_count', 1);

        $mapRaw = $mapRes->getContent();
        $this->assertStringNotContainsString('10.456789', $mapRaw);
        $this->assertStringNotContainsString('105.678901', $mapRaw);
        $this->assertStringNotContainsString('0911888001', $mapRaw);

        $supplyRes = $this->getJson('/api/buyer/approved-supplies')
            ->assertStatus(200)
            ->assertJsonPath('data.0.location.is_gps_public', false);

        $supplyRaw = $supplyRes->getContent();
        $this->assertStringNotContainsString('10.456789', $supplyRaw);
        $this->assertStringNotContainsString('105.678901', $supplyRaw);
        $this->assertStringNotContainsString('0911888001', $supplyRaw);
    }
}
