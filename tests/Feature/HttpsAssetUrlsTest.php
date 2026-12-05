<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Route;
use Tests\TestCase;

class HttpsAssetUrlsTest extends TestCase
{
    public function test_asset_urls_use_https_behind_a_tls_terminating_proxy(): void
    {
        Route::get('/test-asset', fn (): string => asset('build/assets/app.css'));

        $response = $this->withServerVariables(['REMOTE_ADDR' => '10.0.0.10'])
            ->withHeaders(['X-Forwarded-Proto' => 'https'])
            ->get('http://localhost/test-asset');

        $response->assertOk()
            ->assertContent('https://localhost/build/assets/app.css');
    }

    public function test_asset_urls_remain_http_for_direct_local_http_requests(): void
    {
        Route::get('/test-asset', fn (): string => asset('build/assets/app.css'));

        $response = $this->get('http://localhost/test-asset');

        $response->assertOk()
            ->assertContent('http://localhost/build/assets/app.css');
    }

    public function test_asset_urls_remain_https_for_direct_https_requests(): void
    {
        Route::get('/test-asset', fn (): string => asset('build/assets/app.css'));

        $response = $this->get('https://localhost/test-asset');

        $response->assertOk()
            ->assertContent('https://localhost/build/assets/app.css');
    }

    public function test_asset_urls_ignore_the_forwarded_host(): void
    {
        Route::get('/test-asset', fn (): string => asset('build/assets/app.css'));

        $response = $this->withServerVariables(['REMOTE_ADDR' => '10.0.0.10'])
            ->withHeaders([
                'X-Forwarded-Proto' => 'https',
                'X-Forwarded-Host' => 'untrusted.example',
            ])
            ->get('http://localhost/test-asset');

        $response->assertOk()
            ->assertContent('https://localhost/build/assets/app.css');
    }
}
