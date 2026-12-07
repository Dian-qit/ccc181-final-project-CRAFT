<?php

namespace App\Policies;

use Illuminate\Contracts\Auth\Authenticatable;

class WorkspacePolicy
{
    /**
     * @param  array{user_id: string, role: string}  $membership
     */
    public function manageProject(Authenticatable $user, array $membership): bool
    {
        return $membership['user_id'] === $user->getAuthIdentifier()
            && $membership['role'] === 'leader';
    }

    /**
     * @param  array{created_by: string, task_assignees?: list<array{user_id: string}>}  $task
     * @param  array{user_id: string, role: string}  $membership
     */
    public function manageTask(Authenticatable $user, array $task, array $membership): bool
    {
        return $membership['user_id'] === $user->getAuthIdentifier()
            && ($this->manageProject($user, $membership)
                || $task['created_by'] === $user->getAuthIdentifier());
    }

    /**
     * @param  array{task_assignees?: list<array{user_id: string}>}  $task
     * @param  array{user_id: string, role: string}  $membership
     */
    public function updateTaskStatus(Authenticatable $user, array $task, array $membership): bool
    {
        return $membership['user_id'] === $user->getAuthIdentifier()
            && ($this->manageProject($user, $membership)
                || in_array($user->getAuthIdentifier(), array_column($task['task_assignees'] ?? [], 'user_id'), true));
    }

    /**
     * @param  array{created_by: string, task_assignees?: list<array{user_id: string}>}  $task
     * @param  array{user_id: string, role: string}  $membership
     */
    public function submitTask(Authenticatable $user, array $task, array $membership): bool
    {
        return $this->manageTask($user, $task, $membership)
            || $this->updateTaskStatus($user, $task, $membership);
    }

    /**
     * @param  array{created_by: string, task_assignees?: list<array{user_id: string}>}  $task
     * @param  array{user_id: string, role: string}  $membership
     * @param  array{submitted_by: string}  $submission
     */
    public function reviewSubmission(Authenticatable $user, array $task, array $membership, array $submission): bool
    {
        return $submission['submitted_by'] !== $user->getAuthIdentifier()
            && $this->submitTask($user, $task, $membership);
    }
}
