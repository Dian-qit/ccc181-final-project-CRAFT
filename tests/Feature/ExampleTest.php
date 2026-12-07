<?php

namespace Tests\Feature;

use Tests\TestCase;

class ExampleTest extends TestCase
{
    public function test_the_application_returns_a_successful_response(): void
    {
        $this->withoutVite();
        config(['services.supabase.url' => null, 'services.supabase.anon_key' => null]);

        $response = $this->get('/');

        $response->assertOk()
            ->assertSee('CRAFT | Collaborative work, made clear')
            ->assertSee('Welcome to CRAFT')
            ->assertSee('Continue with Google')
            ->assertSee('My projects')
            ->assertSee('Create a project')
            ->assertSee('Join a project')
            ->assertSee('Project invite code')
            ->assertSee('No tasks yet')
            ->assertSee('Task title')
            ->assertSee('Assign to')
            ->assertSee('Not started')
            ->assertSee('Activity')
            ->assertSee('No activity yet');
    }
}
