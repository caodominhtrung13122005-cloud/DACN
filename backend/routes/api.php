<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\ProductionAreaController;
use App\Http\Controllers\Api\ProfileController;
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
Route::post('/register', [AuthController::class, 'register']);
Route::post('/login', [AuthController::class, 'login'])->name('login');
Route::get('/administrative-units', [ProfileController::class, 'getAdministrativeUnits']);

// Protected Authenticated Endpoints
Route::middleware('auth:sanctum')->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/me', [AuthController::class, 'me']);
    Route::get('/user', fn (Request $request) => $request->user());

    // Self-Service Profile Endpoints (Role-aware)
    Route::get('/profile', [ProfileController::class, 'getProfile']);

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

    // Farmer Profile & Onboarding Endpoints
    Route::middleware('role:FARMER')->prefix('farmer')->group(function () {
        Route::get('/profile', [ProfileController::class, 'getFarmerProfile']);
        Route::post('/profile', [ProfileController::class, 'updateFarmerProfile']);
        Route::put('/profile', [ProfileController::class, 'updateFarmerProfile']);

        // Phase S2.1 & S2.2: Production Areas API (Read & Write)
        Route::get('/production-areas', [ProductionAreaController::class, 'index']);
        Route::post('/production-areas', [ProductionAreaController::class, 'store']);
        Route::get('/production-areas/{id}', [ProductionAreaController::class, 'show']);
        Route::put('/production-areas/{id}', [ProductionAreaController::class, 'update']);
    });

    // Buyer Profile & Onboarding Endpoints
    Route::middleware('role:BUYER')->prefix('buyer')->group(function () {
        Route::get('/profile', [ProfileController::class, 'getBuyerProfile']);
        Route::post('/profile', [ProfileController::class, 'updateBuyerProfile']);
        Route::put('/profile', [ProfileController::class, 'updateBuyerProfile']);
    });

    // Admin Management & Profile Overrides
    Route::middleware('role:ADMIN')->prefix('admin')->group(function () {
        Route::get('/users/{user}/profile', [ProfileController::class, 'adminGetUserProfile']);
        Route::put('/users/{user}/profile', [ProfileController::class, 'adminUpdateUserProfile']);
    });
});
