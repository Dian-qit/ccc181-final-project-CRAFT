<?php

namespace App\Http\Controllers;

use App\Services\SupabaseClient;
use App\Services\WorkspaceAccess;
use Illuminate\Http\JsonResponse;

class ProjectActivityController extends Controller
{
    public function __invoke(string $project, WorkspaceAccess $access, SupabaseClient $supabase): JsonResponse
    {
        $access->membership($project);

        return response()->json(['data' => $supabase->select('project_activity', [
            'select' => 'id,event_type,task_title,changes,created_at,profiles!project_activity_actor_id_fkey(full_name)',
            'project_id' => 'eq.'.$project,
            'order' => 'created_at.desc,id.desc',
            'limit' => 25,
        ])]);
    }
}
