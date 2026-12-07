<?php

namespace Tests\Feature;

use Illuminate\Http\Client\Request as OutgoingRequest;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class ProfileApiTest extends TestCase
{
    private const string UserId = '11111111-1111-4111-8111-111111111111';

    protected function setUp(): void
    {
        parent::setUp();
        config(['services.supabase.url' => 'https://supabase.example', 'services.supabase.anon_key' => 'public-test-key']);
        Http::preventStrayRequests();
    }

    public function test_profile_requires_a_google_session(): void
    {
        $this->getJson('/api/v1/profile')->assertUnauthorized();
        Http::assertNothingSent();
    }

    public function test_new_users_must_complete_names_before_using_the_workspace(): void
    {
        $this->fakeAccount(false);

        $this->withToken('user-token')->getJson('/api/v1/projects')
            ->assertForbidden()->assertJsonPath('message', 'Complete your first name and surname before using the workspace.');

        Http::assertSentCount(1);
    }

    public function test_workspace_returns_the_incomplete_profile_without_loading_projects(): void
    {
        $this->fakeAccount(false);

        $this->withToken('user-token')->getJson('/api/v1/workspace')->assertOk()
            ->assertJsonPath('data.account.profile.profile_completed_at', null)
            ->assertJsonPath('data.projects', []);

        Http::assertNotSent(fn (OutgoingRequest $request): bool => str_contains($request->url(), '/rest/v1/projects'));
    }

    public function test_first_name_and_surname_are_required(): void
    {
        $this->fakeAccount(false);

        $this->withToken('user-token')->patchJson('/api/v1/profile', ['first_name' => ' ', 'last_name' => ' '])
            ->assertUnprocessable()->assertInvalid([
                'first_name' => 'The first name field is required.',
                'last_name' => 'The surname field is required.',
            ]);

        Http::assertSentCount(1);
    }

    public function test_profile_names_and_program_have_length_limits(): void
    {
        $this->fakeAccount();

        $this->withToken('user-token')->patchJson('/api/v1/profile', [
            'first_name' => str_repeat('a', 81), 'last_name' => str_repeat('b', 81), 'program' => str_repeat('c', 121),
        ])->assertUnprocessable()->assertJsonValidationErrors(['first_name', 'last_name', 'program']);
    }

    public function test_profile_updates_only_the_authenticated_user_and_ignores_privileged_fields(): void
    {
        $this->fakeAccount(false);

        $this->withToken('user-token')->patchJson('/api/v1/profile', [
            'first_name' => ' Ana María ', 'last_name' => " Dela Cruz-O'Neil ", 'program' => ' BS Computer Science ',
            'id' => '22222222-2222-4222-8222-222222222222', 'profile_completed_at' => 'forged',
            'app_metadata' => ['craft_profile_complete' => true], 'avatar_path' => 'another-user/avatar',
        ])->assertOk()->assertJsonPath('data.id', self::UserId);

        Http::assertSent(fn (OutgoingRequest $request): bool => str_ends_with($request->url(), '/rpc/save_my_profile')
            && $request->hasHeader('Authorization', 'Bearer user-token')
            && $request->data() === ['input_first_name' => 'Ana María', 'input_last_name' => "Dela Cruz-O'Neil", 'input_program' => 'BS Computer Science']);
    }

    public function test_profile_reads_include_owned_profile_and_contribution_counts(): void
    {
        $this->fakeAccount();

        $this->withToken('user-token')->getJson('/api/v1/profile')->assertOk()
            ->assertJsonPath('data.profile.full_name', 'Ana Dela Cruz')
            ->assertJsonPath('data.profile.avatar_url', null)
            ->assertJsonPath('data.stats.tasks_assigned', 3)
            ->assertJsonPath('data.stats.tasks_completed', 2);

        Http::assertSent(fn (OutgoingRequest $request): bool => str_ends_with($request->url(), '/rpc/get_my_account') && $request->data() === []);
    }

    public function test_avatar_uploads_use_the_signed_in_users_private_storage_path(): void
    {
        $this->fakeAccount();
        $photo = UploadedFile::fake()->createWithContent('photo.png', $this->png());

        $this->withToken('user-token')->post('/api/v1/profile/avatar', ['avatar' => $photo], ['Accept' => 'application/json'])
            ->assertOk()->assertJsonPath('data.avatar_path', self::UserId.'/avatar')
            ->assertJsonPath('data.avatar_url', 'https://supabase.example/storage/v1/object/sign/avatar?token=test');

        Http::assertSent(fn (OutgoingRequest $request): bool => str_ends_with($request->url(), '/craft-profile-avatars/'.self::UserId.'/avatar')
            && $request->method() === 'POST' && $request->hasHeader('Content-Type', 'image/png') && $request->body() === $this->png());
    }

    public function test_avatar_upload_rejects_svg_and_non_image_content(): void
    {
        $this->fakeAccount();
        $photo = UploadedFile::fake()->createWithContent('photo.svg', '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');

        $this->withToken('user-token')->post('/api/v1/profile/avatar', ['avatar' => $photo], ['Accept' => 'application/json'])
            ->assertUnprocessable()->assertJsonValidationErrors('avatar');

        Http::assertSentCount(1);
    }

    public function test_avatar_upload_rejects_files_over_two_megabytes(): void
    {
        $this->fakeAccount();
        $photo = UploadedFile::fake()->createWithContent('photo.png', $this->png())->size(2049);

        $this->withToken('user-token')->post('/api/v1/profile/avatar', ['avatar' => $photo], ['Accept' => 'application/json'])
            ->assertUnprocessable()->assertJsonValidationErrors('avatar');
    }

    public function test_removing_an_avatar_only_deletes_the_authenticated_users_photo(): void
    {
        $this->fakeAccount();

        $this->withToken('user-token')->deleteJson('/api/v1/profile/avatar')->assertOk()->assertJsonPath('data.avatar_url', null);

        Http::assertSent(fn (OutgoingRequest $request): bool => $request->method() === 'DELETE'
            && $request->data() === ['prefixes' => [self::UserId.'/avatar']]);
    }

    private function fakeAccount(bool $complete = true): void
    {
        $profile = ['id' => self::UserId, 'full_name' => 'Ana Dela Cruz', 'first_name' => 'Ana', 'last_name' => 'Dela Cruz', 'program' => null, 'avatar_path' => null, 'profile_completed_at' => $complete ? '2026-12-07T00:00:00Z' : null];
        Http::fake([
            'https://supabase.example/auth/v1/user' => Http::response(['id' => self::UserId, 'email' => 'student@example.test', 'app_metadata' => ['craft_profile_complete' => $complete]]),
            'https://supabase.example/rest/v1/rpc/get_my_account' => Http::response(['profile' => $profile, 'stats' => ['projects' => 1, 'tasks_assigned' => 3, 'tasks_completed' => 2, 'files_submitted' => 1]]),
            'https://supabase.example/rest/v1/rpc/save_my_profile' => Http::response([...$profile, 'profile_completed_at' => '2026-12-07T00:00:00Z']),
            'https://supabase.example/rest/v1/rpc/set_my_profile_avatar' => fn (OutgoingRequest $request) => Http::response([...$profile, 'avatar_path' => $request['input_avatar_path']]),
            'https://supabase.example/storage/v1/object/sign/*' => Http::response(['signedURL' => '/object/sign/avatar?token=test']),
            'https://supabase.example/storage/v1/object/craft-profile-avatars*' => Http::response([]),
        ]);
    }

    private function png(): string
    {
        return base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jGz8AAAAASUVORK5CYII=');
    }
}
