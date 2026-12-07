<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SessionController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        return response()->json(['data' => [
            'id' => $request->user()->getAuthIdentifier(),
            'email' => $request->user()->email,
        ]]);
    }
}
