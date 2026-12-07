<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class JoinProjectRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    protected function prepareForValidation(): void
    {
        if (is_string($this->input('invite_code'))) {
            $code = strtoupper(trim($this->input('invite_code')));
            $this->merge(['invite_code' => str_replace('-', '', preg_replace('/^CRAFT-/', '', $code))]);
        }
    }

    /**
     * @return array<string, list<string>>
     */
    public function rules(): array
    {
        return ['invite_code' => ['required', 'string', 'regex:/^[A-F0-9]{16}$/']];
    }
}
