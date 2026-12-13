<?php

declare(strict_types=1);

namespace App\Services\MekaAi;

use RuntimeException;

class MekaAiServiceException extends RuntimeException
{
    public function __construct(
        string $message,
        int $httpStatus,
        public readonly string $errorCode = 'UNAVAILABLE',
        public readonly bool $retryAllowed = true,
        public readonly ?int $retryAfterSeconds = null,
    ) {
        parent::__construct($message, $httpStatus);
    }
}
