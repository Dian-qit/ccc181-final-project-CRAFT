<?php

namespace App\Http\Controllers;

use App\Services\SubmissionService;
use Illuminate\Http\JsonResponse;

class SubmissionFileController extends Controller
{
    public function __invoke(string $file, SubmissionService $submissions): JsonResponse
    {
        return response()->json(['data' => ['url' => $submissions->downloadUrl($file)]]);
    }
}
