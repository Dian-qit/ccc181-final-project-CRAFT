<?php

namespace App\Services;

use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class SubmissionService
{
    public function __construct(
        private SupabaseClient $supabase,
        private WorkspaceAccess $access,
    ) {}

    /**
     * @param  array{files: list<array{file_name: string, file_size: int}>, link_url?: ?string, link_title?: ?string}  $data
     * @return array{submission_id: string, ticket: string, files: list<array<string, mixed>>, bucket: string}
     */
    public function prepare(string $taskId, array $data): array
    {
        $this->access->task($taskId, 'submit-task');
        $submissionId = (string) Str::uuid();
        $userId = request()->user()->getAuthIdentifier();
        $files = [];
        $uploads = [];

        foreach ($data['files'] as $file) {
            $path = $taskId.'/'.$userId.'/'.$submissionId.'/'.Str::uuid();
            $extension = strtolower(pathinfo($file['file_name'], PATHINFO_EXTENSION));
            $contentType = config('services.supabase.content_types')[$extension];
            $metadata = [
                'file_name' => $file['file_name'],
                'file_size' => $file['file_size'],
                'storage_path' => $path,
                'content_type' => $contentType,
            ];
            $signed = $this->supabase->send('POST', $this->objectPath('upload/sign', $path), ['json' => (object) []]);
            abort_unless(is_string($signed['url'] ?? null), 502, 'Could not authorize this upload.');

            $files[] = $metadata;
            $uploads[] = [...$metadata, 'upload_url' => $this->supabase->storageUrl($signed['url'])];
        }

        $links = [];

        if (! empty($data['link_url'])) {
            $links[] = [
                'title' => ($data['link_title'] ?? null) ?: parse_url($data['link_url'], PHP_URL_HOST),
                'url' => $data['link_url'],
            ];
        }

        $ticket = Crypt::encryptString(json_encode([
            'task_id' => $taskId,
            'user_id' => $userId,
            'submission_id' => $submissionId,
            'files' => $files,
            'links' => $links,
            'expires_at' => now()->addMinutes(30)->timestamp,
        ], JSON_THROW_ON_ERROR));

        return ['submission_id' => $submissionId, 'ticket' => $ticket, 'files' => $uploads, 'bucket' => config('services.supabase.bucket')];
    }

    public function complete(string $taskId, string $encryptedTicket): string
    {
        $ticket = $this->ticket($taskId, $encryptedTicket);
        $this->access->task($taskId, 'submit-task');

        if ($this->submissionExists($ticket['submission_id'])) {
            return $ticket['submission_id'];
        }

        foreach ($ticket['files'] as $file) {
            $object = $this->supabase->send('GET', $this->objectPath('info', $file['storage_path']));
            $size = $object['size'] ?? $object['metadata']['size'] ?? null;
            $contentType = $object['content_type'] ?? $object['metadata']['mimetype'] ?? null;

            if ((int) $size !== $file['file_size'] || $contentType !== $file['content_type']) {
                throw ValidationException::withMessages(['files' => 'An uploaded file does not match the authorized size or type.']);
            }
        }

        $this->supabase->rpc('create_task_submission_with_links', [
            'input_submission_id' => $ticket['submission_id'],
            'input_task_id' => $taskId,
            'input_files' => $ticket['files'],
            'input_links' => $ticket['links'],
        ]);

        return $ticket['submission_id'];
    }

    public function cancel(string $taskId, string $encryptedTicket): void
    {
        $ticket = $this->ticket($taskId, $encryptedTicket);
        $this->access->task($taskId, 'submit-task');
        abort_if($this->submissionExists($ticket['submission_id']), 409, 'A completed submission cannot be cleaned up.');

        $paths = array_column($ticket['files'], 'storage_path');

        if ($paths !== []) {
            $this->supabase->send('DELETE', '/storage/v1/object/'.config('services.supabase.bucket'), [
                'json' => ['prefixes' => $paths],
            ]);
        }
    }

    public function review(string $submissionId, string $status): void
    {
        $this->access->reviewSubmission($submissionId);
        $this->supabase->rpc('review_task_submission', [
            'input_submission_id' => $submissionId,
            'input_status' => $status,
        ]);
    }

    public function downloadUrl(string $fileId): string
    {
        $files = $this->supabase->select('task_submission_files', [
            'select' => 'id,storage_path',
            'id' => 'eq.'.$fileId,
            'limit' => 1,
        ]);

        abort_if($files === [], 404, 'File not found.');

        $taskId = explode('/', $files[0]['storage_path'])[0];
        $this->access->task($taskId);
        $signed = $this->supabase->send('POST', $this->objectPath('sign', $files[0]['storage_path']), [
            'json' => ['expiresIn' => 60],
        ]);
        abort_unless(is_string($signed['signedURL'] ?? null), 502, 'Could not authorize this download.');

        return $this->supabase->storageUrl($signed['signedURL']);
    }

    /**
     * @return array{task_id: string, user_id: string, submission_id: string, files: list<array{storage_path: string, file_size: int, content_type: string, file_name: string}>, links: list<array{title: string, url: string}>, expires_at: int}
     */
    private function ticket(string $taskId, string $encryptedTicket): array
    {
        try {
            $ticket = json_decode(Crypt::decryptString($encryptedTicket), true, flags: JSON_THROW_ON_ERROR);
        } catch (DecryptException|\JsonException) {
            throw ValidationException::withMessages(['ticket' => 'The upload authorization is invalid. Start the submission again.']);
        }

        abort_unless($ticket['task_id'] === $taskId
            && $ticket['user_id'] === request()->user()->getAuthIdentifier(), 403, 'This upload belongs to another user or task.');

        if ($ticket['expires_at'] < now()->timestamp) {
            throw ValidationException::withMessages(['ticket' => 'The upload authorization has expired. Start the submission again.']);
        }

        return $ticket;
    }

    private function submissionExists(string $submissionId): bool
    {
        return $this->supabase->select('task_submissions', [
            'select' => 'id',
            'id' => 'eq.'.$submissionId,
            'limit' => 1,
        ]) !== [];
    }

    private function objectPath(string $operation, string $path): string
    {
        $encodedPath = implode('/', array_map(rawurlencode(...), explode('/', $path)));

        return '/storage/v1/object/'.$operation.'/'.config('services.supabase.bucket').'/'.$encodedPath;
    }
}
