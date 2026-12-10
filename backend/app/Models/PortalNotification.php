<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PortalNotification extends Model
{
    use HasFactory;

    public const SEVERITY_INFO = 'INFO';
    public const SEVERITY_SUCCESS = 'SUCCESS';
    public const SEVERITY_WARNING = 'WARNING';
    public const SEVERITY_ACTION = 'ACTION';

    protected $table = 'portal_notifications';

    protected $fillable = [
        'user_id',
        'role',
        'type',
        'severity',
        'title',
        'body',
        'action_url',
        'entity_type',
        'entity_id',
        'dedup_key',
        'meta',
        'read_at',
    ];

    protected $casts = [
        'user_id' => 'integer',
        'entity_id' => 'integer',
        'meta' => 'array',
        'read_at' => 'datetime',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function scopeForUser(Builder $query, int $userId): Builder
    {
        return $query->where('user_id', $userId);
    }

    public function scopeUnread(Builder $query): Builder
    {
        return $query->whereNull('read_at');
    }

    public function isRead(): bool
    {
        return $this->read_at !== null;
    }
}
