<?php

namespace App\Http\Controllers;

use App\Http\Requests\SaveTaskRequest;
use App\Services\TaskService;
use Illuminate\Http\JsonResponse;

class ProjectTaskController extends Controller
{
    public function __construct(private TaskService $tasks) {}

    public function index(string $project): JsonResponse
    {
        return response()->json(['data' => $this->tasks->forProject($project)]);
    }

    public function store(SaveTaskRequest $request, string $project): JsonResponse
    {
        return response()->json(['data' => $this->tasks->save($project, null, $request->validated())], 201);
    }

    public function update(SaveTaskRequest $request, string $project, string $task): JsonResponse
    {
        return response()->json(['data' => $this->tasks->save($project, $task, $request->validated())]);
    }

    public function destroy(string $task): JsonResponse
    {
        $this->tasks->delete($task);

        return response()->json(['data' => null]);
    }
}
