<?php

namespace Tests\Feature;

use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class WorkspacePageRoutesTest extends TestCase
{
    #[DataProvider('workspacePages')]
    public function test_workspace_links_serve_the_sign_in_shell_without_private_project_data(string $path): void
    {
        $this->withoutVite();
        config(['services.supabase.url' => null, 'services.supabase.anon_key' => null]);

        $this->get($path)->assertOk()
            ->assertViewIs('auth')
            ->assertSee('Continue with Google')
            ->assertSee('data-project-url=', false)
            ->assertSee('data-task-url=', false);
    }

    /**
     * @return array<string, array{string}>
     */
    public static function workspacePages(): array
    {
        $project = '11111111-1111-4111-8111-111111111111';
        $task = '22222222-2222-4222-8222-222222222222';

        return [
            'projects' => ['/projects'],
            'my tasks' => ['/tasks'],
            'calendar' => ['/calendar'],
            'project' => ["/projects/{$project}"],
            'task' => ["/projects/{$project}/tasks/{$task}"],
        ];
    }

    #[DataProvider('invalidWorkspacePages')]
    public function test_invalid_destinations_return_not_found(string $path): void
    {
        $this->get($path)->assertNotFound();
    }

    /**
     * @return array<string, array{string}>
     */
    public static function invalidWorkspacePages(): array
    {
        return [
            'invalid project' => ['/projects/not-a-project'],
            'invalid task' => ['/projects/11111111-1111-4111-8111-111111111111/tasks/not-a-task'],
            'unknown page' => ['/projects/11111111-1111-4111-8111-111111111111/unknown'],
        ];
    }
}
