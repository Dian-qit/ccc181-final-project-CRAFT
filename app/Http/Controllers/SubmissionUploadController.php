<?php

namespace App\Http\Controllers;

use App\Http\Requests\PrepareSubmissionRequest;
use App\Services\SubmissionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SubmissionUploadController extends Controller
{
    public function store(PrepareSubmissionRequest $request, string $task, SubmissionService $submissions): JsonResponse
    {
        return response()->json(['data' => $submissions->prepare($task, $request->validated())], 201);
    }

    public function destroy(Request $request, string $task, SubmissionService $submissions): JsonResponse
    {
        $data = $request->validate(['ticket' => ['required', 'string', 'max:32000']]);
        $submissions->cancel($task, $data['ticket']);

        return response()->json(['data' => null]);
    }
}
