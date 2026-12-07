<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class PrepareSubmissionRequest extends FormRequest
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
            'files' => ['present', 'array', 'max:10'],
            'files.*' => ['array:file_name,file_size'],
            'files.*.file_name' => ['required', 'string', 'max:255'],
            'files.*.file_size' => ['required', 'integer', 'min:1', 'max:26214400'],
            'link_title' => ['nullable', 'string', 'max:160'],
            'link_url' => ['nullable', 'url:http,https', 'max:2048'],
        ];
    }

    /**
     * @return list<\Closure(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->isNotEmpty()) {
                    return;
                }

                $files = $this->input('files', []);
                $count = count($files) + (int) $this->filled('link_url');

                if ($count < 1 || $count > 10) {
                    $validator->errors()->add('files', 'Attach between 1 and 10 files or links.');
                }

                if (array_sum(array_column($files, 'file_size')) > 50 * 1024 * 1024) {
                    $validator->errors()->add('files', 'A submission cannot exceed 50 MB in total.');
                }

                foreach ($files as $index => $file) {
                    $name = $file['file_name'];
                    $extension = strtolower(pathinfo($name, PATHINFO_EXTENSION));

                    if (preg_match('/[\/\\\\\x00-\x1F]/', $name)
                        || ! array_key_exists($extension, config('services.supabase.content_types', []))) {
                        $validator->errors()->add("files.$index.file_name", 'Choose a supported file with a valid filename.');
                    }
                }

                if ($this->filled('link_url')
                    && (parse_url($this->input('link_url'), PHP_URL_USER) !== null
                        || parse_url($this->input('link_url'), PHP_URL_PASS) !== null)) {
                    $validator->errors()->add('link_url', 'Links cannot contain a username or password.');
                }
            },
        ];
    }
}
