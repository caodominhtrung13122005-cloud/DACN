<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CropGrowthStage extends Model
{
    use HasFactory;

    protected $table = 'crop_growth_stages';

    protected $fillable = [
        'crop_id',
        'stage_code',
        'stage_name',
        'order_index',
        'approximate_duration_days',
        'description',
        'key_care_tasks',
        'sensitive_issues',
    ];

    protected $casts = [
        'order_index' => 'integer',
        'key_care_tasks' => 'array',
        'sensitive_issues' => 'array',
    ];

    /**
     * The parent crop.
     */
    public function crop(): BelongsTo
    {
        return $this->belongsTo(Crop::class, 'crop_id');
    }
}

