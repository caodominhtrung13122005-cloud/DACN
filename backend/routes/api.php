<?php

use App\Http\Controllers\Api\AdminAiKnowledgeController;
use App\Http\Controllers\Api\AdminConnectionController;
use App\Http\Controllers\Api\AdminCropController;
use App\Http\Controllers\Api\AdminDashboardController;
use App\Http\Controllers\Api\AdminModerationController;
use App\Http\Controllers\Api\AdminReportController;
use App\Http\Controllers\Api\AdminUserController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BuyerCalendarController;
use App\Http\Controllers\Api\BuyerDemandController;
use App\Http\Controllers\Api\BuyerOutputMatchController;
use App\Http\Controllers\Api\BuyerPurchaseProposalController;
use App\Http\Controllers\Api\BuyerReportController;
use App\Http\Controllers\Api\BuyerSavedListingController;
use App\Http\Controllers\Api\ContactSubmissionController;
use App\Http\Controllers\Api\CropController;
use App\Http\Controllers\Api\CropSeasonController;
use App\Http\Controllers\Api\FarmerCalendarController;
use App\Http\Controllers\Api\FarmerDashboardController;
use App\Http\Controllers\Api\FarmerFarmingLogController;
use App\Http\Controllers\Api\FarmerHarvestListingController;
use App\Http\Controllers\Api\FarmerOutputController;
use App\Http\Controllers\Api\FarmerPurchaseProposalController;
use App\Http\Controllers\Api\FarmerReminderController;
use App\Http\Controllers\Api\FarmerReportController;
use App\Http\Controllers\Api\FarmingAiController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\ProcurementAgreementController;
use App\Http\Controllers\Api\ProductionAreaController;
use App\Http\Controllers\Api\ProfileController;
use App\Http\Controllers\Api\PublicMapController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API Routes — MEKAGREEN Phase S1A & S1C
|--------------------------------------------------------------------------
|
| Laravel Sanctum SPA Cookie Session Authentication & Profile Onboarding
|
*/

// Public Authentication & Reference Endpoints
Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:auth');
Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:auth')->name('login');
Route::post('/forgot-password', [AuthController::class, 'forgotPassword'])->middleware('throttle:auth');
Route::post('/reset-password', [AuthController::class, 'resetPassword'])->middleware('throttle:auth');
Route::get('/administrative-units', [ProfileController::class, 'getAdministrativeUnits']);

// Public Crop Library Endpoints (Publication Gate Enforced)
Route::get('/crop-categories', [CropController::class, 'categories']);
Route::get('/crops', [CropController::class, 'index']);
Route::get('/crops/{slug}', [CropController::class, 'show']);

// Meka AI Farming Consultation Endpoint
Route::post('/farming/ai-assistant', [FarmingAiController::class, 'ask'])->middleware('throttle:30,1');

// Public Contact Submission Endpoint (Rate-limited anti-spam)
Route::post('/contact-submissions', [ContactSubmissionController::class, 'store'])->middleware('throttle:5,1');

// Public Southern Vietnam Agricultural Map Endpoints (Admin Moderation & Opt-In Consent Enforced; MIN_FARMERS_THRESHOLD = 1)
Route::prefix('public/map')->group(function () {
    Route::get('/options', [PublicMapController::class, 'options']);
    Route::get('/stats', [PublicMapController::class, 'stats']);
});

