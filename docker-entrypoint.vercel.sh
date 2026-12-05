#!/bin/sh
set -eu

mkdir -p /tmp/laravel-storage/app/private \
    /tmp/laravel-storage/app/public \
    /tmp/laravel-storage/framework/cache/data \
    /tmp/laravel-storage/framework/sessions \
    /tmp/laravel-storage/framework/views \
    /tmp/laravel-storage/logs \
    /tmp/apache2

chown -R www-data:www-data /tmp/laravel-storage /tmp/apache2

exec apache2-foreground
