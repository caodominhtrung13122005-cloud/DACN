<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ModerationLog extends Model
{
    public const UPDATED_AT = null;

    public const TARGET_HARVEST_LISTING = 'HARVEST_LISTING';
    public const TARGET_PRODUCTION_AREA = 'PRODUCTION_AREA';
    public const TARGET_USER = 'USER';
    public const TARGET_BUYER_DEMAND = 'BUYER_DEMAND';

    public const ACTION_APPROVE_LISTING = 'APPROVE_LISTING';
    public const ACTION_REJECT_LISTING = 'REJECT_LISTING';
    public const ACTION_APPROVE_DEMAND = 'APPROVE_DEMAND';
    public const ACTION_REJECT_DEMAND = 'REJECT_DEMAND';
    public const ACTION_HIDE = 'HIDE';
    public const ACTION_RESTORE = 'RESTORE';
    public const ACTION_FLAG = 'FLAG';
    public const ACTION_APPROVE_DOC = 'APPROVE_DOC';
    public const ACTION_REJECT_DOC = 'REJECT_DOC';
    public const ACTION_SUSPEND_USER = 'SUSPEND_USER';

    protected $table = 'moderation_logs';

    protected $fillable = [
        'admin_id',
        'target_type',
        'target_id',
        'action',
        'reason',
        'created_at',
    ];

    protected $casts = [
        'created_at' => 'datetime',
    ];

    public function admin(): BelongsTo
    {
        return $this->belongsTo(User::class, 'admin_id');
    }

    /**
     * Write a normalized admin moderation audit log entry.
     */
    public static function recordForAdmin(
        User $admin,
        string $targetType,
        int $targetId,
        string $action,
        string $reason,
        ?\DateTimeInterface $at = null
    ): self {
        return self::create([
            'admin_id' => $admin->id,
            'target_type' => $targetType,
            'target_id' => $targetId,
            'action' => $action,
            'reason' => mb_substr(trim($reason), 0, 255),
            'created_at' => $at ?? now(),
        ]);
    }
}
