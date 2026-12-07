<?php

namespace App\Http\Controllers;

use App\Services\TaskService;
use Illuminate\Http\JsonResponse;

class WorkspaceTaskController extends Controller
{
    public function __invoke(TaskService $tasks): JsonResponse
    {
        return response()->json(['data' => $tasks->forCurrentUser()]);
    }
}
