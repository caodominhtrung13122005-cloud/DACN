<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     * Stage 4 (Public Agricultural Map):
     * - Add explicit statistical aggregation consent flags (`is_stats_public`),
     *   strictly defaulting to false (0) and completely independent of `is_gps_public`.
     * - Add composite covering indexes for fast province/season aggregation queries.
     */
    public function up(): void
    {
        Schema::table('production_areas', function (Blueprint $table) {
            $table->boolean('is_stats_public')
                ->default(false)
                ->after('is_gps_public');

            $table->index(
                ['is_stats_public', 'status', 'commune_code', 'farmer_id'],
                'idx_prod_areas_stats_public'
            );
        });

        Schema::table('crop_seasons', function (Blueprint $table) {
            $table->boolean('is_stats_public')
                ->default(false)
                ->after('status');

            $table->index(
                ['is_stats_public', 'status', 'production_area_id'],
                'idx_seasons_stats_public'
            );
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('crop_seasons', function (Blueprint $table) {
            $table->dropIndex('idx_seasons_stats_public');
            $table->dropColumn('is_stats_public');
        });

        Schema::table('production_areas', function (Blueprint $table) {
            $table->dropIndex('idx_prod_areas_stats_public');
            $table->dropColumn('is_stats_public');
        });
    }
};
