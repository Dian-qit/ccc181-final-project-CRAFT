<?php

namespace App\Services;

use GuzzleHttp\Utils;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

class SupabaseClient
{
    /**
     * @param  array<string, mixed>  $query
     * @return list<array<string, mixed>>
     */
    public function select(string $table, array $query): array
    {
        return $this->send('GET', '/rest/v1/'.$table, ['query' => $query]) ?? [];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return list<array<string, mixed>>
     */
    public function insert(string $table, array $data, bool $returnRepresentation = true): array
    {
        return $this->send('POST', '/rest/v1/'.$table, [
            'json' => $data,
            'headers' => ['Prefer' => $returnRepresentation ? 'return=representation' : 'return=minimal'],
        ]) ?? [];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return list<array<string, mixed>>
     */
    public function update(string $table, string $id, array $data): array
    {
        return $this->send('PATCH', '/rest/v1/'.$table, [
            'query' => ['id' => 'eq.'.$id],
            'json' => $data,
            'headers' => ['Prefer' => 'return=representation'],
        ]) ?? [];
    }

    /**
     * @param  array<string, mixed>  $arguments
     */
    public function rpc(string $function, array $arguments): mixed
    {
        return $this->send('POST', '/rest/v1/rpc/'.$function, ['json' => $arguments]);
    }

    public function storageUrl(string $path): string
    {
        return rtrim((string) config('services.supabase.url'), '/').'/storage/v1/'.ltrim($path, '/');
    }

    /**
     * @param  array<string, mixed>  $options
     */
    public function send(string $method, string $path, array $options = []): mixed
    {
        $request = request();
        $url = rtrim((string) config('services.supabase.url'), '/');
        $key = (string) config('services.supabase.anon_key');

        abort_if($url === '' || $key === '', 503, 'Supabase is not configured on the server.');

        if (! $request->attributes->has('craft.supabase.transport')) {
            $request->attributes->set('craft.supabase.transport', Utils::chooseHandler());
        }

        try {
            $response = Http::baseUrl($url)
                ->setHandler($request->attributes->get('craft.supabase.transport'))
                ->withHeaders(['apikey' => $key])
                ->withToken((string) $request->bearerToken())
                ->acceptJson()
                ->connectTimeout(5)
                ->timeout(20)
                ->send($method, $path, $options);
        } catch (ConnectionException) {
            abort(503, 'The workspace service is unavailable. Please try again.');
        }

        if ($response->failed()) {
            $status = match ($response->json('code')) {
                'P0002' => 404,
                '42501' => 403,
                '23505' => 409,
                '22023', '23514', 'P0001' => 422,
                default => match ($response->status()) {
                    400 => 422,
                    401, 403, 404, 409, 422, 429 => $response->status(),
                    default => 502,
                },
            };

            abort($status, match ($status) {
                401 => 'Your session has expired. Please sign in again.',
                403 => 'You do not have permission to perform this action.',
                404 => 'The requested workspace resource was not found.',
                409 => 'This operation conflicts with the current workspace state.',
                422 => 'The workspace could not accept this change. Refresh and check your input.',
                429 => 'Too many requests. Please try again shortly.',
                default => 'The workspace service could not complete this request.',
            });
        }

        return $response->json();
    }
}
