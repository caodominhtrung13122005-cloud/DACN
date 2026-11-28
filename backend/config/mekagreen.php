<?php

return [
    /*
    |--------------------------------------------------------------------------
    | Environment-driven Admin Seeder Configuration (Zero hardcoded credentials)
    |--------------------------------------------------------------------------
    */
    'admin_seed' => [
        'phone' => env('ADMIN_PHONE'),
        'password' => env('ADMIN_PASSWORD'),
        'email' => env('ADMIN_EMAIL'),
        'full_name' => env('ADMIN_FULL_NAME'),
    ],
];
