<?php

namespace Tests\Feature;

use GuzzleHttp\Utils;
use Illuminate\Http\Client\Request as OutgoingRequest;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class WorkspaceApiTest extends TestCase
{
    private const string UserId = '11111111-1111-4111-8111-111111111111';

    private const string OtherUserId = '22222222-2222-4222-8222-222222222222';

    private const string ProjectId = '33333333-3333-4333-8333-333333333333';

    private const string TaskId = '44444444-4444-4444-8444-444444444444';

    private const string FileId = '55555555-5555-4555-8555-555555555555';

    private const string SubmissionId = '66666666-6666-4666-8666-666666666666';

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'services.supabase.url' => 'https://supabase.example',
            'services.supabase.anon_key' => 'public-test-key',
        ]);
        Http::preventStrayRequests();
    }

    public function test_unauthenticated_requests_return_401_without_contacting_supabase(): void
    {
        $this->getJson('/api/v1/projects')->assertUnauthorized();

        Http::assertNothingSent();
    }

    public function test_invalid_sessions_return_401(): void
    {
        Http::fake(['https://supabase.example/auth/v1/user' => Http::response([], 401)]);

        $this->withToken('invalid-token')->getJson('/api/v1/projects')->assertUnauthorized();

        Http::assertSentCount(1);
    }

    public function test_authentication_outages_return_503_without_leaking_tokens(): void
    {
        Http::fake(['https://supabase.example/auth/v1/user' => Http::failedConnection()]);

        $this->withToken('private-access-token')->getJson('/api/v1/projects')
            ->assertStatus(503)
            ->assertDontSee('private-access-token');
    }

    public function test_session_returns_the_server_verified_identity(): void
    {
        $this->fakeWorkspace();

        $this->withToken('user-token')->getJson('/api/v1/session')
            ->assertOk()
            ->assertExactJson(['data' => ['id' => self::UserId, 'email' => 'student@example.test']]);
    }

    public function test_project_reads_forward_the_user_token_instead_of_a_service_role_key(): void
    {
        $this->fakeWorkspace();

        $this->withToken('user-token')->getJson('/api/v1/projects')
            ->assertOk()
            ->assertJsonPath('data.0.id', self::ProjectId);

        Http::assertSent(fn (OutgoingRequest $request): bool => str_contains($request->url(), '/rest/v1/projects')
            && $request->hasHeader('Authorization', 'Bearer user-token')
            && $request->hasHeader('apikey', 'public-test-key'));
    }

    public function test_project_rosters_include_signed_avatars_with_one_batch_for_repeated_members(): void
    {
        $firstPath = self::UserId.'/avatar';
        $secondPath = self::OtherUserId.'/avatar';
        $members = [
            ['user_id' => self::UserId, 'profiles' => ['full_name' => 'Student Example', 'avatar_path' => $firstPath]],
            ['user_id' => self::OtherUserId, 'profiles' => ['full_name' => 'Teammate', 'avatar_path' => $secondPath]],
            ['user_id' => 'no-photo', 'profiles' => ['full_name' => 'No Photo', 'avatar_path' => null]],
        ];
        $this->fakeWorkspace([
            'https://supabase.example/rest/v1/projects*' => Http::response([
                ['id' => self::ProjectId, 'project_members' => $members],
                ['id' => 'second-project', 'project_members' => $members],
            ]),
            'https://supabase.example/storage/v1/object/sign/*' => Http::response([
                ['path' => $firstPath, 'signedURL' => '/object/sign/first?token=photo', 'error' => null],
                ['path' => $secondPath, 'signedURL' => null, 'error' => 'Object not found'],
            ]),
        ]);

        $this->withToken('user-token')->getJson('/api/v1/projects')->assertOk()
            ->assertJsonPath('data.0.project_members.0.profiles.avatar_url', 'https://supabase.example/storage/v1/object/sign/first?token=photo')
            ->assertJsonPath('data.1.project_members.0.profiles.avatar_url', 'https://supabase.example/storage/v1/object/sign/first?token=photo')
            ->assertJsonPath('data.0.project_members.1.profiles.avatar_url', null)
            ->assertJsonPath('data.0.project_members.2.profiles.avatar_url', null);

        Http::assertSent(fn (OutgoingRequest $request): bool => str_ends_with($request->url(), '/object/sign/craft-profile-avatars')
            && $request->hasHeader('Authorization', 'Bearer user-token')
            && $request->data() === ['expiresIn' => 3600, 'paths' => [$firstPath, $secondPath]]);
        Http::assertSentCount(3);
    }

    public function test_avatar_storage_outages_do_not_prevent_reading_project_members(): void
    {
        $this->fakeWorkspace([
            'https://supabase.example/rest/v1/projects*' => Http::response([[
                'id' => self::ProjectId,
                'project_members' => [['user_id' => self::UserId, 'profiles' => [
                    'full_name' => 'Student Example', 'avatar_path' => self::UserId.'/avatar',
                ]]],
            ]]),
            'https://supabase.example/storage/v1/object/sign/*' => Http::response([], 503),
        ]);

        $this->withToken('user-token')->getJson('/api/v1/projects')->assertOk()
            ->assertJsonPath('data.0.project_members.0.profiles.full_name', 'Student Example')
            ->assertJsonPath('data.0.project_members.0.profiles.avatar_url', null);
    }

    public function test_workspace_returns_the_verified_user_and_projects_with_one_authentication_check(): void
    {
        $this->fakeWorkspace();

        $this->withToken('user-token')->getJson('/api/v1/workspace')
            ->assertOk()
            ->assertExactJson(['data' => [
                'user' => ['id' => self::UserId, 'email' => 'student@example.test'],
                'account' => [
                    'profile' => ['id' => self::UserId, 'full_name' => 'Student Example', 'profile_completed_at' => '2026-12-07T00:00:00Z', 'avatar_url' => null],
                    'stats' => ['projects' => 1, 'tasks_assigned' => 1, 'tasks_completed' => 0, 'files_submitted' => 0],
                ],
                'projects' => [['id' => self::ProjectId, 'name' => 'Capstone']],
            ]]);

        Http::assertSentCount(3);
    }

    public function test_workspace_requires_a_valid_session_before_reading_projects(): void
    {
        Http::fake(['https://supabase.example/auth/v1/user' => Http::response([], 401)]);

        $this->withToken('invalid-token')->getJson('/api/v1/workspace')->assertUnauthorized();

        Http::assertSentCount(1);
    }

    public function test_supabase_transport_is_reused_only_within_each_incoming_request(): void
    {
        $this->fakeWorkspace();
        $transportCount = 0;
        Utils::setDefaultHandlerFactory(function (array $options, callable $default) use (&$transportCount): callable {
            $transportCount++;

            return $default();
        });

        try {
            $this->withToken('first-token')->getJson('/api/v1/projects/'.self::ProjectId.'/tasks')->assertOk();
            $this->assertSame(1, $transportCount);

            $this->withToken('second-token')->getJson('/api/v1/projects/'.self::ProjectId.'/tasks')->assertOk();
            $this->assertSame(2, $transportCount);

            Http::assertSentCount(6);
            $this->assertCount(3, Http::recorded(fn (OutgoingRequest $request): bool => $request->hasHeader('Authorization', 'Bearer first-token')));
            $this->assertCount(3, Http::recorded(fn (OutgoingRequest $request): bool => $request->hasHeader('Authorization', 'Bearer second-token')));
        } finally {
            Utils::setDefaultHandlerFactory(null);
        }
    }

    public function test_task_updates_reuse_membership_checks_within_the_request(): void
    {
        $this->fakeWorkspace();

        $this->withToken('user-token')->patchJson('/api/v1/projects/'.self::ProjectId.'/tasks/'.self::TaskId, [
            'title' => 'Updated report', 'status' => 'not_started', 'assignee_ids' => [],
        ])->assertOk()->assertJsonPath('data', self::TaskId);

        $this->assertCount(1, Http::recorded(fn (OutgoingRequest $request): bool => str_contains($request->url(), '/rest/v1/project_members')
            && $request['select'] === 'project_id,user_id,role'));
        Http::assertSentCount(5);
        Http::assertSent(fn (OutgoingRequest $request): bool => str_contains($request->url(), '/rpc/save_project_task')
            && $request['input_task_id'] === self::TaskId
            && $request['input_title'] === 'Updated report');
    }

    public function test_membership_is_checked_again_on_the_next_request_after_removal(): void
    {
        $this->fakeWorkspace([
            'https://supabase.example/rest/v1/project_members*' => Http::sequence()->push([$this->membership()])->push([]),
        ]);

        $this->withToken('user-token')->getJson('/api/v1/projects/'.self::ProjectId.'/tasks')->assertOk();
        $this->withToken('user-token')->getJson('/api/v1/projects/'.self::ProjectId.'/tasks')->assertNotFound();

        $this->assertCount(1, Http::recorded(fn (OutgoingRequest $request): bool => str_contains($request->url(), '/rest/v1/tasks')));
        Http::assertSentCount(5);
    }

    public function test_personal_task_filters_use_the_current_request_user_after_switching_accounts(): void
    {
        $this->fakeWorkspace([
            'https://supabase.example/auth/v1/user' => fn (OutgoingRequest $request) => Http::response([
                'id' => $request->hasHeader('Authorization', 'Bearer first-token') ? self::UserId : self::OtherUserId,
            ]),
        ]);

        $this->withToken('first-token')->getJson('/api/v1/tasks')->assertOk();
        $this->withToken('second-token')->getJson('/api/v1/tasks')->assertOk();

        Http::assertSentCount(4);
        Http::assertSent(fn (OutgoingRequest $request): bool => $request->hasHeader('Authorization', 'Bearer first-token')
            && str_contains(urldecode($request->url()), 'task_assignees.user_id=eq.'.self::UserId));
        Http::assertSent(fn (OutgoingRequest $request): bool => $request->hasHeader('Authorization', 'Bearer second-token')
            && str_contains(urldecode($request->url()), 'task_assignees.user_id=eq.'.self::OtherUserId));
    }

    public function test_project_creation_uses_the_verified_user_and_ignores_privileged_input(): void
    {
        $this->fakeWorkspace();

        $this->withToken('user-token')->postJson('/api/v1/projects', [
            'name' => 'Capstone',
            'created_by' => self::OtherUserId,
            'role' => 'leader',
        ])->assertCreated();

        Http::assertSent(fn (OutgoingRequest $request): bool => $request->method() === 'POST'
            && str_contains($request->url(), '/rest/v1/projects')
            && $request['created_by'] === self::UserId
            && ! isset($request['role']));
    }

    public function test_project_creation_reads_the_project_after_the_leader_membership_is_created(): void
    {
        $createdProject = null;
        $this->fakeWorkspace([
            'https://supabase.example/rest/v1/projects*' => function (OutgoingRequest $request) use (&$createdProject) {
                if ($request->method() === 'POST') {
                    if (! $request->hasHeader('Prefer', 'return=minimal')) {
                        return Http::response(['code' => '42501', 'message' => 'new row violates row-level security policy'], 403);
                    }

                    $createdProject = [...$request->data(), 'invite_code' => 'ABCDEF0123456789'];

                    return Http::response('', 201);
                }

                return Http::response($createdProject !== null && $request['id'] === 'eq.'.$createdProject['id']
                    ? [$createdProject]
                    : []);
            },
        ]);

        $response = $this->withToken('user-token')->postJson('/api/v1/projects', [
            'name' => 'Capstone',
            'course_code' => 'CCC181',
            'final_deadline' => '2026-12-20',
            'id' => self::ProjectId,
            'created_by' => self::OtherUserId,
        ]);

        $response->assertCreated()->assertExactJson(['data' => $createdProject]);

        Http::assertSent(fn (OutgoingRequest $request): bool => $request->method() === 'POST'
            && str_ends_with($request->url(), '/rest/v1/projects')
            && $request->hasHeader('Authorization', 'Bearer user-token')
            && $request['id'] !== self::ProjectId
            && $request['created_by'] === self::UserId
            && $request['name'] === 'Capstone'
            && $request['course_code'] === 'CCC181'
            && $request['final_deadline'] === '2026-12-20');
        Http::assertSent(fn (OutgoingRequest $request): bool => $request->method() === 'GET'
            && str_contains($request->url(), '/rest/v1/projects?')
            && $request->hasHeader('Authorization', 'Bearer user-token')
            && $request['id'] === 'eq.'.$createdProject['id']);
        Http::assertSentCount(3);
    }

    public function test_project_creation_returns_403_without_reading_when_supabase_denies_the_insert(): void
    {
        $this->fakeWorkspace([
            'https://supabase.example/rest/v1/projects*' => Http::response([
                'code' => '42501', 'message' => 'new row violates row-level security policy',
            ], 403),
        ]);

        $this->withToken('user-token')->postJson('/api/v1/projects', ['name' => 'Capstone'])
            ->assertForbidden()
            ->assertJsonPath('message', 'You do not have permission to perform this action.');

        Http::assertNotSent(fn (OutgoingRequest $request): bool => $request->method() === 'GET'
            && str_contains($request->url(), '/rest/v1/projects'));
        Http::assertSentCount(2);
    }

    public function test_project_creation_returns_502_when_the_created_project_cannot_be_read(): void
    {
        $this->fakeWorkspace([
            'https://supabase.example/rest/v1/projects*' => fn (OutgoingRequest $request) => $request->method() === 'POST'
                ? Http::response('', 201)
                : Http::response([]),
        ]);

        $this->withToken('user-token')->postJson('/api/v1/projects', ['name' => 'Capstone'])
            ->assertStatus(502)
            ->assertJsonPath('message', 'The project was created, but could not be loaded. Refresh the workspace.');

        Http::assertSentCount(3);
    }

    public function test_invalid_project_input_returns_422_before_any_write(): void
    {
        $this->fakeWorkspace();

        $this->withToken('user-token')->postJson('/api/v1/projects', ['name' => ''])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name']);

        Http::assertNotSent(fn (OutgoingRequest $request): bool => $request->method() === 'POST');
    }

    public function test_project_members_cannot_edit_project_details(): void
    {
        $this->fakeWorkspace([
            'https://supabase.example/rest/v1/project_members*' => Http::response([$this->membership('member')]),
        ]);

        $this->withToken('user-token')->patchJson('/api/v1/projects/'.self::ProjectId, ['name' => 'Changed'])
            ->assertForbidden();

        Http::assertNotSent(fn (OutgoingRequest $request): bool => $request->method() === 'PATCH');
    }

    public function test_project_leaders_can_edit_project_details(): void
    {
        $this->fakeWorkspace();

        $this->withToken('user-token')->patchJson('/api/v1/projects/'.self::ProjectId, ['name' => 'Changed'])
            ->assertOk();

        Http::assertSent(fn (OutgoingRequest $request): bool => $request->method() === 'PATCH'
            && $request['name'] === 'Changed');
    }

    public function test_other_projects_are_hidden_with_404(): void
    {
        $this->fakeWorkspace([
            'https://supabase.example/rest/v1/project_members*' => Http::response([]),
        ]);

        $this->withToken('user-token')->getJson('/api/v1/projects/'.self::ProjectId.'/tasks')->assertNotFound();

        Http::assertNotSent(fn (OutgoingRequest $request): bool => str_contains($request->url(), '/rest/v1/tasks'));
    }

    public function test_project_join_codes_are_normalized_before_the_database_call(): void
    {
        $this->fakeWorkspace();

        $this->withToken('user-token')->postJson('/api/v1/projects/join', [
            'invite_code' => 'craft-abcd-1234-efab-5678',
        ])->assertOk();

        Http::assertSent(fn (OutgoingRequest $request): bool => str_contains($request->url(), '/rpc/join_project')
            && $request['input_invite_code'] === 'ABCD1234EFAB5678');
    }

    public function test_task_input_is_validated_before_the_database_call(): void
    {
        $this->fakeWorkspace();

        $this->withToken('user-token')->postJson('/api/v1/projects/'.self::ProjectId.'/tasks', [
            'title' => 'Draft',
            'status' => 'administrator',
            'assignee_ids' => [],
        ])->assertUnprocessable()->assertJsonValidationErrors(['status']);

        Http::assertNotSent(fn (OutgoingRequest $request): bool => str_contains($request->url(), '/rpc/'));
    }

    public function test_nonmembers_cannot_be_assigned_to_tasks(): void
    {
        $this->fakeWorkspace();

        $this->withToken('user-token')->postJson('/api/v1/projects/'.self::ProjectId.'/tasks', [
            'title' => 'Draft',
            'status' => 'not_started',
            'assignee_ids' => [self::OtherUserId],
        ])->assertUnprocessable()->assertJsonValidationErrors(['assignee_ids']);

        Http::assertNotSent(fn (OutgoingRequest $request): bool => str_contains($request->url(), '/rpc/save_project_task'));
    }

    public function test_task_creation_uses_the_route_project_and_validated_payload(): void
    {
        $this->fakeWorkspace();

        $this->withToken('user-token')->postJson('/api/v1/projects/'.self::ProjectId.'/tasks', [
            'title' => 'Draft',
            'status' => 'not_started',
            'assignee_ids' => [self::UserId],
            'created_by' => self::OtherUserId,
        ])->assertCreated();

        Http::assertSent(fn (OutgoingRequest $request): bool => str_contains($request->url(), '/rpc/save_project_task')
            && $request['input_project_id'] === self::ProjectId
            && $request['input_assignee_ids'] === [self::UserId]
            && ! isset($request['created_by']));
    }

    public function test_unassigned_members_cannot_change_task_status(): void
    {
        $this->fakeWorkspace([
            'https://supabase.example/rest/v1/project_members*' => Http::response([$this->membership('member')]),
            'https://supabase.example/rest/v1/tasks*' => Http::response([[
                ...$this->task(), 'created_by' => self::OtherUserId, 'task_assignees' => [],
            ]]),
        ]);

        $this->withToken('user-token')->patchJson('/api/v1/tasks/'.self::TaskId.'/status', ['status' => 'completed'])
            ->assertForbidden();

        Http::assertNotSent(fn (OutgoingRequest $request): bool => str_contains($request->url(), '/rpc/update_project_task_status'));
    }

    public function test_task_creators_delete_uploaded_files_across_pages_before_deleting_the_task(): void
    {
        $paths = array_map(fn (int $index): string => self::TaskId.'/'.self::OtherUserId.'/'.self::SubmissionId.'/'.$index, range(1, 501));
        $files = array_map(fn (string $path): array => ['storage_path' => $path], $paths);
        $deletedPaths = [];
        $pathsAtTaskDeletion = [];
        $this->fakeWorkspace([
            'https://supabase.example/rest/v1/project_members*' => Http::response([$this->membership('member')]),
            'https://supabase.example/rest/v1/task_submission_files*' => Http::sequence()
                ->push(array_slice($files, 0, 500))->push(array_slice($files, 500)),
            'https://supabase.example/storage/v1/object/craft-task-deliverables' => function (OutgoingRequest $request) use (&$deletedPaths) {
                $this->assertSame('DELETE', $request->method());
                $this->assertLessThanOrEqual(100, count($request['prefixes']));
                $deletedPaths = [...$deletedPaths, ...$request['prefixes']];

                return Http::response([]);
            },
            'https://supabase.example/rest/v1/rpc/delete_project_task' => function (OutgoingRequest $request) use (&$pathsAtTaskDeletion, &$deletedPaths) {
                $this->assertSame(self::TaskId, $request['input_task_id']);
                $pathsAtTaskDeletion = $deletedPaths;

                return Http::response(null);
            },
        ]);

        $this->withToken('user-token')->deleteJson('/api/v1/tasks/'.self::TaskId)
            ->assertOk()->assertExactJson(['data' => null]);

        $this->assertSame($paths, $pathsAtTaskDeletion);
        Http::assertSent(fn (OutgoingRequest $request): bool => str_contains(urldecode($request->url()), 'task_submissions.task_id=eq.'.self::TaskId)
            && (int) $request['offset'] === 500);
        Http::assertSent(fn (OutgoingRequest $request): bool => $request->method() === 'DELETE'
            && str_contains($request->url(), '/storage/v1/object/craft-task-deliverables')
            && $request->hasHeader('Authorization', 'Bearer user-token'));
    }

    public function test_tasks_without_uploaded_files_can_be_deleted_without_storage_requests(): void
    {
        $this->fakeWorkspace([
            'https://supabase.example/rest/v1/task_submission_files*' => Http::response([]),
            'https://supabase.example/rest/v1/rpc/delete_project_task' => Http::response(null),
        ]);

        $this->withToken('user-token')->deleteJson('/api/v1/tasks/'.self::TaskId)->assertOk();

        Http::assertSent(fn (OutgoingRequest $request): bool => str_contains($request->url(), '/rpc/delete_project_task')
            && $request['input_task_id'] === self::TaskId);
        Http::assertNotSent(fn (OutgoingRequest $request): bool => str_contains($request->url(), '/storage/'));
    }

    public function test_storage_cleanup_failures_return_502_without_deleting_task_records(): void
    {
        $this->fakeWorkspace([
            'https://supabase.example/storage/v1/object/craft-task-deliverables' => Http::response([], 500),
        ]);

        $this->withToken('user-token')->deleteJson('/api/v1/tasks/'.self::TaskId)->assertStatus(502);

        Http::assertNotSent(fn (OutgoingRequest $request): bool => str_contains($request->url(), '/rpc/delete_project_task'));
    }

    public function test_assignees_who_did_not_create_a_task_receive_403_before_any_deletion(): void
    {
        $this->fakeWorkspace([
            'https://supabase.example/rest/v1/project_members*' => Http::response([$this->membership('member')]),
            'https://supabase.example/rest/v1/tasks*' => Http::response([[
                ...$this->task(), 'created_by' => self::OtherUserId,
            ]]),
        ]);

        $this->withToken('user-token')->deleteJson('/api/v1/tasks/'.self::TaskId)->assertForbidden();

        Http::assertNotSent(fn (OutgoingRequest $request): bool => $request->method() !== 'GET'
            || str_contains($request->url(), '/task_submission_files'));
    }

    public function test_task_deletion_returns_404_for_users_outside_the_project(): void
    {
        $this->fakeWorkspace([
            'https://supabase.example/rest/v1/project_members*' => Http::response([]),
        ]);

        $this->withToken('user-token')->deleteJson('/api/v1/tasks/'.self::TaskId)->assertNotFound();

        Http::assertNotSent(fn (OutgoingRequest $request): bool => $request->method() !== 'GET'
            || str_contains($request->url(), '/task_submission_files'));
    }

    public function test_submission_preparation_rejects_empty_attachments(): void
    {
        $this->fakeWorkspace();

        $this->withToken('user-token')->postJson('/api/v1/tasks/'.self::TaskId.'/submission-uploads', ['files' => []])
            ->assertUnprocessable()->assertJsonValidationErrors(['files']);
    }

    public function test_submission_preparation_rejects_unsupported_files(): void
    {
        $this->fakeWorkspace();

        $this->withToken('user-token')->postJson('/api/v1/tasks/'.self::TaskId.'/submission-uploads', [
            'files' => [['file_name' => 'program.exe', 'file_size' => 5]],
        ])->assertUnprocessable()->assertJsonValidationErrors(['files.0.file_name']);
    }

    public function test_submission_preparation_rejects_oversized_files(): void
    {
        $this->fakeWorkspace();

        $this->withToken('user-token')->postJson('/api/v1/tasks/'.self::TaskId.'/submission-uploads', [
            'files' => [['file_name' => 'report.pdf', 'file_size' => 26214401]],
        ])->assertUnprocessable()->assertJsonValidationErrors(['files.0.file_size']);
    }

    public function test_submission_preparation_rejects_links_with_credentials(): void
    {
        $this->fakeWorkspace();

        $this->withToken('user-token')->postJson('/api/v1/tasks/'.self::TaskId.'/submission-uploads', [
            'files' => [], 'link_url' => 'https://user:password@example.test/report',
        ])->assertUnprocessable()->assertJsonValidationErrors(['link_url']);
    }

    public function test_upload_tickets_are_bound_to_the_verified_user_and_task(): void
    {
        $this->fakeWorkspace();

        $response = $this->withToken('user-token')->postJson('/api/v1/tasks/'.self::TaskId.'/submission-uploads', [
            'files' => [['file_name' => 'report.pdf', 'file_size' => 5]],
        ])->assertCreated();

        $ticket = json_decode(Crypt::decryptString($response->json('data.ticket')), true);
        $this->assertSame(self::UserId, $ticket['user_id']);
        $this->assertSame(self::TaskId, $ticket['task_id']);
        $this->assertStringStartsWith(self::TaskId.'/'.self::UserId.'/', $ticket['files'][0]['storage_path']);
        $this->assertSame('application/pdf', $ticket['files'][0]['content_type']);
    }

    public function test_upload_completion_rejects_tampered_tickets(): void
    {
        $this->fakeWorkspace();

        $this->withToken('user-token')->postJson('/api/v1/tasks/'.self::TaskId.'/submissions', ['ticket' => 'tampered'])
            ->assertUnprocessable()->assertJsonValidationErrors(['ticket']);

        Http::assertNotSent(fn (OutgoingRequest $request): bool => str_contains($request->url(), '/rpc/create_task_submission'));
    }

    public function test_upload_completion_rejects_tickets_from_other_users(): void
    {
        $this->fakeWorkspace();

        $this->withToken('user-token')->postJson('/api/v1/tasks/'.self::TaskId.'/submissions', [
            'ticket' => $this->ticket(['user_id' => self::OtherUserId]),
        ])->assertForbidden();
    }

    public function test_upload_completion_rejects_expired_tickets(): void
    {
        $this->freezeTime();
        $this->fakeWorkspace();

        $this->withToken('user-token')->postJson('/api/v1/tasks/'.self::TaskId.'/submissions', [
            'ticket' => $this->ticket(['expires_at' => now()->subMinute()->timestamp]),
        ])->assertUnprocessable()->assertJsonValidationErrors(['ticket']);
    }

    public function test_upload_completion_verifies_stored_file_metadata(): void
    {
        $this->fakeWorkspace([
            'https://supabase.example/storage/v1/object/info/*' => Http::response(['size' => 999, 'content_type' => 'application/pdf']),
        ]);

        $this->withToken('user-token')->postJson('/api/v1/tasks/'.self::TaskId.'/submissions', [
            'ticket' => $this->ticket(),
        ])->assertUnprocessable()->assertJsonValidationErrors(['files']);

        Http::assertNotSent(fn (OutgoingRequest $request): bool => str_contains($request->url(), '/rpc/create_task_submission'));
    }

    public function test_verified_uploads_are_registered_by_laravel(): void
    {
        $this->fakeWorkspace();

        $this->withToken('user-token')->postJson('/api/v1/tasks/'.self::TaskId.'/submissions', [
            'ticket' => $this->ticket(),
        ])->assertCreated()->assertJsonPath('data', self::SubmissionId);

        Http::assertSent(fn (OutgoingRequest $request): bool => str_contains($request->url(), '/rpc/create_task_submission_with_links')
            && $request['input_task_id'] === self::TaskId
            && $request['input_files'][0]['file_size'] === 5);
    }

    public function test_completed_submissions_cannot_be_deleted_by_replaying_cleanup_tickets(): void
    {
        $this->fakeWorkspace([
            'https://supabase.example/rest/v1/task_submissions*' => Http::response([['id' => self::SubmissionId]]),
        ]);

        $this->withToken('user-token')->deleteJson('/api/v1/tasks/'.self::TaskId.'/submission-uploads', [
            'ticket' => $this->ticket(),
        ])->assertConflict();

        Http::assertNotSent(fn (OutgoingRequest $request): bool => $request->method() === 'DELETE');
    }

    public function test_people_cannot_review_their_own_submission(): void
    {
        $this->fakeWorkspace([
            'https://supabase.example/rest/v1/task_submissions*' => Http::response([[
                'id' => self::SubmissionId, 'task_id' => self::TaskId, 'submitted_by' => self::UserId,
            ]]),
        ]);

        $this->withToken('user-token')->patchJson('/api/v1/submissions/'.self::SubmissionId.'/review', [
            'status' => 'approved',
        ])->assertForbidden();

        Http::assertNotSent(fn (OutgoingRequest $request): bool => str_contains($request->url(), '/rpc/review_task_submission'));
    }

    public function test_downloads_use_short_lived_urls_instead_of_proxying_large_files(): void
    {
        $this->fakeWorkspace();

        $this->withToken('user-token')->postJson('/api/v1/submission-files/'.self::FileId.'/download')
            ->assertOk()->assertJsonPath('data.url', 'https://supabase.example/storage/v1/object/sign/download?token=test');

        Http::assertSent(fn (OutgoingRequest $request): bool => str_contains($request->url(), '/storage/v1/object/sign/')
            && $request['expiresIn'] === 60);
    }

    /**
     * @param  array<string, mixed>  $overrides
     */
    private function fakeWorkspace(array $overrides = []): void
    {
        Http::fake(array_replace([
            'https://supabase.example/auth/v1/user' => Http::response(['id' => self::UserId, 'email' => 'student@example.test']),
            'https://supabase.example/rest/v1/rpc/get_my_account' => Http::response([
                'profile' => ['id' => self::UserId, 'full_name' => 'Student Example', 'profile_completed_at' => '2026-12-07T00:00:00Z'],
                'stats' => ['projects' => 1, 'tasks_assigned' => 1, 'tasks_completed' => 0, 'files_submitted' => 0],
            ]),
            'https://supabase.example/rest/v1/project_members*' => Http::response([$this->membership()]),
            'https://supabase.example/rest/v1/projects*' => Http::response([['id' => self::ProjectId, 'name' => 'Capstone']]),
            'https://supabase.example/rest/v1/tasks*' => Http::response([$this->task()]),
            'https://supabase.example/rest/v1/task_submissions*' => Http::response([]),
            'https://supabase.example/rest/v1/task_submission_files*' => Http::response([[
                'id' => self::FileId, 'storage_path' => $this->storagePath(),
            ]]),
            'https://supabase.example/rest/v1/rpc/join_project' => Http::response(json_encode(self::ProjectId)),
            'https://supabase.example/rest/v1/rpc/save_project_task' => Http::response(json_encode(self::TaskId)),
            'https://supabase.example/rest/v1/rpc/create_task_submission_with_links' => Http::response(json_encode(self::SubmissionId)),
            'https://supabase.example/storage/v1/object/upload/sign/*' => fn (OutgoingRequest $request) => Http::response([
                'url' => str_replace('/storage/v1', '', parse_url($request->url(), PHP_URL_PATH)).'?token=test',
            ]),
            'https://supabase.example/storage/v1/object/info/*' => Http::response(['size' => 5, 'content_type' => 'application/pdf']),
            'https://supabase.example/storage/v1/object/sign/*' => Http::response(['signedURL' => '/object/sign/download?token=test']),
        ], $overrides));
    }

    /**
     * @return array{project_id: string, user_id: string, role: string}
     */
    private function membership(string $role = 'leader'): array
    {
        return ['project_id' => self::ProjectId, 'user_id' => self::UserId, 'role' => $role];
    }

    /**
     * @return array{id: string, project_id: string, created_by: string, task_assignees: list<array{user_id: string}>}
     */
    private function task(): array
    {
        return [
            'id' => self::TaskId, 'project_id' => self::ProjectId, 'created_by' => self::UserId,
            'task_assignees' => [['user_id' => self::UserId]],
        ];
    }

    /**
     * @param  array<string, mixed>  $overrides
     */
    private function ticket(array $overrides = []): string
    {
        return Crypt::encryptString(json_encode(array_replace([
            'task_id' => self::TaskId,
            'user_id' => self::UserId,
            'submission_id' => self::SubmissionId,
            'expires_at' => now()->addMinutes(30)->timestamp,
            'files' => [[
                'file_name' => 'report.pdf', 'file_size' => 5,
                'content_type' => 'application/pdf', 'storage_path' => $this->storagePath(),
            ]],
            'links' => [],
        ], $overrides), JSON_THROW_ON_ERROR));
    }

    private function storagePath(): string
    {
        return self::TaskId.'/'.self::UserId.'/'.self::SubmissionId.'/'.self::FileId;
    }
}
