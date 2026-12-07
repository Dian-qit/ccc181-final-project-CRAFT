<?php

namespace App\Http\Controllers;

use App\Services\TaskService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class TaskStatusController extends Controller
{
    public function __invoke(Request $request, string $task, TaskService $tasks): JsonResponse
    {
        $data = $request->validate(['status' => ['required', 'in:not_started,in_progress,completed']]);
        $tasks->updateStatus($task, $data['status']);

        return response()->json(['data' => null]);
    }
}
