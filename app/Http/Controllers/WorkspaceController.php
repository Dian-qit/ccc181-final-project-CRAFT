<?php

namespace App\Http\Controllers;

use App\Services\ProfileService;
use App\Services\ProjectService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class WorkspaceController extends Controller
{
    public function __invoke(Request $request, ProjectService $projects, ProfileService $profiles): JsonResponse
    {
        $account = $profiles->account();

        return response()->json(['data' => [
            'user' => [
                'id' => $request->user()->getAuthIdentifier(),
                'email' => $request->user()->email,
            ],
            'account' => $account,
            'projects' => empty($account['profile']['profile_completed_at']) ? [] : $projects->all(),
        ]]);
    }
}
