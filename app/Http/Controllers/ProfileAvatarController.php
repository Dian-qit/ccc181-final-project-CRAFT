<?php

namespace App\Http\Controllers;

use App\Http\Requests\SaveProfileAvatarRequest;
use App\Services\ProfileService;
use Illuminate\Http\JsonResponse;

class ProfileAvatarController extends Controller
{
    public function __construct(private ProfileService $profiles) {}

    public function store(SaveProfileAvatarRequest $request): JsonResponse
    {
        return response()->json(['data' => $this->profiles->saveAvatar($request->file('avatar'))]);
    }

    public function destroy(): JsonResponse
    {
        return response()->json(['data' => $this->profiles->removeAvatar()]);
    }
}
