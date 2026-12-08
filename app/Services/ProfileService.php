<?php

namespace App\Services;

use Illuminate\Http\UploadedFile;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

class ProfileService
{
    public function __construct(private SupabaseClient $supabase) {}

    /**
     * @return array{profile: array<string, mixed>, stats: array<string, int>}
     */
    public function account(): array
    {
        $account = $this->supabase->rpc('get_my_account', []);
        $account['profile'] = $this->withAvatarUrl($account['profile']);

        return $account;
    }

    /**
     * @param  array{first_name: string, last_name: string, program?: ?string}  $data
     * @return array<string, mixed>
     */
    public function save(array $data): array
    {
        return $this->withAvatarUrl($this->supabase->rpc('save_my_profile', [
            'input_first_name' => $data['first_name'],
            'input_last_name' => $data['last_name'],
            'input_program' => $data['program'] ?? null,
        ]));
    }

    /**
     * @return array<string, mixed>
     */
    public function saveAvatar(UploadedFile $file): array
    {
        $path = request()->user()->getAuthIdentifier().'/avatar';
        $bucket = config('services.supabase.avatar_bucket');
        $this->supabase->send('POST', '/storage/v1/object/'.$bucket.'/'.$path, [
            'body' => $file->getContent(),
            'headers' => ['Content-Type' => $file->getMimeType(), 'x-upsert' => 'true', 'Cache-Control' => 'max-age=0'],
        ]);

        return $this->withAvatarUrl($this->supabase->rpc('set_my_profile_avatar', ['input_avatar_path' => $path]));
    }

    /**
     * @return array<string, mixed>
     */
    public function removeAvatar(): array
    {
        $path = request()->user()->getAuthIdentifier().'/avatar';
        $this->supabase->send('DELETE', '/storage/v1/object/'.config('services.supabase.avatar_bucket'), [
            'json' => ['prefixes' => [$path]],
        ]);

        return $this->withAvatarUrl($this->supabase->rpc('set_my_profile_avatar', ['input_avatar_path' => null]));
    }

    /**
     * @param  list<string>  $paths
     * @return array<string, string>
     */
    public function avatarUrls(array $paths): array
    {
        $urls = [];

        foreach (array_chunk(array_values(array_unique($paths)), 100) as $batch) {
            try {
                $response = $this->supabase->send('POST', '/storage/v1/object/sign/'.config('services.supabase.avatar_bucket'), [
                    'json' => ['expiresIn' => 3600, 'paths' => $batch],
                ]);
            } catch (HttpExceptionInterface $exception) {
                report($exception);

                continue;
            }

            foreach ($response ?? [] as $result) {
                if (empty($result['error']) && ! empty($result['path']) && ! empty($result['signedURL'])) {
                    $urls[$result['path']] = $this->supabase->storageUrl($result['signedURL']);
                }
            }
        }

        return $urls;
    }

    /**
     * @param  array<string, mixed>  $profile
     * @return array<string, mixed>
     */
    private function withAvatarUrl(array $profile): array
    {
        $profile['avatar_url'] = null;
        if (! empty($profile['avatar_path'])) {
            $response = $this->supabase->send('POST', '/storage/v1/object/sign/'.config('services.supabase.avatar_bucket').'/'.$profile['avatar_path'], [
                'json' => ['expiresIn' => 3600],
            ]);
            $profile['avatar_url'] = $this->supabase->storageUrl($response['signedURL']);
        }

        return $profile;
    }
}
