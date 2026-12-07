<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureProfileComplete
{
    public function handle(Request $request, Closure $next): Response
    {
        abort_if($request->user()->profile_complete === false, 403, 'Complete your first name and surname before using the workspace.');

        return $next($request);
    }
}
