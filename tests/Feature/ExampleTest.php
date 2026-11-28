<?php

namespace Tests\Feature;

// use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ExampleTest extends TestCase
{
    /**
     * A basic test example.
     */
    public function test_the_application_returns_a_successful_response(): void
    {
        $response = $this->get('/');

        $response->assertOk()
            ->assertSee('Collaborative Responsibility and Assignment Follow-up Tool')
            ->assertSee('Sign in to CRAFT')
            ->assertSee('Create account')
            ->assertSee('Continue with Google')
            ->assertSee('or continue with email')
            ->assertSee('Your projects')
            ->assertSee('Create a project')
            ->assertSee('Join a project')
            ->assertSee('Project invite code')
            ->assertSee('No tasks yet')
            ->assertSee('Task title')
            ->assertSee('Assign to')
            ->assertSee('Not started')
            ->assertSee('Project activity')
            ->assertSee('No activity yet');
    }
}
