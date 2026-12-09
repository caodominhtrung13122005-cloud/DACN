<?php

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
Route::get('/administrative-units', [ProfileController::class, 'getAdministrativeUnits']);

// Public Crop Library Endpoints (Publication Gate Enforced)
Route::get('/crop-categories', [CropController::class, 'categories']);
Route::get('/crops', [CropController::class, 'index']);
Route::get('/crops/{slug}', [CropController::class, 'show']);

// Meka AI Farming Consultation Endpoint
Route::post('/farming/ai-assistant', [FarmingAiController::class, 'ask'])->middleware('throttle:30,1');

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

    // Meka AI Persistent Conversation History (Active authenticated accounts only, owner-scoped)
    Route::get('/farming/ai-conversations', [FarmingAiController::class, 'indexConversations']);
    Route::get('/farming/ai-conversations/{id}', [FarmingAiController::class, 'showConversation'])
        ->whereNumber('id');
    Route::delete('/farming/ai-conversations/{id}', [FarmingAiController::class, 'destroyConversation'])
        ->whereNumber('id');

    // Role-Protected Test Endpoints (Server-Enforced Authorization)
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

    // Farmer Profile, Dashboard, Reports, Calendar & Farming Operations Endpoints
    Route::middleware('role:FARMER')->prefix('farmer')->group(function () {
        Route::get('/dashboard', [FarmerDashboardController::class, 'index']);
        Route::get('/reports', [FarmerReportController::class, 'index']);
        Route::get('/calendar', [FarmerCalendarController::class, 'index']);

        // Farmer Personal Reminders CRUD (GĐ5 — compatible with GĐ4.5 notification architecture)
        Route::get('/reminders', [FarmerReminderController::class, 'index']);
        Route::post('/reminders', [FarmerReminderController::class, 'store']);
        Route::put('/reminders/{id}', [FarmerReminderController::class, 'update']);
        Route::patch('/reminders/{id}', [FarmerReminderController::class, 'update']);
        Route::patch('/reminders/{id}/complete', [FarmerReminderController::class, 'complete']);
        Route::delete('/reminders/{id}', [FarmerReminderController::class, 'destroy']);

        Route::get('/profile', [ProfileController::class, 'getFarmerProfile']);
        Route::post('/profile', [ProfileController::class, 'updateFarmerProfile']);
        Route::put('/profile', [ProfileController::class, 'updateFarmerProfile']);

        // Phase S2.1 & S2.2: Production Areas API (Read, Write & Delete)
        Route::get('/production-areas', [ProductionAreaController::class, 'index']);
        Route::post('/production-areas', [ProductionAreaController::class, 'store']);
        Route::get('/production-areas/{id}', [ProductionAreaController::class, 'show']);
        Route::put('/production-areas/{id}', [ProductionAreaController::class, 'update']);
        Route::delete('/production-areas/{id}', [ProductionAreaController::class, 'destroy']);

        // Stage 2: Crop Seasons API (Read, Write & Non-Double-Counted Yield Statistics)
        Route::get('/seasons', [CropSeasonController::class, 'index']);
        Route::get('/seasons/statistics', [CropSeasonController::class, 'statistics']);
        Route::post('/seasons', [CropSeasonController::class, 'store']);
        Route::get('/seasons/{id}', [CropSeasonController::class, 'show']);
        Route::put('/seasons/{id}', [CropSeasonController::class, 'update']);
        Route::patch('/seasons/{id}', [CropSeasonController::class, 'update']);
        Route::delete('/seasons/{id}', [CropSeasonController::class, 'destroy']);

        // Farming Logs API (Read, Create, Update & Delete per owned CropSeason)
        Route::get('/farming-logs', [FarmerFarmingLogController::class, 'index']);
        Route::post('/farming-logs', [FarmerFarmingLogController::class, 'store']);
        Route::get('/farming-logs/{id}', [FarmerFarmingLogController::class, 'show']);
        Route::put('/farming-logs/{id}', [FarmerFarmingLogController::class, 'update']);
        Route::patch('/farming-logs/{id}', [FarmerFarmingLogController::class, 'update']);
        Route::delete('/farming-logs/{id}', [FarmerFarmingLogController::class, 'destroy']);

        // Stage 3: Farmer Approved Buyer Demands, Season-to-Demand Output Matching & Harvest Listings
        Route::get('/buyer-demands', [FarmerOutputController::class, 'demands']);
        Route::get('/output-matches', [FarmerOutputController::class, 'matches']);

        Route::get('/harvest-listings', [FarmerHarvestListingController::class, 'index']);
        Route::post('/harvest-listings', [FarmerHarvestListingController::class, 'store']);
        Route::get('/harvest-listings/{id}', [FarmerHarvestListingController::class, 'show']);
        Route::put('/harvest-listings/{id}', [FarmerHarvestListingController::class, 'update']);
        Route::patch('/harvest-listings/{id}', [FarmerHarvestListingController::class, 'update']);
        Route::patch('/harvest-listings/{id}/status', [FarmerHarvestListingController::class, 'updateStatus']);

        // Connection Core: Farmer Purchase Proposals & Procurement Agreements
        Route::get('/proposals', [FarmerPurchaseProposalController::class, 'index']);
        Route::get('/proposals/{id}', [FarmerPurchaseProposalController::class, 'show']);
        Route::post('/proposals/{id}/accept', [FarmerPurchaseProposalController::class, 'accept']);
        Route::post('/proposals/{id}/reject', [FarmerPurchaseProposalController::class, 'reject']);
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
        Route::delete('/saved-listings/{harvestListingId}', [BuyerSavedListingController::class, 'destroy']);
        Route::get('/profile', [ProfileController::class, 'getBuyerProfile']);
        Route::post('/profile', [ProfileController::class, 'updateBuyerProfile']);
        Route::put('/profile', [ProfileController::class, 'updateBuyerProfile']);

        Route::get('/demands', [BuyerDemandController::class, 'index']);
        Route::post('/demands', [BuyerDemandController::class, 'store']);
        Route::get('/demands/{id}', [BuyerDemandController::class, 'show']);
        Route::put('/demands/{id}', [BuyerDemandController::class, 'update']);
        Route::patch('/demands/{id}', [BuyerDemandController::class, 'update']);
        Route::delete('/demands/{id}', [BuyerDemandController::class, 'destroy']);

        Route::get('/approved-supplies', [BuyerDemandController::class, 'approvedSupplies']);
        Route::get('/approved-supplies/{id}', [BuyerDemandController::class, 'showApprovedSupply']);
        Route::get('/supply-map-summary', [BuyerDemandController::class, 'supplyMapSummary']);

        // Connection Core: Buyer Purchase Proposals & Procurement Agreements
        Route::get('/proposals', [BuyerPurchaseProposalController::class, 'index']);
        Route::post('/proposals', [BuyerPurchaseProposalController::class, 'store']);
        Route::get('/proposals/{id}', [BuyerPurchaseProposalController::class, 'show']);
        Route::post('/proposals/{id}/withdraw', [BuyerPurchaseProposalController::class, 'withdraw']);
        Route::get('/agreements', [ProcurementAgreementController::class, 'indexForBuyer']);
    });

    // Connection Core: Shared Dual-Party Procurement Agreements & Controlled Contact Access
    Route::prefix('agreements')->group(function () {
        Route::get('/{id}', [ProcurementAgreementController::class, 'show']);
        Route::post('/{id}/confirm', [ProcurementAgreementController::class, 'confirm']);
        Route::post('/{id}/cancel', [ProcurementAgreementController::class, 'cancel']);
        Route::post('/{id}/complete', [ProcurementAgreementController::class, 'complete']);
        Route::post('/{id}/contact-access', [ProcurementAgreementController::class, 'accessContact']);
        Route::get('/{id}/contact-access-logs', [ProcurementAgreementController::class, 'contactAccessLogs']);
    });

    // Admin Management, Dashboard, Accounts, Content Moderation & Read-Only Connection Monitoring
    Route::middleware('role:ADMIN')->prefix('admin')->group(function () {
        Route::get('/dashboard', [AdminDashboardController::class, 'index']);
        Route::get('/reports', [AdminReportController::class, 'index']);

        Route::get('/users', [AdminUserController::class, 'index']);
        Route::get('/users/{id}', [AdminUserController::class, 'show']);
        Route::post('/users/{id}/suspend', [AdminUserController::class, 'suspend']);
        Route::post('/users/{id}/activate', [AdminUserController::class, 'activate']);
        Route::get('/users/{user}/profile', [ProfileController::class, 'adminGetUserProfile']);
        Route::put('/users/{user}/profile', [ProfileController::class, 'adminUpdateUserProfile']);

        Route::get('/harvest-listings', [AdminModerationController::class, 'indexHarvestListings']);
        Route::post('/harvest-listings/{id}/approve', [AdminModerationController::class, 'approveHarvestListing']);
        Route::post('/harvest-listings/{id}/reject', [AdminModerationController::class, 'rejectHarvestListing']);
        Route::post('/harvest-listings/{id}/hide', [AdminModerationController::class, 'hideHarvestListing']);
        Route::post('/harvest-listings/{id}/restore', [AdminModerationController::class, 'restoreHarvestListing']);

        Route::get('/buyer-demands', [AdminModerationController::class, 'indexBuyerDemands']);
        Route::post('/buyer-demands/{id}/approve', [AdminModerationController::class, 'approveBuyerDemand']);
        Route::post('/buyer-demands/{id}/reject', [AdminModerationController::class, 'rejectBuyerDemand']);
        Route::post('/buyer-demands/{id}/hide', [AdminModerationController::class, 'hideBuyerDemand']);
        Route::post('/buyer-demands/{id}/restore', [AdminModerationController::class, 'restoreBuyerDemand']);

        Route::get('/proposals', [AdminConnectionController::class, 'proposals']);
        Route::get('/agreements', [AdminConnectionController::class, 'agreements']);
        Route::get('/moderation-logs', [AdminConnectionController::class, 'moderationLogs']);

        // Admin Crop Library & Knowledge Sources Management (Publication Gate Enforced)
        Route::get('/crop-categories', [AdminCropController::class, 'categories']);
        Route::get('/knowledge-sources', [AdminCropController::class, 'knowledgeSources']);
        Route::post('/knowledge-sources', [AdminCropController::class, 'storeKnowledgeSource']);
        Route::put('/knowledge-sources/{id}', [AdminCropController::class, 'updateKnowledgeSource']);
        Route::patch('/knowledge-sources/{id}', [AdminCropController::class, 'updateKnowledgeSource']);

        Route::get('/crops', [AdminCropController::class, 'index']);
        Route::post('/crops', [AdminCropController::class, 'store']);
        Route::get('/crops/{id}', [AdminCropController::class, 'show']);
        Route::put('/crops/{id}', [AdminCropController::class, 'update']);
        Route::post('/crops/{id}/publish', [AdminCropController::class, 'publish']);
        Route::post('/crops/{id}/unpublish', [AdminCropController::class, 'unpublish']);
    });
});
