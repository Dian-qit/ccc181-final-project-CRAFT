<?php

namespace Tests\Feature;

use Tests\TestCase;

class SupabaseConfigurationTest extends TestCase
{
    public function test_homepage_exposes_only_public_supabase_configuration_at_request_time(): void
    {
        $this->withoutVite();
        config([
            'services.supabase.url' => 'https://supabase.example',
            'services.supabase.anon_key' => 'public-anon-key',
            'services.supabase.service_role_key' => 'private-service-role-key',
        ]);

        $response = $this->get('/');

        $response->assertOk()
            ->assertSee('<meta name="supabase-url" content="https://supabase.example">', false)
            ->assertSee('<meta name="supabase-anon-key" content="public-anon-key">', false)
            ->assertDontSee('private-service-role-key', false);
    }

    public function test_homepage_renders_when_supabase_configuration_is_missing(): void
    {
        $this->withoutVite();
        config([
            'services.supabase.url' => null,
            'services.supabase.anon_key' => null,
        ]);

        $response = $this->get('/');

        $response->assertOk()
            ->assertSee('<meta name="supabase-url" content="">', false)
            ->assertSee('<meta name="supabase-anon-key" content="">', false);
    }

    public function test_public_supabase_configuration_cannot_inject_html(): void
    {
        $this->withoutVite();
        config([
            'services.supabase.url' => 'https://supabase.example',
            'services.supabase.anon_key' => '"><script>alert(1)</script>',
        ]);

        $response = $this->get('/');

        $response->assertOk()
            ->assertSee('<meta name="supabase-anon-key" content="&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;">', false)
            ->assertDontSee('<script>alert(1)</script>', false);
    }
}
