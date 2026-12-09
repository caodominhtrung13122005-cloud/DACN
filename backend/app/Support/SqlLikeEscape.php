<?php

declare(strict_types=1);

namespace App\Support;

final class SqlLikeEscape
{
    /**
     * Escape SQL LIKE wildcard characters (`\`, `%`, `_`) so user search terms
     * are matched literally while preserving PDO parameter binding and Vietnamese text.
     */
    public static function escape(string $value): string
    {
        return addcslashes($value, '\\%_');
    }

    /**
     * Build a safely escaped `%term%` LIKE pattern from raw user input.
     * Returns null when the trimmed input is empty.
     */
    public static function contains(?string $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $trimmed = trim($value);
        if ($trimmed === '') {
            return null;
        }

        return '%' . self::escape($trimmed) . '%';
    }
}
