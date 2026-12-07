<?php

namespace Tests\Unit;

use App\Policies\WorkspacePolicy;
use Illuminate\Auth\GenericUser;
use PHPUnit\Framework\TestCase;

class WorkspacePolicyTest extends TestCase
{
    public function test_task_permissions_match_the_role_and_assignment_matrix(): void
    {
        $user = new GenericUser(['id' => 'student']);
        $policy = new WorkspacePolicy;
        $cases = [
            'leader' => ['leader', 'other', [], true, true, true],
            'creator' => ['member', 'student', [], true, false, true],
            'assignee' => ['member', 'other', [['user_id' => 'student']], false, true, true],
            'ordinary member' => ['member', 'other', [], false, false, false],
        ];

        foreach ($cases as $label => [$role, $creator, $assignments, $manage, $status, $submit]) {
            $membership = ['user_id' => 'student', 'role' => $role];
            $task = ['created_by' => $creator, 'task_assignees' => $assignments];

            $this->assertSame($manage, $policy->manageTask($user, $task, $membership), $label);
            $this->assertSame($status, $policy->updateTaskStatus($user, $task, $membership), $label);
            $this->assertSame($submit, $policy->submitTask($user, $task, $membership), $label);
        }
    }

    public function test_only_the_matching_leader_can_manage_a_project(): void
    {
        $policy = new WorkspacePolicy;
        $user = new GenericUser(['id' => 'student']);

        $this->assertTrue($policy->manageProject($user, ['user_id' => 'student', 'role' => 'leader']));
        $this->assertFalse($policy->manageProject($user, ['user_id' => 'student', 'role' => 'member']));
        $this->assertFalse($policy->manageProject($user, ['user_id' => 'other', 'role' => 'leader']));
    }

    public function test_membership_of_another_user_cannot_authorize_task_changes(): void
    {
        $policy = new WorkspacePolicy;
        $user = new GenericUser(['id' => 'student']);
        $task = ['created_by' => 'student', 'task_assignees' => [['user_id' => 'student']]];
        $membership = ['user_id' => 'other', 'role' => 'leader'];

        $this->assertFalse($policy->manageTask($user, $task, $membership));
        $this->assertFalse($policy->updateTaskStatus($user, $task, $membership));
        $this->assertFalse($policy->submitTask($user, $task, $membership));
    }

    public function test_even_leaders_cannot_review_their_own_work(): void
    {
        $policy = new WorkspacePolicy;
        $user = new GenericUser(['id' => 'student']);
        $task = ['created_by' => 'student', 'task_assignees' => []];
        $membership = ['user_id' => 'student', 'role' => 'leader'];

        $this->assertFalse($policy->reviewSubmission($user, $task, $membership, ['submitted_by' => 'student']));
        $this->assertTrue($policy->reviewSubmission($user, $task, $membership, ['submitted_by' => 'other']));
    }
}
