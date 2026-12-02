<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Add independent listing-level public map disclosure consent on harvest_listings.
     * Defaults strictly to false so existing/legacy listings never auto-disclose to Guest map.
     * Leaves production_areas.is_stats_public and crop_seasons.is_stats_public untouched.
     */
    public function up(): void
    {
        Schema::table('harvest_listings', function (Blueprint $table) {
            $table->boolean('is_public_map_consented')
                ->default(false)
                ->after('published_at');

            $table->index(
                ['is_public_map_consented', 'moderation_status', 'status', 'farmer_id'],
                'idx_harvest_listings_public_map_consent'
            );
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('harvest_listings', function (Blueprint $table) {
            $table->dropIndex('idx_harvest_listings_public_map_consent');
            $table->dropColumn('is_public_map_consented');
        });
    }
};
