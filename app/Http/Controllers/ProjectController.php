<?php

namespace App\Http\Controllers;

use App\Http\Requests\JoinProjectRequest;
use App\Http\Requests\SaveProjectRequest;
use App\Services\ProjectService;
use Illuminate\Http\JsonResponse;

class ProjectController extends Controller
{
    public function __construct(private ProjectService $projects) {}

    public function index(): JsonResponse
    {
        return response()->json(['data' => $this->projects->all()]);
    }

    public function store(SaveProjectRequest $request): JsonResponse
    {
        return response()->json(['data' => $this->projects->create($request->validated())], 201);
    }

    public function update(SaveProjectRequest $request, string $project): JsonResponse
    {
        return response()->json(['data' => $this->projects->update($project, $request->validated())]);
    }

    public function destroy(string $project): JsonResponse
    {
        $this->projects->delete($project);

        return response()->json(['data' => null]);
    }

    public function join(JoinProjectRequest $request): JsonResponse
    {
        return response()->json(['data' => $this->projects->join($request->validated('invite_code'))]);
    }
}
