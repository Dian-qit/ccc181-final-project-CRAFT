<?php

use App\Http\Controllers\ProfileAvatarController;
use App\Http\Controllers\ProfileController;
use App\Http\Controllers\ProjectActivityController;
use App\Http\Controllers\ProjectController;
use App\Http\Controllers\ProjectMemberController;
use App\Http\Controllers\ProjectTaskController;
use App\Http\Controllers\SessionController;
use App\Http\Controllers\SubmissionFileController;
use App\Http\Controllers\SubmissionReviewController;
use App\Http\Controllers\SubmissionUploadController;
use App\Http\Controllers\TaskStatusController;
use App\Http\Controllers\TaskSubmissionController;
use App\Http\Controllers\WorkspaceController;
use App\Http\Controllers\WorkspaceTaskController;
use App\Http\Middleware\AuthenticateSupabase;
use App\Http\Middleware\EnsureProfileComplete;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->name('api.v1.')->middleware(AuthenticateSupabase::class)->group(function (): void {
    Route::get('/session', SessionController::class)->name('session');
    Route::get('/workspace', WorkspaceController::class)->name('workspace');
    Route::get('/profile', [ProfileController::class, 'show'])->name('profile.show');
    Route::patch('/profile', [ProfileController::class, 'update'])->name('profile.update');

    Route::middleware(EnsureProfileComplete::class)->group(function (): void {
        Route::post('/profile/avatar', [ProfileAvatarController::class, 'store'])->name('profile.avatar.store');
        Route::delete('/profile/avatar', [ProfileAvatarController::class, 'destroy'])->name('profile.avatar.destroy');
        Route::get('/projects', [ProjectController::class, 'index'])->name('projects.index');
        Route::post('/projects', [ProjectController::class, 'store'])->name('projects.store');
        Route::post('/projects/join', [ProjectController::class, 'join'])->name('projects.join');
        Route::patch('/projects/{project}', [ProjectController::class, 'update'])->whereUuid('project')->name('projects.update');
        Route::delete('/projects/{project}', [ProjectController::class, 'destroy'])->whereUuid('project')->name('projects.destroy');
        Route::delete('/projects/{project}/members/{user}', [ProjectMemberController::class, 'destroy'])
            ->whereUuid(['project', 'user'])->name('members.destroy');
        Route::get('/projects/{project}/tasks', [ProjectTaskController::class, 'index'])->whereUuid('project')->name('tasks.index');
        Route::post('/projects/{project}/tasks', [ProjectTaskController::class, 'store'])->whereUuid('project')->name('tasks.store');
        Route::patch('/projects/{project}/tasks/{task}', [ProjectTaskController::class, 'update'])
            ->whereUuid(['project', 'task'])->name('tasks.update');
        Route::delete('/tasks/{task}', [ProjectTaskController::class, 'destroy'])->whereUuid('task')->name('tasks.destroy');
        Route::get('/projects/{project}/activity', ProjectActivityController::class)->whereUuid('project')->name('activity.index');
        Route::get('/tasks', WorkspaceTaskController::class)->name('tasks.mine');
        Route::patch('/tasks/{task}/status', TaskStatusController::class)->whereUuid('task')->name('tasks.status');
        Route::post('/tasks/{task}/submission-uploads', [SubmissionUploadController::class, 'store'])->whereUuid('task')->name('uploads.store');
        Route::delete('/tasks/{task}/submission-uploads', [SubmissionUploadController::class, 'destroy'])->whereUuid('task')->name('uploads.destroy');
        Route::post('/tasks/{task}/submissions', [TaskSubmissionController::class, 'store'])->whereUuid('task')->name('submissions.store');
        Route::patch('/submissions/{submission}/review', SubmissionReviewController::class)->whereUuid('submission')->name('submissions.review');
        Route::post('/submission-files/{file}/download', SubmissionFileController::class)->whereUuid('file')->name('files.download');
    });
});
