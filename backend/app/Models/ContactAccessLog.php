<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ContactAccessLog extends Model
{
    use HasFactory;

    public const TYPE_PHONE = 'PHONE';
    public const TYPE_ZALO = 'ZALO';
    public const TYPE_FACEBOOK = 'FACEBOOK';

    /** @var array<int, string> */
    public const TYPES = [
        self::TYPE_PHONE,
        self::TYPE_ZALO,
        self::TYPE_FACEBOOK,
    ];

    protected $table = 'contact_access_logs';

    public $timestamps = false;

    protected $fillable = [
        'user_id',
        'harvest_listing_id',
        'contact_type',
        'ip_address',
        'accessed_at',
    ];

    protected $casts = [
        'user_id' => 'integer',
        'harvest_listing_id' => 'integer',
        'accessed_at' => 'datetime',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function harvestListing(): BelongsTo
    {
        return $this->belongsTo(HarvestListing::class, 'harvest_listing_id');
    }
}
