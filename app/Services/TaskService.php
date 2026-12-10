<?php

namespace App\Services;

use Illuminate\Validation\ValidationException;

class TaskService
{
    public function __construct(
        private SupabaseClient $supabase,
        private WorkspaceAccess $access,
    ) {}

    /**
     * @return list<array<string, mixed>>
     */
    public function forProject(string $projectId): array
    {
        $this->access->membership($projectId);

        return $this->supabase->select('tasks', [
            'select' => 'id,project_id,created_by,title,description,due_date,status,created_at,updated_at,'
                .'task_assignees(user_id,profiles(full_name)),'
                .'task_submissions(id,submitted_by,status,submitted_at,reviewed_by,reviewed_at,'
                .'profiles!task_submissions_submitted_by_fkey(full_name),'
                .'reviewer:profiles!task_submissions_reviewed_by_fkey(full_name),'
                .'task_submission_files(id,file_name,storage_path,content_type,file_size,uploaded_at),'
                .'task_submission_links(id,title,url,created_at))',
            'project_id' => 'eq.'.$projectId,
            'order' => 'created_at.desc,id.desc',
        ]);
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function forCurrentUser(): array
    {
        return $this->supabase->select('tasks', [
            'select' => 'id,project_id,title,description,due_date,status,project:projects(name,course_code),task_assignees!inner(user_id)',
            'task_assignees.user_id' => 'eq.'.request()->user()->getAuthIdentifier(),
            'order' => 'due_date.asc.nullslast,created_at.desc,id.desc',
        ]);
    }

    /**
     * @param  array{title: string, description?: ?string, due_date?: ?string, status: string, assignee_ids: list<string>}  $data
     */
    public function save(string $projectId, ?string $taskId, array $data): mixed
    {
        $this->access->membership($projectId);

        if ($taskId !== null) {
            $task = $this->access->task($taskId, 'manage-task');
            abort_unless($task['project_id'] === $projectId, 404, 'Task not found.');
        }

        $members = $this->supabase->select('project_members', [
            'select' => 'user_id',
            'project_id' => 'eq.'.$projectId,
        ]);

        if (array_diff($data['assignee_ids'], array_column($members, 'user_id')) !== []) {
            throw ValidationException::withMessages(['assignee_ids' => 'Assignees must be members of this project.']);
        }

        return $this->supabase->rpc('save_project_task', [
            'input_task_id' => $taskId,
            'input_project_id' => $projectId,
            'input_title' => $data['title'],
            'input_description' => $data['description'] ?? '',
            'input_due_date' => $data['due_date'] ?? null,
            'input_status' => $data['status'],
            'input_assignee_ids' => $data['assignee_ids'],
        ]);
    }

    public function updateStatus(string $taskId, string $status): void
    {
        $this->access->task($taskId, 'update-task-status');
        $this->supabase->rpc('update_project_task_status', [
            'input_task_id' => $taskId,
            'input_status' => $status,
        ]);
    }

    public function delete(string $taskId): void
    {
        $this->access->task($taskId, 'manage-task');

        for ($offset = 0; ; $offset += 500) {
            $files = $this->supabase->select('task_submission_files', [
                'select' => 'storage_path,task_submissions!inner(task_id)',
                'task_submissions.task_id' => 'eq.'.$taskId,
                'order' => 'id.asc',
                'offset' => $offset,
                'limit' => 500,
            ]);

            foreach (array_chunk(array_column($files, 'storage_path'), 100) as $batch) {
                $this->supabase->send('DELETE', '/storage/v1/object/'.config('services.supabase.bucket'), [
                    'json' => ['prefixes' => $batch],
                ]);
            }

            if (count($files) < 500) {
                break;
            }
        }

        $this->supabase->rpc('delete_project_task', ['input_task_id' => $taskId]);
    }
}
