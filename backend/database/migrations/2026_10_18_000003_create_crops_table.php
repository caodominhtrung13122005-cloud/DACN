<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     * Creates crops table with strict publication lifecycle and verification metadata.
     */
    public function up(): void
    {
        Schema::create('crops', function (Blueprint $table) {
            $table->id();
            $table->string('code', 50)->unique();
            $table->string('slug', 100)->unique();
            $table->string('common_name', 150);
            $table->string('scientific_name', 150)->nullable();
            $table->foreignId('category_id')
                ->constrained('crop_categories')
                ->onDelete('restrict');
            $table->text('short_description');
            $table->text('soil_requirements')->nullable();
            $table->text('climate_requirements')->nullable();
            $table->string('regional_suitability', 255)->default('Nam Bộ');
            $table->enum('authoring_status', ['draft', 'source_checked', 'verified'])->default('draft');
            $table->string('reviewed_by', 150)->nullable();
            $table->timestamp('reviewed_at')->nullable();
            $table->string('reviewer_organization', 200)->nullable();
            $table->boolean('is_public')->default(false);
            $table->foreignId('publication_approved_by')
                ->nullable()
                ->constrained('users')
                ->onDelete('set null');
            $table->timestamp('publication_approved_at')->nullable();
            $table->text('publication_notes')->nullable();
            $table->timestamps();

            // Indexes for fast querying and publication filtering
            $table->index(['is_public', 'authoring_status'], 'idx_crops_public_status');
            $table->index('category_id', 'idx_crops_category');
            $table->index('slug', 'idx_crops_slug');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('crops');
    }
};

