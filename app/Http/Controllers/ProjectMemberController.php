<?php

namespace App\Http\Controllers;

use App\Services\ProjectService;
use Illuminate\Http\JsonResponse;

class ProjectMemberController extends Controller
{
    public function destroy(string $project, string $user, ProjectService $projects): JsonResponse
    {
        $projects->removeMember($project, $user);

        return response()->json(['data' => null]);
    }
}
