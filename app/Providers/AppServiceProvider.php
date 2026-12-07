<?php

namespace App\Providers;

use App\Policies\WorkspacePolicy;
use Illuminate\Foundation\Console\ServeCommand;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        if ($this->app->runningInConsole() && $this->app->isLocal() && PHP_OS_FAMILY === 'Windows') {
            // PHP needs the user's writable temp folder before it parses multipart uploads.
            ServeCommand::$passthroughVariables = array_unique([
                ...ServeCommand::$passthroughVariables, 'TEMP', 'TMP',
            ]);
        }

        Gate::define('manage-project', [WorkspacePolicy::class, 'manageProject']);
        Gate::define('manage-task', [WorkspacePolicy::class, 'manageTask']);
        Gate::define('update-task-status', [WorkspacePolicy::class, 'updateTaskStatus']);
        Gate::define('submit-task', [WorkspacePolicy::class, 'submitTask']);
        Gate::define('review-submission', [WorkspacePolicy::class, 'reviewSubmission']);
    }
}
