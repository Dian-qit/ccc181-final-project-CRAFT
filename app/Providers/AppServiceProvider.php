<?php

namespace App\Providers;

use App\Policies\WorkspacePolicy;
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
        Gate::define('manage-project', [WorkspacePolicy::class, 'manageProject']);
        Gate::define('manage-task', [WorkspacePolicy::class, 'manageTask']);
        Gate::define('update-task-status', [WorkspacePolicy::class, 'updateTaskStatus']);
        Gate::define('submit-task', [WorkspacePolicy::class, 'submitTask']);
        Gate::define('review-submission', [WorkspacePolicy::class, 'reviewSubmission']);
    }
}
