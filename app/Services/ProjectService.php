<?php

namespace App\Services;

use Illuminate\Support\Str;

class ProjectService
{
    public function __construct(
        private SupabaseClient $supabase,
        private WorkspaceAccess $access,
        private ProfileService $profiles,
    ) {}

    /**
     * @return list<array<string, mixed>>
     */
    public function all(): array
    {
        $projects = $this->supabase->select('projects', [
            'select' => 'id,name,course_code,final_deadline,invite_code,project_members(user_id,role,profiles(full_name,avatar_path)),tasks(id,status)',
            'order' => 'created_at.desc,id.desc',
        ]);

        $paths = [];
        foreach ($projects as $project) {
            foreach ($project['project_members'] ?? [] as $membership) {
                if (! empty($membership['profiles']['avatar_path'])) {
                    $paths[] = $membership['profiles']['avatar_path'];
                }
            }
        }

        $avatarUrls = $this->profiles->avatarUrls($paths);
        foreach ($projects as $projectIndex => $project) {
            foreach ($project['project_members'] ?? [] as $memberIndex => $membership) {
                if (is_array($membership['profiles'] ?? null)) {
                    $path = $membership['profiles']['avatar_path'] ?? '';
                    $projects[$projectIndex]['project_members'][$memberIndex]['profiles']['avatar_url'] = $avatarUrls[$path] ?? null;
                }
            }
        }

        return $projects;
    }

    /**
     * @param  array{name: string, course_code?: ?string, final_deadline?: ?string}  $data
     * @return array<string, mixed>
     */
    public function create(array $data): array
    {
        $projectId = (string) Str::uuid();

        $this->supabase->insert('projects', [
            ...$data,
            'id' => $projectId,
            'created_by' => request()->user()->getAuthIdentifier(),
        ], returnRepresentation: false);

        $projects = $this->supabase->select('projects', [
            'select' => '*',
            'id' => 'eq.'.$projectId,
            'limit' => 1,
        ]);

        abort_if($projects === [], 502, 'The project was created, but could not be loaded. Refresh the workspace.');

        return $projects[0];
    }

    /**
     * @param  array{name: string, course_code?: ?string, final_deadline?: ?string}  $data
     * @return array<string, mixed>
     */
    public function update(string $projectId, array $data): array
    {
        $this->access->manageProject($projectId);
        $projects = $this->supabase->update('projects', $projectId, $data);

        abort_if($projects === [], 404, 'Project not found.');

        return $projects[0];
    }

    public function join(string $inviteCode): mixed
    {
        return $this->supabase->rpc('join_project', ['input_invite_code' => $inviteCode]);
    }

    public function removeMember(string $projectId, string $userId): void
    {
        $this->access->manageProject($projectId);
        abort_if($userId === request()->user()->getAuthIdentifier(), 403, 'You cannot remove yourself.');

        $this->supabase->rpc('remove_project_member', [
            'input_project_id' => $projectId,
            'input_user_id' => $userId,
        ]);
    }

    public function delete(string $projectId): void
    {
        $this->access->manageProject($projectId);

        for ($offset = 0; ; $offset += 500) {
            $tasks = $this->supabase->select('tasks', [
                'select' => 'id,task_submissions(task_submission_files(storage_path))',
                'project_id' => 'eq.'.$projectId,
                'order' => 'id.asc',
                'offset' => $offset,
                'limit' => 500,
            ]);

            $paths = [];

            foreach ($tasks as $task) {
                foreach ($task['task_submissions'] ?? [] as $submission) {
                    foreach ($submission['task_submission_files'] ?? [] as $file) {
                        $paths[] = $file['storage_path'];
                    }
                }
            }

            foreach (array_chunk($paths, 100) as $batch) {
                $this->supabase->send('DELETE', '/storage/v1/object/'.config('services.supabase.bucket'), [
                    'json' => ['prefixes' => $batch],
                ]);
            }

            if (count($tasks) < 500) {
                break;
            }
        }

        $this->supabase->rpc('delete_project', ['input_project_id' => $projectId]);
    }
}
