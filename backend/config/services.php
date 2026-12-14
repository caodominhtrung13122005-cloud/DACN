<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Mailgun, Postmark, AWS and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'mailgun' => [
        'domain' => env('MAILGUN_DOMAIN'),
        'secret' => env('MAILGUN_SECRET'),
        'endpoint' => env('MAILGUN_ENDPOINT', 'api.mailgun.net'),
        'scheme' => 'https',
    ],

    'postmark' => [
        'token' => env('POSTMARK_TOKEN'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'meka_ai' => [
        'api_key' => env('OPENAI_API_KEY', ''),
        'base_url' => env('OPENAI_BASE_URL', 'https://generativelanguage.googleapis.com/v1beta/openai'),
        'model' => env('MEKA_AI_MODEL', 'gemini-3.5-flash'),
        'system_prompt' => env('MEKAGREEN_SYSTEM_PROMPT', ''),
        'cache_enabled' => env('MEKA_AI_CACHE_ENABLED', true),
        'cache_ttl_seconds' => env('MEKA_AI_CACHE_TTL_SECONDS', 21600),
        'rpd_reference_limit' => env('MEKA_AI_RPD_REFERENCE_LIMIT', 20),
    ],

];
