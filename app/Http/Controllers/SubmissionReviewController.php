<?php

namespace App\Http\Controllers;

use App\Services\SubmissionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SubmissionReviewController extends Controller
{
    public function __invoke(Request $request, string $submission, SubmissionService $submissions): JsonResponse
    {
        $data = $request->validate(['status' => ['required', 'in:in_review,revision_needed,approved']]);
        $submissions->review($submission, $data['status']);

        return response()->json(['data' => null]);
    }
}
