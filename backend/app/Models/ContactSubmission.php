<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

class ContactSubmission extends Model
{
    use HasFactory;

    public const STATUS_NEW = 'NEW';
    public const STATUS_IN_PROGRESS = 'IN_PROGRESS';
    public const STATUS_RESOLVED = 'RESOLVED';

    public const STATUSES = [
        self::STATUS_NEW,
        self::STATUS_IN_PROGRESS,
        self::STATUS_RESOLVED,
    ];

    protected $table = 'contact_submissions';

    protected $fillable = [
        'reference_code',
        'full_name',
        'email',
        'phone',
        'message',
        'status',
        'admin_note',
        'handled_by',
        'handled_at',
        'submitted_by_user_id',
        'ip_address',
    ];

    protected $casts = [
        'handled_by' => 'integer',
        'handled_at' => 'datetime',
        'submitted_by_user_id' => 'integer',
    ];

    public function handler(): BelongsTo
    {
        return $this->belongsTo(User::class, 'handled_by');
    }

    public function submitter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'submitted_by_user_id');
    }

    public static function generateReferenceCode(): string
    {
        $year = now()->format('Y');

        for ($attempt = 0; $attempt < 10; $attempt++) {
            $candidate = sprintf('LH-%s-%s', $year, Str::upper(Str::random(6)));
            if (! self::query()->where('reference_code', $candidate)->exists()) {
                return $candidate;
            }
        }

        return sprintf('LH-%s-%s', $year, Str::upper(substr(bin2hex(random_bytes(4)), 0, 6)));
    }
}
