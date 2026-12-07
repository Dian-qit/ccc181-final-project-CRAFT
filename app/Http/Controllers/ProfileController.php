<?php

namespace App\Http\Controllers;

use App\Http\Requests\SaveProfileRequest;
use App\Services\ProfileService;
use Illuminate\Http\JsonResponse;

class ProfileController extends Controller
{
    public function __construct(private ProfileService $profiles) {}

    public function show(): JsonResponse
    {
        return response()->json(['data' => $this->profiles->account()]);
    }

    public function update(SaveProfileRequest $request): JsonResponse
    {
        return response()->json(['data' => $this->profiles->save($request->validated())]);
    }
}
