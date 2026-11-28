<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class CropCategory extends Model
{
    use HasFactory;

    protected $table = 'crop_categories';

    protected $fillable = [
        'key',
        'name',
        'slug',
        'description',
        'icon_name',
        'display_order',
    ];

    protected $casts = [
        'display_order' => 'integer',
    ];

    /**
     * Crops belonging to this category.
     */
    public function crops(): HasMany
    {
        return $this->hasMany(Crop::class, 'category_id');
    }

    /**
     * Only published crops in this category.
     */
    public function publishedCrops(): HasMany
    {
        return $this->hasMany(Crop::class, 'category_id')->published();
    }
}

