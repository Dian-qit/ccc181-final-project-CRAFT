<?php

namespace App\Http\Controllers;

use App\Services\ProjectService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class WorkspaceController extends Controller
{
    public function __invoke(Request $request, ProjectService $projects): JsonResponse
    {
        return response()->json(['data' => [
            'user' => [
                'id' => $request->user()->getAuthIdentifier(),
                'email' => $request->user()->email,
            ],
            'projects' => $projects->all(),
        ]]);
    }
}
