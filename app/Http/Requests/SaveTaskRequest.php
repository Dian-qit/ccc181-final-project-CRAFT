<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class SaveTaskRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    /**
     * @return array<string, list<string>>
     */
    public function rules(): array
    {
        return [
            'title' => ['required', 'string', 'max:160'],
            'description' => ['nullable', 'string', 'max:4000'],
            'due_date' => ['nullable', 'date_format:Y-m-d'],
            'status' => ['required', 'in:not_started,in_progress,completed'],
            'assignee_ids' => ['present', 'array', 'max:100'],
            'assignee_ids.*' => ['required', 'uuid', 'distinct'],
        ];
    }
}
