<?php

use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return view('auth');
})->name('home');

Route::view('/projects', 'auth')->name('projects.index');
Route::view('/tasks', 'auth')->name('tasks.index');
Route::view('/calendar', 'auth')->name('calendar');
Route::view('/projects/{project}', 'auth')->whereUuid('project')->name('projects.show');
Route::view('/projects/{project}/tasks/{task}', 'auth')
    ->whereUuid(['project', 'task'])->name('projects.tasks.show');
