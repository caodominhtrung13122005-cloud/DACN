<?php

namespace Tests\Feature;

use App\Http\Controllers\Api\FarmerReminderController;
use App\Models\CropSeason;
use App\Models\FarmerReminder;
use App\Models\ProductionArea;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use PDO;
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

    public function test_duplicate_reminder_is_deduplicated_by_farmer_season_date_and_normalized_title(): void
    {
        $dueDate = CarbonImmutable::today()->addDays(5)->format('Y-m-d');
        Sanctum::actingAs($this->farmer);

        // 1. First create -> 201 Created, deduplicated=false
        $first = $this->postJson('/api/farmer/reminders', [
            'title' => 'Tưới nước giữ ẩm đợt 1',
            'reminder_type' => 'WATERING',
            'due_date' => $dueDate,
            'crop_season_id' => $this->season->id,
        ])->assertStatus(201)
            ->assertJsonPath('deduplicated', false);

        $firstId = (int) $first->json('data.id');

        // 2. Duplicate with different casing and extra whitespace -> 200 OK, deduplicated=true, same ID
        $dup = $this->postJson('/api/farmer/reminders', [
            'title' => '  TƯỚI   NƯỚC giữ ẩm đợt 1 ',
            'reminder_type' => 'WATERING',
            'due_date' => $dueDate,
            'crop_season_id' => $this->season->id,
        ])->assertStatus(200)
            ->assertJsonPath('deduplicated', true)
            ->assertJsonPath('data.id', $firstId);

        $this->assertSame(1, FarmerReminder::forFarmer($this->farmer->id)->count());

        // 3. Null crop_season_id deduplicates independently from seasonal reminder
        $nullFirst = $this->postJson('/api/farmer/reminders', [
            'title' => 'Tưới nước giữ ẩm đợt 1',
            'reminder_type' => 'WATERING',
            'due_date' => $dueDate,
        ])->assertStatus(201)
            ->assertJsonPath('deduplicated', false);

        $this->postJson('/api/farmer/reminders', [
            'title' => 'tưới nước giữ ẩm đợt 1',
            'reminder_type' => 'WATERING',
            'due_date' => $dueDate,
        ])->assertStatus(200)
            ->assertJsonPath('deduplicated', true)
            ->assertJsonPath('data.id', (int) $nullFirst->json('data.id'));

        $this->assertSame(2, FarmerReminder::forFarmer($this->farmer->id)->count());

        // 4. Dismissed reminder does NOT block creating a fresh one for the same slot
        $this->patchJson("/api/farmer/reminders/{$firstId}/complete", [
            'status' => FarmerReminder::STATUS_DISMISSED,
        ])->assertStatus(200);

        $recreated = $this->postJson('/api/farmer/reminders', [
            'title' => 'Tưới nước giữ ẩm đợt 1',
            'reminder_type' => 'WATERING',
            'due_date' => $dueDate,
            'crop_season_id' => $this->season->id,
        ])->assertStatus(201)
            ->assertJsonPath('deduplicated', false);

        $this->assertNotSame($firstId, (int) $recreated->json('data.id'));

        // 5. Cross-farmer IDOR season is rejected with 422 before creating anything
        Sanctum::actingAs($this->otherFarmer);
        $this->postJson('/api/farmer/reminders', [
            'title' => 'Đánh cắp mùa vụ',
            'due_date' => $dueDate,
            'crop_season_id' => $this->season->id,
        ])->assertStatus(422);
    }

    public function test_reminder_advisory_lock_timeout_returns_409_and_releases_lock_cleanly(): void
    {
        if (DB::connection()->getDriverName() !== 'mysql') {
            $this->markTestSkipped('MySQL advisory lock test requires MySQL connection.');
        }

        config()->set('services.farmer_reminders.lock_timeout_seconds', 1);
        $dueDate = CarbonImmutable::today()->addDays(7)->format('Y-m-d');
        $lockName = FarmerReminderController::buildFarmerLockName((int) $this->farmer->id);

        // Open an independent secondary MySQL PDO connection to hold the farmer's advisory lock
        $dbConfig = config('database.connections.mysql');
        $dsn = sprintf(
            'mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4',
            $dbConfig['host'] ?? '127.0.0.1',
            $dbConfig['port'] ?? '3306',
            $dbConfig['database'] ?? 'mekagreen_testing'
        );
        $blockerPdo = new PDO($dsn, (string) ($dbConfig['username'] ?? 'root'), (string) ($dbConfig['password'] ?? ''));

        $stmtAcquire = $blockerPdo->prepare('SELECT GET_LOCK(?, 2)');
        $stmtAcquire->execute([$lockName]);
        $this->assertSame(1, (int) $stmtAcquire->fetchColumn());

        try {
            Sanctum::actingAs($this->farmer);

            // Request must time out cleanly with 409 Conflict and insert 0 rows
            $this->postJson('/api/farmer/reminders', [
                'title' => 'Kiểm tra khóa đồng thời',
                'due_date' => $dueDate,
                'crop_season_id' => $this->season->id,
            ])->assertStatus(409);

            $this->assertSame(0, FarmerReminder::forFarmer($this->farmer->id)->count());
        } finally {
            $stmtRelease = $blockerPdo->prepare('SELECT RELEASE_LOCK(?)');
            $stmtRelease->execute([$lockName]);
            $blockerPdo = null;
        }

        // Once released, request succeeds with 201 and lock MUST be free afterwards (released in finally)
        $this->postJson('/api/farmer/reminders', [
            'title' => 'Kiểm tra khóa đồng thời',
            'due_date' => $dueDate,
            'crop_season_id' => $this->season->id,
        ])->assertStatus(201)
            ->assertJsonPath('deduplicated', false);

        $freeRow = DB::connection()->selectOne('SELECT IS_FREE_LOCK(?) AS is_free', [$lockName]);
        $this->assertSame(1, (int) ($freeRow->is_free ?? 0));
    }

    public function test_concurrent_reminder_requests_produce_single_row_on_mysql(): void
    {
        if (DB::connection()->getDriverName() !== 'mysql') {
            $this->markTestSkipped('Concurrent MySQL lock test requires MySQL connection.');
        }

        $testDbName = (string) config('database.connections.mysql.database', '');
        $this->assertNotSame('', $testDbName);
        $this->assertNotSame('mekagreen', $testDbName, 'Safety guard: concurrent test must run on testing DB, never operational mekagreen.');

        $dueDate = CarbonImmutable::today()->addDays(10)->format('Y-m-d');
        $farmerId = (int) $this->farmer->id;
        $seasonId = (int) $this->season->id;
        $title = 'Bón phân thúc đợt ra hoa đồng thời';
        $plainToken = $this->farmer->createToken('concurrent-reminder-test')->plainTextToken;

        $workerCode = <<<'PHP'
<?php
require $argv[1] . '/vendor/autoload.php';
$app = require $argv[1] . '/bootstrap/app.php';
$kernel = $app->make(Illuminate\Contracts\Http\Kernel::class);
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

// Explicitly enforce testing database connection so operational DB can never be touched.
config()->set('database.default', 'mysql');
config()->set('database.connections.mysql.database', $argv[6]);
Illuminate\Support\Facades\DB::purge('mysql');

// Synchronize both workers to fire the HTTP request at the exact same moment.
$targetTs = (float) $argv[7];
$remainingUs = (int) (($targetTs - microtime(true)) * 1_000_000);
if ($remainingUs > 0 && $remainingUs < 3_000_000) {
    usleep($remainingUs);
}

$request = Illuminate\Http\Request::create('/api/farmer/reminders', 'POST', [
    'title' => $argv[4],
    'reminder_type' => 'FERTILIZING',
    'due_date' => $argv[5],
    'crop_season_id' => (int) $argv[3],
]);
$request->headers->set('Accept', 'application/json');
$request->headers->set('Authorization', 'Bearer ' . $argv[2]);

$response = $kernel->handle($request);
$payload = json_decode((string) $response->getContent(), true);
echo json_encode([
    'status' => $response->getStatusCode(),
    'deduplicated' => $payload['deduplicated'] ?? null,
    'id' => $payload['data']['id'] ?? null,
    'message' => $payload['message'] ?? null,
]);
$kernel->terminate($request, $response);
PHP;

        $tmpWorker = tempnam(sys_get_temp_dir(), 'meka_rem_worker_');
        $this->assertNotFalse($tmpWorker);
        file_put_contents($tmpWorker, $workerCode);

        $basePath = base_path();
        $targetTs = sprintf('%.6f', microtime(true) + 0.6);
        $baseEnv = getenv();
        $env = array_merge(is_array($baseEnv) ? $baseEnv : [], [
            'APP_ENV' => 'testing',
            'DB_CONNECTION' => 'mysql',
            'DB_HOST' => (string) config('database.connections.mysql.host', '127.0.0.1'),
            'DB_PORT' => (string) config('database.connections.mysql.port', '3306'),
            'DB_DATABASE' => $testDbName,
            'DB_USERNAME' => (string) config('database.connections.mysql.username', 'root'),
            'DB_PASSWORD' => (string) config('database.connections.mysql.password', ''),
        ]);

        $procs = [];
        $pipesList = [];

        try {
            $cmd = [PHP_BINARY, $tmpWorker, $basePath, $plainToken, (string) $seasonId, $title, $dueDate, $testDbName, $targetTs];
            for ($i = 0; $i < 2; $i++) {
                $pipes = [];
                $proc = proc_open($cmd, [
                    0 => ['pipe', 'r'],
                    1 => ['pipe', 'w'],
                    2 => ['pipe', 'w'],
                ], $pipes, $basePath, $env);
                $this->assertIsResource($proc);
                fclose($pipes[0]);
                $procs[] = $proc;
                $pipesList[] = $pipes;
            }

            $results = [];
            foreach ($procs as $idx => $proc) {
                $stdout = stream_get_contents($pipesList[$idx][1]);
                $stderr = stream_get_contents($pipesList[$idx][2]);
                fclose($pipesList[$idx][1]);
                fclose($pipesList[$idx][2]);
                $exitCode = proc_close($proc);
                $this->assertSame(0, $exitCode, "Worker {$idx} failed: {$stderr}");
                $decoded = json_decode(trim((string) $stdout), true);
                $this->assertIsArray($decoded, "Worker {$idx} returned invalid JSON: {$stdout}");
                $results[] = $decoded;
            }
        } finally {
            @unlink($tmpWorker);
        }

        $statuses = array_column($results, 'status');
        sort($statuses);
        $this->assertSame([200, 201], $statuses, 'Expected one 201 Created and one 200 OK deduplicated: ' . json_encode($results));

        $dedupFlags = array_column($results, 'deduplicated');
        sort($dedupFlags);
        $this->assertSame([false, true], $dedupFlags);

        $ids = array_unique(array_column($results, 'id'));
        $this->assertCount(1, $ids, 'Both concurrent requests must reference the exact same reminder ID.');
        $this->assertSame(1, FarmerReminder::forFarmer($farmerId)->count(), 'Exactly 1 row must exist in DB.');

        $lockName = FarmerReminderController::buildFarmerLockName($farmerId);
        $freeRow = DB::connection()->selectOne('SELECT IS_FREE_LOCK(?) AS is_free', [$lockName]);
        $this->assertSame(1, (int) ($freeRow->is_free ?? 0));
    }
}
