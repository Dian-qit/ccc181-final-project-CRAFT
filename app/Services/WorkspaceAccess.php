<?php

namespace App\Services;

use Illuminate\Support\Facades\Gate;

class WorkspaceAccess
{
    public function __construct(private SupabaseClient $supabase) {}

    /**
     * @return array{project_id: string, user_id: string, role: string}
     */
    public function membership(string $projectId): array
    {
        $request = request();
        $userId = $request->user()->getAuthIdentifier();
        $cacheKey = 'craft.membership.'.$userId.'.'.$projectId;

        if ($request->attributes->has($cacheKey)) {
            return $request->attributes->get($cacheKey);
        }

        $memberships = $this->supabase->select('project_members', [
            'select' => 'project_id,user_id,role',
            'project_id' => 'eq.'.$projectId,
            'user_id' => 'eq.'.$userId,
            'limit' => 1,
        ]);

        abort_if($memberships === [], 404, 'Project not found.');

        $request->attributes->set($cacheKey, $memberships[0]);

        return $memberships[0];
    }

    public function manageProject(string $projectId): void
    {
        Gate::authorize('manage-project', [$this->membership($projectId)]);
    }

    /**
     * @return array<string, mixed>
     */
    public function task(string $taskId, ?string $ability = null): array
    {
        $tasks = $this->supabase->select('tasks', [
            'select' => 'id,project_id,created_by,task_assignees(user_id)',
            'id' => 'eq.'.$taskId,
            'limit' => 1,
        ]);

        abort_if($tasks === [], 404, 'Task not found.');

        $task = $tasks[0];
        $membership = $this->membership($task['project_id']);

        if ($ability !== null) {
            Gate::authorize($ability, [$task, $membership]);
        }

        return $task;
    }

    /**
     * @return array<string, mixed>
     */
    public function reviewSubmission(string $submissionId): array
    {
        $submissions = $this->supabase->select('task_submissions', [
            'select' => 'id,task_id,submitted_by',
            'id' => 'eq.'.$submissionId,
            'limit' => 1,
        ]);

        abort_if($submissions === [], 404, 'Submission not found.');

        $submission = $submissions[0];
        $task = $this->task($submission['task_id']);

        Gate::authorize('review-submission', [$task, $this->membership($task['project_id']), $submission]);

        return $submission;
    }
}
