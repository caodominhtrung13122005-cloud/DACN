<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

class EnsureUserIsActive
{
    /**
     * Reject SUSPENDED accounts on all authenticated API endpoints,
     * including sessions/tokens that were already logged in before suspension.
     *
     * @param  \Closure(\Illuminate\Http\Request): (\Symfony\Component\HttpFoundation\Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user && $user->isSuspended()) {
            // Revoke persistent Sanctum personal access token if present (never breaks TransientToken in tests)
            $currentToken = method_exists($user, 'currentAccessToken') ? $user->currentAccessToken() : null;
            if ($currentToken && method_exists($currentToken, 'delete')) {
                $currentToken->delete();
            }

            if (Auth::guard('web')->check()) {
                Auth::guard('web')->logout();
            }

            if ($request->hasSession()) {
                $request->session()->invalidate();
                $request->session()->regenerateToken();
            }

            Auth::forgetGuards();

            return response()->json([
                'message' => 'Tài khoản của bạn đã bị tạm khóa. Vui lòng liên hệ quản trị viên.',
                'code' => 'ACCOUNT_SUSPENDED',
            ], Response::HTTP_FORBIDDEN);
        }

        return $next($request);
    }
}
