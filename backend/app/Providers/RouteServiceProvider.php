<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Foundation\Support\Providers\RouteServiceProvider as ServiceProvider;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Route;

class RouteServiceProvider extends ServiceProvider
{
    /**
     * The path to the "home" route for your application.
     *
     * Typically, users are redirected here after authentication.
     *
     * @var string
     */
    public const HOME = '/home';

    /**
     * Define your route model bindings, pattern filters, and other route configuration.
     */
    public function boot(): void
    {
        $this->configureRateLimiting();

        $this->routes(function () {
            Route::middleware('api')
                ->prefix('api')
                ->group(base_path('routes/api.php'));

            Route::middleware('web')
                ->group(base_path('routes/web.php'));
        });
    }

    /**
     * Configure the rate limiters for the application.
     */
    protected function configureRateLimiting(): void
    {
        $throttleResponse = static function (Request $request, array $headers) {
            $retryAfter = isset($headers['Retry-After']) ? (int) $headers['Retry-After'] : 60;

            return response()->json([
                'message' => 'Bạn thao tác quá nhanh, hệ thống tạm giới hạn yêu cầu. Vui lòng thử lại sau ít giây.',
                'code' => 'RATE_LIMITED',
                'retry_after' => $retryAfter,
            ], 429, $headers);
        };

        // General API rate limiter:
        // - Authenticated SPA users get 180 req/min keyed by user ID (supports multi-widget portal navigation)
        // - Unauthenticated guests remain strictly bounded at 60 req/min per IP
        RateLimiter::for('api', function (Request $request) use ($throttleResponse) {
            $user = $request->user('sanctum') ?? $request->user();

            if ($user !== null) {
                return Limit::perMinute(180)
                    ->by('user:' . $user->id)
                    ->response($throttleResponse);
            }

            return Limit::perMinute(60)
                ->by('ip:' . $request->ip())
                ->response($throttleResponse);
        });

        // Dedicated strict rate limiter for sensitive public auth endpoints (/login, /register)
        RateLimiter::for('auth', function (Request $request) use ($throttleResponse) {
            return Limit::perMinute(20)
                ->by('auth:' . $request->ip())
                ->response($throttleResponse);
        });
    }
}
