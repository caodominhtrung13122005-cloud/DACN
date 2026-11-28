<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     * Stage 2: Link crop_seasons optionally to verified crops library (crop_id)
     * and add season-level expected yield (expected_yield_kg) distinct from
     * per-listing harvest_listings.expected_quantity_kg.
     */
    public function up(): void
    {
        Schema::table('crop_seasons', function (Blueprint $table) {
            $table->foreignId('crop_id')
                ->nullable()
                ->after('production_area_id')
                ->constrained('crops', 'id', 'fk_crop_seasons_crop')
                ->onDelete('set null');
            $table->unsignedDecimal('expected_yield_kg', 12, 2)
                ->nullable()
                ->after('category');

            $table->index('crop_id', 'idx_seasons_crop');
        });

        DB::statement(
            'ALTER TABLE crop_seasons ADD CONSTRAINT chk_season_expected_yield_positive CHECK (expected_yield_kg IS NULL OR expected_yield_kg > 0.00)'
        );
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        DB::statement('ALTER TABLE crop_seasons DROP CHECK chk_season_expected_yield_positive');

        Schema::table('crop_seasons', function (Blueprint $table) {
            $table->dropForeign('fk_crop_seasons_crop');
            $table->dropIndex('idx_seasons_crop');
            $table->dropColumn(['crop_id', 'expected_yield_kg']);
        });
    }
};
