<?php

namespace App\Http\Middleware;

use App\Services\SupabaseClient;
use Closure;
use Illuminate\Auth\GenericUser;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

class AuthenticateSupabase
{
    public function __construct(private SupabaseClient $supabase) {}

    public function handle(Request $request, Closure $next): Response
    {
        abort_unless($request->bearerToken(), 401, 'Sign in to use the workspace.');

        $profile = $this->supabase->send('GET', '/auth/v1/user');

        abort_unless(is_array($profile) && Str::isUuid($profile['id'] ?? null), 401, 'Invalid session.');

        $user = new GenericUser([
            'id' => $profile['id'],
            'email' => $profile['email'] ?? null,
            'profile_complete' => ($profile['app_metadata']['craft_profile_complete'] ?? true) === true,
        ]);

        Auth::setUser($user);
        $request->setUserResolver(fn () => $user);

        return $next($request);
    }
}