// Protected Authenticated Endpoints (Active accounts only; blocks SUSPENDED even on existing sessions)
Route::middleware(['auth:sanctum', 'active'])->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::post('/change-password', [AuthController::class, 'changePassword']);
    Route::get('/me', [AuthController::class, 'me']);
    Route::get('/user', fn (Request $request) => $request->user());

    // Self-Service Profile Endpoints (Role-aware)
    Route::get('/profile', [ProfileController::class, 'getProfile']);

    // Portal Notification Center (Persisted in MySQL, strictly user-scoped across Farmer/Buyer/Admin)
    Route::prefix('notifications')->group(function () {
        Route::get('/', [NotificationController::class, 'index']);
        Route::get('/unread-count', [NotificationController::class, 'unreadCount']);
        Route::patch('/read-all', [NotificationController::class, 'markAllAsRead']);
        Route::patch('/{id}/read', [NotificationController::class, 'markAsRead'])->whereNumber('id');
    });

    // Meka AI Persistent Conversation History (Active authenticated accounts only, owner-scoped)
    Route::get('/farming/ai-conversations', [FarmingAiController::class, 'indexConversations']);
    Route::get('/farming/ai-conversations/{id}', [FarmingAiController::class, 'showConversation'])
        ->whereNumber('id');
    Route::delete('/farming/ai-conversations/{id}', [FarmingAiController::class, 'destroyConversation'])
        ->whereNumber('id');

    // Role-Protected Test Endpoints (Restricted strictly to local & automated testing environments — P3-02)
    if (app()->environment(['local', 'testing'])) {
        Route::middleware('role:FARMER')->get('/test/farmer-only', function (Request $request) {
            return response()->json([
                'message' => 'Truy cập thành công khu vực Nông dân.',
                'user_id' => $request->user()->id,
                'role' => $request->user()->role,
            ]);
        });

        Route::middleware('role:BUYER')->get('/test/buyer-only', function (Request $request) {
            return response()->json([
                'message' => 'Truy cập thành công khu vực Thương nhân.',
                'user_id' => $request->user()->id,
                'role' => $request->user()->role,
            ]);
        });

        Route::middleware('role:ADMIN')->get('/test/admin-only', function (Request $request) {
            return response()->json([
                'message' => 'Truy cập thành công khu vực Quản trị viên.',
                'user_id' => $request->user()->id,
                'role' => $request->user()->role,
            ]);
        });
    }

    // Farmer Profile, Dashboard, Reports, Calendar & Farming Operations Endpoints
    Route::middleware('role:FARMER')->prefix('farmer')->group(function () {
        Route::get('/dashboard', [FarmerDashboardController::class, 'index']);
        Route::get('/reports', [FarmerReportController::class, 'index']);
        Route::get('/calendar', [FarmerCalendarController::class, 'index']);

        // Farmer Personal Reminders CRUD (GĐ5 — compatible with GĐ4.5 notification architecture)
        Route::get('/reminders', [FarmerReminderController::class, 'index']);
        Route::post('/reminders', [FarmerReminderController::class, 'store']);
        Route::put('/reminders/{id}', [FarmerReminderController::class, 'update'])->whereNumber('id');
        Route::patch('/reminders/{id}', [FarmerReminderController::class, 'update'])->whereNumber('id');
        Route::patch('/reminders/{id}/complete', [FarmerReminderController::class, 'complete'])->whereNumber('id');
        Route::delete('/reminders/{id}', [FarmerReminderController::class, 'destroy'])->whereNumber('id');

        Route::get('/profile', [ProfileController::class, 'getFarmerProfile']);
        Route::post('/profile', [ProfileController::class, 'updateFarmerProfile']);
        Route::put('/profile', [ProfileController::class, 'updateFarmerProfile']);

        // Phase S2.1 & S2.2: Production Areas API (Read, Write & Delete)
        Route::get('/production-areas', [ProductionAreaController::class, 'index']);
        Route::post('/production-areas', [ProductionAreaController::class, 'store']);
        Route::get('/production-areas/{id}', [ProductionAreaController::class, 'show'])->whereNumber('id');
        Route::put('/production-areas/{id}', [ProductionAreaController::class, 'update'])->whereNumber('id');
        Route::delete('/production-areas/{id}', [ProductionAreaController::class, 'destroy'])->whereNumber('id');

        // Stage 2: Crop Seasons API (Read, Write & Non-Double-Counted Yield Statistics)
        Route::get('/seasons', [CropSeasonController::class, 'index']);
        Route::get('/seasons/statistics', [CropSeasonController::class, 'statistics']);
        Route::post('/seasons', [CropSeasonController::class, 'store']);
        Route::get('/seasons/{id}', [CropSeasonController::class, 'show'])->whereNumber('id');
        Route::put('/seasons/{id}', [CropSeasonController::class, 'update'])->whereNumber('id');
        Route::patch('/seasons/{id}', [CropSeasonController::class, 'update'])->whereNumber('id');
        Route::delete('/seasons/{id}', [CropSeasonController::class, 'destroy'])->whereNumber('id');

        // Farming Logs API (Read, Create, Update & Delete per owned CropSeason)
        Route::get('/farming-logs', [FarmerFarmingLogController::class, 'index']);
        Route::post('/farming-logs', [FarmerFarmingLogController::class, 'store']);
        Route::get('/farming-logs/{id}', [FarmerFarmingLogController::class, 'show'])->whereNumber('id');
        Route::put('/farming-logs/{id}', [FarmerFarmingLogController::class, 'update'])->whereNumber('id');
        Route::patch('/farming-logs/{id}', [FarmerFarmingLogController::class, 'update'])->whereNumber('id');
        Route::delete('/farming-logs/{id}', [FarmerFarmingLogController::class, 'destroy'])->whereNumber('id');

        // Stage 3: Farmer Approved Buyer Demands, Season-to-Demand Output Matching & Harvest Listings
        Route::get('/buyer-demands', [FarmerOutputController::class, 'demands']);
        Route::get('/output-matches', [FarmerOutputController::class, 'matches']);

        Route::get('/harvest-listings', [FarmerHarvestListingController::class, 'index']);
        Route::post('/harvest-listings', [FarmerHarvestListingController::class, 'store']);
        Route::get('/harvest-listings/{id}', [FarmerHarvestListingController::class, 'show'])->whereNumber('id');
        Route::put('/harvest-listings/{id}', [FarmerHarvestListingController::class, 'update'])->whereNumber('id');
        Route::patch('/harvest-listings/{id}', [FarmerHarvestListingController::class, 'update'])->whereNumber('id');
        Route::patch('/harvest-listings/{id}/status', [FarmerHarvestListingController::class, 'updateStatus'])->whereNumber('id');

        // Connection Core: Farmer Purchase Proposals & Procurement Agreements
        Route::get('/proposals', [FarmerPurchaseProposalController::class, 'index']);
        Route::post('/proposals', [FarmerPurchaseProposalController::class, 'store']);
        Route::get('/proposals/{id}', [FarmerPurchaseProposalController::class, 'show'])->whereNumber('id');
        Route::post('/proposals/{id}/withdraw', [FarmerPurchaseProposalController::class, 'withdraw'])->whereNumber('id');
        Route::post('/proposals/{id}/accept', [FarmerPurchaseProposalController::class, 'accept'])->whereNumber('id');
        Route::post('/proposals/{id}/reject', [FarmerPurchaseProposalController::class, 'reject'])->whereNumber('id');
        Route::get('/agreements', [ProcurementAgreementController::class, 'indexForFarmer']);
    });

    // Buyer Profile, Dashboard, Reports, Calendar, Demands, Saved Supplies & Approved Supply Discovery
    Route::middleware('role:BUYER')->prefix('buyer')->group(function () {
        Route::get('/dashboard', [BuyerDemandController::class, 'dashboard']);
        Route::get('/reports', [BuyerReportController::class, 'show']);
        Route::get('/calendar', [BuyerCalendarController::class, 'index']);
        Route::get('/output-matches', [BuyerOutputMatchController::class, 'index']);
        Route::get('/saved-listings', [BuyerSavedListingController::class, 'index']);
        Route::post('/saved-listings', [BuyerSavedListingController::class, 'store']);
        Route::delete('/saved-listings/{harvestListingId}', [BuyerSavedListingController::class, 'destroy'])->whereNumber('harvestListingId');
        Route::get('/profile', [ProfileController::class, 'getBuyerProfile']);
        Route::post('/profile', [ProfileController::class, 'updateBuyerProfile']);
        Route::put('/profile', [ProfileController::class, 'updateBuyerProfile']);

        Route::get('/demands', [BuyerDemandController::class, 'index']);
        Route::post('/demands', [BuyerDemandController::class, 'store']);
        Route::get('/demands/{id}', [BuyerDemandController::class, 'show'])->whereNumber('id');
        Route::put('/demands/{id}', [BuyerDemandController::class, 'update'])->whereNumber('id');
        Route::patch('/demands/{id}', [BuyerDemandController::class, 'update'])->whereNumber('id');
        Route::delete('/demands/{id}', [BuyerDemandController::class, 'destroy'])->whereNumber('id');

        Route::get('/approved-supplies', [BuyerDemandController::class, 'approvedSupplies']);
        Route::get('/approved-supplies/{id}', [BuyerDemandController::class, 'showApprovedSupply'])->whereNumber('id');
        Route::get('/supply-map-summary', [BuyerDemandController::class, 'supplyMapSummary']);

        // Connection Core: Buyer Purchase Proposals & Procurement Agreements
        Route::get('/proposals', [BuyerPurchaseProposalController::class, 'index']);
        Route::post('/proposals', [BuyerPurchaseProposalController::class, 'store']);
        Route::get('/proposals/{id}', [BuyerPurchaseProposalController::class, 'show'])->whereNumber('id');
        Route::post('/proposals/{id}/withdraw', [BuyerPurchaseProposalController::class, 'withdraw'])->whereNumber('id');
        Route::post('/proposals/{id}/accept', [BuyerPurchaseProposalController::class, 'accept'])->whereNumber('id');
        Route::post('/proposals/{id}/reject', [BuyerPurchaseProposalController::class, 'reject'])->whereNumber('id');
        Route::get('/agreements', [ProcurementAgreementController::class, 'indexForBuyer']);
    });

    // Connection Core: Shared Dual-Party Procurement Agreements & Controlled Contact Access
    Route::prefix('agreements')->group(function () {
        Route::get('/{id}', [ProcurementAgreementController::class, 'show'])->whereNumber('id');
        Route::post('/{id}/confirm', [ProcurementAgreementController::class, 'confirm'])->whereNumber('id');
        Route::post('/{id}/cancel', [ProcurementAgreementController::class, 'cancel'])->whereNumber('id');
        Route::post('/{id}/complete', [ProcurementAgreementController::class, 'complete'])->whereNumber('id');
        Route::post('/{id}/contact-access', [ProcurementAgreementController::class, 'accessContact'])->whereNumber('id');
        Route::get('/{id}/contact-access-logs', [ProcurementAgreementController::class, 'contactAccessLogs'])->whereNumber('id');
    });

    // Admin Management, Dashboard, Accounts, Content Moderation & Read-Only Connection Monitoring
    Route::middleware('role:ADMIN')->prefix('admin')->group(function () {
        Route::get('/dashboard', [AdminDashboardController::class, 'index']);
        Route::get('/reports', [AdminReportController::class, 'index']);

        Route::get('/users', [AdminUserController::class, 'index']);
        Route::get('/users/{id}', [AdminUserController::class, 'show'])->whereNumber('id');
        Route::post('/users/{id}/suspend', [AdminUserController::class, 'suspend'])->whereNumber('id');
        Route::post('/users/{id}/activate', [AdminUserController::class, 'activate'])->whereNumber('id');
        Route::get('/users/{user}/profile', [ProfileController::class, 'adminGetUserProfile'])->whereNumber('user');
        Route::put('/users/{user}/profile', [ProfileController::class, 'adminUpdateUserProfile'])->whereNumber('user');

        Route::get('/harvest-listings', [AdminModerationController::class, 'indexHarvestListings']);
        Route::post('/harvest-listings/{id}/approve', [AdminModerationController::class, 'approveHarvestListing'])->whereNumber('id');
        Route::post('/harvest-listings/{id}/reject', [AdminModerationController::class, 'rejectHarvestListing'])->whereNumber('id');
        Route::post('/harvest-listings/{id}/hide', [AdminModerationController::class, 'hideHarvestListing'])->whereNumber('id');
        Route::post('/harvest-listings/{id}/restore', [AdminModerationController::class, 'restoreHarvestListing'])->whereNumber('id');

        Route::get('/buyer-demands', [AdminModerationController::class, 'indexBuyerDemands']);
        Route::post('/buyer-demands/{id}/approve', [AdminModerationController::class, 'approveBuyerDemand'])->whereNumber('id');
        Route::post('/buyer-demands/{id}/reject', [AdminModerationController::class, 'rejectBuyerDemand'])->whereNumber('id');
        Route::post('/buyer-demands/{id}/hide', [AdminModerationController::class, 'hideBuyerDemand'])->whereNumber('id');
        Route::post('/buyer-demands/{id}/restore', [AdminModerationController::class, 'restoreBuyerDemand'])->whereNumber('id');

        Route::get('/proposals', [AdminConnectionController::class, 'proposals']);
        Route::get('/agreements', [AdminConnectionController::class, 'agreements']);
        Route::get('/moderation-logs', [AdminConnectionController::class, 'moderationLogs']);

        // Admin Public Contact Submissions Inbox
        Route::get('/contact-submissions', [ContactSubmissionController::class, 'index']);
        Route::patch('/contact-submissions/{id}', [ContactSubmissionController::class, 'update'])->whereNumber('id');

        // Admin Crop Library & Knowledge Sources Management (Publication Gate Enforced)
        Route::get('/crop-categories', [AdminCropController::class, 'categories']);
        Route::get('/knowledge-sources', [AdminCropController::class, 'knowledgeSources']);
        Route::post('/knowledge-sources', [AdminCropController::class, 'storeKnowledgeSource']);
        Route::put('/knowledge-sources/{id}', [AdminCropController::class, 'updateKnowledgeSource'])->whereNumber('id');
        Route::patch('/knowledge-sources/{id}', [AdminCropController::class, 'updateKnowledgeSource'])->whereNumber('id');

        Route::get('/crops', [AdminCropController::class, 'index']);
        Route::post('/crops', [AdminCropController::class, 'store']);
        Route::get('/crops/{id}', [AdminCropController::class, 'show'])->whereNumber('id');
        Route::put('/crops/{id}', [AdminCropController::class, 'update'])->whereNumber('id');
        Route::post('/crops/{id}/publish', [AdminCropController::class, 'publish'])->whereNumber('id');
        Route::post('/crops/{id}/unpublish', [AdminCropController::class, 'unpublish'])->whereNumber('id');

        // GĐ8.2 Admin AI Knowledge Center (Sources, Chunks, 4-State Review, Versioning, 0-Quota Dry-Run)
        Route::prefix('ai-knowledge')->group(function () {
            Route::get('/dashboard', [AdminAiKnowledgeController::class, 'dashboard']);

            Route::get('/sources', [AdminAiKnowledgeController::class, 'sources']);
            Route::get('/sources/{id}', [AdminAiKnowledgeController::class, 'showSource'])->whereNumber('id');
            Route::post('/sources/{id}/review', [AdminAiKnowledgeController::class, 'reviewSource'])->whereNumber('id');

            Route::get('/chunks', [AdminAiKnowledgeController::class, 'chunks']);
            Route::post('/chunks', [AdminAiKnowledgeController::class, 'storeChunk']);
            Route::post('/chunks/check-duplicates', [AdminAiKnowledgeController::class, 'checkDuplicates']);
            Route::get('/chunks/{id}', [AdminAiKnowledgeController::class, 'showChunk'])->whereNumber('id');
            Route::put('/chunks/{id}', [AdminAiKnowledgeController::class, 'updateChunk'])->whereNumber('id');
            Route::post('/chunks/{id}/review', [AdminAiKnowledgeController::class, 'reviewChunk'])->whereNumber('id');
            Route::post('/chunks/{id}/verify-content', [AdminAiKnowledgeController::class, 'verifyChunkContent'])->whereNumber('id');
            Route::get('/chunks/{id}/versions', [AdminAiKnowledgeController::class, 'chunkVersions'])->whereNumber('id');
            Route::post('/chunks/{id}/restore', [AdminAiKnowledgeController::class, 'restoreChunkVersion'])->whereNumber('id');

            Route::post('/dry-run', [AdminAiKnowledgeController::class, 'dryRun']);
        });
    });
});
