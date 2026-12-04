<?php

namespace Tests\Feature;

use App\Models\CropSeason;
use App\Models\FarmerReminder;
use App\Models\ProductionArea;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class FarmerRemindersApiTest extends TestCase
{
    private User $farmer;
    private User $otherFarmer;
    private User $buyer;
    private ProductionArea $area;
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
        DB::table('farmer_reminders')->delete();
        DB::table('farming_logs')->delete();
        DB::table('harvest_listings')->delete();
        DB::table('crop_seasons')->delete();
        DB::table('production_areas')->delete();
        DB::table('personal_access_tokens')->delete();
        DB::table('administrative_units')->whereNotNull('parent_code')->delete();
        DB::table('administrative_units')->delete();
        DB::table('users')->delete();
    }

    private function seedFixtures(): void
    {
        DB::table('administrative_units')->insert([
            ['code' => '82', 'name' => 'Tỉnh Đồng Tháp', 'level' => 'PROVINCE', 'parent_code' => null],
            ['code' => '28405', 'name' => 'Xã Mỹ Đức Tây', 'level' => 'COMMUNE', 'parent_code' => '82'],
        ]);

        $this->farmer = User::create([
            'phone' => '0911888001',
            'password' => Hash::make('secret123'),
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Nông Dân Nhắc Việc',
            'status' => 'ACTIVE',
        ]);

        $this->otherFarmer = User::create([
            'phone' => '0911888002',
            'password' => Hash::make('secret123'),
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Nông Dân Khác',
            'status' => 'ACTIVE',
        ]);

        $this->buyer = User::create([
            'phone' => '0911888003',
            'password' => Hash::make('secret123'),
            'role' => 'BUYER',
            'account_type' => 'INDIVIDUAL',
            'full_name' => 'Thương Nhân',
            'status' => 'ACTIVE',
        ]);

        $this->area = ProductionArea::create([
            'farmer_id' => $this->farmer->id,
            'commune_code' => '28405',
            'name' => 'Vườn Thanh Long Cần Đước',
            'area_value' => '1.00',
            'area_unit' => 'ha',
            'status' => 'ACTIVE',
        ]);

        $this->season = CropSeason::create([
            'production_area_id' => $this->area->id,
            'season_name' => 'Thanh Long Đợt 1',
            'crop_name' => 'Thanh long',
            'variety' => 'Ruột đỏ',
            'category' => 'fruit',
            'start_date' => '2026-10-01',
            'expected_harvest_start' => '2027-01-10',
            'expected_harvest_end' => '2027-02-10',
            'status' => 'ACTIVE',
        ]);
    }

    public function test_reminders_require_farmer_role(): void
    {
        $this->getJson('/api/farmer/reminders')->assertStatus(401);
        Sanctum::actingAs($this->buyer);
        $this->getJson('/api/farmer/reminders')->assertStatus(403);
        $this->postJson('/api/farmer/reminders', [
            'title' => 'Tưới nước',
            'due_date' => CarbonImmutable::today()->format('Y-m-d'),
        ])->assertStatus(403);
    }

    public function test_farmer_can_crud_complete_filter_reminders_and_see_them_in_calendar_and_dashboard(): void
    {
        $today = CarbonImmutable::today();
        $yesterday = $today->subDay()->format('Y-m-d');
        $todayStr = $today->format('Y-m-d');
        $tomorrow = $today->addDay()->format('Y-m-d');

        Sanctum::actingAs($this->farmer);

        // 1. Create overdue reminder linked to crop season (auto-resolves production_area_id)
        $createRes1 = $this->postJson('/api/farmer/reminders', [
            'title' => 'Tưới nước sáng sớm',
            'reminder_type' => 'WATERING',
            'due_date' => $yesterday,
            'due_time' => '07:00',
            'crop_season_id' => $this->season->id,
            'note' => 'Kiểm tra van nhỏ giọt',
        ])->assertStatus(201);

        $rem1Id = $createRes1->json('data.id');
        $this->assertEquals($this->area->id, $createRes1->json('data.production_area_id'));
        $this->assertTrue($createRes1->json('data.is_overdue'));

        // 2. Create upcoming reminder linked to production area
        $createRes2 = $this->postJson('/api/farmer/reminders', [
            'title' => 'Bón phân hữu cơ',
            'reminder_type' => 'FERTILIZING',
            'due_date' => $todayStr,
            'due_time' => '09:00',
            'production_area_id' => $this->area->id,
        ])->assertStatus(201);
        $rem2Id = $createRes2->json('data.id');
        $this->assertTrue($createRes2->json('data.is_due_today'));

        // 3. List + summary counts
        $listRes = $this->getJson('/api/farmer/reminders')->assertStatus(200);
        $this->assertEquals(2, $listRes->json('summary.total'));
        $this->assertEquals(2, $listRes->json('summary.pending'));
        $this->assertEquals(1, $listRes->json('summary.overdue'));
        $this->assertEquals(1, $listRes->json('summary.due_today'));

        // Filter OVERDUE
        $overdueRes = $this->getJson('/api/farmer/reminders?status=OVERDUE')->assertStatus(200);
        $this->assertCount(1, $overdueRes->json('data'));
        $this->assertEquals($rem1Id, $overdueRes->json('data.0.id'));

        // 4. Update reminder
        $this->patchJson("/api/farmer/reminders/{$rem2Id}", [
            'title' => 'Bón phân hữu cơ đợt 2',
            'due_date' => $tomorrow,
            'due_time' => '15:30',
        ])->assertStatus(200)
            ->assertJsonPath('data.title', 'Bón phân hữu cơ đợt 2')
            ->assertJsonPath('data.due_time', '15:30');

        // 5. Complete reminder 1
        $this->patchJson("/api/farmer/reminders/{$rem1Id}/complete")
            ->assertStatus(200)
            ->assertJsonPath('data.status', FarmerReminder::STATUS_DONE);

        // 6. Calendar & Dashboard automatically include reminders
        $monthStr = $today->format('Y-m');
        $calRes = $this->getJson("/api/farmer/calendar?month={$monthStr}")->assertStatus(200);
        $this->assertTrue($calRes->json('data.reminders_supported'));
        $eventTypes = array_column($calRes->json('data.events'), 'type');
        $this->assertContains('REMINDER', $eventTypes);

        $dashRes = $this->getJson('/api/farmer/dashboard')->assertStatus(200);
        $this->assertTrue($dashRes->json('data.kpis.reminders.supported'));
        $this->assertEquals(1, $dashRes->json('data.kpis.reminders.pending'));

        // 7. Cross-farmer isolation (other farmer cannot update, complete, or delete)
        Sanctum::actingAs($this->otherFarmer);
        $this->getJson('/api/farmer/reminders')->assertStatus(200)->assertJsonCount(0, 'data');
        $this->patchJson("/api/farmer/reminders/{$rem2Id}", ['title' => 'Hack'])->assertStatus(403);
        $this->patchJson("/api/farmer/reminders/{$rem2Id}/complete")->assertStatus(403);
        $this->deleteJson("/api/farmer/reminders/{$rem2Id}")->assertStatus(403);
        $this->postJson('/api/farmer/reminders', [
            'title' => 'Gắn vùng người khác',
            'due_date' => $todayStr,
            'production_area_id' => $this->area->id,
        ])->assertStatus(422);

        // 8. Owner farmer can delete reminder
        Sanctum::actingAs($this->farmer);
        $this->deleteJson("/api/farmer/reminders/{$rem2Id}")->assertStatus(200);
        $this->assertDatabaseMissing('farmer_reminders', ['id' => $rem2Id]);
    }
}
