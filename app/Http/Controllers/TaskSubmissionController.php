<?php

namespace App\Http\Controllers;

use App\Services\SubmissionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class TaskSubmissionController extends Controller
{
    public function store(Request $request, string $task, SubmissionService $submissions): JsonResponse
    {
        $data = $request->validate(['ticket' => ['required', 'string', 'max:32000']]);

        return response()->json(['data' => $submissions->complete($task, $data['ticket'])], 201);
    }
}
